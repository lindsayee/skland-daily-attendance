import { ofetch } from 'ofetch'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { qmsg } from './qmsg'

vi.mock('ofetch', () => ({
  ofetch: vi.fn(),
}))

const mockedOfetch = vi.mocked(ofetch)

describe('qmsg', () => {
  let consoleError: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    mockedOfetch.mockReset()
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('uses v3 by default and trims the API key', async () => {
    mockedOfetch.mockResolvedValueOnce({ success: true, code: 0, data: 42 })

    expect(await qmsg(' sample-key\n', '签到结果', '签到成功')).toBe(true)

    expect(mockedOfetch).toHaveBeenCalledExactlyOnceWith('https://qmsg.zendee.cn/v3/send/sample-key', {
      method: 'POST',
      timeout: 15000,
      retry: 0,
      body: new URLSearchParams({ msg: '签到结果\n\n签到成功' }),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    })
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining('消息已提交'))
  })

  it('submits one v3 group message even when legacy QQ recipients are configured', async () => {
    mockedOfetch.mockResolvedValueOnce({ success: true })

    expect(await qmsg('sample-key', 'title', 'content', ['12345'], '', ' 123456789\n')).toBe(true)
    expect(mockedOfetch).toHaveBeenCalledTimes(1)
    const [url, options] = mockedOfetch.mock.calls[0]
    expect(url).toBe('https://qmsg.zendee.cn/v3/send/sample-key')
    expect(String(options?.body)).toBe('msg=title%0A%0Acontent&group=123456789')
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining('群聊消息已提交'))
  })

  it.each([
    ['v3', '12345,67890'],
    ['v3', 'group=12345'],
    ['legacy', '12345'],
  ])('does not fall back to private delivery for incompatible settings (%s, %s)', async (version, group) => {
    expect(await qmsg('sample-key', 'title', 'content', undefined, version, group)).toBe(false)
    expect(mockedOfetch).not.toHaveBeenCalled()
  })

  it('redacts the group number on delivery errors without retrying privately', async () => {
    mockedOfetch.mockResolvedValueOnce({ success: false, message: '群 123456789 未绑定', info: { group: 123456789 } })
    expect(await qmsg('sample-key', 'title', 'content', undefined, 'v3', '123456789')).toBe(false)
    expect(mockedOfetch).toHaveBeenCalledTimes(1)
    expect(consoleError.mock.calls.flat().join('\n')).not.toContain('123456789')
  })

  it('keeps private delivery for a blank group and ignores legacy QQ targets in v3', async () => {
    mockedOfetch.mockResolvedValueOnce({ success: true })

    expect(await qmsg('sample-key', 'title', 'content', ['12345', '67890'], '', '  ')).toBe(true)

    expect(mockedOfetch.mock.calls[0][0]).toBe('https://qmsg.zendee.cn/v3/send/sample-key')
    expect(String(mockedOfetch.mock.calls[0][1]?.body)).toBe('msg=title%0A%0Acontent')
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('v3 不支持指定 QQ'))
  })

  it.each([
    [' 12345,67890 ', '12345,67890'],
    [[' 12345 ', '', '67890'], '12345,67890'],
  ])('preserves explicit legacy QQ targeting for %j', async (qq, expectedQQ) => {
    mockedOfetch.mockResolvedValueOnce({ success: true })

    expect(await qmsg('sample-key', 'title', 'content', qq, ' legacy ')).toBe(true)

    expect(mockedOfetch.mock.calls[0][0]).toBe('https://qmsg.zendee.cn/send/sample-key')
    expect(mockedOfetch.mock.calls[0][1]?.body).toEqual(new URLSearchParams({ msg: 'title\n\ncontent', qq: expectedQQ }))
    expect(console.warn).not.toHaveBeenCalled()
  })

  it.each(['', ' \n '])('rejects an empty API key %j before making a request', async (key) => {
    expect(await qmsg(key, 'title', 'content')).toBe(false)
    expect(mockedOfetch).not.toHaveBeenCalled()
  })

  it('rejects an invalid API version before making a request', async () => {
    expect(await qmsg('sample-key', 'title', 'content', undefined, 'v2')).toBe(false)
    expect(mockedOfetch).not.toHaveBeenCalled()
    expect(consoleError).toHaveBeenCalledWith(expect.stringContaining('QMSG_API_VERSION'))
  })

  it('explains the reported key-not-found failure without retrying or switching APIs', async () => {
    mockedOfetch.mockResolvedValueOnce({
      success: false,
      code: 500,
      message: 'key不存在',
      reason: 'key不存在',
      data: null,
      info: {},
      tip: '该接口即将废弃,请及时进入官网(https://qmsg.zendee.cn)查看最新文档',
    })

    expect(await qmsg('sample-key', 'title', 'content')).toBe(false)
    const output = consoleError.mock.calls.flat().join('\n')

    expect(mockedOfetch).toHaveBeenCalledTimes(1)
    expect(output).toContain('[Qmsg][Error Code] 500')
    expect(output).toContain('[Qmsg][Error Message] key不存在')
    expect(output).toContain('[Qmsg][Hint]')
    expect(output).toContain('QMSG_SENDKEY')
    expect(output).toContain('绑定')
    expect(output).not.toContain('sample-key')
  })

  it('redacts encoded keys and v3 URLs from network errors', async () => {
    const key = 'sample/key?value'
    const encodedKey = encodeURIComponent(key)
    mockedOfetch.mockRejectedValueOnce(new Error(`POST https://qmsg.zendee.cn/v3/send/${encodedKey}: ${key}`))

    expect(await qmsg(` ${key}\n`, 'title', 'content')).toBe(false)
    const output = consoleError.mock.calls.flat().join('\n')

    expect(mockedOfetch.mock.calls[0][0]).toBe(`https://qmsg.zendee.cn/v3/send/${encodedKey}`)
    expect(output).toContain('[REDACTED]')
    expect(output).not.toContain(key)
    expect(output).not.toContain(encodedKey)
  })

  it('logs non-2xx response details without leaking secrets', async () => {
    const fakeSendkey = 'sample-sendkey-value'
    const fakeToken = 'sample-token-value'

    mockedOfetch.mockRejectedValueOnce({
      statusCode: 400,
      statusMessage: 'Bad Request',
      data: {
        code: 10001,
        message: `invalid sendkey ${fakeSendkey}`,
        token: fakeToken,
        nested: {
          sendkey: fakeSendkey,
        },
      },
    })

    const result = await qmsg(fakeSendkey, 'title', 'content')
    const output = consoleError.mock.calls.map(call => call.join(' ')).join('\n')

    expect(result).toBe(false)
    expect(output).toContain('[Qmsg][HTTP Status] 400 Bad Request')
    expect(output).toContain('[Qmsg][Error Code] 10001')
    expect(output).toContain('[Qmsg][Error Message] invalid sendkey [REDACTED]')
    expect(output).toContain('"token":"[REDACTED]"')
    expect(output).toContain('"sendkey":"[REDACTED]"')
    expect(output).not.toContain(fakeSendkey)
    expect(output).not.toContain(fakeToken)
  })
})
