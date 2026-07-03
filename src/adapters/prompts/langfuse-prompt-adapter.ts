import type { PromptLoadResult, PromptLoader } from "@/src/domain/ports";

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
  promptName: string;
  label?: string;
  cacheTtlSeconds?: number;
  fetchTimeoutMs?: number;
};

export function createLangfusePromptAdapter(options: LangfusePromptAdapterOptions): PromptLoader {
  return {
    async load(): Promise<PromptLoadResult> {
      const prompt = await options.promptClient.get(options.promptName, {
        type: "text",
        label: options.label,
        cacheTtlSeconds: options.cacheTtlSeconds,
        fetchTimeoutMs: options.fetchTimeoutMs
      });

      return {
        composedPrompt: prompt.compile(),
        layerCount: 1
      };
    }
  };
}
