import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { GuardedKnowledgePath, SourceChunk } from "@/src/domain/types";

const MARKDOWN_EXTENSIONS = new Set([".md", ".markdown", ".txt", ".text"]);
const DEFAULT_MAX_CHUNK_LENGTH = 1_200;

type ParseMarkdownOptions = {
  now?: () => Date;
  maxChunkLength?: number;
};

export async function parseMarkdownSource(
  source: Extract<GuardedKnowledgePath, { ok: true }>,
  options: ParseMarkdownOptions = {}
): Promise<SourceChunk[]> {
  if (!MARKDOWN_EXTENSIONS.has(path.extname(source.fullPath).toLowerCase())) {
    return [];
  }

  const content = await fs.readFile(source.fullPath, "utf8");
  const timestamp = (options.now ?? (() => new Date()))().toISOString();
  const sourceId = createSourceId(source.fullPath);
  const maxChunkLength = options.maxChunkLength ?? DEFAULT_MAX_CHUNK_LENGTH;

  return chunkText(content, maxChunkLength).map((textExcerpt, index) => ({
    chunkId: `${sourceId}-${index.toString().padStart(4, "0")}`,
    sourceId,
    fullPath: source.fullPath,
    fileType: "markdown",
    textExcerpt,
    createdAt: timestamp,
    updatedAt: timestamp
  }));
}

export function createSourceId(fullPath: string): string {
  return crypto.createHash("sha256").update(canonicalHashPath(fullPath)).digest("hex").slice(0, 16);
}

function chunkText(content: string, maxChunkLength: number): string[] {
  if (maxChunkLength <= 0) {
    throw new Error("maxChunkLength must be greater than 0");
  }

  const normalized = content.replace(/\r\n/g, "\n").trim();

  if (normalized.length === 0) {
    return [];
  }

  const chunks: string[] = [];
  let current = "";

  for (const paragraph of normalized.split(/\n{2,}/)) {
    const next = current.length === 0 ? paragraph : `${current}\n\n${paragraph}`;

    if (next.length <= maxChunkLength) {
      current = next;
      continue;
    }

    if (current.length > 0) {
      chunks.push(current);
      current = "";
    }

    if (paragraph.length <= maxChunkLength) {
      current = paragraph;
      continue;
    }

    for (let start = 0; start < paragraph.length; start += maxChunkLength) {
      chunks.push(paragraph.slice(start, start + maxChunkLength));
    }
  }

  if (current.length > 0) {
    chunks.push(current);
  }

  return chunks;
}

function canonicalHashPath(fullPath: string): string {
  const normalized = path.normalize(fullPath);

  return process.platform === "win32" ? normalized.toLowerCase() : normalized;
}
