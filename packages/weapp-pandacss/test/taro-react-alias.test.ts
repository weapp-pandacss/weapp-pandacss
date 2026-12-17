import { readFileSync, realpathSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import vm from 'node:vm'

const app = path.resolve(import.meta.dirname, '../../../examples/taro-app')
const requireApp = createRequire(path.join(app, 'package.json'))
const helper = requireApp('@tarojs/helper')
const plugin = readFileSync(requireApp.resolve('@tarojs/plugin-framework-react/dist/index.js'), 'utf8')
const reactManifest = requireApp.resolve('react/package.json')

// Exercise the installed plugin's alias hooks with the consuming app's resolver.
// A write trap catches the upstream workaround that rewrites React's exports.
function aliasesFor(platform: 'mini' | 'harmony', mode = 'development', debugReact = false) {
  const name = platform === 'mini' ? 'setAlias$1' : 'setAlias$2'
  const start = plugin.indexOf(`function ${name}(`)
  const end = plugin.indexOf('\nfunction ', start + 1)
  expect(start).toBeGreaterThan(0)
  expect(end).toBeGreaterThan(start)
  const aliases = new Map<string | RegExp, string>()
  const writeJsonSync = vi.fn(() => {
    throw new Error('React package must remain immutable')
  })
  const context = {
    path,
    helper: { ...helper, fs: { ...helper.fs, writeJsonSync } },
    require: requireApp,
    process: { cwd: () => app },
    ctx: { initialConfig: { [platform]: { debugReact } } },
    chain: { resolve: { alias: aliases }, toConfig: () => ({ mode }) },
  }
  vm.runInNewContext(`${plugin.slice(start, end)}\n${name}(ctx, 'react', chain)`, context)
  expect(writeJsonSync).not.toHaveBeenCalled()
  return aliases
}

it.each(['mini', 'harmony'] as const)('resolves %s development JSX to the consuming React without changing package exports', (platform) => {
  const before = readFileSync(reactManifest, 'utf8')
  const aliases = aliasesFor(platform)
  const reactRoot = path.dirname(reactManifest)
  const jsx = aliases.get('react/jsx-runtime$')!
  expect(realpathSync(jsx)).toBe(path.join(reactRoot, 'cjs/react-jsx-runtime.production.min.js'))
  expect(path.isAbsolute(jsx)).toBe(true)
  expect(readFileSync(jsx, 'utf8')).toContain('react-jsx-runtime.production.min.js')
  expect(readFileSync(reactManifest, 'utf8')).toBe(before)
  expect(JSON.parse(before).version).toMatch(/^18\./)
})

it.each(['mini', 'harmony'] as const)('preserves %s production and debug React resolution', (platform) => {
  for (const aliases of [aliasesFor(platform, 'production'), aliasesFor(platform, 'development', true)]) {
    expect(aliases.get('react-dom$')).toBe('@tarojs/react')
    expect(aliases.has('react/jsx-runtime$')).toBe(false)
  }
})
