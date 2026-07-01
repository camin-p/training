import crypto from "node:crypto";
import path from "node:path";
import type { SourceChunk, SourceFileType } from "@/src/domain/types";

const DEFAULT_MAX_CHUNK_LENGTH = 1_200;

export type CreateTextChunksOptions = {
  fullPath: string;
  fileType: SourceFileType;
  text: string;
  now?: () => Date;
  maxChunkLength?: number;
  page?: number;
  workbookSheet?: string;
  chunkOrdinalOffset?: number;
};

export function createTextChunks(options: CreateTextChunksOptions): SourceChunk[] {
  const timestamp = (options.now ?? (() => new Date()))().toISOString();
  const sourceId = createSourceId(options.fullPath);
  const maxChunkLength = options.maxChunkLength ?? DEFAULT_MAX_CHUNK_LENGTH;
  const chunkOrdinalOffset = options.chunkOrdinalOffset ?? 0;

  return chunkText(options.text, maxChunkLength).map((textExcerpt, index) => ({
    chunkId: `${sourceId}-${(chunkOrdinalOffset + index).toString().padStart(4, "0")}`,
    sourceId,
    fullPath: options.fullPath,
    fileType: options.fileType,
    textExcerpt,
    createdAt: timestamp,
    updatedAt: timestamp,
    ...(options.page === undefined ? {} : { page: options.page }),
    ...(options.workbookSheet === undefined ? {} : { workbookSheet: options.workbookSheet })
  }));
}

export function createSourceId(fullPath: string): string {
  return crypto.createHash("sha256").update(canonicalHashPath(fullPath)).digest("hex").slice(0, 16);
}

export function chunkText(content: string, maxChunkLength: number): string[] {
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

    for (let start = 0; start < paragraph.length; ) {
      const end = start + maxChunkLength;

      if (end >= paragraph.length) {
        chunks.push(paragraph.slice(start));
        break;
      }

      const boundary = paragraph.lastIndexOf(" ", end);
      const sliceEnd = boundary > start ? boundary : end;

      chunks.push(paragraph.slice(start, sliceEnd));
      start = sliceEnd === boundary ? sliceEnd + 1 : sliceEnd;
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
