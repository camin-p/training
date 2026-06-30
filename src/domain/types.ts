export type Reference = {
  fullPath: string;
  fileType: "pdf" | "docx" | "markdown" | "excel" | "image";
  workbookSheet?: string;
  page?: number;
  section?: string;
};

export type AgentResponse = {
  ok: boolean;
  answer?: string;
  references: Reference[];
  unsupported?: {
    reason: "no_relevant_source" | "insufficient_grounding" | "validation_failed";
    message: string;
  };
  error?: {
    code: string;
    message: string;
  };
  diagnostics?: {
    retrievedCount?: number;
    skippedSourceCount?: number;
    promptReloaded?: boolean;
  };
};
