import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parsePdfSource } from "./pdf-parser";
import type { KnowledgeRoot } from "@/src/domain/types";

describe("pdf parser", () => {
  let tempDir: string;
  let root: KnowledgeRoot;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "ford-training-pdf-"));
    root = { id: "default", fullPath: tempDir };
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it("reads PDF text as deterministic chunks with page metadata", async () => {
    const sourcePath = path.join(tempDir, "manual.pdf");
    await fs.writeFile(sourcePath, "fixture bytes");

    const chunks = await parsePdfSource(
      { ok: true, root, fullPath: sourcePath },
      {
        now: () => new Date("2026-07-01T01:00:00.000Z"),
        extractText: async () => ({
          text: "Page one text.\n\nPage two text.",
          pages: [
            { num: 1, text: "Page one text." },
            { num: 2, text: "Page two text." }
          ]
        })
      }
    );

    expect(chunks).toEqual([
      expect.objectContaining({
        chunkId: expect.stringMatching(/-0000$/),
        fullPath: sourcePath,
        fileType: "pdf",
        page: 1,
        textExcerpt: "Page one text.",
        createdAt: "2026-07-01T01:00:00.000Z",
        updatedAt: "2026-07-01T01:00:00.000Z"
      }),
      expect.objectContaining({
        chunkId: expect.stringMatching(/-0001$/),
        page: 2,
        textExcerpt: "Page two text."
      })
    ]);
  });

  it("returns no chunks for unsupported file extensions", async () => {
    const sourcePath = path.join(tempDir, "manual.txt");
    await fs.writeFile(sourcePath, "not a pdf", "utf8");

    await expect(parsePdfSource({ ok: true, root, fullPath: sourcePath })).resolves.toEqual([]);
  });

  it("returns no chunks for empty PDF files without calling extractor", async () => {
    const sourcePath = path.join(tempDir, "empty.pdf");
    await fs.writeFile(sourcePath, Buffer.alloc(0));

    const chunks = await parsePdfSource(
      { ok: true, root, fullPath: sourcePath },
      { extractText: async () => { throw new Error("should not be called on empty buffer"); } }
    );

    expect(chunks).toEqual([]);
  });

  it("propagates extractor errors so the indexing service can record a skip", async () => {
    const sourcePath = path.join(tempDir, "corrupt.pdf");
    await fs.writeFile(sourcePath, "not a real pdf");

    await expect(
      parsePdfSource(
        { ok: true, root, fullPath: sourcePath },
        { extractText: async () => { throw new Error("Invalid PDF structure"); } }
      )
    ).rejects.toThrow("Invalid PDF structure");
  });
});
