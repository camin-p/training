import path from "node:path";
import { describe, expect, it } from "vitest";
import { retrieveRelevantChunks } from "./retrieval-service";
import type { KnowledgeIndexReader, OperationalLogger } from "@/src/domain/ports";
import type { KnowledgeIndex, KnowledgeRoot, SourceChunk } from "@/src/domain/types";

describe("retrieval service", () => {
  const root: KnowledgeRoot = {
    id: "default",
    fullPath: path.resolve("C:/repo/ford-training/knowledge-folders/default")
  };

  const chunkA = makeChunk("a", "The engine oil must be changed every 5000 km.");
  const chunkB = makeChunk("b", "Brake pads should be inspected annually.");
  const chunkC = makeChunk("c", "Engine air filter replacement is recommended every 20000 km.");

  it("returns relevant chunks when question words match textExcerpt", async () => {
    const result = await retrieveRelevantChunks("engine oil change", {
      reader: readerFor([chunkA, chunkB, chunkC])
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.chunks).toContainEqual(expect.objectContaining({ chunkId: "chunk-a" }));
  });

  it("returns ok:false with index_unavailable when reader throws", async () => {
    const result = await retrieveRelevantChunks("anything", {
      reader: failingReader("ENOENT: no such file")
    });

    expect(result).toEqual({
      ok: false,
      code: "index_unavailable",
      message: "ENOENT: no such file"
    });
  });

  it("returns ok:true with empty chunks when no chunks match", async () => {
    const result = await retrieveRelevantChunks("transmission fluid", {
      reader: readerFor([chunkA, chunkB, chunkC])
    });

    expect(result).toEqual({ ok: true, chunks: [] });
  });

  it("respects topK limit", async () => {
    const result = await retrieveRelevantChunks("engine km", {
      reader: readerFor([chunkA, chunkB, chunkC]),
      topK: 1
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.chunks).toHaveLength(1);
  });

  it("returns chunks sorted by relevance score descending", async () => {
    // chunkC matches "engine" and "km" (score 2); chunkA matches "engine" and "km" (score 2) and "oil" (score 1 extra)
    // chunkA: engine, oil, km => 3 matches for "engine oil km"
    // chunkC: engine, km => 2 matches for "engine oil km"
    const result = await retrieveRelevantChunks("engine oil km", {
      reader: readerFor([chunkA, chunkB, chunkC])
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.chunks[0].chunkId).toBe("chunk-a");
    expect(result.chunks[1].chunkId).toBe("chunk-c");
  });

  it("emits retrieval_complete log with correct counts", async () => {
    const logs: unknown[] = [];

    await retrieveRelevantChunks("engine oil", {
      reader: readerFor([chunkA, chunkB, chunkC]),
      logger: loggerFor(logs)
    });

    expect(logs).toContainEqual({
      event: "retrieval_complete",
      metadata: expect.objectContaining({
        retrievedCount: expect.any(Number),
        totalChunks: 3,
        question: "engine oil"
      })
    });
  });

  it("truncates question to 80 chars in log", async () => {
    const longQuestion = "a".repeat(100);
    const logs: unknown[] = [];

    await retrieveRelevantChunks(longQuestion, {
      reader: readerFor([chunkA]),
      logger: loggerFor(logs)
    });

    const log = (logs as Array<{ event: string; metadata: { question: string } }>).find(
      (l) => l.event === "retrieval_complete"
    );
    expect(log?.metadata.question).toHaveLength(80);
  });

  it("returns ok:true with empty chunks when index has no chunks at all", async () => {
    const result = await retrieveRelevantChunks("engine", {
      reader: readerFor([])
    });

    expect(result).toEqual({ ok: true, chunks: [] });
  });

  function readerFor(chunks: SourceChunk[]): KnowledgeIndexReader {
    const index: KnowledgeIndex = {
      generatedAt: "2026-07-01T00:00:00.000Z",
      root,
      chunks,
      skippedSources: [],
      scannedCount: chunks.length,
      indexedSourceCount: chunks.length
    };
    return { read: async () => index };
  }

  function failingReader(message: string): KnowledgeIndexReader {
    return {
      read: async () => {
        throw new Error(message);
      }
    };
  }

  function loggerFor(logs: unknown[]): OperationalLogger {
    return {
      warn: (event, metadata) => { logs.push({ event, metadata }); },
      info: (event, metadata) => { logs.push({ event, metadata }); }
    };
  }

  function makeChunk(id: string, textExcerpt: string): SourceChunk {
    return {
      chunkId: `chunk-${id}`,
      sourceId: `source-${id}`,
      fullPath: path.join(root.fullPath, `${id}.md`),
      fileType: "markdown",
      textExcerpt,
      createdAt: "2026-07-01T00:00:00.000Z",
      updatedAt: "2026-07-01T00:00:00.000Z"
    };
  }
});
