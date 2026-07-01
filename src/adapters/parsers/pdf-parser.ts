import fs from "node:fs/promises";
import path from "node:path";
import { PDFParse } from "pdf-parse";
import type { GuardedKnowledgePath, SourceChunk } from "@/src/domain/types";
import { createTextChunks } from "./parser-utils";

const PDF_EXTENSIONS = new Set([".pdf"]);

type PdfTextPage = {
  num: number;
  text: string;
};

type PdfTextExtraction = {
  text: string;
  pages?: PdfTextPage[];
};

type ParsePdfOptions = {
  now?: () => Date;
  maxChunkLength?: number;
  extractText?: (data: Buffer) => Promise<PdfTextExtraction>;
};

export async function parsePdfSource(source: Extract<GuardedKnowledgePath, { ok: true }>, options: ParsePdfOptions = {}): Promise<SourceChunk[]> {
  if (!PDF_EXTENSIONS.has(path.extname(source.fullPath).toLowerCase())) {
    return [];
  }

  const data = await fs.readFile(source.fullPath);

  if (data.length === 0) {
    return [];
  }

  const extracted = await (options.extractText ?? extractPdfText)(data);

  if (extracted.pages?.length) {
    let offset = 0;
    const chunks: SourceChunk[] = [];

    for (const page of extracted.pages) {
      const pageChunks = createTextChunks({
        fullPath: source.fullPath,
        fileType: "pdf",
        text: page.text,
        page: page.num,
        now: options.now,
        maxChunkLength: options.maxChunkLength,
        chunkOrdinalOffset: offset
      });
      offset += pageChunks.length;
      chunks.push(...pageChunks);
    }

    return chunks;
  }

  return createTextChunks({
    fullPath: source.fullPath,
    fileType: "pdf",
    text: extracted.text,
    now: options.now,
    maxChunkLength: options.maxChunkLength
  });
}

async function extractPdfText(data: Buffer): Promise<PdfTextExtraction> {
  const parser = new PDFParse({ data });

  try {
    const result = await parser.getText();

    return {
      text: result.text,
      pages: result.pages.map((page: PdfTextPage) => ({ num: page.num, text: page.text }))
    };
  } finally {
    await parser.destroy();
  }
}
