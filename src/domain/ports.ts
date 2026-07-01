import type { GuardedKnowledgePath, IndexingResult, KnowledgeIndex, KnowledgeRoot, KnowledgeRootStatus, SourceChunk } from "./types";

export type KnowledgeSourceScanner = {
  scan(root: KnowledgeRoot): Promise<GuardedKnowledgePath[]>;
};

export type SourceParser = {
  parse(source: Extract<GuardedKnowledgePath, { ok: true }>): Promise<SourceChunk[]>;
};

export type KnowledgeIndexWriter = {
  write(index: KnowledgeIndex): Promise<void>;
};

export type OperationalLogger = {
  warn(event: string, metadata: Record<string, string | number | boolean | null>): void;
};

export type KnowledgeRootStatusChecker = {
  check(root: KnowledgeRoot): Promise<KnowledgeRootStatus>;
};

export type IndexingService = {
  index(root: KnowledgeRoot): Promise<IndexingResult>;
};
