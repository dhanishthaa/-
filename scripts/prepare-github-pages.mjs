import fs from "node:fs";
import path from "node:path";

const outputRoot = path.resolve("dist/public");
const prefix = "/-/";
const textExtensions = new Set([".html", ".js", ".css", ".json", ".webmanifest", ".xml", ".txt"]);

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(fullPath) : [fullPath];
  });
}

function prefixRootPath(value) {
  if (value.startsWith(prefix) || value.startsWith("//") || value.startsWith("/api/") || value.startsWith("/manus-") || value.startsWith("/__")) {
    return value;
  }
  return `${prefix}${value.slice(1)}`;
}

for (const filePath of walk(outputRoot)) {
  if (!textExtensions.has(path.extname(filePath))) continue;
  const original = fs.readFileSync(filePath, "utf8");
  const updated = original
    .replace(/(["'`])\/(?![-/])/g, (_match, quote) => `${quote}${prefix}`)
    .replace(/url\(\/(?![-/])/g, `url(${prefix}`)
    .replace(/window\.location\.pathname === "\/(?![-/])/g, `window.location.pathname === "${prefix}`)
    .replace(/window\.location\.pathname\.startsWith\("\/(?![-/])/g, `window.location.pathname.startsWith("${prefix}`);
  if (updated !== original) fs.writeFileSync(filePath, updated, "utf8");
}

console.log(`Prepared GitHub Pages artifact at ${outputRoot}`);
