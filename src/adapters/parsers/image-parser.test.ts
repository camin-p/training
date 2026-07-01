import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createImageParser } from "./image-parser";
import type { GeminiAdapter } from "@/src/domain/ports";
import type { GuardedKnowledgePath, KnowledgeRoot } from "@/src/domain/types";

vi.mock("node:fs/promises", () => ({
  default: { readFile: vi.fn() },
}));

import fs from "node:fs/promises";

const root: KnowledgeRoot = { id: "default", fullPath: path.resolve("knowledge-folders/default") };

function source(fileName: string): Extract<GuardedKnowledgePath, { ok: true }> {
  return { ok: true, root, fullPath: path.join(root.fullPath, fileName) };
}

function mockAdapter(result: Awaited<ReturnType<GeminiAdapter["generate"]>>): GeminiAdapter {
  return { generate: vi.fn().mockResolvedValue(result) };
}

describe("image parser", () => {
  beforeEach(() => {
    vi.mocked(fs.readFile).mockResolvedValue(Buffer.from("fake-image-bytes") as never);
  });

  it("returns one chunk with fileType image and descriptor as textExcerpt on success", async () => {
    const adapter = mockAdapter({ ok: true, text: "A diagram showing Ford training flow with boxes and arrows." });
    const parser = createImageParser(adapter, { now: () => new Date("2026-07-01T00:00:00.000Z") });

    const chunks = await parser(source("diagram.png"));

    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toMatchObject({
      fileType: "image",
      textExcerpt: "A diagram showing Ford training flow with boxes and arrows.",
      fullPath: source("diagram.png").fullPath,
    });
  });

  it("returns empty array when Gemini returns empty descriptor", async () => {
    const adapter = mockAdapter({ ok: true, text: "" });
    const parser = createImageParser(adapter);

    const chunks = await parser(source("blank.webp"));

    expect(chunks).toEqual([]);
  });

  it("throws with gemini_config code and message when adapter returns config error", async () => {
    const adapter = mockAdapter({ ok: false, code: "gemini_config", message: "GEMINI_API_KEY is not set" });
    const parser = createImageParser(adapter);

    await expect(parser(source("photo.jpg"))).rejects.toThrow("gemini_config: GEMINI_API_KEY is not set");
  });

  it("throws with gemini_call code and message when adapter returns call error", async () => {
    const adapter = mockAdapter({ ok: false, code: "gemini_call", message: "Gemini call failed" });
    const parser = createImageParser(adapter);

    await expect(parser(source("photo.jpeg"))).rejects.toThrow("gemini_call: Gemini call failed");
  });

  it("throws when file cannot be read", async () => {
    vi.mocked(fs.readFile).mockRejectedValue(new Error("ENOENT: no such file or directory"));
    const adapter = mockAdapter({ ok: true, text: "irrelevant" });
    const parser = createImageParser(adapter);

    await expect(parser(source("missing.png"))).rejects.toThrow("ENOENT");
  });

  it("passes correct mimeType for .jpg", async () => {
    let capturedMime = "";
    const adapter: GeminiAdapter = {
      generate: vi.fn().mockImplementation((_prompt, parts) => {
        capturedMime = parts?.[0]?.mimeType ?? "";
        return Promise.resolve({ ok: true, text: "desc" });
      }),
    };
    await createImageParser(adapter)(source("photo.jpg"));
    expect(capturedMime).toBe("image/jpeg");
  });

  it("passes correct mimeType for .jpeg", async () => {
    let capturedMime = "";
    const adapter: GeminiAdapter = {
      generate: vi.fn().mockImplementation((_prompt, parts) => {
        capturedMime = parts?.[0]?.mimeType ?? "";
        return Promise.resolve({ ok: true, text: "desc" });
      }),
    };
    await createImageParser(adapter)(source("photo.jpeg"));
    expect(capturedMime).toBe("image/jpeg");
  });

  it("passes correct mimeType for .png", async () => {
    let capturedMime = "";
    const adapter: GeminiAdapter = {
      generate: vi.fn().mockImplementation((_prompt, parts) => {
        capturedMime = parts?.[0]?.mimeType ?? "";
        return Promise.resolve({ ok: true, text: "desc" });
      }),
    };
    await createImageParser(adapter)(source("chart.png"));
    expect(capturedMime).toBe("image/png");
  });

  it("passes correct mimeType for .gif", async () => {
    let capturedMime = "";
    const adapter: GeminiAdapter = {
      generate: vi.fn().mockImplementation((_prompt, parts) => {
        capturedMime = parts?.[0]?.mimeType ?? "";
        return Promise.resolve({ ok: true, text: "desc" });
      }),
    };
    await createImageParser(adapter)(source("anim.gif"));
    expect(capturedMime).toBe("image/gif");
  });

  it("passes correct mimeType for .webp", async () => {
    let capturedMime = "";
    const adapter: GeminiAdapter = {
      generate: vi.fn().mockImplementation((_prompt, parts) => {
        capturedMime = parts?.[0]?.mimeType ?? "";
        return Promise.resolve({ ok: true, text: "desc" });
      }),
    };
    await createImageParser(adapter)(source("banner.webp"));
    expect(capturedMime).toBe("image/webp");
  });

  it("passes image bytes to adapter as Buffer", async () => {
    const imageBytes = Buffer.from("real-image-content");
    vi.mocked(fs.readFile).mockResolvedValue(imageBytes as never);
    let capturedData: Buffer | undefined;
    const adapter: GeminiAdapter = {
      generate: vi.fn().mockImplementation((_prompt, parts) => {
        capturedData = parts?.[0]?.data;
        return Promise.resolve({ ok: true, text: "desc" });
      }),
    };
    await createImageParser(adapter)(source("photo.png"));
    expect(capturedData).toEqual(imageBytes);
  });

  it("returns empty array for unsupported extension", async () => {
    const adapter = mockAdapter({ ok: true, text: "should not be called" });
    const parser = createImageParser(adapter);

    const chunks = await parser(source("document.pdf"));

    expect(chunks).toEqual([]);
    expect(adapter.generate).not.toHaveBeenCalled();
  });
});
