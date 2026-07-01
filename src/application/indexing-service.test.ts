import path from "node:path";
import { describe, expect, it } from "vitest";
import { indexKnowledgeRoot } from "./indexing-service";
import type { KnowledgeIndexWriter, KnowledgeRootStatusChecker, KnowledgeSourceScanner, OperationalLogger, SourceParser } from "@/src/domain/ports";
import type { KnowledgeRoot, SourceChunk } from "@/src/domain/types";

describe("indexing service", () => {
  const root: KnowledgeRoot = {
    id: "default",
    fullPath: path.resolve("C:/repo/ford-training/knowledge-folders/default")
  };
  const readablePath = path.join(root.fullPath, "guides", "intro.md");
  const secondReadablePath = path.join(root.fullPath, "notes.md");

  it("indexes readable markdown chunks and writes deterministic index state", async () => {
    const writes: unknown[] = [];
    const logs: unknown[] = [];
    const result = await indexKnowledgeRoot(root, {
      now: () => new Date("2026-07-01T01:00:00.000Z"),
      rootStatusChecker: okRootStatusChecker(),
      scanner: scannerFor([readablePath]),
      parser: parserFor({
        [readablePath]: [
          chunk(readablePath, 0, "Welcome to the training guide.", "2026-07-01T00:00:00.000Z")
        ]
      }),
      writer: writerFor(writes),
      logger: loggerFor(logs)
    });

    expect(result).toEqual({
      generatedAt: "2026-07-01T01:00:00.000Z",
      root,
      chunks: [
        expect.objectContaining({
          chunkId: expect.stringMatching(/^[a-f0-9]{16}-0000$/),
          sourceId: expect.stringMatching(/^[a-f0-9]{16}$/),
          fullPath: readablePath,
          fileType: "markdown",
          textExcerpt: "Welcome to the training guide."
        })
      ],
      skippedSources: [],
      scannedCount: 1,
      indexedSourceCount: 1
    });
    expect(writes).toEqual([result]);
  });

  it("skips unreadable files and continues indexing other readable files", async () => {
    const result = await indexKnowledgeRoot(root, {
      now: () => new Date("2026-07-01T01:00:00.000Z"),
      rootStatusChecker: okRootStatusChecker(),
      scanner: scannerFor([readablePath, secondReadablePath]),
      parser: parserFor(
        {
          [secondReadablePath]: [
            chunk(secondReadablePath, 0, "The second file still indexes.", "2026-07-01T00:00:00.000Z")
          ]
        },
        readablePath
      ),
      writer: writerFor([])
    });

    expect(result.chunks).toHaveLength(1);
    expect(result.chunks[0].fullPath).toBe(secondReadablePath);
    expect(result.skippedSources).toEqual([
      {
        fullPath: readablePath,
        reason: "read failed"
      }
    ]);
    expect(result.scannedCount).toBe(2);
    expect(result.indexedSourceCount).toBe(1);
  });

  it("logs skipped sources without document content", async () => {
    const logs: unknown[] = [];

    await indexKnowledgeRoot(root, {
      now: () => new Date("2026-07-01T01:00:00.000Z"),
      rootStatusChecker: okRootStatusChecker(),
      scanner: scannerFor([readablePath]),
      parser: parserFor({}, readablePath),
      writer: writerFor([]),
      logger: loggerFor(logs)
    });

    expect(logs).toContainEqual({
      event: "knowledge_source_skipped",
      metadata: {
        fullPath: readablePath,
        reason: "read failed"
      }
    });
  });

  it("skips scanning when the knowledge root status is not ok", async () => {
    const logs: unknown[] = [];
    const result = await indexKnowledgeRoot(root, {
      now: () => new Date("2026-07-01T01:00:00.000Z"),
      rootStatusChecker: {
        check: async () => ({
          ok: false,
          root,
          error: { code: "missing_folder", message: "Knowledge folder is missing" }
        })
      },
      scanner: {
        scan: async () => {
          throw new Error("scanner should not run");
        }
      },
      parser: parserFor({}),
      writer: writerFor([]),
      logger: loggerFor(logs)
    });

    expect(result.chunks).toEqual([]);
    expect(result.skippedSources).toEqual([{ fullPath: root.fullPath, reason: "missing_folder" }]);
    expect(result.scannedCount).toBe(0);
    expect(result.indexedSourceCount).toBe(0);
    expect(logs).toEqual([
      {
        event: "knowledge_source_skipped",
        metadata: {
          fullPath: root.fullPath,
          reason: "missing_folder"
        }
      }
    ]);
  });

  it("ignores rejected guarded paths from the scanner", async () => {
    const outsidePath = path.resolve("C:/repo/ford-training/private.md");
    const result = await indexKnowledgeRoot(root, {
      now: () => new Date("2026-07-01T01:00:00.000Z"),
      rootStatusChecker: okRootStatusChecker(),
      scanner: {
        scan: async () => [
          { ok: false, root, rejectedPath: outsidePath, reason: "outside_knowledge_root" },
          { ok: true, root, fullPath: readablePath }
        ]
      },
      parser: parserFor({
        [readablePath]: [chunk(readablePath, 0, "Safe source.", "2026-07-01T00:00:00.000Z")]
      }),
      writer: writerFor([])
    });

    expect(result.chunks).toHaveLength(1);
    expect(result.skippedSources).toContainEqual({
      fullPath: outsidePath,
      reason: "outside_knowledge_root"
    });
    expect(result.scannedCount).toBe(2);
    expect(result.indexedSourceCount).toBe(1);
  });

  it("emits indexing_complete info log with correct counts after successful indexing", async () => {
    const logs: unknown[] = [];
    await indexKnowledgeRoot(root, {
      now: () => new Date("2026-07-01T01:00:00.000Z"),
      rootStatusChecker: okRootStatusChecker(),
      scanner: scannerFor([readablePath, secondReadablePath]),
      parser: parserFor({
        [readablePath]: [chunk(readablePath, 0, "First file.", "2026-07-01T00:00:00.000Z")],
        [secondReadablePath]: [chunk(secondReadablePath, 0, "Second file.", "2026-07-01T00:00:00.000Z")]
      }),
      writer: writerFor([]),
      logger: loggerFor(logs)
    });

    expect(logs).toContainEqual({
      event: "indexing_complete",
      metadata: {
        rootPath: root.fullPath,
        scannedCount: 2,
        indexedSourceCount: 2,
        skippedCount: 0,
        generatedAt: "2026-07-01T01:00:00.000Z"
      }
    });
  });

  it("indexing_complete log reflects correct skipped count when a parser fails", async () => {
    const logs: unknown[] = [];
    await indexKnowledgeRoot(root, {
      now: () => new Date("2026-07-01T01:00:00.000Z"),
      rootStatusChecker: okRootStatusChecker(),
      scanner: scannerFor([readablePath, secondReadablePath]),
      parser: parserFor(
        { [secondReadablePath]: [chunk(secondReadablePath, 0, "Good file.", "2026-07-01T00:00:00.000Z")] },
        readablePath
      ),
      writer: writerFor([]),
      logger: loggerFor(logs)
    });

    expect(logs).toContainEqual({
      event: "indexing_complete",
      metadata: {
        rootPath: root.fullPath,
        scannedCount: 2,
        indexedSourceCount: 1,
        skippedCount: 1,
        generatedAt: "2026-07-01T01:00:00.000Z"
      }
    });
  });

  it("counts a source as indexed even when parser returns no chunks", async () => {
    const result = await indexKnowledgeRoot(root, {
      now: () => new Date("2026-07-01T01:00:00.000Z"),
      rootStatusChecker: okRootStatusChecker(),
      scanner: scannerFor([readablePath]),
      parser: parserFor({ [readablePath]: [] }),
      writer: writerFor([])
    });

    expect(result.scannedCount).toBe(1);
    expect(result.indexedSourceCount).toBe(1);
    expect(result.skippedSources).toHaveLength(0);
  });

  it("does not emit indexing_complete when root is unavailable", async () => {
    const logs: unknown[] = [];
    await indexKnowledgeRoot(root, {
      now: () => new Date("2026-07-01T01:00:00.000Z"),
      rootStatusChecker: {
        check: async () => ({
          ok: false,
          root,
          error: { code: "missing_folder", message: "Knowledge folder is missing" }
        })
      },
      scanner: { scan: async () => [] },
      parser: parserFor({}),
      writer: writerFor([]),
      logger: loggerFor(logs)
    });

    const completionLogs = logs.filter((l) => (l as { event: string }).event === "indexing_complete");
    expect(completionLogs).toHaveLength(0);
  });

  function scannerFor(paths: string[]): KnowledgeSourceScanner {
    return {
      scan: async () => paths.map((fullPath) => ({ ok: true, root, fullPath }))
    };
  }

  function parserFor(chunksByPath: Record<string, SourceChunk[]>, unreadablePath?: string): SourceParser {
    return {
      parse: async (source) => {
        if (source.fullPath === unreadablePath) {
          throw new Error("read failed");
        }

        return chunksByPath[source.fullPath] ?? [];
      }
    };
  }

  function writerFor(writes: unknown[]): KnowledgeIndexWriter {
    return {
      write: async (index) => {
        writes.push(index);
      }
    };
  }

  function loggerFor(logs: unknown[]): OperationalLogger {
    return {
      warn: (event, metadata) => {
        logs.push({ event, metadata });
      },
      info: (event, metadata) => {
        logs.push({ event, metadata });
      }
    };
  }

  function okRootStatusChecker(): KnowledgeRootStatusChecker {
    return {
      check: async (checkedRoot) => ({ ok: true, root: checkedRoot })
    };
  }

  function chunk(fullPath: string, ordinal: number, textExcerpt: string, timestamp: string): SourceChunk {
    const sourceId = fullPath.includes("notes") ? "f7281ef87fd748ce" : "395b6a5aa5e7c97c";

    return {
      chunkId: `${sourceId}-${ordinal.toString().padStart(4, "0")}`,
      sourceId,
      fullPath,
      fileType: "markdown",
      textExcerpt,
      createdAt: timestamp,
      updatedAt: timestamp
    };
  }
});
