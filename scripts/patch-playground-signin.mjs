import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const htmlPath = join(root, "node_modules/@grok/agent-sdk/dist/playground/index.html");
const scriptPath = join(root, "bot/playground/signed-in.js");
const marker = "victor-signed-in-boot";

let html;
try {
  html = await readFile(htmlPath, "utf8");
} catch {
  console.log("Playground page is not installed. Skipped the sign-in indicator.");
  process.exit(0);
}

const script = await readFile(scriptPath, "utf8");
if (script.includes("</script>")) {
  console.error("The sign-in script cannot contain a closing script tag.");
  process.exit(1);
}

const start = html.indexOf(`<script id="${marker}">`);
if (start !== -1) {
  const end = html.indexOf("</script>", start);
  if (end !== -1) html = html.slice(0, start) + html.slice(end + "</script>".length);
}

const block = `<script id="${marker}">\n${script}\n</script>\n`;
if (!html.includes("</body>")) {
  console.error("Playground page has no body. The sign-in indicator was not added.");
  process.exit(1);
}
html = html.replace("</body>", `${block}</body>`);
await writeFile(htmlPath, html);
console.log("Sign-in indicator added to the playground page.");
