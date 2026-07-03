"use client";

import {
  ChangeEvent,
  FormEvent,
  KeyboardEvent,
  RefCallback,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore
} from "react";
import type { AgentResponse, ChatErrorCode, ChatMessage, ChatRequest, Reference } from "@/src/domain/types";
import "./chat-shell.css";

const SESSION_HISTORY_KEY = "ford-training.chatShell.messages";
const MAX_RECENT_MESSAGES = 20;
const ASSISTANT_PLACEHOLDER =
  "Request received. Answer generation will use configured sources in a later story.";

type MessageDiagnostics = {
  retrievedCount?: number;
  skippedSourceCount?: number;
  promptReloaded?: boolean;
};

type VisibleMessage = ChatMessage & {
  id: number;
  presentation?: "runtime-error" | "unsupported";
  references?: Reference[];
  diagnostics?: MessageDiagnostics;
  imageUrl?: string;
};

type StoredMessage = ChatMessage & {
  presentation?: "runtime-error" | "unsupported";
  references?: Reference[];
  diagnostics?: MessageDiagnostics;
  imageUrl?: string;
};

type ActiveReference = {
  key: string;
  focusKey: string;
};

type AnswerContentBlock =
  | {
      type: "paragraph";
      text: string;
    }
  | {
      type: "table";
      headers: string[];
      rows: string[][];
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

function getReferenceFileName(fullPath: string): string {
  return fullPath.split(/[\\/]/).filter(Boolean).at(-1) ?? fullPath;
}

function getReferenceAccessibleLabel(reference: Reference): string {
  const labelParts = [
    `Open reference details for ${getReferenceFileName(reference.fullPath)}`,
    `full path ${reference.fullPath}`,
    `file type ${reference.fileType}`
  ];

  if (reference.workbookSheet) {
    labelParts.push(`sheet ${reference.workbookSheet}`);
  }

  if (reference.page !== undefined) {
    labelParts.push(`page ${reference.page}`);
  }

  if (reference.section) {
    labelParts.push(`section ${reference.section}`);
  }

  return labelParts.join(", ");
}

function getReferenceRenderKey(messageId: number, referenceIndex: number, reference: Reference): string {
  return JSON.stringify([
    messageId,
    referenceIndex,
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

function splitMarkdownTableRow(row: string): string[] {
  const trimmedRow = row.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmedRow.split("|").map((cell) => cell.trim());
}

function isMarkdownTableSeparator(row: string): boolean {
  const cells = splitMarkdownTableRow(row);
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

function parseAnswerContent(content: string): AnswerContentBlock[] {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: AnswerContentBlock[] = [];
  let paragraphLines: string[] = [];
  let index = 0;

  function flushParagraph() {
    const text = paragraphLines.join("\n");
    if (text.trim()) {
      blocks.push({ type: "paragraph", text });
    }
    paragraphLines = [];
  }

  while (index < lines.length) {
    const currentLine = lines[index];
    const nextLine = lines[index + 1];

    if (
      currentLine?.trim().startsWith("|") &&
      nextLine?.trim().startsWith("|") &&
      isMarkdownTableSeparator(nextLine)
    ) {
      flushParagraph();

      const headers = splitMarkdownTableRow(currentLine);
      const rows: string[][] = [];
      index += 2;

      while (index < lines.length && lines[index].trim().startsWith("|")) {
        const row = splitMarkdownTableRow(lines[index]);
        if (row.length === headers.length) {
          rows.push(row);
        }
        index += 1;
      }

      if (headers.length > 0 && rows.length > 0) {
        blocks.push({ type: "table", headers, rows });
      }
      continue;
    }

    paragraphLines.push(currentLine);
    index += 1;
  }

  flushParagraph();
  return blocks;
}

function MessageContent({ content }: { content: string }) {
  const blocks = parseAnswerContent(content);

  return (
    <>
      {blocks.map((block, blockIndex) => {
        if (block.type === "paragraph") {
          return (
            <p className="message-paragraph" key={`paragraph-${blockIndex}`}>
              {block.text}
            </p>
          );
        }

        return (
          <div className="answer-table-scroll" key={`table-${blockIndex}`}>
            <table className="answer-table">
              <thead>
                <tr>
                  {block.headers.map((header, headerIndex) => (
                    <th key={`${header}-${headerIndex}`} scope="col">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, rowIndex) => (
                  <tr key={`row-${rowIndex}`}>
                    {row.map((cell, cellIndex) => (
                      <td key={`${rowIndex}-${cellIndex}`}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </>
  );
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
  } else if (candidate.presentation === "unsupported") {
    sanitizedMessage.presentation = "unsupported";
  }

  if (Array.isArray(candidate.references) && candidate.references.every(isReference)) {
    sanitizedMessage.references = dedupeReferences(candidate.references);
  }

  if (typeof candidate.imageUrl === "string" && candidate.imageUrl.trim().length > 0 && !candidate.imageUrl.startsWith("blob:")) {
    sanitizedMessage.imageUrl = candidate.imageUrl;
  }

  if (
    candidate.diagnostics &&
    typeof candidate.diagnostics === "object" &&
    !Array.isArray(candidate.diagnostics)
  ) {
    const d = candidate.diagnostics as Partial<MessageDiagnostics>;
    const safeDiagnostics: MessageDiagnostics = {};
    if (typeof d.retrievedCount === "number") safeDiagnostics.retrievedCount = d.retrievedCount;
    if (typeof d.skippedSourceCount === "number") safeDiagnostics.skippedSourceCount = d.skippedSourceCount;
    if (typeof d.promptReloaded === "boolean") safeDiagnostics.promptReloaded = d.promptReloaded;
    if (Object.keys(safeDiagnostics).length > 0) sanitizedMessage.diagnostics = safeDiagnostics;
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

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function ChatShell() {
  const [question, setQuestion] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeReference, setActiveReference] = useState<ActiveReference | null>(null);
  const [pendingImage, setPendingImage] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const referenceButtonRefs = useRef(new Map<string, HTMLElement>());
  const fileInputRef = useRef<HTMLInputElement>(null);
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

  useEffect(() => {
    return () => {
      if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    };
  }, [imagePreviewUrl]);

  useEffect(() => {
    return () => {
      readStoredMessages().forEach((msg) => {
        if (msg.imageUrl?.startsWith("blob:")) URL.revokeObjectURL(msg.imageUrl);
      });
    };
  }, []);

  useEffect(() => {
    if (!activeReference) {
      return;
    }

    const closeActiveReference = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }

      event.preventDefault();
      setActiveReference(null);
      referenceButtonRefs.current.get(activeReference.focusKey)?.focus();
    };

    document.addEventListener("keydown", closeActiveReference);

    return () => {
      document.removeEventListener("keydown", closeActiveReference);
    };
  }, [activeReference]);

  const setReferenceButtonRef = useCallback(
    (focusKey: string): RefCallback<HTMLElement> =>
      (element) => {
        if (element) {
          referenceButtonRefs.current.set(focusKey, element);
        } else {
          referenceButtonRefs.current.delete(focusKey);
        }
      },
    []
  );

  function closeReferenceDetails(focusKey: string) {
    setActiveReference(null);
    referenceButtonRefs.current.get(focusKey)?.focus();
  }

  function openReferenceDetails(focusKey: string) {
    setActiveReference({ key: focusKey, focusKey });
  }

  function handleReferenceKeyDown(event: KeyboardEvent<HTMLDivElement>, focusKey: string) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openReferenceDetails(focusKey);
    }
  }

  function handleImageFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setImageError("Only jpeg, png, and webp images are supported.");
      event.target.value = "";
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setImageError("Image must be under 5 MB.");
      event.target.value = "";
      return;
    }

    setImageError(null);
    if (imagePreviewUrl) {
      URL.revokeObjectURL(imagePreviewUrl);
    }
    const url = URL.createObjectURL(file);
    setPendingImage(file);
    setImagePreviewUrl(url);
  }

  function dismissImage() {
    if (imagePreviewUrl) {
      URL.revokeObjectURL(imagePreviewUrl);
    }
    setPendingImage(null);
    setImagePreviewUrl(null);
    setImageError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  async function submitQuestion() {
    if (!canSubmit) {
      return;
    }

    const submittedQuestion = question;
    const submittedImage = pendingImage;
    const submittedImageUrl = imagePreviewUrl;
    const currentStoredMessages = readStoredMessages();
    const recentMessages = currentStoredMessages
      .map(({ role, content }) => ({ role, content }))
      .slice(-MAX_RECENT_MESSAGES);
    const userMessage: StoredMessage = {
      role: "user",
      content: submittedQuestion,
      imageUrl: submittedImageUrl ?? undefined
    };

    setIsSubmitting(true);
    setSessionMessages([...currentStoredMessages, userMessage]);
    setQuestion("");
    setPendingImage(null);
    setImagePreviewUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }

    let fetchInit: RequestInit;
    if (submittedImage) {
      const formData = new FormData();
      formData.append("question", submittedQuestion);
      formData.append("recentMessages", JSON.stringify(recentMessages));
      formData.append("image", submittedImage);
      fetchInit = { method: "POST", body: formData };
    } else {
      const chatRequest: ChatRequest = { question: submittedQuestion, recentMessages };
      fetchInit = {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(chatRequest)
      };
    }

    try {
      const response = await fetch("/api/agent/chat", fetchInit);
      const agentResponse = (await response.json()) as AgentResponse;
      const latestMessages = readStoredMessages();
      const hasValidReferences =
        Array.isArray(agentResponse.references) && agentResponse.references.every(isReference);
      const responseReferences = hasValidReferences ? dedupeReferences(agentResponse.references) : [];
      const answerText = typeof agentResponse.answer === "string" ? agentResponse.answer.trim() : "";

      const safeDiagnostics = (() => {
        const d = agentResponse.diagnostics;
        if (!d || typeof d !== "object" || Array.isArray(d)) return undefined;
        const extracted: MessageDiagnostics = {};
        if (typeof d.retrievedCount === "number") extracted.retrievedCount = d.retrievedCount;
        if (typeof d.skippedSourceCount === "number") extracted.skippedSourceCount = d.skippedSourceCount;
        if (typeof d.promptReloaded === "boolean") extracted.promptReloaded = d.promptReloaded;
        return Object.keys(extracted).length > 0 ? extracted : undefined;
      })();

      if (agentResponse.unsupported) {
        const assistantMessage: StoredMessage = {
          role: "assistant",
          presentation: "unsupported",
          content: agentResponse.unsupported.message || "I cannot confirm that from the available files.",
          diagnostics: safeDiagnostics
        };

        setSessionMessages([...latestMessages, assistantMessage]);
        return;
      }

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
          references: agentResponse.answer ? responseReferences : undefined,
          diagnostics: safeDiagnostics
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
                  : message.presentation === "unsupported"
                    ? "assistant-card warning-card"
                    : message.role === "user"
                      ? "user-card"
                      : "assistant-card"
              }
              key={message.id}
              role={message.presentation === "runtime-error" ? "alert" : undefined}
              tabIndex={0}
          >
              <p className="message-author">
                {message.role === "user"
                  ? "You"
                  : message.presentation === "unsupported"
                    ? "Unsupported"
                    : "Assistant"}
              </p>
              {message.role === "user" && message.imageUrl ? (
                <img
                  src={message.imageUrl}
                  alt="Attached image"
                  className="message-image-thumbnail"
                />
              ) : null}
              <MessageContent content={message.content} />
              {message.role === "assistant" && message.references && message.references.length > 0 ? (
                <section className="reference-section" aria-label="References for this answer">
                  <h2>References</h2>
                  <div className="reference-list">
                    {message.references.map((reference, index) => {
                      const focusKey = getReferenceRenderKey(message.id, index, reference);
                      const detailsKey = `reference-details-${message.id}-${index}`;
                      const referenceFileName = getReferenceFileName(reference.fullPath);
                      const referenceAccessibleLabel = getReferenceAccessibleLabel(reference);
                      const isActiveReference = activeReference?.key === focusKey;

                      return (
                        <div className="reference-item" key={focusKey}>
                          <div
                            role="button"
                            tabIndex={0}
                            className="reference-card reference-card-button"
                            aria-expanded={isActiveReference}
                            aria-controls={detailsKey}
                            aria-label={referenceAccessibleLabel}
                            ref={setReferenceButtonRef(focusKey)}
                            onClick={() => openReferenceDetails(focusKey)}
                            onKeyDown={(event) => handleReferenceKeyDown(event, focusKey)}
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
                          {isActiveReference ? (
                            <section
                              id={detailsKey}
                              className="reference-detail-panel"
                              role="region"
                              aria-label={`Reference details for ${referenceFileName}`}
                            >
                              <div className="reference-detail-header">
                                <h3>Reference details</h3>
                                <button
                                  type="button"
                                  className="reference-detail-close"
                                  onClick={() => closeReferenceDetails(focusKey)}
                                >
                                  Close
                                </button>
                              </div>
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
                            </section>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </section>
              ) : null}
              {message.presentation !== "runtime-error" &&
              message.diagnostics &&
              Object.values(message.diagnostics).some((v) => v !== undefined) ? (
                <div className="answer-diagnostics" aria-label="Answer diagnostics">
                  {message.diagnostics.retrievedCount !== undefined ? (
                    <span className="diagnostics-pill">
                      {message.diagnostics.retrievedCount} sources retrieved
                    </span>
                  ) : null}
                  {message.diagnostics.skippedSourceCount !== undefined ? (
                    <span className="diagnostics-pill">
                      {message.diagnostics.skippedSourceCount} sources skipped
                    </span>
                  ) : null}
                  {message.diagnostics.promptReloaded ? (
                    <span className="diagnostics-pill">Prompts reloaded</span>
                  ) : null}
                </div>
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
          {imageError ? (
            <p className="composer-image-error" role="alert">
              {imageError}
            </p>
          ) : null}
          {imagePreviewUrl ? (
            <div className="composer-image-preview">
              <img src={imagePreviewUrl} alt="Image to attach" className="composer-image-thumbnail" />
              <button type="button" className="composer-image-dismiss" onClick={dismissImage} aria-label="Remove attached image">
                ×
              </button>
            </div>
          ) : null}
          <div className="composer-row">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-hidden={true}
              tabIndex={-1}
              className="composer-file-input"
              onChange={handleImageFileChange}
            />
            <button
              type="button"
              className="composer-attach-button"
              aria-label="Attach image"
              onClick={() => fileInputRef.current?.click()}
            >
              📎
            </button>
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
