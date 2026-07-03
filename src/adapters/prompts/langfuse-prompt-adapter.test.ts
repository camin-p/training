import { describe, expect, it, vi } from "vitest";
import { createLangfusePromptAdapter } from "./langfuse-prompt-adapter";

describe("langfuse-prompt-adapter", () => {
  it("fetches and compiles all Langfuse prompt layers in local layer order", async () => {
    const get = vi
      .fn()
      .mockResolvedValueOnce({ compile: vi.fn().mockReturnValue("guard rail") })
      .mockResolvedValueOnce({ compile: vi.fn().mockReturnValue("validation") })
      .mockResolvedValueOnce({ compile: vi.fn().mockReturnValue("workflow") })
      .mockResolvedValueOnce({ compile: vi.fn().mockReturnValue("output restriction") });

    const adapter = createLangfusePromptAdapter({
      promptClient: { get },
      promptNames: {
        "guard-rail": "ford-training-guard-rail",
        validation: "ford-training-validation",
        "workflow-instruction": "ford-training-workflow-instruction",
        "output-restriction": "ford-training-output-restriction"
      },
      label: "production",
      cacheTtlSeconds: 60,
      fetchTimeoutMs: 3000
    });

    const result = await adapter.load();

    expect(get).toHaveBeenNthCalledWith(1, "ford-training-guard-rail", {
      type: "text",
      label: "production",
      cacheTtlSeconds: 60,
      fetchTimeoutMs: 3000
    });
    expect(get).toHaveBeenNthCalledWith(2, "ford-training-validation", expect.any(Object));
    expect(get).toHaveBeenNthCalledWith(3, "ford-training-workflow-instruction", expect.any(Object));
    expect(get).toHaveBeenNthCalledWith(4, "ford-training-output-restriction", expect.any(Object));
    expect(result).toEqual({
      composedPrompt: "guard rail\n\nvalidation\n\nworkflow\n\noutput restriction",
      layerCount: 4
    });
  });
});
