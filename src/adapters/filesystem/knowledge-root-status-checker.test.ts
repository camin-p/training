import path from "node:path";
import { describe, expect, it } from "vitest";
import { createDefaultKnowledgeRootStatusChecker, resolveDefaultKnowledgeRoot } from "./knowledge-root-status-checker";

describe("knowledge root status checker", () => {
  it("reuses the default knowledge root resolver and status checker", async () => {
    const root = resolveDefaultKnowledgeRoot(path.resolve("C:/repo/ford-training"));
    const checker = createDefaultKnowledgeRootStatusChecker();

    await expect(
      checker.check({
        ...root,
        fullPath: path.resolve("C:/repo/ford-training/missing")
      })
    ).resolves.toMatchObject({
      ok: false,
      error: {
        code: "missing_folder"
      }
    });
  });
});
