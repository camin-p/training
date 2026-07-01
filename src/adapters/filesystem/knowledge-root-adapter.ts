import fs from "node:fs/promises";
import path from "node:path";
import type { GuardedKnowledgePath, KnowledgeRoot, KnowledgeRootStatus } from "@/src/domain/types";

type MinimalDirentStat = {
  isDirectory(): boolean;
  isSymbolicLink?(): boolean;
};

type KnowledgeRootFs = {
  stat(fullPath: string): Promise<MinimalDirentStat>;
  lstat(fullPath: string): Promise<MinimalDirentStat>;
  readdir(fullPath: string): Promise<unknown>;
  realpath(fullPath: string): Promise<string>;
};

const DEFAULT_KNOWLEDGE_ROOT_ID = "default";

export function resolveDefaultKnowledgeRoot(projectRoot = process.cwd()): KnowledgeRoot {
  return {
    id: DEFAULT_KNOWLEDGE_ROOT_ID,
    fullPath: path.resolve(projectRoot, "knowledge-folders", DEFAULT_KNOWLEDGE_ROOT_ID)
  };
}

export async function guardKnowledgePath(
  root: KnowledgeRoot,
  candidatePath: string,
  fsAdapter: KnowledgeRootFs = fs
): Promise<GuardedKnowledgePath> {
  const rootPath = path.resolve(root.fullPath);
  const resolvedCandidate = path.resolve(rootPath, candidatePath);

  if (!isPathInside(rootPath, resolvedCandidate)) {
    return rejectedPath(root, resolvedCandidate);
  }

  try {
    const realRoot = await fsAdapter.realpath(rootPath);
    const realCandidate = await fsAdapter.realpath(resolvedCandidate);

    if (!isPathInside(realRoot, realCandidate)) {
      return rejectedPath(root, realCandidate);
    }
  } catch {
    return rejectedPath(root, resolvedCandidate);
  }

  return {
    ok: true,
    root,
    fullPath: resolvedCandidate
  };
}

function rejectedPath(root: KnowledgeRoot, fullPath: string): GuardedKnowledgePath {
  return {
    ok: false,
    root,
    rejectedPath: fullPath,
    reason: "outside_knowledge_root"
  };
}

function isPathInside(rootPath: string, candidatePath: string) {
  const relativePath = path.relative(rootPath, candidatePath);

  return relativePath === "" || (relativePath !== ".." && !relativePath.startsWith(`..${path.sep}`) && !path.isAbsolute(relativePath));
}

export async function checkKnowledgeRootStatus(
  root: KnowledgeRoot,
  fsAdapter: KnowledgeRootFs = fs
): Promise<KnowledgeRootStatus> {
  try {
    const linkStats = await fsAdapter.lstat(root.fullPath);

    if (linkStats.isSymbolicLink?.()) {
      return missingFolder(root);
    }

    const stats = await fsAdapter.stat(root.fullPath);

    if (!stats.isDirectory()) {
      return missingFolder(root);
    }

    await fsAdapter.readdir(root.fullPath);

    return {
      ok: true,
      root
    };
  } catch (error) {
    if (isMissingPathError(error)) {
      return missingFolder(root);
    }

    return {
      ok: false,
      root,
      error: {
        code: "unreadable_source",
        message: `Knowledge folder is not readable: ${root.fullPath}`
      }
    };
  }
}

function missingFolder(root: KnowledgeRoot): KnowledgeRootStatus {
  return {
    ok: false,
    root,
    error: {
      code: "missing_folder",
      message: `Knowledge folder is missing or is not a directory: ${root.fullPath}`
    }
  };
}

function isMissingPathError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error.code === "ENOENT" || error.code === "ENOTDIR")
  );
}
