import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import AgentRegistry from '@deepseek-ai/dsh-agent'
import { MemorySessionDataService } from '@deepseek-ai/dsh-agent-loop-testkit'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import SkillRegistry from '@deepseek-ai/dsh-skill'
import ToolRuntime from '@deepseek-ai/dsh-tools'
import * as NativeToolRegistry from '@deepseek-ai/dsh-tool-registry-native'
import * as workspaceRuntime from '../src/index.ts'
import { readWorkspaceRuntimePayload, resolveWorkspaceDependencies } from '../src/payload.ts'

const roots: string[] = []
afterEach(async () => { await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))) })

async function fixture(): Promise<{ root: string; node: string; pnpm: string; nodePackages: string }> {
  const root = await mkdtemp(join(tmpdir(), 'dsh-host-workspace-runtime-'))
  roots.push(root)
  const pythonRoot = join(root, 'python')
  const python = process.platform === 'win32' ? join(pythonRoot, 'python.exe') : join(pythonRoot, 'bin', 'python3')
  const packages = process.platform === 'win32'
    ? join(pythonRoot, 'Lib', 'site-packages')
    : join(pythonRoot, 'lib', 'python3.12', 'site-packages')
  const node = join(root, 'tools', process.platform === 'win32' ? 'node.exe' : 'node')
  const pnpm = join(root, 'tools', process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm')
  const nodePackages = join(root, 'node_modules')
  await Promise.all([
    mkdir(join(python, '..'), { recursive: true }), mkdir(packages, { recursive: true }),
    mkdir(join(node, '..'), { recursive: true }), mkdir(nodePackages, { recursive: true }),
  ])
  await Promise.all([
    writeFile(python, ''), writeFile(node, ''), writeFile(pnpm, ''),
    writeFile(join(root, 'runtime.json'), JSON.stringify({
      schema: 'dsh/workspace-runtime-payload/v1', desktopVersion: '0.1.6-alpha.2.1',
      platform: process.platform, arch: process.arch, payloadDigest: 'a'.repeat(64),
      pythonVersion: '3.12.14', pythonPackages: { numpy: '2.3.3', 'python-docx': '1.2.0' },
    })),
  ])
  return { root, node, pnpm, nodePackages }
}

describe('host workspace-runtime adapter', () => {
  it('uses trusted custom Python paths without managed payload metadata', async () => {
    const value = await fixture()
    const python = join(value.root, 'custom-python')
    const sitePackages = join(value.root, 'custom-site-packages')
    await Promise.all([writeFile(python, ''), mkdir(sitePackages)])
    await expect(resolveWorkspaceDependencies({
      runtimeRoot: value.root, python, pythonPackages: sitePackages,
      pythonDistributions: { openpyxl: '3.1.5' }, node: value.node, pnpm: value.pnpm,
      nodePackages: value.nodePackages,
    })).resolves.toMatchObject({ python, pythonPackages: sitePackages, pythonDistributions: { openpyxl: '3.1.5' } })
  })

  it('validates payload identity and resolves only application-owned absolute paths', async () => {
    const value = await fixture()
    await expect(readWorkspaceRuntimePayload(value.root)).resolves.toMatchObject({
      platform: process.platform, arch: process.arch, pythonVersion: '3.12.14',
    })
    await expect(resolveWorkspaceDependencies({
      runtimeRoot: value.root, node: value.node, pnpm: value.pnpm, nodePackages: value.nodePackages,
    })).resolves.toMatchObject({
      node: value.node, pnpm: value.pnpm, nodePackages: value.nodePackages,
      pythonDistributions: { numpy: '2.3.3', 'python-docx': '1.2.0' },
    })
  })

  it('rejects normalized duplicate distribution names', async () => {
    const value = await fixture()
    await writeFile(join(value.root, 'runtime.json'), JSON.stringify({
      schema: 'dsh/workspace-runtime-payload/v1', desktopVersion: '0.1.6-alpha.2.1',
      platform: process.platform, arch: process.arch, payloadDigest: 'a'.repeat(64),
      pythonVersion: '3.12.14', pythonPackages: { 'python-docx': '1.2.0', python_docx: '1.2.0' },
    }))
    await expect(readWorkspaceRuntimePayload(value.root)).rejects.toThrow(/duplicate normalized/u)
  })

  it('mounts and disposes the real Office composition through the Loader', async () => {
    const value = await fixture()
    const ctx = new Context()
    try {
      ctx.baseUrl = 'file:///'
      await ctx.use(Loader).await()
      ctx.loader.builtins.workspaceRuntime = workspaceRuntime
      await ctx.use(MemorySessionDataService)
      await ctx.use(SessionProjectionRegistry).await()
      await ctx.use(AgentRegistry).await()
      await ctx.use(SystemPrompt).await()
      await ctx.use(SkillRegistry).await()
      await ctx.use(ToolRuntime).await()
      await ctx.use(NativeToolRegistry).await()
      await ctx.loader.root.update([{
        id: 'workspace-runtime',
        name: 'cordis:workspaceRuntime',
        config: { runtimeRoot: value.root, node: value.node, pnpm: value.pnpm, nodePackages: value.nodePackages, office: true },
      }])
      await ctx.loader.await()
      const runtime = ctx.loader.resolve('workspace-runtime').fiber
      if (runtime === undefined) throw new Error('Workspace runtime did not mount')
      await runtime.await()
      expect((await ctx.skills.list()).map(skill => skill.name)).toEqual(['office'])
      expect((await ctx.skills.get('office'))?.content).toContain('call `load_workspace_dependencies`')
      expect((await ctx.skills.get('office'))?.content).not.toContain('`python3` or `python` on PATH')
      expect(ctx.tools.getAll().map(tool => tool.name)).toEqual(['load_workspace_dependencies'])
      await runtime.dispose()
      expect(await ctx.skills.list()).toEqual([])
      expect(ctx.tools.getAll()).toEqual([])
    } finally {
      await ctx.fiber.dispose()
    }
  })
})
