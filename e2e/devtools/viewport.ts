import type { SdkRequest } from './lifecycle.ts'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'

export async function settleViewport(runtime: { pageScrollTo: (top: number) => Promise<void> }, request: SdkRequest) {
  await request(() => runtime.pageScrollTo(0))
  // The scroll command resolves before the simulator's overlay scrollbars fade.
  // Give both neutral captures the same fixed quiet period; never retry a diff.
  await delay(1000)
}

export async function compareAppViewport(baseline: string, current: string, top: number, screenWidth: number, evidence: string) {
  const captures = await Promise.all([baseline, current].map(async file => PNG.sync.read(await fs.readFile(file))))
  const [first, second] = captures
  assert(first && second && first.width === second.width && first.height === second.height, 'CLI screenshots must have matching dimensions')
  // Crop by measured viewport origin, never by observed diff locations.
  // The IDE's clock belongs to its device chrome, outside the app viewport.
  const cropTop = Math.ceil(top * first.width / screenWidth)
  assert(Number.isFinite(cropTop) && cropTop > 0 && cropTop < first.height, 'Missing measured app viewport origin')
  const width = first.width
  const height = first.height - cropTop
  const crops = captures.map(() => new PNG({ width, height }))
  for (const [index, image] of captures.entries()) {
    PNG.bitblt(image, crops[index]!, 0, cropTop, width, height, 0, 0)
  }
  const [before, after] = crops as [PNG, PNG]
  let rawDiffPixels = 0
  for (let i = 0; i < before.data.length; i += 4) {
    if ([0, 1, 2, 3].some(channel => before.data[i + channel] !== after.data[i + channel])) {
      rawDiffPixels++
    }
  }
  // Use the CLI's perceptual comparator with a stricter threshold and count
  // antialiasing too. Native simulator resampling can vary by a few gray levels
  // at borders. Keep every app pixel and allow zero perceptible differences.
  const threshold = 0.05
  const diff = new PNG({ width, height })
  const diffPixels = pixelmatch(before.data, after.data, diff.data, width, height, { threshold, includeAA: true })
  await fs.writeFile(path.join(evidence, 'cli-viewport-baseline.png'), PNG.sync.write(before))
  await fs.writeFile(path.join(evidence, 'cli-viewport-current.png'), PNG.sync.write(after))
  await fs.writeFile(path.join(evidence, 'cli-viewport-diff.png'), PNG.sync.write(diff))
  await fs.writeFile(path.join(evidence, 'cli-viewport-compare.json'), JSON.stringify({ diffPixels, rawDiffPixels, threshold, includeAA: true, maxDiffPixels: 0, cropTop, width, height, viewportTop: top, screenWidth }, null, 2))
  assert.equal(diffPixels, 0, 'Repeated CLI captures must have no perceptible app viewport differences')
}
