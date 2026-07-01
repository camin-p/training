import fs from "node:fs/promises";
import path from "node:path";
import type { KnowledgeSourceScanner } from "@/src/domain/ports";
import type { GuardedKnowledgePath, KnowledgeRoot } from "@/src/domain/types";
import { guardKnowledgePath } from "./knowledge-root-adapter";

const SUPPORTED_SOURCE_EXTENSIONS = new Set([".md", ".markdown", ".txt", ".text", ".pdf", ".docx", ".xlsx", ".xlsm", ".jpg", ".jpeg", ".png", ".gif", ".webp"]);

type SourceScannerFs = {
  readdir(fullPath: string, options: { withFileTypes: true }): Promise<MinimalDirent[]>;
  realpath(fullPath: string): Promise<string>;
};

type MinimalDirent = {
  name: string;
  isDirectory(): boolean;
  isFile(): boolean;
  isSymbolicLink?(): boolean;
};

export function createKnowledgeSourceScanner(fsAdapter: SourceScannerFs = fs): KnowledgeSourceScanner {
  return {
    scan: (root) => scanKnowledgeSources(root, fsAdapter)
  };
}

async function scanKnowledgeSources(root: KnowledgeRoot, fsAdapter: SourceScannerFs): Promise<GuardedKnowledgePath[]> {
  const results: GuardedKnowledgePath[] = [];
  await scanDirectory(root, root.fullPath, results, fsAdapter);

  return results.sort((a, b) => pathForSort(a).localeCompare(pathForSort(b)));
}

async function scanDirectory(
  root: KnowledgeRoot,
  directoryPath: string,
  results: GuardedKnowledgePath[],
  fsAdapter: SourceScannerFs
) {
  let entries: MinimalDirent[];

  try {
    entries = await fsAdapter.readdir(directoryPath, { withFileTypes: true });
  } catch {
    results.push({
      ok: false,
      root,
      rejectedPath: directoryPath,
      reason: "unreadable_source"
    });
    return;
  }

  for (const entry of entries) {
    const fullPath = path.join(directoryPath, entry.name);

    if (entry.isDirectory()) {
      const guardedDirectory = await guardKnowledgePath(root, fullPath, {
        stat: async () => ({ isDirectory: () => true }),
        lstat: async () => ({ isDirectory: () => true, isSymbolicLink: () => false }),
        readdir: async (guardedPath) => fsAdapter.readdir(guardedPath, { withFileTypes: true }),
        realpath: fsAdapter.realpath
      });

      if (guardedDirectory.ok) {
        await scanDirectory(root, guardedDirectory.fullPath, results, fsAdapter);
      }

      continue;
    }

    if ((!entry.isFile() && !entry.isSymbolicLink?.()) || !SUPPORTED_SOURCE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
      continue;
    }

    results.push(await guardSourcePath(root, fullPath, fsAdapter));
  }
}

function pathForSort(source: GuardedKnowledgePath): string {
  return canonicalSortPath(source.ok ? source.fullPath : source.rejectedPath);
}

function canonicalSortPath(fullPath: string): string {
  return path.normalize(fullPath).toLowerCase();
}

function guardSourcePath(root: KnowledgeRoot, fullPath: string, fsAdapter: SourceScannerFs) {
  return guardKnowledgePath(root, fullPath, {
    stat: async () => ({ isDirectory: () => false }),
    lstat: async () => ({ isDirectory: () => false, isSymbolicLink: () => false }),
    readdir: async (guardedPath) => fsAdapter.readdir(guardedPath, { withFileTypes: true }),
    realpath: fsAdapter.realpath
  });
}
