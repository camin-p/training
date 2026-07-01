import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createKnowledgeSourceScanner } from "./knowledge-source-scanner";
import type { KnowledgeRoot } from "@/src/domain/types";

describe("knowledge source scanner", () => {
  let tempDir: string;
  let root: KnowledgeRoot;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "ford-training-scan-"));
    root = { id: "default", fullPath: tempDir };
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it("recursively scans supported source files inside the guarded root", async () => {
    await fs.mkdir(path.join(tempDir, "nested"), { recursive: true });
    await fs.writeFile(path.join(tempDir, "a.md"), "A", "utf8");
    await fs.writeFile(path.join(tempDir, "nested", "b.markdown"), "B", "utf8");
    await fs.writeFile(path.join(tempDir, "nested", "c.txt"), "C", "utf8");
    await fs.writeFile(path.join(tempDir, "source.pdf"), "PDF", "utf8");
    await fs.writeFile(path.join(tempDir, "manual.docx"), "Word", "utf8");
    await fs.writeFile(path.join(tempDir, "book.xlsx"), "Excel", "utf8");
    await fs.writeFile(path.join(tempDir, "macro.xlsm"), "Excel", "utf8");
    await fs.writeFile(path.join(tempDir, "skip.png"), "image file", "utf8");

    const scanner = createKnowledgeSourceScanner();
    const results = await scanner.scan(root);

    expect(results).toEqual([
      expect.objectContaining({ ok: true, fullPath: path.join(tempDir, "a.md") }),
      expect.objectContaining({ ok: true, fullPath: path.join(tempDir, "book.xlsx") }),
      expect.objectContaining({ ok: true, fullPath: path.join(tempDir, "macro.xlsm") }),
      expect.objectContaining({ ok: true, fullPath: path.join(tempDir, "manual.docx") }),
      expect.objectContaining({ ok: true, fullPath: path.join(tempDir, "nested", "b.markdown") }),
      expect.objectContaining({ ok: true, fullPath: path.join(tempDir, "nested", "c.txt") }),
      expect.objectContaining({ ok: true, fullPath: path.join(tempDir, "skip.png") }),
      expect.objectContaining({ ok: true, fullPath: path.join(tempDir, "source.pdf") })
    ]);
  });

  it("does not recurse into directories that resolve outside the guarded root", async () => {
    const outsideDir = await fs.mkdtemp(path.join(os.tmpdir(), "ford-training-outside-"));
    const linkedDir = path.join(tempDir, "linked-outside");

    try {
      await fs.writeFile(path.join(outsideDir, "secret.md"), "outside", "utf8");
      await fs.symlink(outsideDir, linkedDir, "junction");

      const scanner = createKnowledgeSourceScanner();
      const results = await scanner.scan(root);

      expect(results).toEqual([]);
    } finally {
      await fs.rm(outsideDir, { recursive: true, force: true });
    }
  });

  it("records unreadable nested directories and continues scanning siblings", async () => {
    const scanner = createKnowledgeSourceScanner({
      readdir: async (directoryPath) => {
        if (directoryPath.endsWith(`${path.sep}blocked`)) {
          throw new Error("access denied");
        }

        if (directoryPath === tempDir) {
          return [
            dirent("blocked", "directory"),
            dirent("open", "directory")
          ];
        }

        return [dirent("source.md", "file")];
      },
      realpath: async (fullPath) => fullPath
    });

    const results = await scanner.scan(root);

    expect(results).toEqual([
      expect.objectContaining({
        ok: false,
        rejectedPath: path.join(tempDir, "blocked"),
        reason: "unreadable_source"
      }),
      expect.objectContaining({
        ok: true,
        fullPath: path.join(tempDir, "open", "source.md")
      })
    ]);
  });

  it("rejects symlinked markdown files that resolve outside the guarded root", async () => {
    const linkedFile = path.join(tempDir, "secret.md");
    const outsideSource = path.join(path.dirname(tempDir), "outside", "secret.md");
    const scanner = createKnowledgeSourceScanner({
      readdir: async (directoryPath) => {
        if (directoryPath === tempDir) {
          return [dirent("secret.md", "symlink")];
        }

        return [];
      },
      realpath: async (fullPath) => (fullPath === linkedFile ? outsideSource : fullPath)
    });
    const results = await scanner.scan(root);

    expect(results).toEqual([
      expect.objectContaining({
        ok: false,
        rejectedPath: outsideSource,
        reason: "outside_knowledge_root"
      })
    ]);
  });
});

function dirent(name: string, type: "directory" | "file" | "symlink") {
  return {
    name,
    isDirectory: () => type === "directory",
    isFile: () => type === "file",
    isSymbolicLink: () => type === "symlink"
  };
}
