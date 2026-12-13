interface SchedulerEnv {
  GITHUB_REPOSITORY: string
  GITHUB_REF: string
  GITHUB_DISPATCH_TOKEN: string
}

// Cloudflare Cron Triggers 使用 UTC，对应北京时间 00:30 和 01:00。
const workflows = new Map([
  ['30 16 * * *', 'schedule.yml'],
  ['0 17 * * *', 'endfield-schedule.yml'],
])

export default {
  async scheduled(event, env) {
    const workflow = workflows.get(event.cron)
    if (!workflow)
      throw new Error(`未配置的定时任务 ${event.cron}`)
    const token = env.GITHUB_DISPATCH_TOKEN?.trim()
    if (!token)
      throw new Error('请设置 Worker Secret GITHUB_DISPATCH_TOKEN')
    if (!/^[\w.-]+\/[\w.-]+$/.test(env.GITHUB_REPOSITORY) || !env.GITHUB_REF?.trim())
      throw new Error('请检查 GITHUB_REPOSITORY 和 GITHUB_REF')

    const url = `https://api.github.com/repos/${env.GITHUB_REPOSITORY}/actions/workflows/${workflow}/dispatches`
    const response = await fetch(url, {
      method: 'POST',
      // workerd 只支持 manual 和 follow。由下方的 response.ok 拒绝重定向。
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
      headers: {
        'Authorization': `Bearer ${token}`,
        'User-Agent': 'skland-actions-scheduler',
        'Accept': 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      body: JSON.stringify({ ref: env.GITHUB_REF, inputs: { skip_if_done: true } }),
    })
    if (!response.ok)
      throw new Error(`GitHub 拒绝触发 ${workflow} (HTTP ${response.status})，请检查访问令牌权限、仓库和分支`)

    console.log(`GitHub 已接受 ${workflow} 的触发请求，执行结果见 Actions。`)
  },
} satisfies ExportedHandler<SchedulerEnv>
