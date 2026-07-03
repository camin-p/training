import { describe, expect, it, vi } from "vitest";
import { createLangfusePromptAdapter } from "./langfuse-prompt-adapter";

describe("langfuse-prompt-adapter", () => {
  it("fetches and compiles a Langfuse text prompt", async () => {
    const get = vi.fn().mockResolvedValue({
      compile: vi.fn().mockReturnValue("managed prompt")
    });

    const adapter = createLangfusePromptAdapter({
      promptClient: { get },
      promptName: "ford-training-system-prompt",
      label: "production",
      cacheTtlSeconds: 60,
      fetchTimeoutMs: 3000
    });

    const result = await adapter.load();

    expect(get).toHaveBeenCalledWith("ford-training-system-prompt", {
      type: "text",
      label: "production",
      cacheTtlSeconds: 60,
      fetchTimeoutMs: 3000
    });
    expect(result).toEqual({ composedPrompt: "managed prompt", layerCount: 1 });
  });
});
