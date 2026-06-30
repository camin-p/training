import { describe, expect, it } from "vitest";
import { POST } from "./route";

function makeRequest(body: unknown) {
  return new Request("http://localhost/api/agent/chat", {
    method: "POST",
    body: JSON.stringify(body)
  });
}

describe("POST /api/agent/chat", () => {
  it("accepts non-empty plain-text questions and returns the API envelope", async () => {
    const response = await POST(makeRequest({ question: "Where is the guide?", recentMessages: [] }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({
      ok: true,
      references: [],
      diagnostics: {
        retrievedCount: 0
      }
    });
  });

  it("rejects empty questions with a typed error envelope", async () => {
    const response = await POST(makeRequest({ question: "   " }));
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.ok).toBe(false);
    expect(body.references).toEqual([]);
    expect(body.error).toEqual({
      code: "invalid_request",
      message: "Chat requests require a non-empty plain-text question."
    });
  });

  it("rejects malformed recent message context with a typed error envelope", async () => {
    const response = await POST(
      makeRequest({ question: "Where is the guide?", recentMessages: [{ role: "system", content: "x" }] })
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe("invalid_request");
  });
});
