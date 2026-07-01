import type { OperationalLogger, PromptLoader } from "@/src/domain/ports";

export type LoadPromptsOptions = {
  loader: PromptLoader;
  logger?: OperationalLogger;
  previousComposed?: string;
};

export type LoadPromptsResult =
  | { ok: true; composedPrompt: string; reloaded: boolean }
  | { ok: false; code: "prompt_load"; message: string };

export async function loadPromptLayers(options: LoadPromptsOptions): Promise<LoadPromptsResult> {
  let composedPrompt: string;
  let layerCount: number;
  try {
    ({ composedPrompt, layerCount } = await options.loader.load());
  } catch (error) {
    return {
      ok: false,
      code: "prompt_load",
      message: error instanceof Error ? error.message : "prompt load failed"
    };
  }

  const reloaded = composedPrompt !== options.previousComposed;

  options.logger?.info("prompt_load_complete", {
    layerCount,
    reloaded
  });

  return { ok: true, composedPrompt, reloaded };
}
