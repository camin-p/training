import type { KnowledgeIndexReader, OperationalLogger } from "@/src/domain/ports";
import type { SourceChunk } from "@/src/domain/types";

export type RetrieveOptions = {
  reader: KnowledgeIndexReader;
  logger?: OperationalLogger;
  topK?: number;
};

export type RetrieveResult =
  | { ok: true; chunks: SourceChunk[] }
  | { ok: false; code: "index_unavailable"; message: string };

export async function retrieveRelevantChunks(question: string, options: RetrieveOptions): Promise<RetrieveResult> {
  const topK = options.topK ?? 5;

  let index;
  try {
    index = await options.reader.read();
  } catch (error) {
    return {
      ok: false,
      code: "index_unavailable",
      message: error instanceof Error ? error.message : "index unavailable"
    };
  }

  const words = question.toLowerCase().split(/\s+/).filter(Boolean);

  const scored = index.chunks
    .map((chunk) => {
      const text = chunk.textExcerpt.toLowerCase();
      const score = words.filter((w) => text.includes(w)).length;
      return { chunk, score };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
    .map(({ chunk }) => chunk);

  options.logger?.info("retrieval_complete", {
    retrievedCount: scored.length,
    totalChunks: index.chunks.length,
    question: question.substring(0, 80)
  });

  return { ok: true, chunks: scored };
}
