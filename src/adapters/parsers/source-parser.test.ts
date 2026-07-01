import path from "node:path";
import { describe, expect, it } from "vitest";
import { createSourceParser } from "./source-parser";
import type { GuardedKnowledgePath, KnowledgeRoot, SourceChunk } from "@/src/domain/types";

describe("source parser", () => {
  const root: KnowledgeRoot = { id: "default", fullPath: path.resolve("knowledge-folders/default") };

  it("routes supported source paths by extension", async () => {
    const calls: string[] = [];
    const parser = createSourceParser({
      ".md": async (source) => {
        calls.push(source.fullPath);
        return [chunk(source.fullPath, "markdown")];
      },
      ".pdf": async (source) => {
        calls.push(source.fullPath);
        return [chunk(source.fullPath, "pdf")];
      },
      ".docx": async (source) => {
        calls.push(source.fullPath);
        return [chunk(source.fullPath, "docx")];
      },
      ".xlsx": async (source) => {
        calls.push(source.fullPath);
        return [chunk(source.fullPath, "excel")];
      },
      ".xlsm": async (source) => {
        calls.push(source.fullPath);
        return [chunk(source.fullPath, "excel")];
      }
    });

    await expect(parser.parse(source("guide.md"))).resolves.toEqual([expect.objectContaining({ fileType: "markdown" })]);
    await expect(parser.parse(source("manual.pdf"))).resolves.toEqual([expect.objectContaining({ fileType: "pdf" })]);
    await expect(parser.parse(source("policy.docx"))).resolves.toEqual([expect.objectContaining({ fileType: "docx" })]);
    await expect(parser.parse(source("book.xlsx"))).resolves.toEqual([expect.objectContaining({ fileType: "excel" })]);
    await expect(parser.parse(source("data.xlsm"))).resolves.toEqual([expect.objectContaining({ fileType: "excel" })]);

    expect(calls.map((call) => path.basename(call))).toEqual(["guide.md", "manual.pdf", "policy.docx", "book.xlsx", "data.xlsm"]);
  });

  it("returns no chunks for unsupported extensions", async () => {
    const parser = createSourceParser({});

    await expect(parser.parse(source("image.png"))).resolves.toEqual([]);
  });

  function source(fileName: string): Extract<GuardedKnowledgePath, { ok: true }> {
    return {
      ok: true,
      root,
      fullPath: path.join(root.fullPath, fileName)
    };
  }

  function chunk(fullPath: string, fileType: SourceChunk["fileType"]): SourceChunk {
    return {
      chunkId: "source-0000",
      sourceId: "source",
      fullPath,
      fileType,
      textExcerpt: "content",
      createdAt: "2026-07-01T01:00:00.000Z",
      updatedAt: "2026-07-01T01:00:00.000Z"
    };
  }
});
