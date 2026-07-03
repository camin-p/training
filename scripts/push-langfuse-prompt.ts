import { LangfuseClient } from "@langfuse/client";
import fs from "node:fs";
import path from "node:path";
import {
  readPromptLayers,
  type PromptLayerName
} from "@/src/adapters/prompts/prompt-file-adapter";

const DEFAULT_PROMPT_NAMES: Record<PromptLayerName, string> = {
  "guard-rail": "ford-training-guard-rail",
  validation: "ford-training-validation",
  "workflow-instruction": "ford-training-workflow-instruction",
  "output-restriction": "ford-training-output-restriction"
};
const DEFAULT_PROMPT_LABEL = "production";

function loadEnvFile(filePath: string): void {
  if (!fs.existsSync(filePath)) return;

  const contents = fs.readFileSync(filePath, "utf8");
  for (const line of contents.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex < 1) continue;

    const key = trimmed.slice(0, separatorIndex).trim();
    const rawValue = trimmed.slice(separatorIndex + 1).trim();
    const value = rawValue.replace(/^['"]|['"]$/g, "");
    process.env[key] ??= value;
  }
}

function resolvePromptNames(): Record<PromptLayerName, string> {
  return {
    "guard-rail": process.env.LANGFUSE_GUARD_RAIL_PROMPT_NAME?.trim() || DEFAULT_PROMPT_NAMES["guard-rail"],
    validation: process.env.LANGFUSE_VALIDATION_PROMPT_NAME?.trim() || DEFAULT_PROMPT_NAMES.validation,
    "workflow-instruction":
      process.env.LANGFUSE_WORKFLOW_INSTRUCTION_PROMPT_NAME?.trim() || DEFAULT_PROMPT_NAMES["workflow-instruction"],
    "output-restriction":
      process.env.LANGFUSE_OUTPUT_RESTRICTION_PROMPT_NAME?.trim() || DEFAULT_PROMPT_NAMES["output-restriction"]
  };
}

async function main() {
  loadEnvFile(path.resolve(process.cwd(), ".env"));
  loadEnvFile(path.resolve(process.cwd(), ".env.local"));

  const promptNames = resolvePromptNames();
  const label = process.env.LANGFUSE_PROMPT_LABEL?.trim() || DEFAULT_PROMPT_LABEL;

  const layers = await readPromptLayers(path.resolve(process.cwd(), "prompts"));
  if (layers.length === 0) {
    throw new Error("No local prompt content found to push to Langfuse.");
  }

  const langfuse = new LangfuseClient();

  for (const { layer, content } of layers) {
    const promptName = promptNames[layer];
    await langfuse.prompt.create({
      name: promptName,
      type: "text",
      prompt: content,
      labels: [label]
    });

    console.log("Pushed Langfuse prompt:", promptName);
    console.log("Layer:", layer);
  }

  console.log("Label:", label);
  console.log("Local layers:", layers.length);
  await langfuse.shutdown();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
