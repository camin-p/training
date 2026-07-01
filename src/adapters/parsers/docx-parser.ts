import fs from "node:fs/promises";
import path from "node:path";
import mammoth from "mammoth";
import type { GuardedKnowledgePath, SourceChunk } from "@/src/domain/types";
import { createTextChunks } from "./parser-utils";

const DOCX_EXTENSIONS = new Set([".docx"]);

type ParseDocxOptions = {
  now?: () => Date;
  maxChunkLength?: number;
  extractText?: (fullPath: string) => Promise<string>;
};

export async function parseDocxSource(source: Extract<GuardedKnowledgePath, { ok: true }>, options: ParseDocxOptions = {}): Promise<SourceChunk[]> {
  if (!DOCX_EXTENSIONS.has(path.extname(source.fullPath).toLowerCase())) {
    return [];
  }

  const stat = await fs.stat(source.fullPath);

  if (stat.size === 0) {
    return [];
  }

  const text = await (options.extractText ?? extractDocxText)(source.fullPath);

  return createTextChunks({
    fullPath: source.fullPath,
    fileType: "docx",
    text,
    now: options.now,
    maxChunkLength: options.maxChunkLength
  });
}

async function extractDocxText(fullPath: string): Promise<string> {
  const result = await mammoth.extractRawText({ path: fullPath });

  if (result.messages.length > 0) {
    const warnings = result.messages.map((m) => m.message).join(", ");
    console.warn(`[docx-parser] conversion warnings for ${fullPath}: ${warnings}`);
  }

  return result.value;
}
