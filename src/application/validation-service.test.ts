import { describe, expect, it } from "vitest";
import { buildRepairPrompt, validateDraft } from "./validation-service";

describe("validation-service", () => {
  describe("validateDraft", () => {
    it("fails with 'Answer is empty' for empty string", () => {
      const result = validateDraft("");
      expect(result).toEqual({ ok: false, failures: ["Answer is empty"] });
    });

    it("fails with 'Answer is empty' for whitespace-only string", () => {
      const result = validateDraft("   ");
      expect(result).toEqual({ ok: false, failures: ["Answer is empty"] });
    });

    it("passes for a valid non-empty answer", () => {
      expect(validateDraft("The SLA is 4 hours.")).toEqual({ ok: true });
    });

    it("fails for 'I cannot' prefix (refusal)", () => {
      const result = validateDraft("I cannot answer this question.");
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.failures[0]).toContain("inline refusal");
      }
    });

    it("fails for 'I don't have' prefix (refusal)", () => {
      expect(validateDraft("I don't have information about that.").ok).toBe(false);
    });

    it("fails for 'I'm unable' prefix (refusal)", () => {
      expect(validateDraft("I'm unable to find the relevant files.").ok).toBe(false);
    });

    it("fails for 'I am unable' prefix (refusal)", () => {
      expect(validateDraft("I am unable to answer.").ok).toBe(false);
    });

    it("fails for 'I do not have' prefix (refusal)", () => {
      expect(validateDraft("I do not have access to that.").ok).toBe(false);
    });

    it("passes when refusal phrase appears mid-string, not at start", () => {
      expect(validateDraft("The context says I cannot be sure, but the SLA is 4 hours.")).toEqual({ ok: true });
    });

    it("refusal check is case-insensitive", () => {
      expect(validateDraft("i cannot answer this.").ok).toBe(false);
      expect(validateDraft("I CANNOT answer this.").ok).toBe(false);
    });
  });

  describe("buildRepairPrompt", () => {
    it("contains the original context window", () => {
      const result = buildRepairPrompt("ctx window content", ["fail1"]);
      expect(result).toContain("ctx window content");
    });

    it("contains the Repair Instructions header", () => {
      const result = buildRepairPrompt("ctx", ["fail1", "fail2"]);
      expect(result).toContain("## Repair Instructions");
    });

    it("contains each failure as a bullet point", () => {
      const result = buildRepairPrompt("ctx", ["fail1", "fail2"]);
      expect(result).toContain("- fail1");
      expect(result).toContain("- fail2");
    });

    it("context window appears before repair instructions", () => {
      const result = buildRepairPrompt("ctx", ["f1"]);
      expect(result.indexOf("ctx")).toBeLessThan(result.indexOf("## Repair Instructions"));
    });
  });
});
