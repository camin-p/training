import type { ChatErrorCode, GuardedKnowledgePath, IndexingResult, KnowledgeIndex, KnowledgeRoot, KnowledgeRootStatus, SourceChunk } from "./types";

export type KnowledgeSourceScanner = {
  scan(root: KnowledgeRoot): Promise<GuardedKnowledgePath[]>;
};

export type SourceParser = {
  parse(source: Extract<GuardedKnowledgePath, { ok: true }>): Promise<SourceChunk[]>;
};

export type KnowledgeIndexWriter = {
  write(index: KnowledgeIndex): Promise<void>;
};

export type KnowledgeIndexReader = {
  read(): Promise<KnowledgeIndex>;
};

export type OperationalLogger = {
  warn(event: string, metadata: Record<string, string | number | boolean | null>): void;
  info(event: string, metadata: Record<string, string | number | boolean | null>): void;
};

export type KnowledgeRootStatusChecker = {
  check(root: KnowledgeRoot): Promise<KnowledgeRootStatus>;
};

export type IndexingService = {
  index(root: KnowledgeRoot): Promise<IndexingResult>;
};

export type GeminiImagePart = {
  mimeType: string;
  data: Buffer;
};

export type GeminiGenerateResult =
  | { ok: true; text: string }
  | { ok: false; code: Extract<ChatErrorCode, "gemini_config" | "gemini_call">; message: string };

export type GeminiAdapter = {
  generate(prompt: string, imageParts?: GeminiImagePart[]): Promise<GeminiGenerateResult>;
};

export type PromptLoadResult = {
  composedPrompt: string;
  layerCount: number;
};

export type PromptLoader = {
  load(): Promise<PromptLoadResult>;
};

export type TraceObservationType = "span" | "generation" | "retriever" | "guardrail" | "chain";

export type TraceAttributes = {
  input?: unknown;
  output?: unknown;
  metadata?: Record<string, string | number | boolean | null>;
  model?: string;
  level?: "DEBUG" | "DEFAULT" | "WARNING" | "ERROR";
  statusMessage?: string;
};

export type TraceObservation = {
  update(attributes: TraceAttributes): void;
};

export type Tracer = {
  active<T>(
    name: string,
    type: TraceObservationType,
    attributes: TraceAttributes,
    fn: (observation: TraceObservation) => Promise<T>
  ): Promise<T>;
  flush(): Promise<void>;
};
