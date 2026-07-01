import { describe, expect, it } from "vitest";
import { resolveGeminiConfig } from "./gemini-config";
import { createGeminiAdapter } from "./gemini-adapter";

describe("resolveGeminiConfig", () => {
  it("returns gemini_config error when GEMINI_API_KEY is not set", () => {
    const original = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;

    const result = resolveGeminiConfig();

    expect(result).toEqual({ ok: false, code: "gemini_config", message: "GEMINI_API_KEY is not set" });

    if (original !== undefined) process.env.GEMINI_API_KEY = original;
  });

  it("returns gemini_config error when GEMINI_API_KEY is empty string", () => {
    const original = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = "";

    const result = resolveGeminiConfig();

    expect(result).toEqual({ ok: false, code: "gemini_config", message: "GEMINI_API_KEY is not set" });

    if (original !== undefined) process.env.GEMINI_API_KEY = original;
    else delete process.env.GEMINI_API_KEY;
  });

  it("returns ok with default gemini-2.5-flash model when GEMINI_MODEL is absent", () => {
    const originalKey = process.env.GEMINI_API_KEY;
    const originalModel = process.env.GEMINI_MODEL;
    process.env.GEMINI_API_KEY = "test-key";
    delete process.env.GEMINI_MODEL;

    const result = resolveGeminiConfig();

    expect(result).toEqual({ ok: true, config: { apiKey: "test-key", model: "gemini-2.5-flash" } });

    if (originalKey !== undefined) process.env.GEMINI_API_KEY = originalKey;
    else delete process.env.GEMINI_API_KEY;
    if (originalModel !== undefined) process.env.GEMINI_MODEL = originalModel;
  });

  it("returns ok with overridden model when GEMINI_MODEL is set", () => {
    const originalKey = process.env.GEMINI_API_KEY;
    const originalModel = process.env.GEMINI_MODEL;
    process.env.GEMINI_API_KEY = "test-key";
    process.env.GEMINI_MODEL = "gemini-2.5-pro";

    const result = resolveGeminiConfig();

    expect(result).toEqual({ ok: true, config: { apiKey: "test-key", model: "gemini-2.5-pro" } });

    if (originalKey !== undefined) process.env.GEMINI_API_KEY = originalKey;
    else delete process.env.GEMINI_API_KEY;
    if (originalModel !== undefined) process.env.GEMINI_MODEL = originalModel;
    else delete process.env.GEMINI_MODEL;
  });

  it("returns gemini_config error when GEMINI_API_KEY is whitespace only", () => {
    const original = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = "   ";

    const result = resolveGeminiConfig();

    expect(result).toEqual({ ok: false, code: "gemini_config", message: "GEMINI_API_KEY is not set" });

    if (original !== undefined) process.env.GEMINI_API_KEY = original;
    else delete process.env.GEMINI_API_KEY;
  });
});

describe("createGeminiAdapter", () => {
  const config = { apiKey: "test-key", model: "gemini-2.5-flash" };

  it("returns ok with text when generateContent resolves", async () => {
    const adapter = createGeminiAdapter(config, {
      generateContent: async () => ({ text: "Hello from Gemini" })
    });

    const result = await adapter.generate("What is Ford?");

    expect(result).toEqual({ ok: true, text: "Hello from Gemini" });
  });

  it("returns empty string text when response.text is undefined", async () => {
    const adapter = createGeminiAdapter(config, {
      generateContent: async () => ({ text: undefined })
    });

    const result = await adapter.generate("What is Ford?");

    expect(result).toEqual({ ok: true, text: "" });
  });

  it("returns gemini_call error when generateContent throws", async () => {
    const adapter = createGeminiAdapter(config, {
      generateContent: async () => { throw new Error("API quota exceeded"); }
    });

    const result = await adapter.generate("What is Ford?");

    expect(result).toEqual({ ok: false, code: "gemini_call", message: "API quota exceeded" });
  });

  it("returns gemini_call error with fallback message when non-Error is thrown", async () => {
    const adapter = createGeminiAdapter(config, {
      generateContent: async () => { throw "string error"; }
    });

    const result = await adapter.generate("What is Ford?");

    expect(result).toEqual({ ok: false, code: "gemini_call", message: "Gemini call failed" });
  });

  it("passes prompt to generateContent", async () => {
    let capturedPrompt: string | undefined;
    const adapter = createGeminiAdapter(config, {
      generateContent: async (params) => {
        capturedPrompt = params.contents as string;
        return { text: "ok" };
      }
    });

    await adapter.generate("Tell me about safety");

    expect(capturedPrompt).toBe("Tell me about safety");
  });

  it("uses configured model when calling generateContent", async () => {
    let capturedModel: string | undefined;
    const adapter = createGeminiAdapter({ apiKey: "key", model: "gemini-2.5-pro" }, {
      generateContent: async (params) => {
        capturedModel = params.model;
        return { text: "ok" };
      }
    });

    await adapter.generate("prompt");

    expect(capturedModel).toBe("gemini-2.5-pro");
  });

  it("returns gemini_config error when adapter created with empty apiKey", async () => {
    const adapter = createGeminiAdapter({ apiKey: "", model: "gemini-2.5-flash" });

    const result = await adapter.generate("test");

    expect(result).toEqual({ ok: false, code: "gemini_config", message: "GEMINI_API_KEY is not configured" });
  });

  it("passes imageParts as base64 inlineData in multipart contents", async () => {
    let capturedContents: unknown;
    const adapter = createGeminiAdapter(config, {
      generateContent: async (params) => {
        capturedContents = params.contents;
        return { text: "car image" };
      }
    });

    const imageBuffer = Buffer.from("fake-image-bytes");
    const result = await adapter.generate("Describe this image", [
      { mimeType: "image/jpeg", data: imageBuffer }
    ]);

    expect(result).toEqual({ ok: true, text: "car image" });
    expect(capturedContents).toEqual([
      {
        role: "user",
        parts: [
          { text: "Describe this image" },
          { inlineData: { mimeType: "image/jpeg", data: imageBuffer.toString("base64") } }
        ]
      }
    ]);
  });
});
