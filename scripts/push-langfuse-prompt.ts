import { LangfuseClient } from "@langfuse/client";
import fs from "node:fs";
import path from "node:path";
import { createPromptFileAdapter } from "@/src/adapters/prompts/prompt-file-adapter";

const DEFAULT_PROMPT_NAME = "ford-training-system-prompt";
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

async function main() {
  loadEnvFile(path.resolve(process.cwd(), ".env"));
  loadEnvFile(path.resolve(process.cwd(), ".env.local"));

  const promptName = process.env.LANGFUSE_PROMPT_NAME?.trim() || DEFAULT_PROMPT_NAME;
  const label = process.env.LANGFUSE_PROMPT_LABEL?.trim() || DEFAULT_PROMPT_LABEL;

  const { composedPrompt, layerCount } = await createPromptFileAdapter().load();
  if (!composedPrompt.trim()) {
    throw new Error("No local prompt content found to push to Langfuse.");
  }

  const langfuse = new LangfuseClient();
  await langfuse.prompt.create({
    name: promptName,
    type: "text",
    prompt: composedPrompt,
    labels: [label]
  });

  console.log("Pushed Langfuse prompt:", promptName);
  console.log("Label:", label);
  console.log("Local layers:", layerCount);
  await langfuse.shutdown();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
