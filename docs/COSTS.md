# AI Cost Strategy

## 成本来自哪里

1. 抓取和解析：主要是服务器与代理成本。
2. LLM 输入：文章正文、用户偏好、历史上下文。
3. LLM 输出：摘要、排序理由、口播稿。
4. TTS：把晨报稿转成音频。
5. 存储和 CDN：音频文件、封面图、分享页。

## MVP 策略

- 公共来源每天只生成一份基础晨报。
- 用户自定义来源只处理新增文章。
- 单篇文章摘要必须缓存。
- 口播稿和音频按 `scriptHash` 缓存。
- 达到每日预算后回退到缓存和规则排序。

## 推荐模型分层

```text
cheap model
  source metadata extraction
  single article summary
  title cleanup

stronger model
  final ranking
  daily script writing
  quality review
```

## 简单估算方法

假设每天处理 80 篇文章，每篇清洗后 2,000 tokens：

```text
input tokens ~= 160,000
output tokens ~= 20,000
```

如果摘要缓存命中 70%，每天真实新增成本会明显下降。早期用户量小时，TTS 成本通常比 LLM 摘要更容易被忽略，但一旦做个性化音频，TTS 会快速成为大头。

## 付费设计建议

- 免费层：公共晨报、少量自定义来源、公共音频。
- Pro 层：更多自定义来源、个性化排序、稍后读、更多历史记录。
- 高级层：个性化音频、团队来源、企业内网来源。

## 工程护栏

- 每个用户设置 `dailyBudgetCents`。
- 每个任务记录 token、模型、耗时、缓存命中。
- 每次生成保存 `promptVersion`，方便质量回滚。
- 生成内容必须带来源链接，降低幻觉风险。
