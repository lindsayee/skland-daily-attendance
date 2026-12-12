import type { IFetchError } from 'ofetch'
import { ofetch } from 'ofetch'

// Qmsg酱: https://qmsg.zendee.cn/
// 接口文档: https://qmsg.zendee.cn/docs/
// 发送接口: POST https://qmsg.zendee.cn/v3/send/{key}
// 参数: msg=内容
interface QmsgResponse {
  success?: boolean
  code?: number | string
  errcode?: number | string
  errno?: number | string
  error_code?: number | string
  msg?: string
  message?: string
  errmsg?: string
  error?: string
  reason?: string
}

const REDACTED = '[REDACTED]'
const ERROR_CODE_KEYS = new Set(['code', 'errcode', 'errno', 'errorcode'])
const ERROR_MESSAGE_KEYS = new Set(['msg', 'message', 'errmsg', 'error', 'reason', 'errormessage', 'errordescription'])
const SENSITIVE_KEY_PATTERN = /sendkey|token|secret|authorization|password|passwd|pass|cookie|session|access[_-]?token|refresh[_-]?token|key/i

export async function qmsg(sendkey: string, title: string, content: string, qq?: string | string[], apiVersion = 'v3', group?: string): Promise<boolean> {
  if (typeof sendkey !== 'string' || sendkey.trim() === '') {
    console.error('Wrong type for Qmsg sendkey.')
    return false
  }
  const key = sendkey.trim()
  const version = apiVersion.trim() || 'v3'
  if (version !== 'v3' && version !== 'legacy') {
    console.error('[Qmsg] QMSG_API_VERSION 仅支持 v3（默认）或 legacy。')
    return false
  }
  const payload: Record<string, string> = {
    msg: `${title}\n\n${content}`,
  }
  const groupId = group?.trim()
  if (groupId) {
    if (version !== 'v3') {
      console.error('[Qmsg] 群推送需要 v3，请将 QMSG_API_VERSION 设为 v3 或留空。')
      return false
    }
    if (!/^[1-9]\d*$/.test(groupId)) {
      console.error('[Qmsg] 请在对应游戏的群号配置中填写一个纯数字 QQ 群号。')
      return false
    }
    payload.group = groupId
  }
  const recipients = Array.isArray(qq) ? qq.map(q => q.trim()).filter(Boolean).join(',') : qq?.trim()
  if (recipients) {
    if (version === 'legacy')
      payload.qq = recipients
    else
      console.warn('[Qmsg] v3 不支持指定 QQ，已忽略 QMSG_QQ / QMSG_ENDFIELD_QQ。')
  }
  const secrets = groupId ? [sendkey, groupId] : [sendkey]
  try {
    const form = new URLSearchParams(payload)
    const data = await ofetch<QmsgResponse>(
      `https://qmsg.zendee.cn/${version === 'v3' ? 'v3/send' : 'send'}/${encodeURIComponent(key)}`,
      {
        method: 'POST',
        timeout: 15000,
        retry: 0,
        body: form,
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      },
    )
    if (data.success === true) {
      console.log(version === 'v3' ? `[Qmsg] ${groupId ? '群聊' : '私聊'}消息已提交，最终投递结果可在 Qmsg 控制台查看。` : '[Qmsg] Send message successfully.')
      return true
    }
    else {
      logQmsgFailure(data, secrets)
      return false
    }
  }
  catch (error) {
    logQmsgError(error, secrets)
    return false
  }
}

function logQmsgFailure(data: QmsgResponse, secrets: string[]) {
  const lines = [
    '[Qmsg] Send message failed.',
    ...formatQmsgErrorDetails(data, secrets),
  ]

  console.error(lines.join('\n'))
}

function logQmsgError(error: unknown, secrets: string[]) {
  const fetchError = error as IFetchError<unknown>
  const statusCode = fetchError.statusCode ?? fetchError.status ?? fetchError.response?.status
  const statusMessage = fetchError.statusMessage ?? fetchError.statusText ?? fetchError.response?.statusText
  const responseBody = fetchError.data ?? fetchError.response?._data
  const lines = ['[Qmsg] Request failed.']

  if (statusCode !== undefined || statusMessage) {
    const safeStatusMessage = statusMessage ? redactSensitiveText(statusMessage, secrets) : ''
    lines.push(`[Qmsg][HTTP Status] ${statusCode ?? 'unknown'}${safeStatusMessage ? ` ${safeStatusMessage}` : ''}`)
  }

  if (responseBody !== undefined) {
    lines.push(...formatQmsgErrorDetails(responseBody, secrets))
  }
  else {
    const fallbackMessage = error instanceof Error ? error.message : String(error)
    lines.push(`[Qmsg][Error Message] ${stringifyForLog(sanitizeForLog(fallbackMessage, secrets))}`)
  }

  console.error(lines.join('\n'))
}

function formatQmsgErrorDetails(responseBody: unknown, secrets: string[]) {
  const lines: string[] = []
  const errorCode = findFieldValue(responseBody, ERROR_CODE_KEYS)
  const errorMessage = findFieldValue(responseBody, ERROR_MESSAGE_KEYS)

  if (errorCode !== undefined)
    lines.push(`[Qmsg][Error Code] ${stringifyForLog(sanitizeForLog(errorCode, secrets))}`)

  if (errorMessage !== undefined)
    lines.push(`[Qmsg][Error Message] ${stringifyForLog(sanitizeForLog(errorMessage, secrets))}`)

  if (typeof errorMessage === 'string' && /key不存在|key\s*(?:不存在|无效|错误)|(?:invalid|unknown)\s*(?:api\s*)?key/i.test(errorMessage))
    lines.push('[Qmsg][Hint] 请在 https://qmsg.zendee.cn/user 核对 API Key，并更新仓库 Actions Secret QMSG_SENDKEY（终末地专用为 ENDFIELD_QMSG_SENDKEY）；请勿填写完整推送 URL。v3 需添加机器人好友并发送 API Key 完成绑定；旧版 Key 请按官网文档迁移。')

  lines.push(`[Qmsg][Response Body] ${stringifyForLog(sanitizeForLog(responseBody, secrets))}`)

  return lines
}

function findFieldValue(value: unknown, keys: Set<string>, seen = new WeakSet<object>(), depth = 0): unknown {
  if (depth > 4 || value === null || typeof value !== 'object')
    return undefined

  if (seen.has(value))
    return undefined
  seen.add(value)

  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findFieldValue(item, keys, seen, depth + 1)
      if (found !== undefined)
        return found
    }
    return undefined
  }

  for (const [key, fieldValue] of Object.entries(value)) {
    if (keys.has(normalizeKey(key)) && isScalarValue(fieldValue))
      return fieldValue
  }

  for (const fieldValue of Object.values(value)) {
    const found = findFieldValue(fieldValue, keys, seen, depth + 1)
    if (found !== undefined)
      return found
  }

  return undefined
}

function sanitizeForLog(value: unknown, secrets: string[], seen = new WeakSet<object>()): unknown {
  if (typeof value === 'string')
    return redactSensitiveText(value, secrets)
  if (typeof value === 'number' && secrets.includes(String(value)))
    return REDACTED

  if (value === null || typeof value !== 'object')
    return value

  if (seen.has(value))
    return '[Circular]'
  seen.add(value)

  if (Array.isArray(value))
    return value.map(item => sanitizeForLog(item, secrets, seen))

  const sanitized: Record<string, unknown> = {}
  for (const [key, fieldValue] of Object.entries(value)) {
    sanitized[key] = SENSITIVE_KEY_PATTERN.test(key)
      ? REDACTED
      : sanitizeForLog(fieldValue, secrets, seen)
  }

  return sanitized
}

function redactSensitiveText(text: string, secrets: string[]) {
  let result = text

  for (const secret of secrets.flatMap(secret => [secret, secret.trim(), encodeURIComponent(secret.trim())]).filter(Boolean))
    result = result.split(secret).join(REDACTED)

  return result
    .replace(/(https?:\/\/qmsg\.zendee\.cn\/(?:v3\/)?(?:j?send|msg\/status)\/)[^/?#\s"']+/gi, `$1${REDACTED}`)
    .replace(/\b(sendkey|token|secret|authorization|password|passwd|pass|cookie|access[_-]?token|refresh[_-]?token|key)=([^&\s"']+)/gi, `$1=${REDACTED}`)
    .replace(/(["'])(sendkey|token|secret|authorization|password|passwd|pass|cookie|access[_-]?token|refresh[_-]?token|key)\1\s*:\s*(["']).*?\3/gi, `$1$2$1:$3${REDACTED}$3`)
}

function stringifyForLog(value: unknown) {
  if (typeof value === 'string')
    return value

  if (value === undefined)
    return 'undefined'

  try {
    return JSON.stringify(value) ?? String(value)
  }
  catch {
    return String(value)
  }
}

function normalizeKey(key: string) {
  return key.replace(/[-_]/g, '').toLowerCase()
}

function isScalarValue(value: unknown) {
  return ['string', 'number', 'boolean'].includes(typeof value)
}
