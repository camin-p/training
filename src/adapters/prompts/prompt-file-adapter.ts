import fs from "node:fs/promises";
import path from "node:path";
import type { PromptLoadResult, PromptLoader } from "@/src/domain/ports";

export const PROMPT_LAYER_ORDER = ["guard-rail", "validation", "workflow-instruction", "output-restriction"] as const;
export type PromptLayerName = (typeof PROMPT_LAYER_ORDER)[number];

const ALLOWED_EXTENSIONS = new Set([".md", ".txt"]);

export async function readPromptLayers(promptsDir: string): Promise<Array<{ layer: PromptLayerName; content: string }>> {
  const layers: Array<{ layer: PromptLayerName; content: string }> = [];

  for (const layer of PROMPT_LAYER_ORDER) {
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

    if (contents.length > 0) layers.push({ layer, content: contents.join("\n\n") });
  }

  return layers;
}

export function createPromptFileAdapter(
  promptsDir = path.resolve(/*turbopackIgnore: true*/ process.cwd(), "prompts")
): PromptLoader {
  return {
    async load(): Promise<PromptLoadResult> {
      const layers = await readPromptLayers(promptsDir);

      return {
        composedPrompt: layers.map(({ content }) => content).join("\n\n"),
        layerCount: layers.length
      };
    }
  };
}
