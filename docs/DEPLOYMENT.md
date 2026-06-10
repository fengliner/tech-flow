# Deployment

## 最小部署形态

这版可以先用一个 Node 进程部署：

```bash
npm run generate
npm run dev
```

生产环境建议用：

```bash
HOST=0.0.0.0 PORT=8787 npm run dev
```

然后用 Nginx、Caddy 或平台网关把 HTTPS 域名反代到 `8787`。

## 每天自动生成

用 cron 最简单：

```cron
0 8 * * * cd /path/to/morning-tech-brief && npm run generate
```

如果部署在 GitHub Actions、云函数或容器平台，也可以每天定时执行：

```bash
npm run generate
```

它会写入：

```text
server/data/briefs.json
```

H5 页面不需要改，刷新后会读取新的晨报。

## 手机访问

本地同 Wi-Fi 调试：

```bash
HOST=0.0.0.0 npm run dev
```

然后手机访问：

```text
http://电脑局域网IP:8787
```

正式部署时建议使用 HTTPS 域名。PWA 的 service worker 在生产环境需要 HTTPS 才能稳定工作。

## GitHub Pages 部署

这个仓库已内置 Pages 工作流：

```text
.github/workflows/deploy-pages.yml
```

流程是：

```text
GitHub Actions schedule / push / manual trigger
  -> npm run generate
  -> npm run build:static
  -> upload web/
  -> deploy GitHub Pages
```

第一次使用：

1. 进入仓库 `Settings -> Pages`。
2. `Build and deployment` 的 `Source` 选择 `GitHub Actions`。
3. 推送到 `main`，或者在 Actions 页面手动运行 `Deploy Pages`。
4. 打开 `https://fengliner.github.io/tech-flow/`。

定时任务使用 UTC 时间：

```yaml
cron: "0 0 * * *"
```

这对应北京时间 08:00。GitHub Actions 定时任务可能延迟几分钟。

线上页面是纯静态站点，没有后端写入能力。用户在页面里添加的来源、设置会保存到浏览器本地；每天自动生成晨报使用的是仓库里的 `server/data/sources.json`。

## 下一步生产化

- 把 `server/data/*.json` 换成 SQLite 或 Postgres。
- 把 `npm run generate` 放进定时任务。
- 把 TTS 音频上传到对象存储。
- 增加失败重试和抓取日志。
- 给每个用户保存独立来源和预算。
