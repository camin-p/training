import type { ChatErrorCode } from "@/src/domain/types";

export type GeminiConfig = {
  apiKey: string;
  model: string;
};

export type GeminiConfigResult =
  | { ok: true; config: GeminiConfig }
  | { ok: false; code: Extract<ChatErrorCode, "gemini_config">; message: string };

export function resolveGeminiConfig(): GeminiConfigResult {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    console.debug("gemini_config_resolved", { apiKeyPresent: false });
    return { ok: false, code: "gemini_config", message: "GEMINI_API_KEY is not set" };
  }
  const model = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";
  console.debug("gemini_config_resolved", { apiKeyPresent: true, model });
  return { ok: true, config: { apiKey, model } };
}
