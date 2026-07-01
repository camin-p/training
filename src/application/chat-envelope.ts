import type { AgentResponse, Reference, SourceChunk } from "@/src/domain/types";
import type { GenerateAnswerResult } from "./chat-service";

function referenceKey(reference: Reference): string {
  return [
    reference.fullPath,
    reference.workbookSheet ?? "",
    reference.page ?? "",
    reference.section ?? ""
  ].join("\u001f");
}

export function referencesFromChunks(chunks: SourceChunk[]): Reference[] {
  const seen = new Set<string>();
  const references: Reference[] = [];

  for (const chunk of chunks) {
    const reference: Reference = {
      fullPath: chunk.fullPath,
      fileType: chunk.fileType
    };

    if (chunk.workbookSheet !== undefined) reference.workbookSheet = chunk.workbookSheet;
    if (chunk.page !== undefined) reference.page = chunk.page;
    if (chunk.section !== undefined) reference.section = chunk.section;

    const key = referenceKey(reference);
    if (!seen.has(key)) {
      seen.add(key);
      references.push(reference);
    }
  }

  return references;
}

export function toAgentResponse(result: GenerateAnswerResult): AgentResponse {
  if (!result.ok) {
    return {
      ok: false,
      references: [],
      error: {
        code: result.code,
        message: result.message
      }
    };
  }

  const references = referencesFromChunks(result.chunks);
  const diagnostics: AgentResponse["diagnostics"] = {
    retrievedCount: result.chunks.length
  };

  if ("promptReloaded" in result) {
    diagnostics.promptReloaded = result.promptReloaded;
  }

  if ("unsupported" in result) {
    return {
      ok: true,
      references,
      unsupported: result.unsupported,
      diagnostics
    };
  }

  return {
    ok: true,
    answer: result.answer,
    references,
    diagnostics
  };
}
