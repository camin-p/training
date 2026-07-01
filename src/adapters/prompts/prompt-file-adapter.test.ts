import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createPromptFileAdapter } from "./prompt-file-adapter";

const LAYERS = ["guard-rail", "validation", "workflow-instruction", "output-restriction"] as const;

async function makePromptsDir(tmpDir: string): Promise<void> {
  for (const layer of LAYERS) {
    await fs.mkdir(path.join(tmpDir, layer), { recursive: true });
  }
}

describe("prompt-file-adapter", () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "ford-prompts-test-"));
    await makePromptsDir(tmpDir);
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true });
  });

  it("reads files from all four folders in correct layer order", async () => {
    await fs.writeFile(path.join(tmpDir, "guard-rail", "a.md"), "guard rail content", "utf-8");
    await fs.writeFile(path.join(tmpDir, "validation", "a.md"), "validation content", "utf-8");
    await fs.writeFile(path.join(tmpDir, "workflow-instruction", "a.md"), "workflow content", "utf-8");
    await fs.writeFile(path.join(tmpDir, "output-restriction", "a.md"), "output content", "utf-8");

    const adapter = createPromptFileAdapter(tmpDir);
    const { composedPrompt, layerCount } = await adapter.load();

    const parts = composedPrompt.split("\n\n");
    expect(parts[0]).toBe("guard rail content");
    expect(parts[1]).toBe("validation content");
    expect(parts[2]).toBe("workflow content");
    expect(parts[3]).toBe("output content");
    expect(layerCount).toBe(4);
  });

  it("sorts files alphabetically within each folder", async () => {
    await fs.writeFile(path.join(tmpDir, "guard-rail", "b.md"), "second", "utf-8");
    await fs.writeFile(path.join(tmpDir, "guard-rail", "a.md"), "first", "utf-8");
    await fs.writeFile(path.join(tmpDir, "guard-rail", "c.txt"), "third", "utf-8");

    const adapter = createPromptFileAdapter(tmpDir);
    const { composedPrompt } = await adapter.load();

    expect(composedPrompt).toBe("first\n\nsecond\n\nthird");
  });

  it("skips .gitkeep files", async () => {
    await fs.writeFile(path.join(tmpDir, "guard-rail", ".gitkeep"), "", "utf-8");
    await fs.writeFile(path.join(tmpDir, "guard-rail", "rule.md"), "keep me", "utf-8");

    const adapter = createPromptFileAdapter(tmpDir);
    const { composedPrompt } = await adapter.load();

    expect(composedPrompt).toBe("keep me");
    expect(composedPrompt).not.toContain(".gitkeep");
  });

  it("includes only .md and .txt files; skips other extensions", async () => {
    await fs.writeFile(path.join(tmpDir, "guard-rail", "keep.md"), "md content", "utf-8");
    await fs.writeFile(path.join(tmpDir, "guard-rail", "keep.txt"), "txt content", "utf-8");
    await fs.writeFile(path.join(tmpDir, "guard-rail", "skip.json"), "json content", "utf-8");
    await fs.writeFile(path.join(tmpDir, "guard-rail", "skip.yaml"), "yaml content", "utf-8");

    const adapter = createPromptFileAdapter(tmpDir);
    const { composedPrompt } = await adapter.load();

    expect(composedPrompt).toContain("md content");
    expect(composedPrompt).toContain("txt content");
    expect(composedPrompt).not.toContain("json content");
    expect(composedPrompt).not.toContain("yaml content");
  });

  it("empty folder produces no output for that layer (not an error)", async () => {
    await fs.writeFile(path.join(tmpDir, "validation", "a.md"), "validation only", "utf-8");

    const adapter = createPromptFileAdapter(tmpDir);
    const { composedPrompt, layerCount } = await adapter.load();

    expect(composedPrompt).toBe("validation only");
    expect(layerCount).toBe(1);
  });

  it("returns empty composedPrompt and layerCount 0 when all folders are empty", async () => {
    const adapter = createPromptFileAdapter(tmpDir);
    const { composedPrompt, layerCount } = await adapter.load();

    expect(composedPrompt).toBe("");
    expect(layerCount).toBe(0);
  });

  it("throws when a required folder does not exist", async () => {
    await fs.rm(path.join(tmpDir, "guard-rail"), { recursive: true });

    const adapter = createPromptFileAdapter(tmpDir);
    await expect(adapter.load()).rejects.toThrow("Cannot read prompt folder: guard-rail");
  });

  it("throws naming the first failing folder", async () => {
    await fs.rm(path.join(tmpDir, "validation"), { recursive: true });

    const adapter = createPromptFileAdapter(tmpDir);
    await expect(adapter.load()).rejects.toThrow("Cannot read prompt folder: validation");
  });

  // chmod 0o000 is a no-op on Windows; POSIX-only test
  it.skipIf(process.platform === "win32")("throws with file context when an individual prompt file cannot be read", async () => {
    await fs.writeFile(path.join(tmpDir, "guard-rail", "rule.md"), "content", "utf-8");
    await fs.chmod(path.join(tmpDir, "guard-rail", "rule.md"), 0o000);

    const adapter = createPromptFileAdapter(tmpDir);
    try {
      await expect(adapter.load()).rejects.toThrow("Cannot read prompt file: guard-rail/rule.md");
    } finally {
      await fs.chmod(path.join(tmpDir, "guard-rail", "rule.md"), 0o644);
    }
  });
});
