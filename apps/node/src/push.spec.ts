import process from 'node:process'
import { qmsg, serverChan } from '@skland-x/notification'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sendEmail } from './email'
import { createPushMessage } from './push'

vi.mock('@skland-x/notification', () => ({
  qmsg: vi.fn(),
  serverChan: vi.fn(),
  bark: vi.fn(),
  messagePusher: vi.fn(),
}))
vi.mock('./email', () => ({ sendEmail: vi.fn() }))

describe('qmsg push dispatch', () => {
  beforeEach(() => {
    vi.mocked(qmsg).mockReset().mockResolvedValue(true)
    vi.mocked(serverChan).mockReset().mockResolvedValue(true)
    vi.mocked(sendEmail).mockReset()
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.spyOn(process, 'exit').mockImplementation(() => undefined as never)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('routes v3 failures to the selected group without duplicating the admin notification', async () => {
    const [logger, push] = createPushMessage('title', {
      withQmsg: 'sample-key',
      qmsgGroup: '123456789',
      qmsgAdminQQ: '12345',
    })
    logger('attendance failed', true)

    await push()

    expect(qmsg).toHaveBeenCalledExactlyOnceWith('sample-key', 'title', 'attendance failed', undefined, undefined, '123456789')
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('已跳过管理员通知'))
    expect(process.exit).toHaveBeenCalledWith(1)
  })

  it('passes the explicit legacy version to both regular and admin notifications', async () => {
    const [logger, push] = createPushMessage('title', {
      withQmsg: 'sample-key',
      qmsgApiVersion: 'legacy',
      qmsgQQ: '12345',
      qmsgAdminQQ: '67890',
    })
    logger('attendance failed', true)

    await push()

    expect(qmsg).toHaveBeenCalledTimes(2)
    expect(qmsg).toHaveBeenNthCalledWith(1, 'sample-key', 'title', 'attendance failed', '12345', 'legacy', undefined)
    expect(qmsg).toHaveBeenNthCalledWith(2, 'sample-key', '[管理员通知] title', 'attendance failed', '67890', 'legacy')
  })

  it('keeps ServerChan delivery working when Qmsg fails without triggering email fallback', async () => {
    vi.mocked(qmsg).mockResolvedValueOnce(false)
    const [logger, push] = createPushMessage('title', {
      withQmsg: 'sample-key',
      withServerChan: 'server-chan-key',
      withEmail: { host: 'smtp.example.com', port: 465, secure: true, user: 'user', pass: 'pass', to: 'recipient' },
    })
    logger('attendance succeeded')

    await push()

    expect(serverChan).toHaveBeenCalledExactlyOnceWith('server-chan-key', 'title', 'attendance succeeded')
    expect(console.error).toHaveBeenCalledWith('[Qmsg] 推送失败')
    expect(sendEmail).not.toHaveBeenCalled()
    expect(process.exit).not.toHaveBeenCalled()
  })
})
