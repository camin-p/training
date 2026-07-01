import type { GeminiAdapter, GeminiGenerateResult, GeminiImagePart } from "@/src/domain/ports";
import type { GeminiConfig } from "./gemini-config";

type GenerateContentParams = {
  model: string;
  contents: string | object;
};

type GenerateContentFn = (params: GenerateContentParams) => Promise<{ text?: string }>;

export type GeminiAdapterOptions = {
  generateContent?: GenerateContentFn;
};

function buildDefaultGenerateContent(apiKey: string): GenerateContentFn {
  return async (params) => {
    const { GoogleGenAI } = await import("@google/genai");
    const client = new GoogleGenAI({ apiKey });
    return client.models.generateContent(params);
  };
}

function buildContents(prompt: string, imageParts?: GeminiImagePart[]): string | object {
  if (!imageParts || imageParts.length === 0) {
    return prompt;
  }
  return [
    {
      role: "user",
      parts: [
        { text: prompt },
        ...imageParts.map((part) => ({
          inlineData: {
            mimeType: part.mimeType,
            data: part.data.toString("base64")
          }
        }))
      ]
    }
  ];
}

export function createGeminiAdapter(config: GeminiConfig, options?: GeminiAdapterOptions): GeminiAdapter {
  const generateContent = options?.generateContent ?? buildDefaultGenerateContent(config.apiKey);

  return {
    async generate(prompt: string, imageParts?: GeminiImagePart[]): Promise<GeminiGenerateResult> {
      if (!config.apiKey) {
        return { ok: false, code: "gemini_config", message: "GEMINI_API_KEY is not configured" };
      }
      try {
        const contents = buildContents(prompt, imageParts);
        const response = await generateContent({ model: config.model, contents });
        return { ok: true, text: response.text ?? "" };
      } catch (error) {
        return {
          ok: false,
          code: "gemini_call",
          message: error instanceof Error ? error.message : "Gemini call failed"
        };
      }
    }
  };
}
