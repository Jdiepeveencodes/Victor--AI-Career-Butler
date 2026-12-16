import { inflateRawSync } from "node:zlib";
import { extractText, getDocumentProxy } from "unpdf";

const MAX_BYTES = 4_000_000;
export const MAX_RESUME_CHARS = 20_000;
const MIN_RESUME_CHARS = 40;

const EXTENSIONS = new Set([".pdf", ".docx", ".txt", ".md", ".text", ".rtf"]);

export async function resumeTextFromFile(filename: string, bytes: Buffer): Promise<{ text: string; trimmed: boolean }> {
  if (bytes.length === 0) throw new Error("That file is empty.");
  if (bytes.length > MAX_BYTES) throw new Error("That file is larger than 4 MB. Export a smaller PDF or DOCX.");
  const ext = extension(filename);
  if (ext === ".doc") {
    throw new Error("Older Word .doc files can't be read. Save the resume as PDF or DOCX.");
  }
  if (!EXTENSIONS.has(ext)) {
    throw new Error("Upload a PDF, DOCX, or text resume.");
  }
  const raw = ext === ".pdf" ? await pdfText(bytes) : ext === ".docx" ? docxText(bytes) : ext === ".rtf" ? rtfText(bytes.toString("utf8")) : bytes.toString("utf8");
  const cleaned = raw.replace(/\u0000/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (cleaned.length < MIN_RESUME_CHARS) {
    throw new Error("Victor could not read enough text from that file. If it is a scanned PDF, export a text PDF or paste the resume into the chat.");
  }
  if (cleaned.length <= MAX_RESUME_CHARS) return { text: cleaned, trimmed: false };
  return { text: cleaned.slice(0, MAX_RESUME_CHARS).trim(), trimmed: true };
}

function extension(filename: string): string {
  const base = filename.split(/[/\\]/).pop() ?? "";
  const dot = base.lastIndexOf(".");
  return dot < 0 ? "" : base.slice(dot).toLowerCase();
}

async function pdfText(bytes: Buffer): Promise<string> {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    const extracted = await extractText(pdf, { mergePages: true });
    return extracted.text;
  } catch {
    throw new Error("Victor could not read that PDF. Export it again, or paste the resume into the chat.");
  }
}

function docxText(bytes: Buffer): string {
  let xml: Buffer | undefined;
  try {
    xml = zipEntries(bytes).get("word/document.xml");
  } catch {
    throw new Error("Victor could not open that Word document. Save it as DOCX or PDF.");
  }
  if (xml === undefined) throw new Error("That Word document has no text.");
  return xml
    .toString("utf8")
    .replace(/<w:tab\/>/g, "\t")
    .replace(/<w:br\/>/g, "\n")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_match, digits: string) => String.fromCodePoint(Number(digits)));
}

function rtfText(source: string): string {
  return source
    .replace(/\\par[d]?/g, "\n")
    .replace(/\\'([0-9a-fA-F]{2})/g, (_match, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)))
    .replace(/\\[a-z]+-?\d* ?/gi, "")
    .replace(/[{}]/g, "");
}

function zipEntries(bytes: Buffer): Map<string, Buffer> {
  const marker = Buffer.from([0x50, 0x4b, 0x05, 0x06]);
  const eocd = bytes.lastIndexOf(marker);
  if (eocd < 0 || eocd + 22 > bytes.length) throw new Error("not a zip");
  const count = bytes.readUInt16LE(eocd + 10);
  let offset = bytes.readUInt32LE(eocd + 16);
  const entries = new Map<string, Buffer>();
  for (let index = 0; index < count; index += 1) {
    if (offset + 46 > bytes.length || bytes.readUInt32LE(offset) !== 0x02014b50) throw new Error("not a zip");
    const method = bytes.readUInt16LE(offset + 10);
    const compressedSize = bytes.readUInt32LE(offset + 20);
    const nameLength = bytes.readUInt16LE(offset + 28);
    const extraLength = bytes.readUInt16LE(offset + 30);
    const commentLength = bytes.readUInt16LE(offset + 32);
    const localOffset = bytes.readUInt32LE(offset + 42);
    const name = bytes.subarray(offset + 46, offset + 46 + nameLength).toString("utf8");
    if (localOffset + 30 > bytes.length) throw new Error("not a zip");
    const localNameLength = bytes.readUInt16LE(localOffset + 26);
    const localExtraLength = bytes.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = bytes.subarray(dataStart, dataStart + compressedSize);
    const data = method === 0 ? Buffer.from(compressed) : method === 8 ? inflateRawSync(compressed) : undefined;
    if (data === undefined) throw new Error("unsupported zip");
    entries.set(name, data);
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}
