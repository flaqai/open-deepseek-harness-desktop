# Desktop starts this installed helper before teardown and authorizes one installation over stdin.
param(
  [int]$DesktopPid, [string]$Executable, [string]$Installer,
  [ValidatePattern('^[a-fA-F0-9]{64}$')][string]$Checksum,
  [string]$CurrentVersion, [string]$TargetVersion
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'windows-registration.ps1')
$directory = [IO.Path]::GetDirectoryName($Executable)
$cache = [IO.Path]::GetDirectoryName($Installer)
function Get-UpdateMode([string]$Version) {
  $plans = @(foreach ($scope in @('CurrentUser', 'AllUsers')) {
    $plan = Get-DesktopRegistrationPlan -Scope $scope -ExpectedInstallDirectory $directory
    if ($plan.Status -ne 'Missing') { $plan }
  })
  if ($plans.Count -ne 1 -or $plans[0].Status -ne 'Present' -or $plans[0].Records.Count -ne 2) {
    throw 'Ambiguous or incomplete desktop installation.'
  }
  if ((Get-DesktopRegistrationString $plans[0].Records[1] 'DisplayVersion') -cne $Version) {
    throw 'Unexpected installed version.'
  }
  return $plans[0].Scope.ToLowerInvariant()
}

$authorized = $false
$lock = $null
try {
  $desktop = [Diagnostics.Process]::GetProcessById($DesktopPid)
  $targets = @('x64', 'arm64' | Where-Object { Test-Path -LiteralPath (Join-Path $PSScriptRoot "runtime/win32-$_/node.exe") -PathType Leaf })
  if ($targets.Count -ne 1) { throw 'Cannot verify installed runtime architecture.' }
  $expectedInstaller = "DeepSeek-Harness-windows-$($targets[0]).exe"
  if ($desktop.MainModule.FileName -ne $Executable -or
      $Executable -ne (Join-Path $directory 'Open DeepSeek Harness Desktop.exe') -or
      $cache.StartsWith($directory + '\', [StringComparison]::OrdinalIgnoreCase) -or
      [IO.Path]::GetFileName($Installer) -cne $expectedInstaller) {
    throw 'Unexpected update location.'
  }
  $mode = Get-UpdateMode $CurrentVersion
  # Deny replacement and writes from final verification through installer exit.
  $lock = [IO.File]::Open($Installer, 'Open', 'Read', 'Read')
  # This helper also runs under Windows PowerShell with module discovery unavailable.
  $hash = [Security.Cryptography.SHA256]::Create()
  try { $actualChecksum = [BitConverter]::ToString($hash.ComputeHash($lock)).Replace('-', '') }
  finally { $hash.Dispose() }
  if ($actualChecksum -ne $Checksum) { throw 'Checksum mismatch.' }
  [Console]::Out.WriteLine('READY')
  [Console]::Out.Flush()
  if ([Console]::In.ReadLine() -cne 'INSTALL') { exit 0 }
  $authorized = $true
  if (-not $desktop.WaitForExit(90000)) { throw 'Desktop shutdown timed out.' }
  if ((Get-UpdateMode $CurrentVersion) -ne $mode) { throw 'Installation changed during shutdown.' }
  $cli = 0
  $key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Software\FLAQ.AI\DeepSeek Harness')
  if ($null -ne $key) {
    try { if ($key.GetValue('CliPathRegistered') -eq 1) { $cli = 1 } } finally { $key.Dispose() }
  }
  $start = [Diagnostics.ProcessStartInfo]::new()
  $start.FileName = $Installer
  $start.WorkingDirectory = $cache
  $start.UseShellExecute = $false
  # NSIS requires /D as an unquoted final tail, including spaces and Unicode.
  $start.Arguments = "/S /$mode /DSHAUTO=1 /ADDCLI=$cli /D=$directory"
  $install = [Diagnostics.Process]::Start($start)
  $install.WaitForExit()
  if ($install.ExitCode -ne 0) { throw "Installer returned $($install.ExitCode)." }
  if ((Get-UpdateMode $TargetVersion) -ne $mode -or -not [IO.File]::Exists($Executable)) {
    throw 'Updated installation could not be verified.'
  }
  Start-Process -FilePath $Executable -WorkingDirectory $directory
} catch {
  $failure = $_.Exception.Message
  [Console]::Error.WriteLine($failure)
  try { Add-Content -LiteralPath (Join-Path $cache 'update.log') -Value "$(Get-Date -Format o) $failure" -Encoding UTF8 } catch {}
  if ($authorized) { Start-Process -FilePath (Join-Path $env:SystemRoot 'explorer.exe') -ArgumentList ('"' + $cache + '"') }
  exit 1
} finally {
  if ($null -ne $lock) { $lock.Dispose() }
}
