import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { describe, expect, it } from "vitest";
import { createJsonIndexReader } from "./json-index-reader";
import type { KnowledgeIndex } from "@/src/domain/types";

describe("json-index-reader", () => {
  const root = {
    id: "default",
    fullPath: path.resolve("C:/repo/ford-training/knowledge-folders/default")
  };

  const validIndex: KnowledgeIndex = {
    generatedAt: "2026-07-01T00:00:00.000Z",
    root,
    chunks: [
      {
        chunkId: "abc123-0000",
        sourceId: "abc123",
        fullPath: path.join(root.fullPath, "guide.md"),
        fileType: "markdown",
        textExcerpt: "Welcome to the guide.",
        createdAt: "2026-07-01T00:00:00.000Z",
        updatedAt: "2026-07-01T00:00:00.000Z"
      }
    ],
    skippedSources: [],
    scannedCount: 1,
    indexedSourceCount: 1
  };

  it("reads and parses a valid index.json file", async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "ford-index-reader-test-"));
    const indexPath = path.join(tmpDir, "index.json");
    await fs.writeFile(indexPath, JSON.stringify(validIndex, null, 2), "utf8");

    try {
      const reader = createJsonIndexReader(indexPath);
      const result = await reader.read();
      expect(result).toEqual(validIndex);
    } finally {
      await fs.rm(tmpDir, { recursive: true });
    }
  });

  it("throws when index file does not exist", async () => {
    const reader = createJsonIndexReader("/nonexistent/path/index.json");
    await expect(reader.read()).rejects.toThrow();
  });

  it("throws when index file contains invalid JSON", async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "ford-index-reader-test-"));
    const indexPath = path.join(tmpDir, "index.json");
    await fs.writeFile(indexPath, "{ not valid json }", "utf8");

    try {
      const reader = createJsonIndexReader(indexPath);
      await expect(reader.read()).rejects.toThrow();
    } finally {
      await fs.rm(tmpDir, { recursive: true });
    }
  });
});
