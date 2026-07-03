import { NextResponse } from "next/server";
import type { AgentResponse, ChatRequest } from "@/src/domain/types";
import type { GeminiImagePart, OperationalLogger, PromptLoader } from "@/src/domain/ports";
import { generateAnswer } from "@/src/application/chat-service";
import { toAgentResponse } from "@/src/application/chat-envelope";
import { createGeminiAdapter } from "@/src/adapters/gemini/gemini-adapter";
import { resolveGeminiConfig } from "@/src/adapters/gemini/gemini-config";
import { createJsonIndexReader } from "@/src/adapters/index/json-index-reader";
import { createConfiguredPromptLoader } from "@/src/adapters/prompts/configured-prompt-loader";

export const runtime = "nodejs";

function sanitizeLogMetadata(metadata: Record<string, string | number | boolean | null>) {
  const safeMetadata = { ...metadata };
  delete safeMetadata.question;
  delete safeMetadata.answer;
  delete safeMetadata.prompt;
  delete safeMetadata.textExcerpt;
  return safeMetadata;
}

const routeLogger: OperationalLogger = {
  info: (event, metadata) => {
    console.info("chat_route_info", { event, metadata: sanitizeLogMetadata(metadata) });
  },
  warn: (event, metadata) => {
    console.warn("chat_route_warn", { event, metadata: sanitizeLogMetadata(metadata) });
  }
};

let promptLoaderPromise: Promise<PromptLoader> | undefined;

function getPromptLoader(): Promise<PromptLoader> {
  promptLoaderPromise ??= createConfiguredPromptLoader({ logger: routeLogger });
  return promptLoaderPromise;
}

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

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export async function POST(request: Request) {
  let question: string;
  let recentMessages: ChatRequest["recentMessages"];
  let imageParts: GeminiImagePart[] | undefined;

  const contentType = request.headers.get("content-type") ?? "";

  if (contentType.includes("multipart/form-data")) {
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return errorResponse("Failed to parse multipart form data.");
    }

    const questionField = formData.get("question");
    if (typeof questionField !== "string" || questionField.trim().length === 0) {
      return errorResponse("Chat requests require a non-empty plain-text question.");
    }
    question = questionField;

    const recentMessagesField = formData.get("recentMessages");
    if (typeof recentMessagesField === "string") {
      try {
        const parsed: unknown = JSON.parse(recentMessagesField);
        const candidate: ChatRequest = { question, recentMessages: parsed as ChatRequest["recentMessages"] };
        if (!isChatRequest(candidate)) {
          return errorResponse("Invalid recentMessages: each message must have a valid role and content.");
        }
        recentMessages = candidate.recentMessages;
      } catch {
        return errorResponse("Invalid recentMessages format.");
      }
    }

    const imageFile = formData.get("image");
    if (imageFile instanceof File) {
      if (!ALLOWED_IMAGE_TYPES.includes(imageFile.type)) {
        return errorResponse("Image must be jpeg, png, or webp.");
      }
      if (imageFile.size > MAX_IMAGE_BYTES) {
        return errorResponse("Image must be under 5 MB.");
      }
      const buffer = Buffer.from(await imageFile.arrayBuffer());
      imageParts = [{ mimeType: imageFile.type, data: buffer }];
    }
  } else {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse("Chat requests must be valid JSON.");
    }

    if (!isChatRequest(body)) {
      return errorResponse("Chat requests require a non-empty plain-text question.");
    }

    question = (body as ChatRequest).question;
    recentMessages = (body as ChatRequest).recentMessages;
  }

  const configResult = resolveGeminiConfig();
  if (!configResult.ok) {
    return NextResponse.json(
      toAgentResponse({
        ok: false,
        code: configResult.code,
        message: configResult.message
      }),
      { status: 500 }
    );
  }

  const result = await generateAnswer(question, {
    reader: createJsonIndexReader(),
    loader: await getPromptLoader(),
    gemini: createGeminiAdapter(configResult.config),
    logger: routeLogger,
    topK: 10,
    imageParts
  });

  const response = toAgentResponse(result);
  const status = result.ok ? 200 : 500;

  return NextResponse.json(response, { status });
}
