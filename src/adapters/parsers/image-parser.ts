import fs from "node:fs/promises";
import path from "node:path";
import type { GeminiAdapter } from "@/src/domain/ports";
import type { GuardedKnowledgePath, SourceChunk } from "@/src/domain/types";
import { createTextChunks } from "./parser-utils";
import type { ParserOptions } from "./source-parser";

const IMAGE_MIME_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".webp": "image/webp",
};

const IMAGE_DESCRIBE_PROMPT =
  "Describe this image in detail. Extract all visible text, diagrams, charts, " +
  "tables, labels, and any content useful for answering questions about internal documentation.";

type ParserFunction = (
  source: Extract<GuardedKnowledgePath, { ok: true }>,
  options?: ParserOptions
) => Promise<SourceChunk[]>;

export function createImageParser(adapter: GeminiAdapter, options?: ParserOptions): ParserFunction {
  return async (source, callOptions) => {
    const ext = path.extname(source.fullPath).toLowerCase();
    const mimeType = IMAGE_MIME_TYPES[ext];
    if (!mimeType) return [];

    const data = await fs.readFile(source.fullPath);

    const result = await adapter.generate(IMAGE_DESCRIBE_PROMPT, [{ mimeType, data }]);
    if (!result.ok) {
      throw new Error(`${result.code}: ${result.message}`);
    }

    const mergedOptions = { ...options, ...callOptions };
    return createTextChunks({
      fullPath: source.fullPath,
      fileType: "image",
      text: result.text,
      now: mergedOptions.now,
      maxChunkLength: mergedOptions.maxChunkLength,
    });
  };
}
