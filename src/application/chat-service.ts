import type { GeminiAdapter, KnowledgeIndexReader, OperationalLogger, PromptLoader } from "@/src/domain/ports";
import type { ChatErrorCode, SourceChunk } from "@/src/domain/types";
import { retrieveRelevantChunks } from "./retrieval-service";
import { loadPromptLayers } from "./prompt-service";

export type GenerateAnswerOptions = {
  reader: KnowledgeIndexReader;
  loader: PromptLoader;
  gemini: GeminiAdapter;
  logger?: OperationalLogger;
  previousComposed?: string;
  topK?: number;
};

export type GenerateAnswerResult =
  | { ok: true; answer: string; chunks: SourceChunk[]; promptReloaded: boolean }
  | { ok: false; code: Extract<ChatErrorCode, "gemini_config" | "gemini_call" | "prompt_load" | "index_unavailable">; message: string };

function assembleContextWindow(question: string, chunks: SourceChunk[], composedPrompt: string): string {
  const chunkSection =
    chunks.length > 0
      ? chunks.map((c) => `[${c.fullPath}]\n${c.textExcerpt}`).join("\n\n---\n\n")
      : "(no relevant source chunks found)";

  return `${composedPrompt}\n\n## Source Context\n\n${chunkSection}\n\n## Question\n\n${question}`;
}

export async function generateAnswer(question: string, options: GenerateAnswerOptions): Promise<GenerateAnswerResult> {
  const retrieveResult = await retrieveRelevantChunks(question, {
    reader: options.reader,
    logger: options.logger,
    topK: options.topK
  });
  if (!retrieveResult.ok) {
    return retrieveResult;
  }

  const promptResult = await loadPromptLayers({
    loader: options.loader,
    logger: options.logger,
    previousComposed: options.previousComposed
  });
  if (!promptResult.ok) {
    return promptResult;
  }

  const contextWindow = assembleContextWindow(question, retrieveResult.chunks, promptResult.composedPrompt);

  const geminiResult = await options.gemini.generate(contextWindow);
  if (!geminiResult.ok) {
    options.logger?.warn("answer_generation_failed", {
      code: geminiResult.code,
      retrievedCount: retrieveResult.chunks.length
    });
    return geminiResult;
  }

  options.logger?.info("answer_generated", {
    retrievedCount: retrieveResult.chunks.length
  });

  return {
    ok: true,
    answer: geminiResult.text,
    chunks: retrieveResult.chunks,
    promptReloaded: promptResult.reloaded
  };
}
