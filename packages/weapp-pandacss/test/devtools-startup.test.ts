import type { SdkRequest } from '../../../e2e/devtools/lifecycle.ts'
import { EventEmitter } from 'node:events'
import { createAppLogs } from '../../../e2e/devtools/logs.ts'
import { initializeApp } from '../../../e2e/devtools/startup.ts'

const request: SdkRequest = operation => operation()

function runtime() {
  return Object.assign(new EventEmitter(), {
    send: vi.fn(async (_method: string, _params?: unknown): Promise<unknown> => ({})),
    evaluate: vi.fn(async () => {}),
  })
}

it('waits for explicit compilation before sending application requests', async () => {
  const sdk = runtime()
  const logs = createAppLogs('startup')
  let finish!: (value: unknown) => void
  sdk.send.mockImplementationOnce(() => new Promise(resolve => finish = resolve))
  const initialized = initializeApp(sdk, request, logs)
  expect(sdk.send.mock.calls).toEqual([['Tool.compile', { force: true }]])
  expect(sdk.listenerCount('exception')).toBe(1)
  finish({ compiled: true })
  await expect(initialized).resolves.toEqual({ compiled: true })
  expect(sdk.send.mock.calls).toEqual([['Tool.compile', { force: true }], ['App.enableLog']])
  expect(sdk.listenerCount('console')).toBe(1)
})

it('retains startup exceptions emitted during compilation', async () => {
  const sdk = runtime()
  const logs = createAppLogs('startup')
  sdk.send.mockImplementationOnce(async () => {
    sdk.emit('exception', { message: 'initialization failed' })
  })
  await initializeApp(sdk, request, logs)
  expect(() => logs.assertClean()).toThrow('AppService exceptions')
})

it('propagates compile failures without issuing application requests or retrying', async () => {
  const sdk = runtime()
  const logs = createAppLogs('startup')
  const failure = new Error('compile failed')
  sdk.send.mockRejectedValueOnce(failure)
  await expect(initializeApp(sdk, request, logs)).rejects.toBe(failure)
  expect(sdk.send).toHaveBeenCalledExactlyOnceWith('Tool.compile', { force: true })
})
