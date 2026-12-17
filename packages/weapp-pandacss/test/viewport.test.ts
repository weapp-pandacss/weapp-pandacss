import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { PNG } from 'pngjs'
import { afterEach, expect, it } from 'vitest'
import { compareAppViewport } from '../../../e2e/devtools/viewport'

const directories: string[] = []
afterEach(async () => {
  await Promise.all(directories.splice(0).map(directory => fs.rm(directory, { recursive: true, force: true })))
})

async function fixture() {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'panda-viewport-'))
  directories.push(directory)
  const image = new PNG({ width: 10, height: 12 })
  image.data.fill(255)
  const baseline = path.join(directory, 'before.png')
  const current = path.join(directory, 'after.png')
  await fs.writeFile(baseline, PNG.sync.write(image))
  return {
    image,
    async compare(top = 2, screenWidth = 10) {
      await fs.writeFile(current, PNG.sync.write(image))
      return compareAppViewport(baseline, current, top, screenWidth, directory)
    },
    metrics: async () => JSON.parse(await fs.readFile(path.join(directory, 'cli-viewport-compare.json'), 'utf8')),
  }
}

it('compares every app pixel with zero allowed perceptible differences', async () => {
  const capture = await fixture()
  await capture.compare()
  expect(await capture.metrics()).toMatchObject({ diffPixels: 0, rawDiffPixels: 0, width: 10, height: 10, cropTop: 2, threshold: 0.05, includeAA: true, maxDiffPixels: 0 })
})

it('records harmless compositor gray-level changes without masking pixels', async () => {
  const capture = await fixture()
  capture.image.data.fill(254, 80, 83)
  await capture.compare()
  expect(await capture.metrics()).toMatchObject({ diffPixels: 0, rawDiffPixels: 1 })
})

it('rejects even one visibly changed app pixel at the viewport edge', async () => {
  const capture = await fixture()
  capture.image.data.fill(0, 80, 83)
  await expect(capture.compare()).rejects.toThrow('no perceptible app viewport differences')
  expect(await capture.metrics()).toMatchObject({ diffPixels: 1, rawDiffPixels: 1 })
})

it('excludes device chrome using the measured origin', async () => {
  const capture = await fixture()
  capture.image.data.fill(0, 0, 3)
  await capture.compare()
  expect(await capture.metrics()).toMatchObject({ diffPixels: 0, rawDiffPixels: 0 })
})

it('rejects missing or out-of-range viewport geometry', async () => {
  const capture = await fixture()
  for (const [top, width] of [[0, 10], [12, 10], [2, 0], [Number.NaN, 10]]) {
    await expect(capture.compare(top, width)).rejects.toThrow('Missing measured app viewport origin')
  }
})

it('rejects screenshots with different dimensions', async () => {
  const capture = await fixture()
  capture.image.width = 5
  await expect(capture.compare()).rejects.toThrow('matching dimensions')
})
