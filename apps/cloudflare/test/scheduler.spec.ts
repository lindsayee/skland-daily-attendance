import { fetchMock } from 'cloudflare:test'
import { afterEach, expect, it, vi } from 'vitest'
import worker from '../src/scheduler'
import config from '../wrangler.scheduler.json'

const env = { ...config.vars, GITHUB_DISPATCH_TOKEN: 'test-token' }
const request = vi.fn<typeof fetch>()

afterEach(() => {
  fetchMock.deactivate()
  vi.unstubAllGlobals()
  request.mockReset()
})

it('constructs the dispatch in workerd and rejects redirects without forwarding the token', async () => {
  fetchMock.activate()
  fetchMock.disableNetConnect()
  fetchMock.get('https://api.github.com')
    .intercept({
      method: 'POST',
      path: `/repos/${env.GITHUB_REPOSITORY}/actions/workflows/schedule.yml/dispatches`,
    })
    .reply(302, '', { headers: { Location: 'https://example.com/redirected' } })

  const event = { cron: '30 16 * * *' } as ScheduledController
  await expect(worker.scheduled(event, env)).rejects.toThrow('HTTP 302')
  fetchMock.assertNoPendingInterceptors()
})

it('dispatches each scheduled workflow once with daily checks enabled', async () => {
  vi.stubGlobal('fetch', request.mockResolvedValue(new Response(null, { status: 204 })))
  const expected = new Map([['30 16 * * *', 'schedule.yml'], ['0 17 * * *', 'endfield-schedule.yml']])
  expect(config.triggers.crons.toSorted()).toEqual([...expected.keys()].toSorted())
  for (const cron of config.triggers.crons) {
    await worker.scheduled({ cron } as ScheduledController, env)
    expect(request).toHaveBeenLastCalledWith(
      `https://api.github.com/repos/${env.GITHUB_REPOSITORY}/actions/workflows/${expected.get(cron)}/dispatches`,
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer test-token' }),
        body: JSON.stringify({ ref: env.GITHUB_REF, inputs: { skip_if_done: true } }),
      }),
    )
  }
  expect(request).toHaveBeenCalledTimes(2)
})

it('rejects missing secrets and unknown triggers without making a request', async () => {
  vi.stubGlobal('fetch', request)
  const event = { cron: config.triggers.crons[0] } as ScheduledController
  await expect(worker.scheduled(event, { ...env, GITHUB_DISPATCH_TOKEN: '' })).rejects.toThrow('GITHUB_DISPATCH_TOKEN')
  await expect(worker.scheduled({ cron: '* * * * *' } as ScheduledController, env)).rejects.toThrow('未配置')
  expect(request).not.toHaveBeenCalled()
})

it('reports a failed dispatch without exposing the response body', async () => {
  vi.stubGlobal('fetch', request.mockResolvedValue(new Response('private-error', { status: 403 })))
  const failed = worker.scheduled({ cron: config.triggers.crons[0] } as ScheduledController, env)
  await expect(failed).rejects.toThrow('HTTP 403')
  await expect(failed).rejects.not.toThrow(/private-error|test-token/)
})
