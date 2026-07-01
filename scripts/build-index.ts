import { resolveDefaultKnowledgeRoot } from "@/src/adapters/filesystem/knowledge-root-adapter";
import { createKnowledgeSourceScanner } from "@/src/adapters/filesystem/knowledge-source-scanner";
import { createJsonIndexWriter } from "@/src/adapters/index/json-index-adapter";
import { parseMarkdownSource } from "@/src/adapters/parsers/markdown-parser";
import { indexKnowledgeRoot } from "@/src/application/indexing-service";
import type { GuardedKnowledgePath } from "@/src/domain/types";
import type { SourceParser } from "@/src/domain/ports";

const combinedParser: SourceParser = {
  parse: async (source: Extract<GuardedKnowledgePath, { ok: true }>) => {
    return parseMarkdownSource(source);
  }
};

async function main() {
  const root = resolveDefaultKnowledgeRoot();
  console.log("Knowledge root:", root.fullPath);

  const result = await indexKnowledgeRoot(root, {
    scanner: createKnowledgeSourceScanner(),
    parser: combinedParser,
    writer: createJsonIndexWriter(),
    logger: {
      info: (event, meta) => console.log("[info]", event, meta),
      warn: (event, meta) => console.warn("[warn]", event, meta)
    }
  });

  console.log("Indexed sources:", result.indexedSourceCount);
  console.log("Chunks:", result.chunks.length);
  console.log("Skipped:", result.skippedSources.length);
  if (result.skippedSources.length > 0) {
    result.skippedSources.forEach(s => console.warn("  skipped:", s.fullPath, s.reason));
  }
}

main().catch(e => { console.error(e); process.exit(1); });
