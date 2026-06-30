"use client";

import { FormEvent, useState } from "react";
import "./chat-shell.css";

export function ChatShell() {
  const [question, setQuestion] = useState("");
  const canSubmit = question.trim().length > 0;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
