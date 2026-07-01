export type ValidationResult = { ok: true } | { ok: false; failures: string[] };

const REFUSAL_PREFIXES = ["I cannot", "I don't have", "I'm unable", "I am unable", "I do not have"];

export function validateDraft(draft: string): ValidationResult {
  const trimmed = draft.trim();

  if (!trimmed) {
    return { ok: false, failures: ["Answer is empty"] };
  }

  const lower = trimmed.toLowerCase();
  const isRefusal = REFUSAL_PREFIXES.some((p) => lower.startsWith(p.toLowerCase()));
  if (isRefusal) {
    return {
      ok: false,
      failures: ["Answer is an inline refusal; use the INSUFFICIENT_GROUNDING: marker for unsupported answers"]
    };
  }

  return { ok: true };
}

export function buildRepairPrompt(contextWindow: string, failures: string[]): string {
  const bulletList = failures.map((f) => `- ${f}`).join("\n");
  return `${contextWindow}\n\n## Repair Instructions\n\nThe previous response failed validation:\n${bulletList}\n\nGenerate a corrected response that addresses all validation failures.`;
}
