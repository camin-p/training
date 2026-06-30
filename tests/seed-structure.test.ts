import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const requiredPaths = [
  "app",
  "src/application",
  "src/domain",
  "src/adapters",
  "src/ui",
  "prompts/guard-rail",
  "prompts/validation",
  "prompts/workflow-instruction",
  "prompts/output-restriction",
  "knowledge-folders/default",
  ".cache/knowledge-index"
];

describe("architecture seed structure", () => {
  it("keeps every required baseline folder in place", () => {
    for (const path of requiredPaths) {
      expect(existsSync(join(process.cwd(), path)), path).toBe(true);
    }
  });
});
