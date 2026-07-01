import fs from "node:fs/promises";
import path from "node:path";
import type { KnowledgeIndexWriter } from "@/src/domain/ports";

export function createJsonIndexWriter(indexDirectory = path.resolve(process.cwd(), ".cache", "knowledge-index")): KnowledgeIndexWriter {
  return {
    write: async (index) => {
      await fs.mkdir(indexDirectory, { recursive: true });
      const targetPath = path.join(indexDirectory, "index.json");
      const tempPath = path.join(indexDirectory, `index.${process.pid}.${Date.now()}.tmp`);

      await fs.writeFile(tempPath, `${JSON.stringify(index, null, 2)}\n`, "utf8");
      await fs.rename(tempPath, targetPath);
    }
  };
}
