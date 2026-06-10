const http = require("http");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

const port = Number(process.env.PORT || 8787);
const host = process.env.HOST || "127.0.0.1";
const dataDir = path.join(__dirname, "data");
const webDir = path.join(__dirname, "..", "web");

const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json; charset=utf-8"
};

function readJson(fileName) {
  const filePath = path.join(dataDir, fileName);
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function writeJson(fileName, value) {
  const filePath = path.join(dataDir, fileName);
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";

    request.on("data", (chunk) => {
      body += chunk;
    });

    request.on("end", () => {
      if (!body) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(body));
      } catch (error) {
        reject(error);
      }
    });
  });
}

function send(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  });
  response.end(JSON.stringify(payload));
}

function sendFile(response, filePath) {
  fs.readFile(filePath, (error, content) => {
    if (error) {
      notFound(response);
      return;
    }

    const ext = path.extname(filePath);
    response.writeHead(200, {
      "Content-Type": mimeTypes[ext] || "application/octet-stream",
      "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=3600"
    });
    response.end(content);
  });
}

function notFound(response) {
  send(response, 404, {
    error: "not_found"
  });
}

function createSourceId(name) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48) || `source-${Date.now()}`;
}

async function route(request, response) {
  if (request.method === "OPTIONS") {
    send(response, 204, {});
    return;
  }

  const url = new URL(request.url, `http://${request.headers.host}`);
  const isApiRoute = url.pathname.startsWith("/api/") || url.pathname === "/health";

  if (request.method === "GET" && url.pathname === "/health") {
    send(response, 200, {
      ok: true
    });
    return;
  }

  if (request.method === "GET" && url.pathname === "/api/briefs/today") {
    const briefs = readJson("briefs.json");
    send(response, 200, briefs.today);
    return;
  }

  if (request.method === "GET" && url.pathname === "/api/sources") {
    send(response, 200, {
      sources: readJson("sources.json")
    });
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/sources") {
    const body = await readBody(request);
    const sources = readJson("sources.json");
    const source = {
      id: body.id || createSourceId(body.name || ""),
      name: body.name,
      type: body.type || "rss",
      url: body.url,
      enabled: body.enabled !== false,
      cadence: body.cadence || "daily",
      note: body.note || "自定义来源"
    };

    if (!source.name || !source.url) {
      send(response, 400, {
        error: "name_and_url_required"
      });
      return;
    }

    sources.unshift(source);
    writeJson("sources.json", sources);
    send(response, 201, {
      sources
    });
    return;
  }

  if (request.method === "PUT" && url.pathname.startsWith("/api/sources/")) {
    const sourceId = decodeURIComponent(url.pathname.replace("/api/sources/", ""));
    const body = await readBody(request);
    const sources = readJson("sources.json");
    const nextSources = sources.map((source) => {
      if (source.id !== sourceId) {
        return source;
      }

      return {
        ...source,
        ...body,
        id: source.id
      };
    });

    writeJson("sources.json", nextSources);
    send(response, 200, {
      sources: nextSources
    });
    return;
  }

  if (request.method === "GET" && url.pathname === "/api/settings") {
    send(response, 200, readJson("settings.json"));
    return;
  }

  if (request.method === "PUT" && url.pathname === "/api/settings") {
    const body = await readBody(request);
    const settings = {
      ...readJson("settings.json"),
      ...body
    };

    writeJson("settings.json", settings);
    send(response, 200, settings);
    return;
  }

  if (request.method === "GET" && !isApiRoute) {
    const requestedPath = url.pathname === "/" ? "/index.html" : url.pathname;
    const safePath = path.normalize(requestedPath).replace(/^(\.\.[/\\])+/, "");
    const filePath = path.join(webDir, safePath);

    if (!filePath.startsWith(webDir)) {
      notFound(response);
      return;
    }

    sendFile(response, filePath);
    return;
  }

  notFound(response);
}

const server = http.createServer((request, response) => {
  route(request, response).catch((error) => {
    send(response, 500, {
      error: "internal_error",
      message: error.message
    });
  });
});

server.listen(port, host, () => {
  console.log(`Morning Tech Brief running at http://${host}:${port}`);
  if (host === "127.0.0.1") {
    console.log("For phone testing, run: HOST=0.0.0.0 npm run dev");
  }
});
