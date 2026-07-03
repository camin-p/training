import fs from "node:fs/promises";
import path from "node:path";
import type { KnowledgeIndexReader } from "@/src/domain/ports";
import type { KnowledgeIndex } from "@/src/domain/types";

export function createJsonIndexReader(
  indexPath = path.resolve(/*turbopackIgnore: true*/ process.cwd(), ".cache", "knowledge-index", "index.json")
): KnowledgeIndexReader {
  return {
    read: async () => {
      const raw = await fs.readFile(indexPath, "utf8");
      return JSON.parse(raw) as KnowledgeIndex;
    }
  };
}
