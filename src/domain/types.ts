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
