import type { SdkRequest } from './lifecycle.ts'
import type { createAppLogs } from './logs.ts'

type AppLogs = ReturnType<typeof createAppLogs>
type Runtime = Parameters<AppLogs['start']>[0]

/** A connected Tool endpoint can still be showing the project welcome screen. */
export async function initializeApp(runtime: Runtime, request: SdkRequest, logs: AppLogs) {
  // Subscribe before compilation so startup exceptions remain observable.
  logs.attach(runtime)
  const compilation: unknown = await request(() => runtime.send('Tool.compile', { force: true }))
  await logs.start(runtime, request)
  return compilation
}
