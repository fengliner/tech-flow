const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const jsonFiles = [];
const requiredFiles = [
  "web/index.html",
  "web/styles.css",
  "web/app.js",
  "web/manifest.webmanifest",
  "web/sw.js",
  "web/icons/icon-192.png",
  "web/icons/icon-512.png",
  "scripts/generate-brief.js",
  "scripts/build-static.js",
  ".github/workflows/deploy-pages.yml"
];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git") {
      continue;
    }

    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      walk(fullPath);
      continue;
    }

    if (entry.name.endsWith(".json")) {
      jsonFiles.push(fullPath);
    }
  }
}

walk(root);

for (const file of jsonFiles) {
  JSON.parse(fs.readFileSync(file, "utf8"));
}

for (const file of requiredFiles) {
  const filePath = path.join(root, file);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing required file: ${file}`);
  }
}

console.log(`Checked ${jsonFiles.length} JSON files.`);
