import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SourceChunk } from "@/src/domain/types";

const mocks = vi.hoisted(() => ({
  generateAnswer: vi.fn(),
  resolveGeminiConfig: vi.fn(),
  createGeminiAdapter: vi.fn(),
  createJsonIndexReader: vi.fn(),
  createConfiguredPromptLoader: vi.fn(),
  createLangfuseTracer: vi.fn()
}));

vi.mock("@/src/application/chat-service", () => ({
  generateAnswer: mocks.generateAnswer
}));

vi.mock("@/src/adapters/gemini/gemini-config", () => ({
  resolveGeminiConfig: mocks.resolveGeminiConfig
}));

vi.mock("@/src/adapters/gemini/gemini-adapter", () => ({
  createGeminiAdapter: mocks.createGeminiAdapter
}));

vi.mock("@/src/adapters/index/json-index-reader", () => ({
  createJsonIndexReader: mocks.createJsonIndexReader
}));

vi.mock("@/src/adapters/prompts/configured-prompt-loader", () => ({
  createConfiguredPromptLoader: mocks.createConfiguredPromptLoader
}));

vi.mock("@/src/adapters/langfuse/tracer", () => ({
  createLangfuseTracer: mocks.createLangfuseTracer
}));

import { POST } from "./route";

function makeRequest(body: unknown) {
  return new Request("http://localhost/api/agent/chat", {
    method: "POST",
    body: JSON.stringify(body)
  });
}

function makeChunk(overrides: Partial<SourceChunk> = {}): SourceChunk {
  return {
    chunkId: "chunk-1",
    sourceId: "source-1",
    fullPath: "C:/knowledge/policy.md",
    fileType: "markdown",
    textExcerpt: "SLA policy is 4 hours.",
    createdAt: "2026-07-01T00:00:00.000Z",
    updatedAt: "2026-07-01T00:00:00.000Z",
    ...overrides
  };
}

describe("POST /api/agent/chat", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.resolveGeminiConfig.mockReturnValue({
      ok: true,
      config: { apiKey: "test-key", model: "gemini-2.5-flash" }
    });
    mocks.createGeminiAdapter.mockReturnValue({ generate: vi.fn() });
    mocks.createJsonIndexReader.mockReturnValue({ read: vi.fn() });
    mocks.createConfiguredPromptLoader.mockResolvedValue({ load: vi.fn() });
    mocks.createLangfuseTracer.mockResolvedValue({
      active: async (_name: string, _type: string, _attributes: object, fn: (observation: { update: () => void }) => Promise<unknown>) =>
        fn({ update: () => undefined }),
      flush: vi.fn()
    });
    mocks.generateAnswer.mockResolvedValue({
      ok: true,
      answer: "The SLA is 4 hours.",
      chunks: [makeChunk({ section: "SLA" })],
      promptReloaded: false
    });
  });

  it("accepts non-empty plain-text questions and returns a grounded API envelope", async () => {
    const response = await POST(makeRequest({ question: "Where is the guide?", recentMessages: [] }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({
      ok: true,
      answer: "The SLA is 4 hours.",
      references: [{ fullPath: "C:/knowledge/policy.md", fileType: "markdown", section: "SLA" }],
      diagnostics: {
        retrievedCount: 1,
        promptReloaded: false
      }
    });
    expect(mocks.generateAnswer).toHaveBeenCalledWith(
      "Where is the guide?",
      expect.objectContaining({
        reader: expect.any(Object),
        loader: expect.any(Object),
        gemini: expect.any(Object),
        logger: expect.any(Object)
      })
    );
  });

  it("rejects empty questions with a typed error envelope", async () => {
    const response = await POST(makeRequest({ question: "   " }));
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.ok).toBe(false);
    expect(body.references).toEqual([]);
    expect(body.error).toEqual({
      code: "invalid_request",
      message: "Chat requests require a non-empty plain-text question."
    });
  });

  it("rejects malformed recent message context with a typed error envelope", async () => {
    const response = await POST(
      makeRequest({ question: "Where is the guide?", recentMessages: [{ role: "system", content: "x" }] })
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe("invalid_request");
  });

  it("uses provided recent messages without returning a saved conversation record", async () => {
    const response = await POST(
      makeRequest({
        question: "What changed?",
        recentMessages: [
          { role: "user", content: "First question" },
          { role: "assistant", content: "Request received." }
        ]
      })
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body).not.toHaveProperty("conversationId");
    expect(body).not.toHaveProperty("messages");
  });

  it("returns an unsupported envelope from the answer pipeline", async () => {
    mocks.generateAnswer.mockResolvedValueOnce({
      ok: true,
      unsupported: {
        reason: "no_relevant_source",
        message: "No relevant information was found."
      },
      chunks: []
    });

    const response = await POST(makeRequest({ question: "Unknown topic" }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({
      ok: true,
      references: [],
      unsupported: {
        reason: "no_relevant_source",
        message: "No relevant information was found."
      },
      diagnostics: {
        retrievedCount: 0
      }
    });
  });

  it("returns a gemini_config envelope when server configuration is missing", async () => {
    mocks.resolveGeminiConfig.mockReturnValueOnce({
      ok: false,
      code: "gemini_config",
      message: "GEMINI_API_KEY is not set"
    });

    const response = await POST(makeRequest({ question: "Where is the guide?" }));
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body).toEqual({
      ok: false,
      references: [],
      error: {
        code: "gemini_config",
        message: "GEMINI_API_KEY is not set"
      }
    });
    expect(mocks.generateAnswer).not.toHaveBeenCalled();
  });

  it("returns a typed error envelope when the answer pipeline fails", async () => {
    mocks.generateAnswer.mockResolvedValueOnce({
      ok: false,
      code: "validation_failed",
      message: "Answer failed validation after the repair attempt."
    });

    const response = await POST(makeRequest({ question: "Where is the guide?" }));
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body).toEqual({
      ok: false,
      references: [],
      error: {
        code: "validation_failed",
        message: "Answer failed validation after the repair attempt."
      }
    });
  });

  it("redacts sensitive logger metadata before writing route logs", async () => {
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => undefined);
    mocks.generateAnswer.mockImplementationOnce(async (_question: string, options: { logger: { info: (event: string, metadata: Record<string, unknown>) => void } }) => {
      options.logger.info("retrieval_complete", {
        question: "Where is the secret guide?",
        textExcerpt: "sensitive source text",
        retrievedCount: 1
      });
      return {
        ok: true,
        answer: "The SLA is 4 hours.",
        chunks: [makeChunk({ section: "SLA" })],
        promptReloaded: false
      };
    });

    await POST(makeRequest({ question: "Where is the guide?" }));

    expect(infoSpy).toHaveBeenCalledWith("chat_route_info", {
      event: "retrieval_complete",
      metadata: { retrievedCount: 1 }
    });

    infoSpy.mockRestore();
  });

  function makeMultipartRequest(fields: {
    question?: string;
    image?: { name: string; type: string; bytes: Uint8Array } | null;
  }) {
    const fieldMap = new Map<string, string | File | null>();
    if (fields.question !== undefined) fieldMap.set("question", fields.question);
    if (fields.image !== undefined) {
      if (fields.image === null) {
        fieldMap.set("image", null);
      } else {
        const img = fields.image;
        const file = new File([img.bytes], img.name, { type: img.type });
        Object.defineProperty(file, "arrayBuffer", {
          value: async () => img.bytes.buffer as ArrayBuffer,
          configurable: true
        });
        fieldMap.set("image", file);
      }
    }

    const mockFormData = { get: (key: string) => fieldMap.get(key) ?? null } as unknown as FormData;

    return {
      headers: { get: (h: string) => h === "content-type" ? "multipart/form-data; boundary=xxx" : null },
      formData: async () => mockFormData
    } as unknown as Request;
  }

  it("accepts multipart/form-data with a valid image and passes imageParts to generateAnswer", async () => {
    const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
    const response = await POST(makeMultipartRequest({ question: "What is in this image?", image: { name: "photo.jpg", type: "image/jpeg", bytes } }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(mocks.generateAnswer).toHaveBeenCalledWith(
      "What is in this image?",
      expect.objectContaining({
        imageParts: expect.arrayContaining([
          expect.objectContaining({ mimeType: "image/jpeg" })
        ])
      })
    );
  });

  it("rejects multipart images with unsupported MIME types with a 400 error", async () => {
    const bytes = new Uint8Array([0x47, 0x49, 0x46]);
    const response = await POST(makeMultipartRequest({ question: "Question?", image: { name: "anim.gif", type: "image/gif", bytes } }));
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.ok).toBe(false);
    expect(body.error.message).toMatch(/jpeg|png|webp/i);
  });

  it("rejects multipart images larger than 5 MB with a 400 error", async () => {
    const bigBytes = new Uint8Array(5 * 1024 * 1024 + 1);
    const response = await POST(makeMultipartRequest({ question: "Question?", image: { name: "big.jpg", type: "image/jpeg", bytes: bigBytes } }));
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.ok).toBe(false);
    expect(body.error.message).toMatch(/5 MB/i);
  });

  it("accepts multipart without image and calls generateAnswer with no imageParts", async () => {
    const response = await POST(makeMultipartRequest({ question: "Text-only question?" }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(mocks.generateAnswer).toHaveBeenCalledWith(
      "Text-only question?",
      expect.objectContaining({ imageParts: undefined })
    );
  });

  it("rejects multipart with missing question with a 400 error", async () => {
    const response = await POST(makeMultipartRequest({}));
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.ok).toBe(false);
  });
});
