# Node.js 版本

Node.js 环境运行的森空岛自动签到服务，可以使用 Github Action 每日自动执行。~~或者是 Docker 进行每日自动执行（未制作）~~

## 特点

- 💰 完全免费，无需服务器，但是需要注意因为不活跃而被 Github 自动禁用
- 🧵 使用 GitHub Actions 定时执行，出现错误需要手动重试

## 使用

[Fork 本项目](https://github.com/enpitsuLin/skland-daily-attendance/fork)

## 配置

### 获取凭据

登录 [森空岛网页版](https://www.skland.com/) 后，打开 https://web-api.skland.com/account/info/hg 记下 content 字段的值

或者登录 [鹰角网络通行证](https://user.hypergryph.com/login) 后打开 https://web-api.hypergryph.com/account/info/hg 记下 content 字段的值

### 添加至仓库 Secrets

在 Fork 的仓库中，进入 Settings -> Secrets and variables -> Actions -> New repository secret

建立名为 `SKLAND_TOKEN` 的 secret，值为上一步获取 content，最后点击 Add secret，如果需要多账号支持，请使用半角逗号`,`分割

---

## 明日方舟签到配置项

| 环境变量 / Secret | 必填 | 说明 |
|---|---|---|
| `SKLAND_TOKEN` | ✅ | 明日方舟账号的 token，多账号用半角逗号 `,` 分隔 |
| `SERVERCHAN_SENDKEY` | ❌ | Server 酱推送密钥 |
| `BARK_URL` | ❌ | Bark 推送 URL（需以 `https://` 开头） |
| `MESSAGE_PUSHER_URL` | ❌ | MessagePusher WebHook URL（需以 `https://` 开头） |
| `QMSG_SENDKEY` | ❌ | Qmsg 控制台的 API Key，只填 Key，不填完整推送 URL |
| `QMSG_API_VERSION` | ❌ | 默认 `v3`；`legacy` 使用即将废弃的旧版接口，仅供仍有效的旧版 Key 使用 |
| `QMSG_GROUP` | ❌ | `v3` 明日方舟推送群号，留空时私聊 API Key 绑定的 QQ |
| `QMSG_QQ` | ❌ | 仅 `legacy` 支持，推送目标 QQ 号，多个用半角逗号 `,` 分隔 |
| `QMSG_ADMIN_QQ` | ❌ | 仅 `legacy` 支持，签到失败时额外通知的管理员 QQ 号 |
| `MAX_RETRIES` | ❌ | 错误重试次数，默认 `3` |

> 所有推送渠道并行独立执行，单个渠道失败不影响其他渠道。

---

## 终末地签到配置项

终末地签到使用独立的入口和配置，与明日方舟签到互不影响。

| 环境变量 / Secret | 必填 | 说明 |
|---|---|---|
| `SKLAND_ENDFIELD_TOKEN` | ✅ | 终末地账号的 token（获取方式同上），多账号用半角逗号 `,` 分隔 |
| `ENDFIELD_SERVERCHAN_SENDKEY` | ❌ | 终末地专用 Server 酱推送密钥，未设置则回退到 `SERVERCHAN_SENDKEY` |
| `ENDFIELD_BARK_URL` | ❌ | 终末地专用 Bark 推送 URL，未设置则回退到 `BARK_URL` |
| `ENDFIELD_MESSAGE_PUSHER_URL` | ❌ | 终末地专用 MessagePusher URL，未设置则回退到 `MESSAGE_PUSHER_URL` |
| `ENDFIELD_QMSG_SENDKEY` | ❌ | 终末地专用 Qmsg 酱推送密钥，未设置则回退到 `QMSG_SENDKEY` |
| `QMSG_API_VERSION` | ❌ | 默认 `v3`；设为 `legacy` 可使用旧版接口，与明日方舟共用此配置 |
| `QMSG_ENDFIELD_GROUP` | ❌ | `v3` 终末地推送群号，留空时使用私聊，不继承 `QMSG_GROUP` |
| `QMSG_ENDFIELD_QQ` | ❌ | 仅 `legacy` 支持，终末地推送目标 QQ 号，多个用半角逗号 `,` 分隔 |
| `QMSG_ADMIN_QQ` | ❌ | 仅 `legacy` 支持，签到失败时额外通知的管理员 QQ 号 |
| `MAX_RETRIES` | ❌ | 错误重试次数，默认 `3` |

---

## Qmsg 配置与故障排查

默认使用 [Qmsg 3.0 接口](https://qmsg.zendee.cn/docs/) `/v3/send/{key}`：

1. 登录 [Qmsg 控制台](https://qmsg.zendee.cn/user)，复制当前 API Key，填入仓库 Actions Secret `QMSG_SENDKEY`。终末地可使用独立的 `ENDFIELD_QMSG_SENDKEY`。
2. 按官网指引添加机器人为 QQ 好友，并向机器人发送 API Key 完成绑定。默认私聊该 Key 绑定的 QQ。
3. 如需群推送，在控制台添加目标群并完成群绑定。将一个纯数字群号填入对应游戏的 Actions Secret，明日方舟用 `QMSG_GROUP`，终末地用 `QMSG_ENDFIELD_GROUP`。两个游戏发到同一群时，两项填相同的群号。每次仅向指定群提交，失败时不会改发私聊。

群推送需要 `QMSG_API_VERSION` 留空或设为 `v3`。新版会忽略旧版的 `QMSG_QQ`、`QMSG_ENDFIELD_QQ` 和 `QMSG_ADMIN_QQ`。如仍需按个人 QQ 号推送，可使用有效的旧版 Key，将版本设为 `legacy` 并留空群号。

出现 `code: 500`、`key不存在` 表示 Qmsg 未识别当前接口收到的 Key，并非 GitHub Actions 的 HTTP 500 错误。请核对 Key 是否有效、是否误填了完整 URL、是否已迁移到新版，以及终末地专用 Key 是否覆盖了通用 Key。修改 Secrets 后重新运行工作流；重试无法修复失效的 Key。

新版推送是异步提交，日志中的“消息已提交”代表 Qmsg 已接受请求，最终投递结果请在 Qmsg 控制台确认。

---

## 邮件回退配置（通用）

当所有推送渠道均失败时，系统会尝试通过邮件发送通知。需同时配置以下所有必填项才会启用：

| 环境变量 / Secret | 必填 | 说明 |
|---|---|---|
| `SMTP_HOST` | ✅ | SMTP 服务器地址，如 `smtp.qq.com` |
| `SMTP_PORT` | ❌ | SMTP 端口，默认 `465` |
| `SMTP_SECURE` | ❌ | 是否使用 TLS，默认 `true`，设为 `false` 关闭 |
| `SMTP_USER` | ✅ | 发件邮箱地址 |
| `SMTP_PASS` | ✅ | 邮箱密码或授权码 |
| `EMAIL_TO` | ✅ | 收件人邮箱地址 |

---

## GitHub Actions

可选用 [Cloudflare Workers 定时触发](../cloudflare/SCHEDULER.md)。GitHub 原有定时任务继续兜底。两种自动触发都会按北京时间检查当天的成功记录，已有成功记录就跳过签到和推送。手动点击 `Run workflow` 默认仍会执行，勾选「当天已有成功记录时跳过签到和推送」即可启用同样的检查。

### 明日方舟签到

> Actions 默认为关闭状态，Fork 之后需要手动执行一次，若成功运行其才会激活。

返回项目主页面，点击上方的`Actions`，再点击左侧的`attendance`，再点击`Run workflow`

### 终末地签到

在仓库 Settings -> Secrets 中添加上述 secret 后，进入 Actions 页面，找到 `endfield-attendance` 工作流，点击 `Run workflow` 手动执行一次即可激活。

> 本仓库使用了 `Actions` 自动活跃工作流，需要手动执行一次，之后就不用管 `Actions` 了

---

## 本地运行

1. 在项目根目录安装依赖：

```bash
pnpm install
```

2. 在 `apps/node` 目录下创建 `.env` 文件，按需填入配置项：

```env
# 明日方舟
SKLAND_TOKEN=你的token

# 终末地
SKLAND_ENDFIELD_TOKEN=你的token

# 推送渠道（按需配置）
SERVERCHAN_SENDKEY=你的sendkey
BARK_URL=https://your-bark-url
MESSAGE_PUSHER_URL=https://your-webhook-url
QMSG_SENDKEY=你的Qmsg控制台APIKey
# v3 群号留空时私聊 API Key 绑定的 QQ
QMSG_API_VERSION=v3
QMSG_GROUP=
# 仅 legacy 使用：QMSG_QQ=目标QQ号

# 终末地专用推送（仅 Key 回退到通用配置）
ENDFIELD_QMSG_SENDKEY=终末地专用sendkey
QMSG_ENDFIELD_GROUP=
# 仅 legacy 使用：QMSG_ENDFIELD_QQ=目标QQ号

# 邮件回退（可选）
SMTP_HOST=smtp.qq.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=your@email.com
SMTP_PASS=your-password
EMAIL_TO=receiver@email.com
```

3. 运行签到：

```bash
# 明日方舟签到
pnpm -C apps/node start

# 终末地签到
pnpm -C apps/node start:endfield
```

## Docker 运行

🕊 咕咕咕
