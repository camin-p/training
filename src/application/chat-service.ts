import type { GeminiAdapter, GeminiGenerateResult, GeminiImagePart, KnowledgeIndexReader, OperationalLogger, PromptLoader, Tracer } from "@/src/domain/ports";
import type { ChatErrorCode, SourceChunk } from "@/src/domain/types";
import { retrieveRelevantChunks } from "./retrieval-service";
import { loadPromptLayers } from "./prompt-service";
import { buildRepairPrompt, validateDraft } from "./validation-service";

export const INSUFFICIENT_GROUNDING_MARKER = "INSUFFICIENT_GROUNDING:";

const NO_RELEVANT_SOURCE_MESSAGE =
  "No relevant information was found in the knowledge folder. Try rephrasing your question or adding the relevant source file.";

const INSUFFICIENT_GROUNDING_MESSAGE =
  "The available sources do not contain enough information to answer this question confidently.";

const IMAGE_PATTERN_RETRIEVAL_PROMPT = [
  "Analyze the attached incident graph only for retrieval keywords.",
  "Extract graph pattern evidence: metric family, units, service/component labels, time range, threshold labels, wave/spike count, peak values, recovery markers, and mitigation annotations.",
  "Do not include or rely on visible incident ticket IDs, incident numbers, or incident titles from the image.",
  "Return one concise plain-text line of keywords and phrases. If a ticket ID such as INC-0000 is visible, omit it."
].join(" ");

export type GenerateAnswerOptions = {
  reader: KnowledgeIndexReader;
  loader: PromptLoader;
  gemini: GeminiAdapter;
  logger?: OperationalLogger;
  previousComposed?: string;
  topK?: number;
  imageParts?: GeminiImagePart[];
  modelName?: string;
  tracer?: Tracer;
};

export type GenerateAnswerResult =
  | { ok: true; answer: string; chunks: SourceChunk[]; promptReloaded: boolean; unsupported?: never }
  | { ok: true; unsupported: { reason: "no_relevant_source" | "insufficient_grounding"; message: string }; chunks: SourceChunk[]; answer?: never }
  | { ok: false; code: Extract<ChatErrorCode, "gemini_config" | "gemini_call" | "prompt_load" | "index_unavailable" | "validation_failed">; message: string };

function sanitizeImagePatternAnalysis(text: string): string {
  return text
    .replace(/\bINC-\d+\b/gi, "")
    .replace(/\b(ticket|incident)\s*(id|number|title)\s*:\s*[^\n,;]+/gi, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function buildRetrievalQuestion(question: string, imagePatternAnalysis?: string): string {
  if (!imagePatternAnalysis) return question;
  return `${question}\n\nImage graph pattern keywords: ${imagePatternAnalysis}`;
}

function assembleContextWindow(question: string, chunks: SourceChunk[], composedPrompt: string, imagePatternAnalysis?: string): string {
  const chunkSection =
    chunks.length > 0
      ? chunks.map((c) => `[${c.fullPath}]\n${c.textExcerpt}`).join("\n\n---\n\n")
      : "(no relevant source chunks found)";

  const imagePatternSection = imagePatternAnalysis
    ? `\n\n## Attached Graph Pattern Analysis\n\n${imagePatternAnalysis}`
    : "";

  return `${composedPrompt}\n\n## Source Context\n\n${chunkSection}${imagePatternSection}\n\n## Question\n\n${question}`;
}

async function analyzeImagePatternForRetrieval(
  gemini: GeminiAdapter,
  tracer: Tracer,
  modelName: string | undefined,
  imageParts?: GeminiImagePart[]
): Promise<GeminiGenerateResult | undefined> {
  if (!imageParts || imageParts.length === 0) return undefined;
  const result = await tracer.active(
    "image-pattern-analysis",
    "generation",
    {
      input: { hasImage: true, imageCount: imageParts.length },
      model: modelName,
      metadata: { promptKind: "image_retrieval_keywords" }
    },
    async (observation) => {
      const generationResult = await gemini.generate(IMAGE_PATTERN_RETRIEVAL_PROMPT, imageParts);
      observation.update({
        output: generationResult.ok
          ? { ok: true, keywordLength: generationResult.text.length }
          : { ok: false, code: generationResult.code },
        level: generationResult.ok ? "DEFAULT" : "ERROR",
        statusMessage: generationResult.ok ? undefined : generationResult.message
      });
      return generationResult;
    }
  );
  if (!result.ok) return result;

  return {
    ok: true,
    text: sanitizeImagePatternAnalysis(result.text)
  };
}

export async function generateAnswer(question: string, options: GenerateAnswerOptions): Promise<GenerateAnswerResult> {
  const tracer = options.tracer ?? {
    active: async <T>(_name: string, _type: string, _attributes: object, fn: (observation: { update(): void }) => Promise<T>) =>
      fn({ update: () => undefined }),
    flush: async () => undefined
  };

  const imagePatternResult = await analyzeImagePatternForRetrieval(
    options.gemini,
    tracer,
    options.modelName,
    options.imageParts
  );
  if (imagePatternResult && !imagePatternResult.ok) {
    options.logger?.warn("image_pattern_analysis_failed", { code: imagePatternResult.code });
    return imagePatternResult;
  }

  const imagePatternAnalysis = imagePatternResult?.text;
  const retrievalQuestion = buildRetrievalQuestion(question, imagePatternAnalysis);

  const retrieveResult = await tracer.active(
    "retrieve-relevant-chunks",
    "retriever",
    {
      input: {
        questionLength: question.length,
        hasImagePatternAnalysis: Boolean(imagePatternAnalysis)
      },
      metadata: { topK: options.topK ?? null }
    },
    async (observation) => {
      const result = await retrieveRelevantChunks(retrievalQuestion, {
        reader: options.reader,
        logger: options.logger,
        topK: options.topK
      });
      observation.update({
        output: result.ok
          ? { ok: true, retrievedCount: result.chunks.length }
          : { ok: false, code: result.code },
        level: result.ok ? "DEFAULT" : "ERROR",
        statusMessage: result.ok ? undefined : result.message
      });
      return result;
    }
  );
  if (!retrieveResult.ok) {
    return retrieveResult;
  }

  if (retrieveResult.chunks.length === 0) {
    options.logger?.warn("unsupported_answer", { reason: "no_relevant_source", retrievedCount: retrieveResult.chunks.length });
    return { ok: true, unsupported: { reason: "no_relevant_source", message: NO_RELEVANT_SOURCE_MESSAGE }, chunks: [] };
  }

  const promptResult = await tracer.active(
    "load-system-prompt",
    "span",
    { input: { hasPreviousPrompt: Boolean(options.previousComposed) } },
    async (observation) => {
      const result = await loadPromptLayers({
        loader: options.loader,
        logger: options.logger,
        previousComposed: options.previousComposed
      });
      observation.update({
        output: result.ok
          ? { ok: true, promptReloaded: result.reloaded }
          : { ok: false, code: result.code },
        level: result.ok ? "DEFAULT" : "ERROR",
        statusMessage: result.ok ? undefined : result.message
      });
      return result;
    }
  );
  if (!promptResult.ok) {
    return promptResult;
  }

  const contextWindow = assembleContextWindow(
    question,
    retrieveResult.chunks,
    promptResult.composedPrompt,
    imagePatternAnalysis
  );

  const geminiResult = await tracer.active(
    "generate-grounded-answer",
    "generation",
    {
      input: {
        retrievedCount: retrieveResult.chunks.length,
        contextCharacters: contextWindow.length,
        hasImage: Boolean(options.imageParts?.length)
      },
      model: options.modelName,
      metadata: { promptKind: "grounded_answer" }
    },
    async (observation) => {
      const result = await options.gemini.generate(contextWindow, options.imageParts);
      observation.update({
        output: result.ok
          ? { ok: true, answerCharacters: result.text.length }
          : { ok: false, code: result.code },
        level: result.ok ? "DEFAULT" : "ERROR",
        statusMessage: result.ok ? undefined : result.message
      });
      return result;
    }
  );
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

  const validationResult = await tracer.active(
    "validate-answer",
    "guardrail",
    { input: { answerCharacters: geminiResult.text.length } },
    async (observation) => {
      const result = validateDraft(geminiResult.text);
      observation.update({
        output: { ok: result.ok, failureCount: result.ok ? 0 : result.failures.length },
        level: result.ok ? "DEFAULT" : "WARNING"
      });
      return result;
    }
  );
  if (!validationResult.ok) {
    const retrievedCount = retrieveResult.chunks.length;
    const repairPrompt = buildRepairPrompt(contextWindow, validationResult.failures);
    const repairResult = await tracer.active(
      "repair-answer",
      "generation",
      {
        input: {
          validationFailureCount: validationResult.failures.length,
          retrievedCount,
          repairPromptCharacters: repairPrompt.length
        },
        model: options.modelName,
        metadata: { promptKind: "answer_repair" }
      },
      async (observation) => {
        const result = await options.gemini.generate(repairPrompt, options.imageParts);
        observation.update({
          output: result.ok
            ? { ok: true, answerCharacters: result.text.length }
            : { ok: false, code: result.code },
          level: result.ok ? "DEFAULT" : "ERROR",
          statusMessage: result.ok ? undefined : result.message
        });
        return result;
      }
    );

    if (!repairResult.ok) {
      options.logger?.warn("validation_failed", { reason: "repair_gemini_error", retrievedCount });
      return { ok: false, code: "validation_failed", message: "Answer failed validation and the repair attempt encountered an error." };
    }

    if (repairResult.text.startsWith(INSUFFICIENT_GROUNDING_MARKER)) {
      options.logger?.warn("validation_failed", { reason: "repair_returned_marker", retrievedCount });
      return { ok: false, code: "validation_failed", message: "Answer failed validation and the repair returned an unsupported response." };
    }

    const repairValidation = await tracer.active(
      "validate-repaired-answer",
      "guardrail",
      { input: { answerCharacters: repairResult.text.length } },
      async (observation) => {
        const result = validateDraft(repairResult.text);
        observation.update({
          output: { ok: result.ok, failureCount: result.ok ? 0 : result.failures.length },
          level: result.ok ? "DEFAULT" : "ERROR"
        });
        return result;
      }
    );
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
