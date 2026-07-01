export type Reference = {
  fullPath: string;
  fileType: "pdf" | "docx" | "markdown" | "excel" | "image";
  workbookSheet?: string;
  page?: number;
  section?: string;
};

export type ChatErrorCode =
  | "invalid_request"
  | "missing_folder"
  | "unreadable_source"
  | "gemini_config"
  | "gemini_call"
  | "prompt_load"
  | "validation_failed"
  | "index_unavailable";

export type AgentResponse = {
  ok: boolean;
  answer?: string;
  references: Reference[];
  unsupported?: {
    reason: "no_relevant_source" | "insufficient_grounding" | "validation_failed";
    message: string;
  };
  error?: {
    code: ChatErrorCode;
    message: string;
  };
  diagnostics?: {
    retrievedCount?: number;
    skippedSourceCount?: number;
    promptReloaded?: boolean;
  };
};

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export type ChatRequest = {
  question: string;
  recentMessages?: ChatMessage[];
};

export type KnowledgeRoot = {
  id: string;
  fullPath: string;
};

export type KnowledgeRootStatus =
  | {
      ok: true;
      root: KnowledgeRoot;
    }
  | {
      ok: false;
      root: KnowledgeRoot;
      error: {
        code: Extract<ChatErrorCode, "missing_folder" | "unreadable_source">;
        message: string;
      };
    };

export type GuardedKnowledgePath =
  | {
      ok: true;
      root: KnowledgeRoot;
      fullPath: string;
    }
  | {
      ok: false;
      root: KnowledgeRoot;
      rejectedPath: string;
      reason: "outside_knowledge_root" | "unreadable_source";
    };

export type SourceFileType = Reference["fileType"];

export type SourceChunk = {
  chunkId: string;
  sourceId: string;
  fullPath: string;
  fileType: SourceFileType;
  textExcerpt: string;
  createdAt: string;
  updatedAt: string;
  section?: string;
  page?: number;
  workbookSheet?: string;
};

export type SkippedSource = {
  fullPath: string;
  reason: string;
};

export type KnowledgeIndex = {
  generatedAt: string;
  root: KnowledgeRoot;
  chunks: SourceChunk[];
  skippedSources: SkippedSource[];
  scannedCount: number;
  indexedSourceCount: number;
};

export type IndexingResult = KnowledgeIndex;
