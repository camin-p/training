import type {
  KnowledgeIndexWriter,
  KnowledgeRootStatusChecker,
  KnowledgeSourceScanner,
  OperationalLogger,
  SourceParser
} from "@/src/domain/ports";
import type { IndexingResult, KnowledgeIndex, KnowledgeRoot, SkippedSource, SourceChunk } from "@/src/domain/types";

export type IndexKnowledgeRootOptions = {
  rootStatusChecker?: KnowledgeRootStatusChecker;
  scanner: KnowledgeSourceScanner;
  parser: SourceParser;
  writer: KnowledgeIndexWriter;
  logger?: OperationalLogger;
  now?: () => Date;
};

export async function indexKnowledgeRoot(root: KnowledgeRoot, options: IndexKnowledgeRootOptions): Promise<IndexingResult> {
  const generatedAt = (options.now ?? (() => new Date()))().toISOString();
  const skippedSources: SkippedSource[] = [];

  if (options.rootStatusChecker) {
    const status = await options.rootStatusChecker.check(root);

    if (!status.ok) {
      recordSkippedSource(skippedSources, options.logger, {
        fullPath: root.fullPath,
        reason: status.error.code
      });

      const unavailableIndex = createIndex(generatedAt, root, [], skippedSources, 0, 0);
      await options.writer.write(unavailableIndex);

      return unavailableIndex;
    }
  }

  const scannedSources = await options.scanner.scan(root);
  const chunks: SourceChunk[] = [];
  let indexedSourceCount = 0;

  for (const source of scannedSources) {
    if (!source.ok) {
      recordSkippedSource(skippedSources, options.logger, {
        fullPath: source.rejectedPath,
        reason: source.reason
      });
      continue;
    }

    try {
      chunks.push(...(await options.parser.parse(source)));
      indexedSourceCount++;
    } catch (error) {
      recordSkippedSource(skippedSources, options.logger, {
        fullPath: source.fullPath,
        reason: error instanceof Error ? error.message : "unknown parser error"
      });
    }
  }

  const index = createIndex(generatedAt, root, chunks, skippedSources, scannedSources.length, indexedSourceCount);

  await options.writer.write(index);

  options.logger?.info("indexing_complete", {
    rootPath: root.fullPath,
    scannedCount: scannedSources.length,
    indexedSourceCount,
    skippedCount: skippedSources.length,
    generatedAt
  });

  return index;
}

function createIndex(
  generatedAt: string,
  root: KnowledgeRoot,
  chunks: SourceChunk[],
  skippedSources: SkippedSource[],
  scannedCount: number,
  indexedSourceCount: number
): KnowledgeIndex {
  return {
    generatedAt,
    root,
    chunks,
    skippedSources,
    scannedCount,
    indexedSourceCount
  };
}

function recordSkippedSource(skippedSources: SkippedSource[], logger: OperationalLogger | undefined, skippedSource: SkippedSource) {
  skippedSources.push(skippedSource);
  logger?.warn("knowledge_source_skipped", {
    fullPath: skippedSource.fullPath,
    reason: skippedSource.reason
  });
}
