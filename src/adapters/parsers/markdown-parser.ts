import fs from "node:fs/promises";
import path from "node:path";
import type { GuardedKnowledgePath, SourceChunk } from "@/src/domain/types";
import { createTextChunks } from "./parser-utils";

const MARKDOWN_EXTENSIONS = new Set([".md", ".markdown", ".txt", ".text"]);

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
  return createTextChunks({
    fullPath: source.fullPath,
    fileType: "markdown",
    text: content,
    now: options.now,
    maxChunkLength: options.maxChunkLength
  });
}
