"use client";

import { FormEvent, KeyboardEvent, useEffect, useState, useSyncExternalStore } from "react";
import type { AgentResponse, ChatErrorCode, ChatMessage, ChatRequest } from "@/src/domain/types";
import "./chat-shell.css";

const SESSION_HISTORY_KEY = "ford-training.chatShell.messages";
const MAX_RECENT_MESSAGES = 20;
const ASSISTANT_PLACEHOLDER =
  "Request received. Answer generation will use configured sources in a later story.";

type VisibleMessage = ChatMessage & {
  id: number;
  presentation?: "runtime-error";
};

type StoredMessage = ChatMessage & {
  presentation?: "runtime-error";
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

    if (!Array.isArray(parsedMessages) || !parsedMessages.every(isStoredChatMessage)) {
      return fallbackMessages;
    }

    fallbackMessages = parsedMessages;
    return parsedMessages;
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
    const currentMessages = messages.map(({ role, content }) => ({ role, content }));
    const recentMessages = currentMessages.slice(-MAX_RECENT_MESSAGES);
    const userMessage: ChatMessage = {
      role: "user",
      content: submittedQuestion
    };

    setIsSubmitting(true);
    setSessionMessages([...currentMessages, userMessage]);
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

      if (agentResponse.ok) {
        const assistantMessage: StoredMessage = {
          role: "assistant",
          content: agentResponse.answer ?? ASSISTANT_PLACEHOLDER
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
