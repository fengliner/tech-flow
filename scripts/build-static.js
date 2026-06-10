const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const sourceDir = path.join(root, "server", "data");
const targetDir = path.join(root, "web", "data");
const files = ["briefs.json", "sources.json", "settings.json"];

fs.mkdirSync(targetDir, { recursive: true });

for (const file of files) {
  fs.copyFileSync(path.join(sourceDir, file), path.join(targetDir, file));
}

console.log(`Copied ${files.length} data files to web/data.`);
