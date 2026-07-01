import { describe, expect, it } from "vitest";
import { generateAnswer } from "./chat-service";
import type {
  GeminiAdapter,
  GeminiGenerateResult,
  KnowledgeIndex,
  KnowledgeIndexReader,
  OperationalLogger,
  PromptLoadResult,
  PromptLoader
} from "@/src/domain/ports";
import type { SourceChunk } from "@/src/domain/types";
import path from "path";

const root = { id: "default", fullPath: "/knowledge-folders/default" };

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

function loaderFor(content: string, layerCount = 1): PromptLoader {
  return { load: async (): Promise<PromptLoadResult> => ({ composedPrompt: content, layerCount }) };
}

function failingLoader(message = "Cannot read prompt folder: guard-rail"): PromptLoader {
  return {
    load: async () => {
      throw new Error(message);
    }
  };
}

function adapterFor(text: string): GeminiAdapter {
  return { generate: async (): Promise<GeminiGenerateResult> => ({ ok: true, text }) };
}

function failingAdapter(code: "gemini_config" | "gemini_call", message: string): GeminiAdapter {
  return { generate: async (): Promise<GeminiGenerateResult> => ({ ok: false, code, message }) };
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

describe("chat-service", () => {
  describe("generateAnswer", () => {
    it("returns ok: true with answer, chunks, and promptReloaded on success", async () => {
      const chunks = [makeChunk("a", "Ford incident SLA policy details")];
      const result = await generateAnswer("What is the SLA policy?", {
        reader: readerFor(chunks),
        loader: loaderFor("You are an assistant."),
        gemini: adapterFor("SLA policy is 4 hours for P1.")
      });

      expect(result).toEqual({
        ok: true,
        answer: "SLA policy is 4 hours for P1.",
        chunks,
        promptReloaded: true
      });
    });

    it("returns ok: true with promptReloaded: false when prompt unchanged", async () => {
      const result = await generateAnswer("What is the SLA policy?", {
        reader: readerFor([makeChunk("a", "SLA details")]),
        loader: loaderFor("same prompt"),
        gemini: adapterFor("answer"),
        previousComposed: "same prompt"
      });

      expect(result).toMatchObject({ ok: true, promptReloaded: false });
    });

    it("returns ok: true with empty chunks when no relevant source found", async () => {
      const result = await generateAnswer("unrelated question xyz", {
        reader: readerFor([makeChunk("a", "Ford incident")]),
        loader: loaderFor("system prompt"),
        gemini: adapterFor("I cannot answer this.")
      });

      expect(result).toMatchObject({ ok: true, answer: "I cannot answer this." });
      if (result.ok) {
        expect(result.chunks).toEqual([]);
      }
    });

    it("propagates index_unavailable error from retrieval", async () => {
      const result = await generateAnswer("question", {
        reader: failingReader("index file missing"),
        loader: loaderFor("prompt"),
        gemini: adapterFor("answer")
      });

      expect(result).toEqual({ ok: false, code: "index_unavailable", message: "index file missing" });
    });

    it("propagates prompt_load error when loader throws", async () => {
      const result = await generateAnswer("question", {
        reader: readerFor([makeChunk("a", "text")]),
        loader: failingLoader("Cannot read prompt folder: guard-rail"),
        gemini: adapterFor("answer")
      });

      expect(result).toEqual({ ok: false, code: "prompt_load", message: "Cannot read prompt folder: guard-rail" });
    });

    it("propagates gemini_config error from Gemini adapter", async () => {
      const result = await generateAnswer("question", {
        reader: readerFor([makeChunk("a", "text")]),
        loader: loaderFor("prompt"),
        gemini: failingAdapter("gemini_config", "GEMINI_API_KEY is not set")
      });

      expect(result).toEqual({ ok: false, code: "gemini_config", message: "GEMINI_API_KEY is not set" });
    });

    it("propagates gemini_call error from Gemini adapter", async () => {
      const result = await generateAnswer("question", {
        reader: readerFor([makeChunk("a", "text")]),
        loader: loaderFor("prompt"),
        gemini: failingAdapter("gemini_call", "quota exceeded")
      });

      expect(result).toEqual({ ok: false, code: "gemini_call", message: "quota exceeded" });
    });

    it("logs answer_generated with retrievedCount and no sensitive data", async () => {
      const logs: unknown[] = [];
      const chunks = [makeChunk("a", "SLA details here"), makeChunk("b", "incident report here")];

      await generateAnswer("SLA incident", {
        reader: readerFor(chunks),
        loader: loaderFor("prompt"),
        gemini: adapterFor("answer"),
        logger: loggerFor(logs)
      });

      const generatedLog = (logs as Array<{ event: string; metadata: Record<string, unknown> }>).find(
        (l) => l.event === "answer_generated"
      );
      expect(generatedLog).toBeDefined();
      expect(generatedLog?.metadata).toMatchObject({ retrievedCount: 2 });
      expect(JSON.stringify(generatedLog?.metadata)).not.toContain("apiKey");
      expect(JSON.stringify(generatedLog?.metadata)).not.toContain("GEMINI");
    });

    it("does not log on error — no answer_generated event when gemini fails", async () => {
      const logs: unknown[] = [];

      await generateAnswer("question", {
        reader: readerFor([makeChunk("a", "text")]),
        loader: loaderFor("prompt"),
        gemini: failingAdapter("gemini_call", "error"),
        logger: loggerFor(logs)
      });

      const generatedLog = (logs as Array<{ event: string }>).find((l) => l.event === "answer_generated");
      expect(generatedLog).toBeUndefined();
    });

    it("logs answer_generation_failed with code and retrievedCount on Gemini failure (AC3)", async () => {
      const logs: unknown[] = [];
      const chunks = [makeChunk("a", "SLA text")];

      await generateAnswer("SLA question", {
        reader: readerFor(chunks),
        loader: loaderFor("prompt"),
        gemini: failingAdapter("gemini_call", "quota exceeded"),
        logger: loggerFor(logs)
      });

      const failLog = (logs as Array<{ event: string; metadata: Record<string, unknown> }>).find(
        (l) => l.event === "answer_generation_failed"
      );
      expect(failLog).toBeDefined();
      expect(failLog?.metadata).toMatchObject({ code: "gemini_call", retrievedCount: 1 });
      expect(JSON.stringify(failLog?.metadata)).not.toContain("quota exceeded");
    });

    it("logs answer_generation_failed with code gemini_config on config error", async () => {
      const logs: unknown[] = [];

      await generateAnswer("question", {
        reader: readerFor([makeChunk("a", "text")]),
        loader: loaderFor("prompt"),
        gemini: failingAdapter("gemini_config", "GEMINI_API_KEY is not set"),
        logger: loggerFor(logs)
      });

      const failLog = (logs as Array<{ event: string; metadata: Record<string, unknown> }>).find(
        (l) => l.event === "answer_generation_failed"
      );
      expect(failLog).toBeDefined();
      expect(failLog?.metadata).toMatchObject({ code: "gemini_config" });
    });
  });
});
