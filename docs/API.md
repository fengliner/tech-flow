# API Contract

Base URL for local development:

```text
http://127.0.0.1:8787
```

## GET /health

Response:

```json
{
  "ok": true
}
```

## GET /

Returns the H5/PWA app shell from `web/index.html`.

Static assets are served from `web/`, including:

- `/styles.css`
- `/app.js`
- `/manifest.webmanifest`
- `/sw.js`
- `/icons/icon-192.png`
- `/icons/icon-512.png`

## GET /api/briefs/today

Response:

```json
{
  "briefId": "2026-06-10-am",
  "date": "2026-06-10",
  "title": "今日科技晨报",
  "greeting": "早上好，今天的 AI 圈继续很热，但值得你真正花时间看的只有这几件事。",
  "durationText": "7 分钟",
  "generatedAt": "08:00",
  "audioUrl": "",
  "stats": {
    "sourceCount": 18,
    "itemCount": 8,
    "savedMinutes": 42
  },
  "items": [
    {
      "id": "openai-agent-sdk",
      "title": "Agent 工作流正在从 Demo 走向可维护工程",
      "sourceName": "OpenAI Blog",
      "sourceType": "official",
      "category": "AI",
      "publishedAt": "07:15",
      "importance": 5,
      "readTime": "2 分钟",
      "url": "https://openai.com/blog/",
      "summary": "多家 AI 平台继续把工具调用、记忆、评估和权限控制产品化。",
      "whyItMatters": "如果你在公司内部做 AI 应用，今年的竞争点会越来越像后端工程。"
    }
  ]
}
```

## GET /api/sources

Response:

```json
{
  "sources": [
    {
      "id": "openai-blog",
      "name": "OpenAI Blog",
      "type": "official",
      "url": "https://openai.com/blog/rss.xml",
      "enabled": true,
      "cadence": "daily",
      "note": "官方 AI 产品与研究动态"
    }
  ]
}
```

## POST /api/sources

Request:

```json
{
  "name": "Anthropic Blog",
  "type": "official",
  "url": "https://www.anthropic.com/news",
  "enabled": true,
  "cadence": "daily",
  "note": "官方模型更新"
}
```

Response:

```json
{
  "sources": []
}
```

## PUT /api/sources/:id

Request can include any source fields except `id`.

Response:

```json
{
  "sources": []
}
```

## GET /api/settings

Response:

```json
{
  "briefTime": "08:00",
  "voice": "calm_male",
  "maxItems": 10,
  "dailyBudgetCents": 30,
  "includeCommunity": true,
  "cacheAudio": true
}
```

## PUT /api/settings

Request:

```json
{
  "briefTime": "08:30",
  "maxItems": 8
}
```

Response returns the full settings object.
