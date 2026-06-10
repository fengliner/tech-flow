# Architecture

## 当前 MVP

```text
H5/PWA
  ├─ web/index.html   页面结构
  ├─ web/styles.css   移动端样式
  ├─ web/app.js       状态、API 调用和语音朗读
  ├─ web/manifest     添加到主屏幕
  └─ web/sw.js        静态资源缓存

Static Data
  └─ web/data/*.json  GitHub Pages 使用的静态数据

Node API
  ├─ GET  /           静态 H5 页面
  ├─ GET  /api/briefs/today
  ├─ GET  /api/sources
  ├─ POST /api/sources
  ├─ PUT  /api/sources/:id
  ├─ GET  /api/settings
  └─ PUT  /api/settings

Brief Generator
  └─ scripts/generate-brief.js
      read sources -> fetch RSS/Atom -> rank -> write briefs.json

Static Builder
  └─ scripts/build-static.js
      copy server/data/*.json -> web/data/*.json
```

## 推荐生产架构

```text
Source Connectors
  RSS / GitHub / HN / Product Hunt / Official Blogs
        |
        v
Normalization
  title, url, author, source, publishedAt, contentHash
        |
        v
Dedup + Ranking
  cluster similar stories, calculate importance
        |
        v
AI Pipeline
  summarize item -> explain why it matters -> generate daily script
        |
        v
TTS Pipeline
  generate shared audio -> store in object storage -> CDN
        |
        v
H5/PWA API
  today brief, sources, settings, playback metadata
```

## Agent 设计建议

不要把整个系统做成一个完全自主 Agent。更推荐把 AI 放在确定的流水线节点：

- `summarizeArticle(article)`：对单篇文章生成结构化摘要。
- `rankStories(stories, userProfile)`：基于规则和模型共同排序。
- `writeDailyScript(items)`：生成适合口播的晨报稿。
- `extractSourceMetadata(url)`：辅助识别 RSS、站点名和来源类型。

抓取、去重、缓存、成本限额、权限控制、内容安全这些部分应由确定性代码负责。

当前 `scripts/generate-brief.js` 已经实现了第一版确定性流水线：RSS/Atom 抓取、轻量去重、关键词打分、晨报 JSON 生成。下一步接 AI 时，优先替换摘要和口播稿生成，不要把抓取逻辑交给模型。

## 数据缓存

- 文章正文按 `contentHash` 缓存。
- 单篇摘要按 `articleId + promptVersion + model` 缓存。
- 公共晨报按 `date + segment` 缓存。
- 音频按 `briefId + voice + scriptHash` 缓存。

## PWA 注意点

- 添加到主屏幕需要 manifest 和图标资源。
- Service worker 在 localhost 或 HTTPS 下工作，生产环境建议全站 HTTPS。
- 浏览器语音朗读依赖 Web Speech API，不同移动浏览器表现会有差异。
- 生产环境如果改成真实 TTS 音频，应把音频存储到对象存储并走 CDN。
- 用户提交的来源名称、链接备注和分享文案需要做内容安全检查。
