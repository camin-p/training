import { describe, expect, it } from "vitest";
import { loadPromptLayers } from "./prompt-service";
import type { OperationalLogger, PromptLoadResult, PromptLoader } from "@/src/domain/ports";

describe("prompt-service", () => {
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

  it("returns ok: true with composedPrompt when loader succeeds", async () => {
    const result = await loadPromptLayers({ loader: loaderFor("my prompt") });
    expect(result).toEqual({ ok: true, composedPrompt: "my prompt", reloaded: true });
  });

  it("reloaded: true when composedPrompt differs from previousComposed", async () => {
    const result = await loadPromptLayers({
      loader: loaderFor("new content"),
      previousComposed: "old content"
    });
    expect(result).toEqual({ ok: true, composedPrompt: "new content", reloaded: true });
  });

  it("reloaded: false when composedPrompt equals previousComposed", async () => {
    const result = await loadPromptLayers({
      loader: loaderFor("same content"),
      previousComposed: "same content"
    });
    expect(result).toEqual({ ok: true, composedPrompt: "same content", reloaded: false });
  });

  it("reloaded: true when previousComposed is undefined (first call)", async () => {
    const result = await loadPromptLayers({ loader: loaderFor("content") });
    expect(result).toMatchObject({ ok: true, reloaded: true });
  });

  it("returns ok: false with code prompt_load when loader throws", async () => {
    const result = await loadPromptLayers({
      loader: failingLoader("Cannot read prompt folder: guard-rail")
    });
    expect(result).toEqual({
      ok: false,
      code: "prompt_load",
      message: "Cannot read prompt folder: guard-rail"
    });
  });

  it("logs prompt_load_complete with actual layerCount from loader", async () => {
    const logs: unknown[] = [];
    await loadPromptLayers({
      loader: loaderFor("content", 3),
      logger: loggerFor(logs),
      previousComposed: "old"
    });
    expect(logs).toContainEqual({
      event: "prompt_load_complete",
      metadata: expect.objectContaining({ layerCount: 3, reloaded: true })
    });
  });

  it("logs prompt_load_complete with reloaded: false when content unchanged", async () => {
    const logs: unknown[] = [];
    await loadPromptLayers({
      loader: loaderFor("same"),
      logger: loggerFor(logs),
      previousComposed: "same"
    });
    expect(logs).toContainEqual({
      event: "prompt_load_complete",
      metadata: expect.objectContaining({ reloaded: false })
    });
  });
});
