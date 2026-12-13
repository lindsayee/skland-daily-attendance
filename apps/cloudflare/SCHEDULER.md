# 用 Cloudflare Workers 定时触发 GitHub Actions

`skland-actions-scheduler` 每天调用 GitHub 的 `workflow_dispatch` 接口。签到、QQ 群推送和其他通知仍在 GitHub Actions 运行，原有 Secrets 继续有效。这个 Worker 只需要 GitHub 令牌，无需 KV 和公开访问地址。

| 北京时间 | Cloudflare Cron（UTC） | GitHub 工作流 |
| --- | --- | --- |
| 00:30 | `30 16 * * *` | 明日方舟 `schedule.yml` |
| 01:00 | `0 17 * * *` | 终末地 `endfield-schedule.yml` |

## 部署

1. 确认两个工作流已在目标仓库启用。检查 [wrangler.scheduler.json](./wrangler.scheduler.json) 中的 `GITHUB_REPOSITORY` 和 `GITHUB_REF`，默认指向 `lindsayee/skland-daily-attendance` 的 `main`。Fork 后请改成自己的仓库。
2. 在 [GitHub 创建细粒度令牌](https://github.com/settings/personal-access-tokens/new?name=skland-actions-scheduler&actions=write)。选中目标仓库，授予 **Actions → Read and write**。在令牌到期前更新 Worker Secret。
3. 在仓库根目录运行以下命令。浏览器登录 Cloudflare 后，在最后一步的本地提示中粘贴令牌。

```sh
pnpm install --frozen-lockfile
pnpm -C apps/cloudflare exec wrangler login
pnpm -C apps/cloudflare run deploy:scheduler
pnpm -C apps/cloudflare run secret:scheduler
```

更新令牌只需再运行最后一条命令。请使用带 `:scheduler` 的部署命令，默认的 `deploy` 命令部署的是另一个直接签到的 Worker。

## 验证与兜底

Cloudflare 的 Cron 配置可能需要约 15 分钟才能生效。查看 Worker 的定时触发日志后，在 GitHub Actions 中检查对应的运行记录。Worker 日志只确认 GitHub 接受请求，具体签到和推送结果在 Actions 日志中。HTTP 401、403 或 404 时检查令牌有效期、Actions 权限和目标仓库。

原 GitHub 定时任务保留。两种自动触发按游戏和分支串行执行，检查北京时间当天创建且已成功的同一工作流记录。已有成功记录就跳过签到和推送，之前运行失败则允许补签。查询 GitHub 记录失败时优先执行签到，可能有重复通知。

手动使用 `Run workflow` 可强制执行。勾选「当天已有成功记录时跳过签到和推送」可模拟 Worker 的去重行为。修改时间时请同步修改 [Worker 的定时配置](./wrangler.scheduler.json) 和 [工作流映射](./src/scheduler.ts)。
