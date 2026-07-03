import type { OperationalLogger, PromptLoadResult, PromptLoader } from "@/src/domain/ports";
import { createPromptFileAdapter } from "./prompt-file-adapter";
import { createLangfusePromptAdapter } from "./langfuse-prompt-adapter";

const DEFAULT_PROMPT_NAME = "ford-training-system-prompt";
const DEFAULT_PROMPT_LABEL = "production";
const DEFAULT_CACHE_TTL_SECONDS = 60;
const DEFAULT_FETCH_TIMEOUT_MS = 3000;

type LangfuseClientCtor = new (params?: { publicKey?: string; secretKey?: string; baseUrl?: string }) => {
  prompt: {
    get: Parameters<typeof createLangfusePromptAdapter>[0]["promptClient"]["get"];
  };
};

export type ConfiguredPromptLoaderOptions = {
  fileLoader?: PromptLoader;
  langfuseLoader?: PromptLoader;
  logger?: OperationalLogger;
  env?: NodeJS.ProcessEnv;
};

function parsePositiveInteger(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function hasLangfuseCredentials(env: NodeJS.ProcessEnv): boolean {
  return Boolean(env.LANGFUSE_PUBLIC_KEY?.trim() && env.LANGFUSE_SECRET_KEY?.trim());
}

export async function createConfiguredPromptLoader(
  options: ConfiguredPromptLoaderOptions = {}
): Promise<PromptLoader> {
  const env = options.env ?? process.env;
  const fileLoader = options.fileLoader ?? createPromptFileAdapter();

  if (!hasLangfuseCredentials(env)) {
    return fileLoader;
  }

  const langfuseLoader =
    options.langfuseLoader ??
    createLangfusePromptAdapter({
      promptClient: (new ((await import("@langfuse/client")).LangfuseClient as LangfuseClientCtor)({
        publicKey: env.LANGFUSE_PUBLIC_KEY,
        secretKey: env.LANGFUSE_SECRET_KEY,
        baseUrl: env.LANGFUSE_BASE_URL
      })).prompt,
      promptName: env.LANGFUSE_PROMPT_NAME?.trim() || DEFAULT_PROMPT_NAME,
      label: env.LANGFUSE_PROMPT_LABEL?.trim() || DEFAULT_PROMPT_LABEL,
      cacheTtlSeconds: parsePositiveInteger(env.LANGFUSE_PROMPT_CACHE_TTL_SECONDS, DEFAULT_CACHE_TTL_SECONDS),
      fetchTimeoutMs: parsePositiveInteger(env.LANGFUSE_PROMPT_FETCH_TIMEOUT_MS, DEFAULT_FETCH_TIMEOUT_MS)
    });

  return {
    async load(): Promise<PromptLoadResult> {
      try {
        const result = await langfuseLoader.load();
        options.logger?.info("langfuse_prompt_load_complete", { fallback: false, layerCount: result.layerCount });
        return result;
      } catch (error) {
        options.logger?.warn("langfuse_prompt_load_failed", {
          fallback: true,
          message: error instanceof Error ? error.message : "Langfuse prompt load failed"
        });
        return fileLoader.load();
      }
    }
  };
}
