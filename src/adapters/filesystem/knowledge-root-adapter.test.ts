import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  checkKnowledgeRootStatus,
  guardKnowledgePath,
  resolveDefaultKnowledgeRoot
} from "./knowledge-root-adapter";
import type { KnowledgeRoot } from "@/src/domain/types";

describe("knowledge root adapter", () => {
  const projectRoot = path.resolve("C:/repo/ford-training");

  function readableFs(realpath = async (fullPath: string) => fullPath) {
    return {
      stat: async () => ({ isDirectory: () => true }),
      lstat: async () => ({ isDirectory: () => true, isSymbolicLink: () => false }),
      readdir: async () => [],
      realpath
    };
  }

  it("resolves the default knowledge root under the repository", () => {
    const root = resolveDefaultKnowledgeRoot(projectRoot);

    expect(root).toEqual({
      id: "default",
      fullPath: path.join(projectRoot, "knowledge-folders", "default")
    });
  });

  it("accepts the configured root and nested descendant paths", async () => {
    const root = resolveDefaultKnowledgeRoot(projectRoot);

    await expect(guardKnowledgePath(root, ".", readableFs())).resolves.toMatchObject({
      ok: true,
      fullPath: root.fullPath
    });
    await expect(guardKnowledgePath(root, "guides/source.md", readableFs())).resolves.toMatchObject({
      ok: true,
      fullPath: path.join(root.fullPath, "guides", "source.md")
    });
  });

  it("accepts in-root child names that start with two dots", async () => {
    const root = resolveDefaultKnowledgeRoot(projectRoot);

    await expect(guardKnowledgePath(root, "..notes/source.md", readableFs())).resolves.toMatchObject({
      ok: true,
      fullPath: path.join(root.fullPath, "..notes", "source.md")
    });
  });

  it("rejects traversal, absolute outside-root, and prefix-lookalike paths", async () => {
    const root = resolveDefaultKnowledgeRoot(projectRoot);
    const outsidePath = path.join(projectRoot, "private.md");
    const prefixLookalikePath = path.join(projectRoot, "knowledge-folders", "default-sibling", "source.md");

    await expect(guardKnowledgePath(root, "../private.md", readableFs())).resolves.toMatchObject({
      ok: false,
      reason: "outside_knowledge_root"
    });
    await expect(guardKnowledgePath(root, outsidePath, readableFs())).resolves.toMatchObject({
      ok: false,
      reason: "outside_knowledge_root"
    });
    await expect(guardKnowledgePath(root, prefixLookalikePath, readableFs())).resolves.toMatchObject({
      ok: false,
      reason: "outside_knowledge_root"
    });
  });

  it("rejects in-root symlinks or junctions that resolve outside the knowledge root", async () => {
    const root = resolveDefaultKnowledgeRoot(projectRoot);
    const symlinkPath = path.join(root.fullPath, "linked", "secret.md");
    const outsideTarget = path.join(projectRoot, "private", "secret.md");

    const status = await guardKnowledgePath(
      root,
      symlinkPath,
      readableFs(async (fullPath) => (fullPath === symlinkPath ? outsideTarget : fullPath))
    );

    expect(status).toMatchObject({
      ok: false,
      rejectedPath: outsideTarget,
      reason: "outside_knowledge_root"
    });
  });

  it("returns ok status only for readable directories", async () => {
    const root = resolveDefaultKnowledgeRoot(projectRoot);
    const status = await checkKnowledgeRootStatus(root, readableFs());

    expect(status).toEqual({ ok: true, root });
  });

  it("returns missing_folder for absent or non-directory roots", async () => {
    const root = resolveDefaultKnowledgeRoot(projectRoot);
    const absent = await checkKnowledgeRootStatus(root, {
      stat: async () => {
        throw Object.assign(new Error("not found"), { code: "ENOENT" });
      },
      lstat: async () => ({ isDirectory: () => false, isSymbolicLink: () => false }),
      readdir: async () => [],
      realpath: async (fullPath) => fullPath
    });
    const fileRoot = await checkKnowledgeRootStatus(root, {
      stat: async () => ({ isDirectory: () => false }),
      lstat: async () => ({ isDirectory: () => false, isSymbolicLink: () => false }),
      readdir: async () => [],
      realpath: async (fullPath) => fullPath
    });

    expect(absent.ok).toBe(false);
    expect(absent.ok === false && absent.error.code).toBe("missing_folder");
    expect(fileRoot.ok).toBe(false);
    expect(fileRoot.ok === false && fileRoot.error.code).toBe("missing_folder");
  });

  it("returns unreadable_source when the directory cannot be read", async () => {
    const root: KnowledgeRoot = resolveDefaultKnowledgeRoot(projectRoot);
    const status = await checkKnowledgeRootStatus(root, {
      stat: async () => ({ isDirectory: () => true }),
      lstat: async () => ({ isDirectory: () => true, isSymbolicLink: () => false }),
      readdir: async () => {
        throw Object.assign(new Error("access denied"), { code: "EACCES" });
      },
      realpath: async (fullPath) => fullPath
    });

    expect(status.ok).toBe(false);
    expect(status.ok === false && status.error).toEqual({
      code: "unreadable_source",
      message: `Knowledge folder is not readable: ${root.fullPath}`
    });
  });

  it("returns missing_folder when the configured root itself is a symlink", async () => {
    const root = resolveDefaultKnowledgeRoot(projectRoot);
    const status = await checkKnowledgeRootStatus(root, {
      stat: async () => ({ isDirectory: () => true }),
      lstat: async () => ({ isDirectory: () => true, isSymbolicLink: () => true }),
      readdir: async () => [],
      realpath: async (fullPath) => fullPath
    });

    expect(status.ok).toBe(false);
    expect(status.ok === false && status.error.code).toBe("missing_folder");
  });
});
