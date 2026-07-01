"use client";

import { FormEvent, KeyboardEvent, useEffect, useState, useSyncExternalStore } from "react";
import type { AgentResponse, ChatErrorCode, ChatMessage, ChatRequest, Reference } from "@/src/domain/types";
import "./chat-shell.css";

const SESSION_HISTORY_KEY = "ford-training.chatShell.messages";
const MAX_RECENT_MESSAGES = 20;
const ASSISTANT_PLACEHOLDER =
  "Request received. Answer generation will use configured sources in a later story.";

type VisibleMessage = ChatMessage & {
  id: number;
  presentation?: "runtime-error";
  references?: Reference[];
};

type StoredMessage = ChatMessage & {
  presentation?: "runtime-error";
  references?: Reference[];
};

const EMPTY_VISIBLE_MESSAGES: VisibleMessage[] = [];

const runtimeErrorGuidance: Record<ChatErrorCode, string> = {
  invalid_request: "The request could not be sent. Check the question text and try again.",
  missing_folder:
    "The configured Knowledge Folder is missing or unreadable. Ask a builder to check knowledge-folders/default.",
  unreadable_source:
    "A configured source could not be read. Ask a builder to check file permissions and source health.",
  gemini_config: "Gemini is not configured. Ask a builder to check the server settings.",
  gemini_call: "Gemini could not complete the request. Ask a builder to check model access and server logs.",
  prompt_load: "Prompt instructions could not be loaded. Ask a builder to check the prompt folders.",
  validation_failed: "The answer did not pass validation. No fallback answer was shown.",
  index_unavailable: "The knowledge index is unavailable. Ask a builder to rebuild or check the index files."
};

let fallbackMessages: StoredMessage[] = [];
const historyListeners = new Set<() => void>();
let cachedRawHistory: string | null = null;
let cachedVisibleMessages: VisibleMessage[] = [];
let cachedFallbackSource: StoredMessage[] | null = null;

function isStoredChatMessage(value: unknown): value is ChatMessage {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<ChatMessage>;
  return (
    (candidate.role === "user" || candidate.role === "assistant") &&
    typeof candidate.content === "string"
  );
}

function isReference(value: unknown): value is Reference {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<Reference>;
  const validFileTypes: Reference["fileType"][] = ["pdf", "docx", "markdown", "excel", "image"];

  return (
    typeof candidate.fullPath === "string" &&
    candidate.fullPath.trim().length > 0 &&
    validFileTypes.includes(candidate.fileType as Reference["fileType"]) &&
    (candidate.workbookSheet === undefined ||
      (typeof candidate.workbookSheet === "string" && candidate.workbookSheet.trim().length > 0)) &&
    (candidate.page === undefined || typeof candidate.page === "number") &&
    (candidate.section === undefined ||
      (typeof candidate.section === "string" && candidate.section.trim().length > 0))
  );
}

function getReferenceDedupeKey(reference: Reference): string {
  return JSON.stringify([
    reference.fullPath,
    reference.fileType,
    reference.workbookSheet ?? null,
    reference.page ?? null,
    reference.section ?? null
  ]);
}

function dedupeReferences(references: Reference[]): Reference[] {
  const seenReferences = new Set<string>();
  const uniqueReferences: Reference[] = [];

  for (const reference of references) {
    const dedupeKey = getReferenceDedupeKey(reference);

    if (!seenReferences.has(dedupeKey)) {
      seenReferences.add(dedupeKey);
      uniqueReferences.push(reference);
    }
  }

  return uniqueReferences;
}

function sanitizeStoredMessage(value: unknown): StoredMessage | null {
  if (!isStoredChatMessage(value)) {
    return null;
  }

  const candidate = value as Partial<StoredMessage>;
  const sanitizedMessage: StoredMessage = {
    role: value.role,
    content: value.content
  };

  if (candidate.presentation === "runtime-error") {
    sanitizedMessage.presentation = "runtime-error";
  }

  if (Array.isArray(candidate.references) && candidate.references.every(isReference)) {
    sanitizedMessage.references = dedupeReferences(candidate.references);
  }

  return sanitizedMessage;
}

function toVisibleMessages(messages: StoredMessage[]): VisibleMessage[] {
  return messages.map((message, index) => ({
    ...message,
    id: index
  }));
}

function getFallbackSnapshot(): VisibleMessage[] {
  if (cachedFallbackSource === fallbackMessages) {
    return cachedVisibleMessages;
  }

  cachedFallbackSource = fallbackMessages;
  cachedVisibleMessages = toVisibleMessages(fallbackMessages);
  return cachedVisibleMessages;
}

function readStoredMessages(): StoredMessage[] {
  if (typeof window === "undefined") {
    return [];
  }

  try {
    const storedMessages = window.sessionStorage.getItem(SESSION_HISTORY_KEY);

    if (!storedMessages) {
      fallbackMessages = [];
      cachedRawHistory = null;
      cachedVisibleMessages = [];
      cachedFallbackSource = fallbackMessages;
      return [];
    }

    const parsedMessages: unknown = JSON.parse(storedMessages);

    if (!Array.isArray(parsedMessages)) {
      return fallbackMessages;
    }

    const sanitizedMessages = parsedMessages
      .map(sanitizeStoredMessage)
      .filter((message): message is StoredMessage => message !== null);

    fallbackMessages = sanitizedMessages;
    return sanitizedMessages;
  } catch {
    return fallbackMessages;
  }
}

function getSessionSnapshot(): VisibleMessage[] {
  if (typeof window === "undefined") {
    return [];
  }

  let rawHistory: string | null = null;

  try {
    rawHistory = window.sessionStorage.getItem(SESSION_HISTORY_KEY);
  } catch {
    return getFallbackSnapshot();
  }

  if (rawHistory === cachedRawHistory) {
    return cachedVisibleMessages;
  }

  const storedMessages = readStoredMessages();
  cachedRawHistory = rawHistory;
  cachedVisibleMessages = toVisibleMessages(storedMessages);
  return cachedVisibleMessages;
}

function subscribeSessionHistory(listener: () => void) {
  historyListeners.add(listener);

  return () => {
    historyListeners.delete(listener);
  };
}

function setSessionMessages(messages: StoredMessage[]) {
  fallbackMessages = messages;
  cachedRawHistory = JSON.stringify(messages);
  cachedVisibleMessages = toVisibleMessages(messages);
  cachedFallbackSource = fallbackMessages;

  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(SESSION_HISTORY_KEY, cachedRawHistory);
    } catch {
      cachedRawHistory = null;
    }
  }

  historyListeners.forEach((listener) => listener());
}

function getServerSessionSnapshot(): VisibleMessage[] {
  return EMPTY_VISIBLE_MESSAGES;
}

export function ChatShell() {
  const [question, setQuestion] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const messages = useSyncExternalStore(
    subscribeSessionHistory,
    getSessionSnapshot,
    getServerSessionSnapshot
  );
  const canSubmit = question.trim().length > 0 && !isSubmitting;

  useEffect(() => {
    const composer = document.getElementById("question");
    composer?.focus();
  }, []);

  async function submitQuestion() {
    if (!canSubmit) {
      return;
    }

    const submittedQuestion = question;
    const currentStoredMessages = readStoredMessages();
    const recentMessages = currentStoredMessages
      .map(({ role, content }) => ({ role, content }))
      .slice(-MAX_RECENT_MESSAGES);
    const userMessage: ChatMessage = {
      role: "user",
      content: submittedQuestion
    };

    setIsSubmitting(true);
    setSessionMessages([...currentStoredMessages, userMessage]);
    setQuestion("");

    const chatRequest: ChatRequest = {
      question: submittedQuestion,
      recentMessages
    };

    try {
      const response = await fetch("/api/agent/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(chatRequest)
      });
      const agentResponse = (await response.json()) as AgentResponse;
      const latestMessages = readStoredMessages();
      const hasValidReferences =
        Array.isArray(agentResponse.references) && agentResponse.references.every(isReference);
      const responseReferences = hasValidReferences ? dedupeReferences(agentResponse.references) : [];
      const answerText = typeof agentResponse.answer === "string" ? agentResponse.answer.trim() : "";

      if (agentResponse.ok) {
        if (typeof agentResponse.answer === "string" && (!answerText || responseReferences.length === 0)) {
          const assistantMessage: StoredMessage = {
            role: "assistant",
            presentation: "runtime-error",
            content: runtimeErrorGuidance.validation_failed
          };

          setSessionMessages([...latestMessages, assistantMessage]);
          return;
        }

        const assistantMessage: StoredMessage = {
          role: "assistant",
          content: agentResponse.answer ?? ASSISTANT_PLACEHOLDER,
          references: agentResponse.answer ? responseReferences : undefined
        };

        setSessionMessages([...latestMessages, assistantMessage]);
      } else {
        const errorCode = agentResponse.error?.code ?? "invalid_request";
        const assistantMessage: StoredMessage = {
          role: "assistant",
          presentation: "runtime-error",
          content: runtimeErrorGuidance[errorCode]
        };

        setSessionMessages([...latestMessages, assistantMessage]);
      }
    } catch {
      const latestMessages = readStoredMessages();
      const assistantMessage: StoredMessage = {
        role: "assistant",
        presentation: "runtime-error",
        content:
          "The chat request could not reach the server. Ask a builder to check the app runtime and network path."
      };

      setSessionMessages([...latestMessages, assistantMessage]);
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitQuestion();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void submitQuestion();
    }
  }

  return (
    <main className="chat-page" aria-label="Grounded Folder Assistant chat">
      <section className="chat-column" aria-labelledby="chat-title">
        <header className="chat-header">
          <div>
            <p className="eyebrow">Internal knowledge chat</p>
            <h1 id="chat-title">Grounded Folder Assistant</h1>
          </div>
          <div className="status-strip" aria-label="Runtime status">
            <span className="status-dot" aria-hidden="true" />
            <span>Ready</span>
            <span className="status-divider" aria-hidden="true" />
            <span>Configured folder: knowledge-folders/default</span>
          </div>
        </header>

        <div className="message-list" aria-live="polite">
          {messages.length === 0 ? (
            <article className="assistant-card" tabIndex={0}>
              <p className="answer-state">Cold ready</p>
              <p>Ready to check the configured knowledge folder.</p>
            </article>
          ) : null}
          {messages.map((message) => (
            <article
              className={
                message.presentation === "runtime-error"
                  ? "assistant-card error-card"
                  : message.role === "user"
                    ? "user-card"
                    : "assistant-card"
              }
              key={message.id}
              role={message.presentation === "runtime-error" ? "alert" : undefined}
              tabIndex={0}
          >
              <p className="message-author">{message.role === "user" ? "You" : "Assistant"}</p>
              <p>{message.content}</p>
              {message.role === "assistant" && message.references && message.references.length > 0 ? (
                <section className="reference-section" aria-label="References for this answer">
                  <h2>References</h2>
                  <div className="reference-list">
                    {message.references.map((reference, index) => (
                      <div
                        className="reference-card"
                        key={[
                          index,
                          reference.fullPath,
                          reference.fileType,
                          reference.workbookSheet,
                          reference.page,
                          reference.section
                        ].join("|")}
                      >
                        <dl className="reference-details">
                          <div className="reference-field reference-field-path">
                            <dt>Full path</dt>
                            <dd className="reference-path-value">{reference.fullPath}</dd>
                          </div>
                          <div className="reference-metadata">
                            <div className="reference-field">
                              <dt>File type</dt>
                              <dd>{reference.fileType}</dd>
                            </div>
                          {reference.workbookSheet ? (
                            <div className="reference-field">
                              <dt>Sheet</dt>
                              <dd>{reference.workbookSheet}</dd>
                            </div>
                          ) : null}
                          {reference.page !== undefined ? (
                            <div className="reference-field">
                              <dt>Page</dt>
                              <dd>{reference.page}</dd>
                            </div>
                          ) : null}
                          {reference.section ? (
                            <div className="reference-field">
                              <dt>Section</dt>
                              <dd>{reference.section}</dd>
                            </div>
                          ) : null}
                          </div>
                        </dl>
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}
            </article>
          ))}
          {isSubmitting ? (
            <article
              className="assistant-card loading-card"
              aria-label="Assistant is generating"
              tabIndex={0}
            >
              <p className="answer-state">Generating</p>
              <p>Generating answer...</p>
            </article>
          ) : null}
        </div>

        <form className="composer" aria-label="Chat composer" onSubmit={handleSubmit}>
          <label htmlFor="question">Ask a question about the configured knowledge folder.</label>
          <div className="composer-row">
            <textarea
              id="question"
              name="question"
              rows={2}
              placeholder="Type a question for the internal assistant"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              onKeyDown={handleKeyDown}
            />
            <button type="submit" disabled={!canSubmit} aria-disabled={!canSubmit}>
              Send
            </button>
          </div>
        </form>
      </section>

      <aside className="side-panel" aria-label="Optional reference and diagnostics space">
        <h2>References</h2>
        <p className="muted">No active references.</p>
      </aside>
    </main>
  );
}
