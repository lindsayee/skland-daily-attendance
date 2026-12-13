# Cloudflare Workers 版本

已在 GitHub Actions 中配置签到和推送的用户，可使用[定时触发 Actions 的 Worker](./SCHEDULER.md)。下文介绍直接在 Worker 中签到的独立部署方式。

使用 Cloudflare Workers 部署的森空岛自动签到服务，可以通过下面的按钮一键部署。

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/enpitsuLin/skland-daily-attendance)

## 特点

- ⚡ 基于 Cloudflare Workers 边缘计算，免费额度足够个人使用。
- 🤖 根据你喜欢的频率执行（默认每两小时执行一次），会自动重试所有账号签到失败的角色。
- 🔒 无需维护服务器，也不会被 Github 自动禁用不活跃的仓库。

## 使用

使用一键部署或者 Fork 本项目后进入 Cloudflare 的 「Workers 和 Pages」页面点击创建，然后选择「导入存储库」导入 Fork 的仓库进行配置使用。

## 配置

> [!NOTE]
> Work in Progress
