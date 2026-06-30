import { NextRequest, NextResponse } from "next/server";
import type { AgentResponse, ChatRequest } from "@/src/domain/types";

function errorResponse(message: string, status = 400) {
  const response: AgentResponse = {
    ok: false,
    references: [],
    error: {
      code: "invalid_request",
      message
    }
  };

  return NextResponse.json(response, { status });
}

function isChatRequest(value: unknown): value is ChatRequest {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<ChatRequest>;
  const hasValidQuestion =
    typeof candidate.question === "string" && candidate.question.trim().length > 0;
  const hasValidRecentMessages =
    candidate.recentMessages === undefined ||
    (Array.isArray(candidate.recentMessages) &&
      candidate.recentMessages.every(
        (message) =>
          message &&
          typeof message === "object" &&
          (message.role === "user" || message.role === "assistant") &&
          typeof message.content === "string"
      ));

  return hasValidQuestion && hasValidRecentMessages;
}

export async function POST(request: NextRequest) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return errorResponse("Chat requests must be valid JSON.");
  }

  if (!isChatRequest(body)) {
    return errorResponse("Chat requests require a non-empty plain-text question.");
  }

  const response: AgentResponse = {
    ok: true,
    references: [],
    diagnostics: {
      retrievedCount: 0
    }
  };

  return NextResponse.json(response);
}
