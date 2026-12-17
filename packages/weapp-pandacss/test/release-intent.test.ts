import fs from 'node:fs/promises'
import { expect, it } from 'vitest'
import { parse } from 'yaml'

it('release automation restricts writes and executes scripts from the trusted base', async () => {
  const source = await fs.readFile(new URL('../../../.github/workflows/release-intent-auto.yml', import.meta.url), 'utf8')
  const workflow = parse(source)
  expect(workflow.on).not.toHaveProperty('pull_request_target')
  expect(workflow.on.pull_request.types).toEqual(['opened', 'synchronize', 'reopened', 'ready_for_review', 'labeled', 'unlabeled'])
  expect(workflow.on).toHaveProperty('workflow_dispatch')
  const job = workflow.jobs.generate
  // eslint-disable-next-line no-template-curly-in-string -- Match the literal GitHub Actions expression.
  expect(job.if).toBe('${{ github.event_name == \'workflow_dispatch\' || github.event.pull_request.head.repo.full_name == github.repository }}')
  const checkout = job.steps.find((step: { uses?: string }) => step.uses?.startsWith('actions/checkout@'))
  // eslint-disable-next-line no-template-curly-in-string -- Match the literal GitHub Actions expression.
  expect(checkout.with.ref).toBe('${{ github.event.pull_request.base.sha || github.sha }}')
  expect(checkout.with['persist-credentials']).toBe(false)
  expect(job.steps.filter((step: { run?: string }) => step.run?.includes('.github/auto-changeset'))).toEqual([
    expect.objectContaining({ run: 'node .github/auto-changeset/index.mjs' }),
  ])
})
