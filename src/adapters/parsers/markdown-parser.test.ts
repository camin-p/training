import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseMarkdownSource } from "./markdown-parser";
import type { KnowledgeRoot } from "@/src/domain/types";

describe("markdown parser", () => {
  let tempDir: string;
  let root: KnowledgeRoot;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "ford-training-markdown-"));
    root = { id: "default", fullPath: tempDir };
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it("reads markdown as deterministic source chunks with required metadata", async () => {
    const sourcePath = path.join(tempDir, "guide.md");
    await fs.writeFile(sourcePath, "# Guide\n\nFirst paragraph.\n\nSecond paragraph.", "utf8");

    const chunks = await parseMarkdownSource(
      { ok: true, root, fullPath: sourcePath },
      { now: () => new Date("2026-07-01T01:00:00.000Z"), maxChunkLength: 30 }
    );

    expect(chunks).toEqual([
      expect.objectContaining({
        chunkId: expect.stringMatching(/-0000$/),
        sourceId: expect.any(String),
        fullPath: sourcePath,
        fileType: "markdown",
        textExcerpt: "# Guide\n\nFirst paragraph.",
        createdAt: "2026-07-01T01:00:00.000Z",
        updatedAt: "2026-07-01T01:00:00.000Z"
      }),
      expect.objectContaining({
        chunkId: expect.stringMatching(/-0001$/),
        textExcerpt: "Second paragraph."
      })
    ]);
  });

  it("returns no chunks for unsupported file extensions", async () => {
    const sourcePath = path.join(tempDir, "image.png");
    await fs.writeFile(sourcePath, "not markdown", "utf8");

    await expect(parseMarkdownSource({ ok: true, root, fullPath: sourcePath })).resolves.toEqual([]);
  });

  it("rejects non-positive chunk lengths instead of hanging", async () => {
    const sourcePath = path.join(tempDir, "guide.md");
    await fs.writeFile(sourcePath, "A long paragraph that should not hang.", "utf8");

    await expect(parseMarkdownSource({ ok: true, root, fullPath: sourcePath }, { maxChunkLength: 0 })).rejects.toThrow(
      "maxChunkLength must be greater than 0"
    );
  });

  it("generates deterministic IDs for the same input path and content", async () => {
    const sourcePath = path.join(tempDir, "guide.md");
    await fs.writeFile(sourcePath, "Stable content.", "utf8");

    const first = await parseMarkdownSource(
      { ok: true, root, fullPath: sourcePath },
      { now: () => new Date("2026-07-01T01:00:00.000Z") }
    );
    const second = await parseMarkdownSource(
      { ok: true, root, fullPath: sourcePath },
      { now: () => new Date("2026-07-01T01:00:00.000Z") }
    );

    expect(second).toEqual(first);
  });
});
