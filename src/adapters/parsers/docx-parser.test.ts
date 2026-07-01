import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseDocxSource } from "./docx-parser";
import type { KnowledgeRoot } from "@/src/domain/types";

describe("docx parser", () => {
  let tempDir: string;
  let root: KnowledgeRoot;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "ford-training-docx-"));
    root = { id: "default", fullPath: tempDir };
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it("reads Word text as deterministic chunks with document metadata", async () => {
    const sourcePath = path.join(tempDir, "policy.docx");
    await fs.writeFile(sourcePath, "fixture bytes");

    const chunks = await parseDocxSource(
      { ok: true, root, fullPath: sourcePath },
      {
        now: () => new Date("2026-07-01T01:00:00.000Z"),
        extractText: async () => "Word policy content."
      }
    );

    expect(chunks).toEqual([
      expect.objectContaining({
        chunkId: expect.stringMatching(/-0000$/),
        sourceId: expect.any(String),
        fullPath: sourcePath,
        fileType: "docx",
        textExcerpt: "Word policy content.",
        createdAt: "2026-07-01T01:00:00.000Z",
        updatedAt: "2026-07-01T01:00:00.000Z"
      })
    ]);
  });

  it("returns no chunks for unsupported file extensions", async () => {
    const sourcePath = path.join(tempDir, "policy.md");
    await fs.writeFile(sourcePath, "not word", "utf8");

    await expect(parseDocxSource({ ok: true, root, fullPath: sourcePath })).resolves.toEqual([]);
  });

  it("returns no chunks for empty DOCX files without calling extractor", async () => {
    const sourcePath = path.join(tempDir, "empty.docx");
    await fs.writeFile(sourcePath, Buffer.alloc(0));

    const chunks = await parseDocxSource(
      { ok: true, root, fullPath: sourcePath },
      { extractText: async () => { throw new Error("should not be called on empty file"); } }
    );

    expect(chunks).toEqual([]);
  });

  it("propagates extractor errors so the indexing service can record a skip", async () => {
    const sourcePath = path.join(tempDir, "corrupt.docx");
    await fs.writeFile(sourcePath, "not a docx");

    await expect(
      parseDocxSource(
        { ok: true, root, fullPath: sourcePath },
        { extractText: async () => { throw new Error("corrupt DOCX"); } }
      )
    ).rejects.toThrow("corrupt DOCX");
  });
});
