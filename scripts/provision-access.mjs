import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const envPath = join(root, ".env.local");

let text = "";
try {
  text = await readFile(envPath, "utf8");
} catch {
  text = "";
}

function valueOf(name) {
  const match = text.match(new RegExp(`^${name}=(.*)$`, "m"));
  if (match === null) return "";
  return match[1].trim();
}

function setLine(name, value) {
  const line = `${name}=${value}`;
  if (new RegExp(`^${name}=`, "m").test(text)) {
    text = text.replace(new RegExp(`^${name}=.*$`, "m"), line);
  } else {
    if (text.length > 0 && !text.endsWith("\n")) text += "\n";
    text += `${line}\n`;
  }
}

if (valueOf("VICTOR_DATA_KEY") === "") {
  setLine("VICTOR_DATA_KEY", randomBytes(32).toString("base64"));
}

await writeFile(envPath, text.endsWith("\n") ? text : `${text}\n`, { mode: 0o600 });
console.log("Data key is ready. Set VICTOR_USERS to the email addresses allowed to sign in.");
