import { describe, expect, it } from "vitest";
import { generateAnswer, INSUFFICIENT_GROUNDING_MARKER } from "./chat-service";
import type {
  GeminiAdapter,
  GeminiGenerateResult,
  KnowledgeIndexReader,
  OperationalLogger,
  PromptLoadResult,
  PromptLoader,
  Tracer
} from "@/src/domain/ports";
import type { KnowledgeIndex, SourceChunk } from "@/src/domain/types";
import path from "path";

function sequenceAdapter(responses: GeminiGenerateResult[]): GeminiAdapter {
  let i = 0;
  return { generate: async (): Promise<GeminiGenerateResult> => responses[i++] };
}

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

function recordingTracer(records: unknown[]): Tracer {
  return {
    active: async (name, type, attributes, fn) => {
      const updates: unknown[] = [];
      records.push({ name, type, attributes, updates });
      return fn({ update: (update) => updates.push(update) });
    },
    flush: async () => undefined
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

    it("returns unsupported no_relevant_source when retrieval finds no matching chunks", async () => {
      const result = await generateAnswer("unrelated question xyz", {
        reader: readerFor([makeChunk("a", "Ford incident")]),
        loader: loaderFor("system prompt"),
        gemini: adapterFor("I cannot answer this.")
      });

      expect(result).toMatchObject({ ok: true, unsupported: { reason: "no_relevant_source" } });
      if (result.ok && "unsupported" in result) {
        expect(result.chunks).toEqual([]);
      }
    });

    it("does not call Gemini when chunks are empty (no_relevant_source)", async () => {
      const result = await generateAnswer("unrelated question xyz", {
        reader: readerFor([makeChunk("a", "Ford incident")]),
        loader: loaderFor("system prompt"),
        gemini: failingAdapter("gemini_call", "should not be called")
      });

      expect(result).toMatchObject({ ok: true, unsupported: { reason: "no_relevant_source" } });
    });

    it("returns unsupported insufficient_grounding when Gemini text starts with marker", async () => {
      const chunks = [makeChunk("a", "SLA policy and incident details")];
      const result = await generateAnswer("SLA policy question", {
        reader: readerFor(chunks),
        loader: loaderFor("system prompt"),
        gemini: adapterFor(`${INSUFFICIENT_GROUNDING_MARKER} The documents do not mention SLA details.`)
      });

      expect(result).toMatchObject({
        ok: true,
        unsupported: {
          reason: "insufficient_grounding",
          message: "The documents do not mention SLA details."
        }
      });
    });

    it("includes retrieved chunks in insufficient_grounding result", async () => {
      const chunks = [makeChunk("a", "SLA policy and incident details")];
      const result = await generateAnswer("SLA policy question", {
        reader: readerFor(chunks),
        loader: loaderFor("system prompt"),
        gemini: adapterFor(`${INSUFFICIENT_GROUNDING_MARKER} Cannot answer.`)
      });

      if (result.ok && "unsupported" in result) {
        expect(result.chunks).toEqual(chunks);
      }
    });

    it("falls back to default message when text after marker is empty", async () => {
      const chunks = [makeChunk("a", "SLA policy and incident details")];
      const result = await generateAnswer("SLA policy question", {
        reader: readerFor(chunks),
        loader: loaderFor("system prompt"),
        gemini: adapterFor(INSUFFICIENT_GROUNDING_MARKER)
      });

      expect(result).toMatchObject({
        ok: true,
        unsupported: { reason: "insufficient_grounding" }
      });
      if (result.ok && result.unsupported) {
        expect(result.unsupported.message.length).toBeGreaterThan(0);
      }
    });

    it("logs unsupported_answer with reason and retrievedCount for no_relevant_source", async () => {
      const logs: unknown[] = [];
      await generateAnswer("unrelated question xyz", {
        reader: readerFor([makeChunk("a", "Ford incident")]),
        loader: loaderFor("system prompt"),
        gemini: adapterFor("answer"),
        logger: loggerFor(logs)
      });

      const unsupportedLog = (logs as Array<{ event: string; metadata: Record<string, unknown> }>).find(
        (l) => l.event === "unsupported_answer"
      );
      expect(unsupportedLog).toBeDefined();
      expect(unsupportedLog?.metadata).toMatchObject({ reason: "no_relevant_source", retrievedCount: 0 });
      expect(JSON.stringify(unsupportedLog?.metadata)).not.toContain("unrelated question");
    });

    it("does not call prompt loader when chunks are empty (no_relevant_source)", async () => {
      const result = await generateAnswer("unrelated question xyz", {
        reader: readerFor([makeChunk("a", "Ford incident")]),
        loader: failingLoader("should not be called"),
        gemini: adapterFor("answer")
      });

      expect(result).toMatchObject({ ok: true, unsupported: { reason: "no_relevant_source" } });
    });

    it("passes through as normal answer when marker is present but not at start", async () => {
      const chunks = [makeChunk("a", "SLA policy and incident details")];
      const result = await generateAnswer("SLA policy question", {
        reader: readerFor(chunks),
        loader: loaderFor("system prompt"),
        gemini: adapterFor(`Some preamble. ${INSUFFICIENT_GROUNDING_MARKER} not enough info`)
      });

      expect(result).toMatchObject({ ok: true, answer: `Some preamble. ${INSUFFICIENT_GROUNDING_MARKER} not enough info` });
    });

    it("logs unsupported_answer with reason and retrievedCount for insufficient_grounding", async () => {
      const logs: unknown[] = [];
      const chunks = [makeChunk("a", "SLA policy and incident details")];
      await generateAnswer("SLA policy question", {
        reader: readerFor(chunks),
        loader: loaderFor("system prompt"),
        gemini: adapterFor(`${INSUFFICIENT_GROUNDING_MARKER} Cannot answer.`),
        logger: loggerFor(logs)
      });

      const unsupportedLog = (logs as Array<{ event: string; metadata: Record<string, unknown> }>).find(
        (l) => l.event === "unsupported_answer"
      );
      expect(unsupportedLog).toBeDefined();
      expect(unsupportedLog?.metadata).toMatchObject({ reason: "insufficient_grounding", retrievedCount: 1 });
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
        reader: readerFor([makeChunk("a", "question related content")]),
        loader: failingLoader("Cannot read prompt folder: guard-rail"),
        gemini: adapterFor("answer")
      });

      expect(result).toEqual({ ok: false, code: "prompt_load", message: "Cannot read prompt folder: guard-rail" });
    });

    it("propagates gemini_config error from Gemini adapter", async () => {
      const result = await generateAnswer("question", {
        reader: readerFor([makeChunk("a", "question related content")]),
        loader: loaderFor("prompt"),
        gemini: failingAdapter("gemini_config", "GEMINI_API_KEY is not set")
      });

      expect(result).toEqual({ ok: false, code: "gemini_config", message: "GEMINI_API_KEY is not set" });
    });

    it("propagates gemini_call error from Gemini adapter", async () => {
      const result = await generateAnswer("question", {
        reader: readerFor([makeChunk("a", "question related content")]),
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
        reader: readerFor([makeChunk("a", "question related content")]),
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
        reader: readerFor([makeChunk("a", "question related content")]),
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

    // Validation + repair path tests (story 3.5)

    it("returns ok: true with repaired answer when first Gemini returns inline refusal and repair succeeds", async () => {
      const chunks = [makeChunk("a", "SLA policy and incident details")];
      const result = await generateAnswer("SLA policy question", {
        reader: readerFor(chunks),
        loader: loaderFor("system prompt"),
        gemini: sequenceAdapter([
          { ok: true, text: "I cannot answer this question." },
          { ok: true, text: "The SLA is 4 hours for P1." }
        ])
      });

      expect(result).toMatchObject({ ok: true, answer: "The SLA is 4 hours for P1." });
    });

    it("returns ok: true with repaired answer when first Gemini returns empty string and repair succeeds", async () => {
      const chunks = [makeChunk("a", "SLA policy and incident details")];
      const result = await generateAnswer("SLA policy question", {
        reader: readerFor(chunks),
        loader: loaderFor("system prompt"),
        gemini: sequenceAdapter([
          { ok: true, text: "" },
          { ok: true, text: "The SLA is 4 hours for P1." }
        ])
      });

      expect(result).toMatchObject({ ok: true, answer: "The SLA is 4 hours for P1." });
    });

    it("returns validation_failed when first Gemini returns inline refusal and repair Gemini fails", async () => {
      const chunks = [makeChunk("a", "SLA policy and incident details")];
      const result = await generateAnswer("SLA policy question", {
        reader: readerFor(chunks),
        loader: loaderFor("system prompt"),
        gemini: sequenceAdapter([
          { ok: true, text: "I cannot answer this question." },
          { ok: false, code: "gemini_call", message: "quota exceeded" }
        ])
      });

      expect(result).toEqual({ ok: false, code: "validation_failed", message: expect.stringContaining("repair attempt encountered an error") });
    });

    it("returns validation_failed when repair Gemini returns INSUFFICIENT_GROUNDING marker", async () => {
      const chunks = [makeChunk("a", "SLA policy and incident details")];
      const result = await generateAnswer("SLA policy question", {
        reader: readerFor(chunks),
        loader: loaderFor("system prompt"),
        gemini: sequenceAdapter([
          { ok: true, text: "I cannot answer this question." },
          { ok: true, text: `${INSUFFICIENT_GROUNDING_MARKER} Cannot confirm from sources.` }
        ])
      });

      expect(result).toEqual({ ok: false, code: "validation_failed", message: expect.stringContaining("repair returned an unsupported response") });
    });

    it("returns validation_failed when repair Gemini also returns inline refusal (repair still invalid)", async () => {
      const chunks = [makeChunk("a", "SLA policy and incident details")];
      const result = await generateAnswer("SLA policy question", {
        reader: readerFor(chunks),
        loader: loaderFor("system prompt"),
        gemini: sequenceAdapter([
          { ok: true, text: "I cannot answer this question." },
          { ok: true, text: "I am unable to provide an answer." }
        ])
      });

      expect(result).toEqual({ ok: false, code: "validation_failed", message: expect.stringContaining("failed validation after the repair attempt") });
    });

    it("makes exactly one repair call when first validation fails and repair succeeds", async () => {
      let callCount = 0;
      const countingGemini: GeminiAdapter = {
        generate: async (): Promise<GeminiGenerateResult> => {
          callCount++;
          if (callCount === 1) return { ok: true, text: "I cannot answer this question." };
          return { ok: true, text: "The SLA is 4 hours for P1." };
        }
      };

      const chunks = [makeChunk("a", "SLA policy and incident details")];
      await generateAnswer("SLA policy question", {
        reader: readerFor(chunks),
        loader: loaderFor("system prompt"),
        gemini: countingGemini
      });

      expect(callCount).toBe(2);
    });

    it("makes exactly one repair call even when repair also fails validation", async () => {
      let callCount = 0;
      const countingGemini: GeminiAdapter = {
        generate: async (): Promise<GeminiGenerateResult> => {
          callCount++;
          return { ok: true, text: "I cannot answer this question." };
        }
      };

      const chunks = [makeChunk("a", "SLA policy and incident details")];
      await generateAnswer("SLA policy question", {
        reader: readerFor(chunks),
        loader: loaderFor("system prompt"),
        gemini: countingGemini
      });

      expect(callCount).toBe(2);
    });

    it("logs validation_failed with reason repair_gemini_error when repair Gemini call fails", async () => {
      const logs: unknown[] = [];
      const chunks = [makeChunk("a", "SLA policy and incident details")];

      await generateAnswer("SLA policy question", {
        reader: readerFor(chunks),
        loader: loaderFor("system prompt"),
        gemini: sequenceAdapter([
          { ok: true, text: "I cannot answer this question." },
          { ok: false, code: "gemini_call", message: "quota exceeded" }
        ]),
        logger: loggerFor(logs)
      });

      const failLog = (logs as Array<{ event: string; metadata: Record<string, unknown> }>).find(
        (l) => l.event === "validation_failed"
      );
      expect(failLog).toBeDefined();
      expect(failLog?.metadata).toMatchObject({ reason: "repair_gemini_error", retrievedCount: 1 });
    });

    it("logs validation_failed with reason repair_returned_marker when repair returns INSUFFICIENT_GROUNDING", async () => {
      const logs: unknown[] = [];
      const chunks = [makeChunk("a", "SLA policy and incident details")];

      await generateAnswer("SLA policy question", {
        reader: readerFor(chunks),
        loader: loaderFor("system prompt"),
        gemini: sequenceAdapter([
          { ok: true, text: "I cannot answer this question." },
          { ok: true, text: `${INSUFFICIENT_GROUNDING_MARKER} Cannot confirm from sources.` }
        ]),
        logger: loggerFor(logs)
      });

      const failLog = (logs as Array<{ event: string; metadata: Record<string, unknown> }>).find(
        (l) => l.event === "validation_failed"
      );
      expect(failLog).toBeDefined();
      expect(failLog?.metadata).toMatchObject({ reason: "repair_returned_marker", retrievedCount: 1 });
    });

    it("logs validation_failed with reason and retrievedCount when repair fails validation", async () => {
      const logs: unknown[] = [];
      const chunks = [makeChunk("a", "SLA policy and incident details")];

      await generateAnswer("SLA policy question", {
        reader: readerFor(chunks),
        loader: loaderFor("system prompt"),
        gemini: sequenceAdapter([
          { ok: true, text: "I cannot answer this question." },
          { ok: true, text: "I am unable to provide an answer." }
        ]),
        logger: loggerFor(logs)
      });

      const failLog = (logs as Array<{ event: string; metadata: Record<string, unknown> }>).find(
        (l) => l.event === "validation_failed"
      );
      expect(failLog).toBeDefined();
      expect(failLog?.metadata).toMatchObject({ reason: "repair_still_invalid", retrievedCount: 1 });
    });

    it("logs answer_generated with repaired: true when repair succeeds", async () => {
      const logs: unknown[] = [];
      const chunks = [makeChunk("a", "SLA policy and incident details")];

      await generateAnswer("SLA policy question", {
        reader: readerFor(chunks),
        loader: loaderFor("system prompt"),
        gemini: sequenceAdapter([
          { ok: true, text: "I cannot answer this question." },
          { ok: true, text: "The SLA is 4 hours for P1." }
        ]),
        logger: loggerFor(logs)
      });

      const generatedLog = (logs as Array<{ event: string; metadata: Record<string, unknown> }>).find(
        (l) => l.event === "answer_generated"
      );
      expect(generatedLog).toBeDefined();
      expect(generatedLog?.metadata).toMatchObject({ retrievedCount: 1, repaired: true });
    });

    it("passes imageParts to gemini.generate when provided", async () => {
      const chunks = [makeChunk("a", "Ford incident SLA policy details")];
      const capturedArgs: unknown[] = [];
      const capturingAdapter: GeminiAdapter = {
        generate: async (prompt, imageParts) => {
          capturedArgs.push({ prompt, imageParts });
          return { ok: true, text: "Answer with image context." };
        }
      };
      const imageParts = [{ mimeType: "image/jpeg", data: Buffer.from("fake-image") }];

      await generateAnswer("What is the SLA incident policy?", {
        reader: readerFor(chunks),
        loader: loaderFor("system prompt"),
        gemini: capturingAdapter,
        imageParts
      });

      expect(capturedArgs.length).toBeGreaterThan(0);
      expect((capturedArgs[0] as { imageParts: unknown }).imageParts).toEqual(imageParts);
    });

    it("pre-analyzes attached image patterns and augments retrieval before answering", async () => {
      const capturedPrompts: string[] = [];
      const capturedImageParts: unknown[] = [];
      const capturingAdapter: GeminiAdapter = {
        generate: async (prompt, imageParts): Promise<GeminiGenerateResult> => {
          capturedPrompts.push(prompt);
          capturedImageParts.push(imageParts);
          if (capturedPrompts.length === 1) {
            return {
              ok: true,
              text: "API 429/min rate limit responses, 3 burst waves, 100/min alert threshold, rate limit tuned 10:05, INC-0008"
            };
          }
          return { ok: true, text: "This graph pattern matches INC-0008." };
        }
      };
      const imageParts = [{ mimeType: "image/png", data: Buffer.from("fake-image") }];
      const incidentChunk = makeChunk(
        "inc-0008",
        "API 429/min rate limit responses evidence shows 3 burst waves, 100/min alert threshold, and rate limit tuned 10:05."
      );

      const result = await generateAnswer("กราฟนี้ ตรงกับ incident ไหน", {
        reader: readerFor([makeChunk("unrelated", "payment incident outage"), incidentChunk]),
        loader: loaderFor("system prompt"),
        gemini: capturingAdapter,
        imageParts
      });

      expect(result).toMatchObject({ ok: true, answer: "This graph pattern matches INC-0008." });
      if (result.ok && "answer" in result) {
        expect(result.chunks[0]).toEqual(incidentChunk);
      }
      expect(capturedPrompts[0]).toContain("Analyze the attached incident graph only for retrieval keywords");
      expect(capturedPrompts[1]).toContain("## Attached Graph Pattern Analysis");
      expect(capturedPrompts[1]).toContain("3 burst waves");
      expect(capturedPrompts[1]).not.toContain("INC-0008");
      expect(capturedImageParts).toEqual([imageParts, imageParts]);
    });

    it("returns gemini_call when image pattern pre-analysis fails", async () => {
      const result = await generateAnswer("กราฟนี้ ตรงกับ incident ไหน", {
        reader: readerFor([makeChunk("inc-0008", "API 429/min 3 burst waves")]),
        loader: loaderFor("system prompt"),
        gemini: failingAdapter("gemini_call", "image analysis failed"),
        imageParts: [{ mimeType: "image/png", data: Buffer.from("fake-image") }]
      });

      expect(result).toEqual({ ok: false, code: "gemini_call", message: "image analysis failed" });
    });

    it("traces the RAG pipeline with counts instead of full prompt or source text", async () => {
      const records: unknown[] = [];
      const sensitivePrompt = "system prompt with confidential instructions";
      const sensitiveSource = "SLA incident source excerpt with private operational detail";

      await generateAnswer("SLA incident", {
        reader: readerFor([makeChunk("a", sensitiveSource)]),
        loader: loaderFor(sensitivePrompt),
        gemini: adapterFor("The SLA is 4 hours for P1."),
        tracer: recordingTracer(records),
        modelName: "gemini-2.5-flash",
        topK: 10
      });

      const serialized = JSON.stringify(records);
      expect(serialized).toContain("retrieve-relevant-chunks");
      expect(serialized).toContain("load-system-prompt");
      expect(serialized).toContain("generate-grounded-answer");
      expect(serialized).toContain("validate-answer");
      expect(serialized).toContain("retrievedCount");
      expect(serialized).not.toContain(sensitivePrompt);
      expect(serialized).not.toContain(sensitiveSource);
    });

    it("calls gemini.generate with undefined imageParts when none provided", async () => {
      const chunks = [makeChunk("a", "Ford incident SLA policy details")];
      const capturedArgs: unknown[] = [];
      const capturingAdapter: GeminiAdapter = {
        generate: async (prompt, imageParts) => {
          capturedArgs.push({ prompt, imageParts });
          return { ok: true, text: "Text-only answer." };
        }
      };

      await generateAnswer("What is the SLA incident policy?", {
        reader: readerFor(chunks),
        loader: loaderFor("system prompt"),
        gemini: capturingAdapter
      });

      expect(capturedArgs.length).toBeGreaterThan(0);
      expect((capturedArgs[0] as { imageParts: unknown }).imageParts).toBeUndefined();
    });
  });
});
