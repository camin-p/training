import path from "node:path";
import type { GeminiAdapter, SourceParser } from "@/src/domain/ports";
import type { GuardedKnowledgePath, SourceChunk } from "@/src/domain/types";
import { parseDocxSource } from "./docx-parser";
import { parseExcelSource } from "./excel-parser";
import { createImageParser } from "./image-parser";
import { parseMarkdownSource } from "./markdown-parser";
import { parsePdfSource } from "./pdf-parser";

export type ParserOptions = {
  now?: () => Date;
  maxChunkLength?: number;
};

type ParserFunction = (source: Extract<GuardedKnowledgePath, { ok: true }>, options?: ParserOptions) => Promise<SourceChunk[]>;

const DEFAULT_PARSERS: Record<string, ParserFunction> = {
  ".md": parseMarkdownSource,
  ".markdown": parseMarkdownSource,
  ".txt": parseMarkdownSource,
  ".text": parseMarkdownSource,
  ".pdf": parsePdfSource,
  ".docx": parseDocxSource,
  ".xlsx": parseExcelSource,
  ".xlsm": parseExcelSource
};

const IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".gif", ".webp"];

export function createImageParserMap(
  adapter: GeminiAdapter,
  options?: ParserOptions
): Record<string, ParserFunction> {
  const parser = createImageParser(adapter, options);
  return Object.fromEntries(IMAGE_EXTENSIONS.map((ext) => [ext, parser]));
}

export function createSourceParser(parsers: Record<string, ParserFunction> = DEFAULT_PARSERS, options?: ParserOptions): SourceParser {
  return {
    parse: async (source) => {
      const ext = path.extname(source.fullPath).toLowerCase();
      const parser = parsers[ext];

      if (!parser) {
        console.debug(`[source-parser] no parser for extension "${ext}", skipping ${source.fullPath}`);
        return [];
      }

      return parser(source, options);
    }
  };
}
