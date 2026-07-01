import type { GeminiAdapter, GeminiImagePart, KnowledgeIndexReader, OperationalLogger, PromptLoader } from "@/src/domain/ports";
import type { ChatErrorCode, SourceChunk } from "@/src/domain/types";
import { retrieveRelevantChunks } from "./retrieval-service";
import { loadPromptLayers } from "./prompt-service";
import { buildRepairPrompt, validateDraft } from "./validation-service";

export const INSUFFICIENT_GROUNDING_MARKER = "INSUFFICIENT_GROUNDING:";

const NO_RELEVANT_SOURCE_MESSAGE =
  "No relevant information was found in the knowledge folder. Try rephrasing your question or adding the relevant source file.";

const INSUFFICIENT_GROUNDING_MESSAGE =
  "The available sources do not contain enough information to answer this question confidently.";

export type GenerateAnswerOptions = {
  reader: KnowledgeIndexReader;
  loader: PromptLoader;
  gemini: GeminiAdapter;
  logger?: OperationalLogger;
  previousComposed?: string;
  topK?: number;
  imageParts?: GeminiImagePart[];
};

export type GenerateAnswerResult =
  | { ok: true; answer: string; chunks: SourceChunk[]; promptReloaded: boolean; unsupported?: never }
  | { ok: true; unsupported: { reason: "no_relevant_source" | "insufficient_grounding"; message: string }; chunks: SourceChunk[]; answer?: never }
  | { ok: false; code: Extract<ChatErrorCode, "gemini_config" | "gemini_call" | "prompt_load" | "index_unavailable" | "validation_failed">; message: string };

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

  if (retrieveResult.chunks.length === 0) {
    options.logger?.warn("unsupported_answer", { reason: "no_relevant_source", retrievedCount: retrieveResult.chunks.length });
    return { ok: true, unsupported: { reason: "no_relevant_source", message: NO_RELEVANT_SOURCE_MESSAGE }, chunks: [] };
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

  const geminiResult = await options.gemini.generate(contextWindow, options.imageParts);
  if (!geminiResult.ok) {
    options.logger?.warn("answer_generation_failed", {
      code: geminiResult.code,
      retrievedCount: retrieveResult.chunks.length
    });
    return geminiResult;
  }

  if (geminiResult.text.startsWith(INSUFFICIENT_GROUNDING_MARKER)) {
    const extracted = geminiResult.text.slice(INSUFFICIENT_GROUNDING_MARKER.length).trim();
    const message = extracted.length > 0 ? extracted : INSUFFICIENT_GROUNDING_MESSAGE;
    options.logger?.warn("unsupported_answer", {
      reason: "insufficient_grounding",
      retrievedCount: retrieveResult.chunks.length
    });
    return { ok: true, unsupported: { reason: "insufficient_grounding", message }, chunks: retrieveResult.chunks };
  }

  const validationResult = validateDraft(geminiResult.text);
  if (!validationResult.ok) {
    const retrievedCount = retrieveResult.chunks.length;
    const repairPrompt = buildRepairPrompt(contextWindow, validationResult.failures);
    const repairResult = await options.gemini.generate(repairPrompt, options.imageParts);

    if (!repairResult.ok) {
      options.logger?.warn("validation_failed", { reason: "repair_gemini_error", retrievedCount });
      return { ok: false, code: "validation_failed", message: "Answer failed validation and the repair attempt encountered an error." };
    }

    if (repairResult.text.startsWith(INSUFFICIENT_GROUNDING_MARKER)) {
      options.logger?.warn("validation_failed", { reason: "repair_returned_marker", retrievedCount });
      return { ok: false, code: "validation_failed", message: "Answer failed validation and the repair returned an unsupported response." };
    }

    const repairValidation = validateDraft(repairResult.text);
    if (!repairValidation.ok) {
      options.logger?.warn("validation_failed", { reason: "repair_still_invalid", retrievedCount });
      return { ok: false, code: "validation_failed", message: "Answer failed validation after the repair attempt." };
    }

    options.logger?.info("answer_generated", { retrievedCount, repaired: true });
    return { ok: true, answer: repairResult.text, chunks: retrieveResult.chunks, promptReloaded: promptResult.reloaded };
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
