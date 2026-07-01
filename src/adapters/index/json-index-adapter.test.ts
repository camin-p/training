import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createJsonIndexWriter } from "./json-index-adapter";
import type { KnowledgeIndex, KnowledgeRoot } from "@/src/domain/types";

describe("json index adapter", () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "ford-training-index-"));
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it("writes generated index JSON under the configured index directory", async () => {
    const root: KnowledgeRoot = { id: "default", fullPath: path.join(tempDir, "knowledge-folders", "default") };
    const index: KnowledgeIndex = {
      generatedAt: "2026-07-01T01:00:00.000Z",
      root,
      chunks: [],
      skippedSources: [],
      scannedCount: 0,
      indexedSourceCount: 0
    };

    await createJsonIndexWriter(path.join(tempDir, ".cache", "knowledge-index")).write(index);

    await expect(fs.readFile(path.join(tempDir, ".cache", "knowledge-index", "index.json"), "utf8")).resolves.toBe(
      `${JSON.stringify(index, null, 2)}\n`
    );
  });
});
