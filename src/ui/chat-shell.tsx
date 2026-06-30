"use client";

import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from "react";
import type { ChatRequest } from "@/src/domain/types";
import "./chat-shell.css";

type UserMessage = {
  id: number;
  content: string;
};

export function ChatShell() {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<UserMessage[]>([]);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const nextMessageId = useRef(0);
  const canSubmit = question.trim().length > 0;

  useEffect(() => {
    composerRef.current?.focus();
  }, []);

  async function submitQuestion() {
    if (!canSubmit) {
      return;
    }

    const submittedQuestion = question;
    setMessages((currentMessages) => [
      ...currentMessages,
      {
        id: nextMessageId.current++,
        content: submittedQuestion
      }
    ]);
    setQuestion("");

    const chatRequest: ChatRequest = {
      question: submittedQuestion,
      recentMessages: []
    };

    await fetch("/api/agent/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(chatRequest)
    });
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
          <article className="assistant-card">
            <p className="answer-state">Cold ready</p>
            <p>Ready to check the configured knowledge folder.</p>
          </article>
          {messages.map((message) => (
            <article className="user-card" key={message.id}>
              <p className="message-author">You</p>
              <p>{message.content}</p>
            </article>
          ))}
        </div>

        <form className="composer" aria-label="Chat composer" onSubmit={handleSubmit}>
          <label htmlFor="question">Ask a question about the configured knowledge folder.</label>
          <div className="composer-row">
            <textarea
              ref={composerRef}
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

      <aside className="side-panel" aria-label="Reference and diagnostics space">
        <h2>References</h2>
        <p className="muted">No active references.</p>
      </aside>
    </main>
  );
}
