const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const root = path.join(__dirname, "..");
const dataDir = path.join(root, "server", "data");
const sourcesPath = path.join(dataDir, "sources.json");
const settingsPath = path.join(dataDir, "settings.json");
const briefsPath = path.join(dataDir, "briefs.json");

const timeoutMs = Number(process.env.FETCH_TIMEOUT_MS || 12000);
const lookbackDays = Number(process.env.LOOKBACK_DAYS || 10);
const maxPerSource = Number(process.env.MAX_PER_SOURCE || 8);

const keywordRules = [
  { pattern: /agent|agents|智能体|copilot|codex/i, category: "AI Agent", weight: 4 },
  { pattern: /openai|chatgpt|gpt|claude|anthropic|gemini|llama|mistral/i, category: "AI", weight: 4 },
  { pattern: /model|llm|multimodal|reasoning|inference|训练|模型|推理/i, category: "AI", weight: 3 },
  { pattern: /github|developer|api|sdk|framework|database|javascript|python|rust|开源|开发者/i, category: "开发者工具", weight: 3 },
  { pattern: /security|vulnerability|supply chain|privacy|安全|漏洞|隐私/i, category: "安全", weight: 3 },
  { pattern: /release|launch|announc|preview|beta|ga|发布|上线/i, category: "产品", weight: 2 },
  { pattern: /research|paper|benchmark|eval|science|研究|论文|评测/i, category: "研究", weight: 2 }
];

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function writeJson(filePath, value) {
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

function decodeEntities(value) {
  return String(value || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&#x2F;/g, "/")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([a-f0-9]+);/gi, (_, code) => String.fromCharCode(parseInt(code, 16)));
}

function stripHtml(value) {
  return decodeEntities(value)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTag(xml, tagName) {
  const patterns = [
    new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, "i"),
    new RegExp(`<[^:>]+:${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/[^:>]+:${tagName}>`, "i")
  ];

  for (const pattern of patterns) {
    const match = xml.match(pattern);
    if (match) {
      return decodeEntities(match[1]).trim();
    }
  }

  return "";
}

function extractAtomLink(xml) {
  const alternate = xml.match(/<link[^>]+rel=["']alternate["'][^>]+href=["']([^"']+)["'][^>]*>/i);
  if (alternate) {
    return decodeEntities(alternate[1]).trim();
  }

  const anyLink = xml.match(/<link[^>]+href=["']([^"']+)["'][^>]*>/i);
  if (anyLink) {
    return decodeEntities(anyLink[1]).trim();
  }

  return extractTag(xml, "link");
}

function splitEntries(xml) {
  const itemMatches = [...xml.matchAll(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi)].map((match) => match[0]);
  if (itemMatches.length) {
    return {
      format: "rss",
      entries: itemMatches
    };
  }

  return {
    format: "atom",
    entries: [...xml.matchAll(/<entry(?:\s[^>]*)?>[\s\S]*?<\/entry>/gi)].map((match) => match[0])
  };
}

function parseDate(value) {
  const timestamp = Date.parse(stripHtml(value));
  if (Number.isNaN(timestamp)) {
    return new Date();
  }

  return new Date(timestamp);
}

function parseFeed(xml, source) {
  const { format, entries } = splitEntries(xml);

  return entries.slice(0, maxPerSource).map((entry) => {
    const title = stripHtml(extractTag(entry, "title"));
    const link = format === "atom" ? extractAtomLink(entry) : stripHtml(extractTag(entry, "link"));
    const publishedRaw = extractTag(entry, "pubDate") || extractTag(entry, "published") || extractTag(entry, "updated") || extractTag(entry, "dc:date");
    const description = stripHtml(
      extractTag(entry, "description") ||
      extractTag(entry, "summary") ||
      extractTag(entry, "content") ||
      extractTag(entry, "encoded")
    );
    const publishedAt = parseDate(publishedRaw);
    const id = crypto
      .createHash("sha1")
      .update(`${source.id}:${link || title}`)
      .digest("hex")
      .slice(0, 12);

    return {
      id,
      title,
      url: link || source.url,
      rawSummary: description,
      publishedAt,
      sourceName: source.name,
      sourceType: source.type,
      sourceId: source.id
    };
  }).filter((item) => item.title);
}

async function fetchText(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "MorningTechBrief/0.1 (+https://github.com/)",
        "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml, */*"
      }
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}

function scoreItem(item) {
  const text = `${item.title} ${item.rawSummary}`;
  const ageHours = Math.max(0, (Date.now() - item.publishedAt.getTime()) / 36e5);
  const recencyScore = Math.max(0, 5 - Math.floor(ageHours / 24));
  const sourceScore = item.sourceType === "official" ? 2 : item.sourceType === "repo" ? 1.5 : 1;
  const keywordScore = keywordRules.reduce((score, rule) => {
    return score + (rule.pattern.test(text) ? rule.weight : 0);
  }, 0);

  return recencyScore + sourceScore + keywordScore;
}

function categoryFor(item) {
  const text = `${item.title} ${item.rawSummary}`;
  const matched = keywordRules.find((rule) => rule.pattern.test(text));
  if (matched) {
    return matched.category;
  }

  if (item.sourceType === "repo") {
    return "开源";
  }

  if (item.sourceType === "community") {
    return "社区";
  }

  return "科技";
}

function clipSentence(value, maxLength) {
  const text = stripHtml(value);
  if (!text) {
    return "";
  }

  if (text.length <= maxLength) {
    return text;
  }

  const clipped = text.slice(0, maxLength);
  const sentenceEnd = Math.max(clipped.lastIndexOf("。"), clipped.lastIndexOf("."), clipped.lastIndexOf("!"), clipped.lastIndexOf("?"));
  if (sentenceEnd > 80) {
    return clipped.slice(0, sentenceEnd + 1);
  }

  return `${clipped.replace(/[，,;；:\s]+$/g, "")}...`;
}

function whyItMatters(item, category) {
  if (category === "AI Agent") {
    return "Agent 正在从演示走向工程化，值得关注它对开发流程、工具链和组织协作的影响。";
  }

  if (category === "开发者工具" || category === "开源") {
    return "这类变化可能直接影响开发效率、依赖升级和团队技术选型。";
  }

  if (category === "安全") {
    return "安全与供应链动态适合尽早了解，避免后续在依赖和合规上被动处理。";
  }

  if (category === "研究") {
    return "研究和评测信号常常会提前反映下一轮产品能力变化。";
  }

  return `${item.sourceName} 的这条动态可能影响你对 AI 产品、技术趋势或市场节奏的判断。`;
}

function toBriefItem(item) {
  const category = categoryFor(item);
  const score = scoreItem(item);
  const summary = clipSentence(item.rawSummary, 170) || `来自 ${item.sourceName} 的最新动态：${item.title}`;

  return {
    id: item.id,
    title: item.title,
    sourceName: item.sourceName,
    sourceType: item.sourceType,
    category,
    publishedAt: item.publishedAt.toLocaleTimeString("zh-CN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }),
    publishedDate: item.publishedAt.toISOString(),
    importance: Math.max(1, Math.min(5, Math.round(score / 3))),
    readTime: "1 分钟",
    url: item.url,
    summary,
    whyItMatters: whyItMatters(item, category)
  };
}

function dedupe(items) {
  const seen = new Set();
  const result = [];

  for (const item of items) {
    const key = (item.url || item.title).toLowerCase().replace(/[?#].*$/, "");
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    result.push(item);
  }

  return result;
}

async function main() {
  const sources = readJson(sourcesPath).filter((source) => source.enabled);
  const settings = readJson(settingsPath);
  const failures = [];
  const fetchedItems = [];
  const cutoff = Date.now() - lookbackDays * 24 * 60 * 60 * 1000;

  for (const source of sources) {
    try {
      const xml = await fetchText(source.url);
      const items = parseFeed(xml, source)
        .filter((item) => item.publishedAt.getTime() >= cutoff || !item.rawSummary);
      fetchedItems.push(...items);
      console.log(`Fetched ${items.length} items from ${source.name}`);
    } catch (error) {
      failures.push({
        sourceId: source.id,
        sourceName: source.name,
        message: error.message
      });
      console.warn(`Failed to fetch ${source.name}: ${error.message}`);
    }
  }

  const maxItems = Number(settings.maxItems || 10);
  const items = dedupe(fetchedItems)
    .sort((a, b) => scoreItem(b) - scoreItem(a))
    .slice(0, maxItems)
    .map(toBriefItem);

  if (!items.length && failures.length === sources.length) {
    const previousBriefs = fs.existsSync(briefsPath) ? readJson(briefsPath) : { today: null };
    if (previousBriefs.today) {
      previousBriefs.today.metadata = {
        ...(previousBriefs.today.metadata || {}),
        lastGenerateAttemptAt: new Date().toISOString(),
        lastGenerateFailures: failures
      };
      writeJson(briefsPath, previousBriefs);
      console.warn("All sources failed. Kept the previous brief and recorded failure metadata.");
      return;
    }
  }

  const now = new Date();
  const date = now.toISOString().slice(0, 10);
  const generatedAt = now.toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  });

  const brief = {
    today: {
      briefId: `${date}-am`,
      date,
      title: "今日科技晨报",
      greeting: items.length
        ? `早上好，已从 ${sources.length} 个来源里筛出 ${items.length} 条值得关注的科技动态。`
        : "早上好，今天暂时没有抓到新的来源内容，可以检查来源配置或稍后重试。",
      durationText: `${Math.max(3, Math.ceil(items.length * 0.8))} 分钟`,
      generatedAt,
      audioUrl: "",
      stats: {
        sourceCount: sources.length,
        itemCount: items.length,
        savedMinutes: Math.max(10, items.length * 5)
      },
      items,
      metadata: {
        generatedBy: "scripts/generate-brief.js",
        lookbackDays,
        failures
      }
    }
  };

  writeJson(briefsPath, brief);
  console.log(`Generated ${items.length} brief items at ${briefsPath}`);

  if (failures.length) {
    console.log(`Completed with ${failures.length} source failure(s).`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
