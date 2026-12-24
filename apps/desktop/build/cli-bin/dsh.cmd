@echo off
setlocal
set "DSH_RUNTIME_ARCH=x64"
if exist "%~dp0..\runtime\win32-arm64\node.exe" set "DSH_RUNTIME_ARCH=arm64"
set "OPEN_DSH_DESKTOP_SETUP_FILE=%APPDATA%\open-deepseek-harness-desktop\data-home-setup.json"
set "OPEN_DSH_DESKTOP_HARNESS_BIN=%~dp0..\harness\lib\bin.js"
set "DSH_PNPM_BIN=%~dp0..\runtime\win32-%DSH_RUNTIME_ARCH%\node_modules\pnpm\bin\pnpm.mjs"
"%~dp0..\runtime\win32-%DSH_RUNTIME_ARCH%\node.exe" "%~dp0..\cli\desktop-cli.mjs" %*
exit /b %ERRORLEVEL%
