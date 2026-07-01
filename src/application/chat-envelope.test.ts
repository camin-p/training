import { describe, expect, it } from "vitest";
import type { SourceChunk } from "@/src/domain/types";
import { referencesFromChunks, toAgentResponse } from "./chat-envelope";

function chunk(overrides: Partial<SourceChunk>): SourceChunk {
  return {
    chunkId: "chunk-1",
    sourceId: "source-1",
    fullPath: "C:/knowledge/policy.md",
    fileType: "markdown",
    textExcerpt: "SLA policy is 4 hours.",
    createdAt: "2026-07-01T00:00:00.000Z",
    updatedAt: "2026-07-01T00:00:00.000Z",
    ...overrides
  };
}

describe("chat API envelope mapping", () => {
  it("maps a grounded answer with deduplicated references and diagnostics", () => {
    const chunks = [
      chunk({ chunkId: "chunk-1", section: "SLA" }),
      chunk({ chunkId: "chunk-2", section: "SLA" }),
      chunk({ chunkId: "chunk-3", fullPath: "C:/knowledge/runbook.pdf", fileType: "pdf", page: 3 })
    ];

    const response = toAgentResponse({
      ok: true,
      answer: "The SLA is 4 hours.",
      chunks,
      promptReloaded: true
    });

    expect(response).toEqual({
      ok: true,
      answer: "The SLA is 4 hours.",
      references: [
        { fullPath: "C:/knowledge/policy.md", fileType: "markdown", section: "SLA" },
        { fullPath: "C:/knowledge/runbook.pdf", fileType: "pdf", page: 3 }
      ],
      diagnostics: {
        retrievedCount: 3,
        promptReloaded: true
      }
    });
  });

  it("returns an unsupported no_relevant_source envelope with no references", () => {
    const response = toAgentResponse({
      ok: true,
      unsupported: {
        reason: "no_relevant_source",
        message: "No relevant information was found."
      },
      chunks: []
    });

    expect(response).toEqual({
      ok: true,
      references: [],
      unsupported: {
        reason: "no_relevant_source",
        message: "No relevant information was found."
      },
      diagnostics: {
        retrievedCount: 0
      }
    });
  });

  it("preserves deduplicated retrieved references for insufficient grounding", () => {
    const chunks = [
      chunk({ chunkId: "chunk-1", fullPath: "C:/knowledge/incidents.xlsx", fileType: "excel", workbookSheet: "Open" }),
      chunk({ chunkId: "chunk-2", fullPath: "C:/knowledge/incidents.xlsx", fileType: "excel", workbookSheet: "Open" })
    ];

    const response = toAgentResponse({
      ok: true,
      unsupported: {
        reason: "insufficient_grounding",
        message: "The available sources do not contain enough information."
      },
      chunks
    });

    expect(response.references).toEqual([
      { fullPath: "C:/knowledge/incidents.xlsx", fileType: "excel", workbookSheet: "Open" }
    ]);
    expect(response.unsupported).toEqual({
      reason: "insufficient_grounding",
      message: "The available sources do not contain enough information."
    });
  });

  it("maps a typed failure to an error envelope", () => {
    const response = toAgentResponse({
      ok: false,
      code: "validation_failed",
      message: "Answer failed validation after the repair attempt."
    });

    expect(response).toEqual({
      ok: false,
      references: [],
      error: {
        code: "validation_failed",
        message: "Answer failed validation after the repair attempt."
      }
    });
  });

  it("deduplicates references by full path and locator metadata", () => {
    expect(
      referencesFromChunks([
        chunk({ chunkId: "a", page: 1 }),
        chunk({ chunkId: "b", page: 1 }),
        chunk({ chunkId: "c", page: 2 })
      ])
    ).toEqual([
      { fullPath: "C:/knowledge/policy.md", fileType: "markdown", page: 1 },
      { fullPath: "C:/knowledge/policy.md", fileType: "markdown", page: 2 }
    ]);
  });
});
