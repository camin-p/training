import fs from "node:fs/promises";
import path from "node:path";
import type { PromptLoadResult, PromptLoader } from "@/src/domain/ports";

const LAYER_ORDER = ["guard-rail", "validation", "workflow-instruction", "output-restriction"] as const;
const ALLOWED_EXTENSIONS = new Set([".md", ".txt"]);

export function createPromptFileAdapter(
  promptsDir = path.resolve(/*turbopackIgnore: true*/ process.cwd(), "prompts")
): PromptLoader {
  return {
    async load(): Promise<PromptLoadResult> {
      const layers: string[] = [];

      for (const layer of LAYER_ORDER) {
        const layerDir = path.join(promptsDir, layer);
        let entries: string[];
        try {
          entries = await fs.readdir(layerDir);
        } catch (e) {
          throw new Error(`Cannot read prompt folder: ${layer}`, { cause: e });
        }

        const files = entries
          .filter((f) => ALLOWED_EXTENSIONS.has(path.extname(f).toLowerCase()))
          .sort();

        const contents: string[] = [];
        for (const file of files) {
          try {
            contents.push(await fs.readFile(path.join(layerDir, file), "utf-8"));
          } catch (e) {
            throw new Error(`Cannot read prompt file: ${layer}/${file}`, { cause: e });
          }
        }

        if (contents.length > 0) layers.push(contents.join("\n\n"));
      }

      return { composedPrompt: layers.join("\n\n"), layerCount: layers.length };
    }
  };
}
