import type { PromptLoadResult, PromptLoader } from "@/src/domain/ports";
import { PROMPT_LAYER_ORDER, type PromptLayerName } from "./prompt-file-adapter";

type LangfuseTextPrompt = {
  compile(variables?: Record<string, string>): string;
};

export type LangfusePromptClient = {
  get(
    name: string,
    options: {
      type: "text";
      label?: string;
      cacheTtlSeconds?: number;
      fetchTimeoutMs?: number;
    }
  ): Promise<LangfuseTextPrompt>;
};

export type LangfusePromptAdapterOptions = {
  promptClient: LangfusePromptClient;
  promptNames: Record<PromptLayerName, string>;
  label?: string;
  cacheTtlSeconds?: number;
  fetchTimeoutMs?: number;
};

export function createLangfusePromptAdapter(options: LangfusePromptAdapterOptions): PromptLoader {
  return {
    async load(): Promise<PromptLoadResult> {
      const layers: string[] = [];

      for (const layer of PROMPT_LAYER_ORDER) {
        const prompt = await options.promptClient.get(options.promptNames[layer], {
          type: "text",
          label: options.label,
          cacheTtlSeconds: options.cacheTtlSeconds,
          fetchTimeoutMs: options.fetchTimeoutMs
        });

        const content = prompt.compile();
        if (content.trim()) layers.push(content);
      }

      return {
        composedPrompt: layers.join("\n\n"),
        layerCount: layers.length
      };
    }
  };
}
