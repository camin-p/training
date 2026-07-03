import { describe, expect, it, vi } from "vitest";
import { createConfiguredPromptLoader } from "./configured-prompt-loader";
import type { OperationalLogger, PromptLoader } from "@/src/domain/ports";

function loaderFor(composedPrompt: string, layerCount = 1): PromptLoader {
  return { load: async () => ({ composedPrompt, layerCount }) };
}

function loggerFor(logs: unknown[]): OperationalLogger {
  return {
    info: (event, metadata) => logs.push({ event, metadata }),
    warn: (event, metadata) => logs.push({ event, metadata })
  };
}

describe("configured-prompt-loader", () => {
  it("uses the file loader when Langfuse credentials are absent", async () => {
    const fileLoader = loaderFor("local prompt", 4);
    const langfuseLoader = { load: vi.fn() };

    const loader = await createConfiguredPromptLoader({
      env: {},
      fileLoader,
      langfuseLoader
    });

    await expect(loader.load()).resolves.toEqual({ composedPrompt: "local prompt", layerCount: 4 });
    expect(langfuseLoader.load).not.toHaveBeenCalled();
  });

  it("uses Langfuse when credentials are present", async () => {
    const logs: unknown[] = [];
    const loader = await createConfiguredPromptLoader({
      env: { LANGFUSE_PUBLIC_KEY: "pk", LANGFUSE_SECRET_KEY: "sk" },
      fileLoader: loaderFor("local prompt", 4),
      langfuseLoader: loaderFor("managed prompt", 4),
      logger: loggerFor(logs)
    });

    await expect(loader.load()).resolves.toEqual({ composedPrompt: "managed prompt", layerCount: 4 });
    expect(logs).toContainEqual({
      event: "langfuse_prompt_load_complete",
      metadata: { fallback: false, layerCount: 4 }
    });
  });

  it("falls back to file prompts when Langfuse loading fails", async () => {
    const logs: unknown[] = [];
    const loader = await createConfiguredPromptLoader({
      env: { LANGFUSE_PUBLIC_KEY: "pk", LANGFUSE_SECRET_KEY: "sk" },
      fileLoader: loaderFor("local prompt", 4),
      langfuseLoader: {
        load: async () => {
          throw new Error("Langfuse unavailable");
        }
      },
      logger: loggerFor(logs)
    });

    await expect(loader.load()).resolves.toEqual({ composedPrompt: "local prompt", layerCount: 4 });
    expect(logs).toContainEqual({
      event: "langfuse_prompt_load_failed",
      metadata: { fallback: true, message: "Langfuse unavailable" }
    });
  });
});
