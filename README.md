# Morning Tech Brief

一款给科技从业者准备的 H5/PWA MVP：每天早晨用几分钟阅读或收听 AI 与科技圈的重点动态，并支持自定义信息源。

这个仓库刻意保持轻量，适合开源协作和个人部署：

- `web/`：移动端优先的 H5/PWA，无前端框架依赖。
- `server/`：零依赖 Node.js API，同时托管静态页面。
- `docs/`：产品、架构、成本与部署说明。

## MVP 能力

- 今日晨报：新闻分组、摘要、重要性、原文链接。
- 通勤收听：音频播放器、逐条播放状态、播放列表。
- 自定义来源：RSS、站点、Newsletter、GitHub Releases 等来源管理。
- 真实来源生成：读取 `server/data/sources.json`，抓取 RSS/Atom 并生成 `briefs.json`。
- 设置页：晨报时间、语音、AI 预算、数据源策略。
- PWA：支持添加到手机主屏幕，包含 manifest 和 service worker。
- 本地后端：提供晨报、来源列表、设置读写接口。

## 快速开始

### 1. 启动本地服务

```bash
npm run dev
```

服务默认运行在 `http://127.0.0.1:8787`。

### 2. 浏览器打开

```text
http://127.0.0.1:8787
```

手机调试时，让手机和电脑在同一局域网，访问电脑的局域网 IP：

```bash
HOST=0.0.0.0 npm run dev
```

```text
http://你的电脑局域网IP:8787
```

iPhone 用 Safari 打开后，点分享按钮，选择「添加到主屏幕」。Android 用 Chrome 打开后，菜单里选择「添加到主屏幕」。

## 生成真实晨报

运行：

```bash
npm run generate
```

脚本会：

1. 读取 `server/data/sources.json` 中已启用的 RSS/Atom 来源。
2. 抓取最近内容。
3. 按时间、来源类型和 AI/开发者关键词做轻量排序。
4. 生成新的 `server/data/briefs.json`。

这一步目前是规则版，不调用 AI 模型，所以没有模型费用。后续可以在这个脚本里接入 LLM，把 `summary` 和 `whyItMatters` 换成更自然的 AI 摘要。

## 部署到 GitHub Pages

仓库已包含 GitHub Actions 工作流：

```text
.github/workflows/deploy-pages.yml
```

它会在每天北京时间 08:00 左右自动执行：

```text
npm run generate -> npm run build:static -> deploy web/
```

第一次使用时，在 GitHub 仓库设置里打开：

```text
Settings -> Pages -> Build and deployment -> Source -> GitHub Actions
```

然后 push 到 `main`，或在 Actions 页面手动运行 `Deploy Pages`。发布后访问：

```text
https://fengliner.github.io/tech-flow/
```

GitHub Pages 是纯静态托管，所以线上页面里的新增来源和设置会保存到当前浏览器本地。每天自动抓取使用的是仓库里的 `server/data/sources.json`。

## 接入真实 trend-monitor

如果你已有 trend-monitor，也可以让它每天生成一个规范化 JSON，再由后端读取：

```json
{
  "date": "2026-06-10",
  "briefId": "2026-06-10-am",
  "title": "今日科技晨报",
  "audioUrl": "https://cdn.example.com/briefs/2026-06-10.mp3",
  "items": []
}
```

更完整的接口约定见 [docs/API.md](docs/API.md)。

## 产品原则

- 少即是多：第一屏就是今日晨报和播放按钮。
- AI 可解释：摘要必须保留来源、发布时间、原文链接。
- 成本可控：公共晨报缓存，用户自定义来源增量处理。
- 适合通勤：尽量少点击，支持一键播放和稍后阅读。

## 开源许可

MIT License，见 [LICENSE](LICENSE)。
