import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChatShell } from "./chat-shell";

function createDeferredResponse() {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((resolver) => {
    resolve = resolver;
  });

  return { promise, resolve };
}

describe("ChatShell", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  afterEach(() => {
    window.sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it("renders the first-screen chat experience", () => {
    render(<ChatShell />);

    expect(screen.getByRole("main", { name: /grounded folder assistant chat/i })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Grounded Folder Assistant" })).toBeTruthy();
    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );
    expect(composer).toBeTruthy();
    expect(document.activeElement).toBe(composer);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Send" }).disabled).toBe(true);
  });

  it("enables send only when the composer has text", () => {
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );
    const sendButton = screen.getByRole<HTMLButtonElement>("button", { name: "Send" });

    fireEvent.change(composer, { target: { value: "Where is the onboarding guide?" } });

    expect(sendButton.disabled).toBe(false);
  });

  it("adds submitted questions exactly as entered and posts the chat contract", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ ok: true, references: [] })));
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );
    const exactQuestion = "  Where is the onboarding guide?\nKeep the line break.  ";

    fireEvent.change(composer, { target: { value: exactQuestion } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/agent/chat",
        expect.objectContaining({
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            question: exactQuestion,
            recentMessages: []
          })
        })
      );
    });
    expect(screen.getByText((_, element) => element?.textContent === exactQuestion)).toBeTruthy();
    expect(composer.value).toBe("");
  });

  it("restores user and assistant messages during the same browser session", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ ok: true, references: [] })));
    const { unmount } = render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );
    const exactQuestion = "  Keep this question exactly.  ";

    fireEvent.change(composer, { target: { value: exactQuestion } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await screen.findByText("Request received. Answer generation will use configured sources in a later story.");
    unmount();
    render(<ChatShell />);

    expect(screen.getByText((_, element) => element?.textContent === exactQuestion)).toBeTruthy();
    expect(
      screen.getByText("Request received. Answer generation will use configured sources in a later story.")
    ).toBeTruthy();
    expect(screen.queryByText("Ready to check the configured knowledge folder.")).toBeNull();
  });

  it("starts a new browser session without previous conversation messages", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ ok: true, references: [] })));
    const { unmount } = render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "Only for this session" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText("Only for this session");

    unmount();
    window.sessionStorage.clear();
    render(<ChatShell />);

    expect(screen.queryByText("Only for this session")).toBeNull();
    expect(screen.getByText("Ready to check the configured knowledge folder.")).toBeTruthy();
  });

  it("sends recent browser-session messages without relying on server persistence", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ ok: true, references: [] })));
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "First question" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText("Request received. Answer generation will use configured sources in a later story.");

    fireEvent.change(composer, { target: { value: "Second question" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/agent/chat",
      expect.objectContaining({
        body: JSON.stringify({
          question: "Second question",
          recentMessages: [
            { role: "user", content: "First question" },
            {
              role: "assistant",
              content: "Request received. Answer generation will use configured sources in a later story."
            }
          ]
        })
      })
    );
  });

  it("limits recent messages sent with a new question", async () => {
    const storedMessages = Array.from({ length: 24 }, (_, index) => ({
      role: index % 2 === 0 ? "user" : "assistant",
      content: `Prior message ${index}`
    }));
    window.sessionStorage.setItem("ford-training.chatShell.messages", JSON.stringify(storedMessages));
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ ok: true, references: [] })));
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    await screen.findByText("Prior message 23");
    fireEvent.change(composer, { target: { value: "Bounded context question" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const request = JSON.parse(
      (fetchMock.mock.calls[0][1] as RequestInit).body as string
    ) as { recentMessages: Array<{ role: string; content: string }> };
    expect(request.recentMessages).toHaveLength(20);
    expect(request.recentMessages[0].content).toBe("Prior message 4");
    expect(request.recentMessages.at(-1)?.content).toBe("Prior message 23");
  });

  it("prevents duplicate submits while a request is pending", async () => {
    const deferred = createDeferredResponse();
    const fetchMock = vi.spyOn(globalThis, "fetch").mockReturnValue(deferred.promise);
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );
    const sendButton = screen.getByRole<HTMLButtonElement>("button", { name: "Send" });

    fireEvent.change(composer, { target: { value: "Only send once" } });
    fireEvent.click(sendButton);
    fireEvent.click(sendButton);
    fireEvent.keyDown(composer, { key: "Enter" });

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    expect(sendButton.disabled).toBe(true);

    deferred.resolve(new Response(JSON.stringify({ ok: true, references: [] })));
    await screen.findByText("Request received. Answer generation will use configured sources in a later story.");
  });

  it("shows a polite loading state while the backend response is pending", async () => {
    const deferred = createDeferredResponse();
    vi.spyOn(globalThis, "fetch").mockReturnValue(deferred.promise);
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "What is the training plan?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(screen.getByText("What is the training plan?")).toBeTruthy();
    const loadingState = screen.getByText("Generating answer...");
    expect(loadingState.closest("[aria-live='polite']")).toBeTruthy();

    deferred.resolve(new Response(JSON.stringify({ ok: true, references: [] })));
    await screen.findByText("Request received. Answer generation will use configured sources in a later story.");
    expect(screen.queryByText("Generating answer...")).toBeNull();
  });

  it("renders typed runtime errors with assertive builder guidance", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: false,
          references: [],
          error: {
            code: "gemini_config",
            message: "Gemini credentials are missing."
          }
        }),
        { status: 500 }
      )
    );
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "What sources are configured?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Gemini is not configured.");
    expect(alert.textContent).toContain("Ask a builder to check the server settings.");
    expect(screen.getByText("What sources are configured?")).toBeTruthy();
  });

  it("renders grounded answer references in the same assistant message", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          answer: "The onboarding guide is in the launch folder.",
          references: [
            {
              fullPath: "C:/Users/camin/workspace/ford-training/knowledge-folders/default/guides/onboarding.md",
              fileType: "markdown",
              section: "Launch checklist"
            },
            {
              fullPath: "C:/Users/camin/workspace/ford-training/knowledge-folders/default/reports/launch.xlsx",
              fileType: "excel",
              workbookSheet: "Readiness",
              page: 2
            }
          ]
        })
      )
    );
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "Where is onboarding documented?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    const answer = await screen.findByText("The onboarding guide is in the launch folder.");
    const assistantArticle = answer.closest("article");

    expect(assistantArticle).toBeTruthy();
    expect(within(assistantArticle as HTMLElement).getByRole("heading", { name: "References" })).toBeTruthy();
    expect(within(assistantArticle as HTMLElement).getByText(/guides\/onboarding\.md/)).toBeTruthy();
    expect(within(assistantArticle as HTMLElement).getAllByText("File type")).toHaveLength(2);
    expect(within(assistantArticle as HTMLElement).getByText("markdown")).toBeTruthy();
    expect(within(assistantArticle as HTMLElement).getByText("Section")).toBeTruthy();
    expect(within(assistantArticle as HTMLElement).getByText("Launch checklist")).toBeTruthy();
    expect(within(assistantArticle as HTMLElement).getByText("Sheet")).toBeTruthy();
    expect(within(assistantArticle as HTMLElement).getByText("Readiness")).toBeTruthy();
    expect(within(assistantArticle as HTMLElement).getByText("Page")).toBeTruthy();
    expect(within(assistantArticle as HTMLElement).getByText("2")).toBeTruthy();
    expect(within(assistantArticle as HTMLElement).queryByRole("button", { name: /references/i })).toBeNull();
  });

  it("renders markdown answer tables as tables inside the assistant bubble", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          answer:
            "| Ticket ID | Status | SLA State | Owner/Team |\n|---|---|---|---|\n| INC-0005 | Open | Breached | Teerasak Wongkham |",
          references: [
            {
              fullPath:
                "C:/Users/camin/workspace/ford-training/knowledge-folders/default/incidents/INC-0005-payment-gateway-outage.md",
              fileType: "markdown"
            }
          ]
        })
      )
    );
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "Show breached incident as a table" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    const table = await screen.findByRole("table");
    const assistantArticle = table.closest("article") as HTMLElement;

    expect(within(table).getByRole("columnheader", { name: "Ticket ID" })).toBeTruthy();
    expect(within(table).getByRole("columnheader", { name: "SLA State" })).toBeTruthy();
    expect(within(table).getByRole("cell", { name: "INC-0005" })).toBeTruthy();
    expect(within(table).getByRole("cell", { name: "Breached" })).toBeTruthy();
    expect(within(assistantArticle).getByRole("heading", { name: "References" })).toBeTruthy();
  });

  it("renders each reference card with explicit full path and file type labels", async () => {
    const longPath =
      "C:/Users/camin/workspace/ford-training/knowledge-folders/default/training/materials/2026/deeply/nested/source-with-a-very-long-name-for-wrapping-verification.md";
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          answer: "The training material is source-backed.",
          references: [
            {
              fullPath: longPath,
              fileType: "markdown"
            }
          ]
        })
      )
    );
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "Where is the training material?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    const answer = await screen.findByText("The training material is source-backed.");
    const assistantArticle = answer.closest("article") as HTMLElement;
    const referenceCard = within(assistantArticle).getByText(longPath).closest(".reference-card");

    expect(referenceCard).toBeTruthy();
    expect(within(referenceCard as HTMLElement).getByText("Full path")).toBeTruthy();
    expect(within(referenceCard as HTMLElement).getByText(longPath)).toBeTruthy();
    expect(within(referenceCard as HTMLElement).getByText("File type")).toBeTruthy();
    expect(within(referenceCard as HTMLElement).getByText("markdown")).toBeTruthy();
  });

  it("renders multiple distinct references as multiple cards", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          answer: "The answer uses multiple sources.",
          references: [
            {
              fullPath: "C:/Users/camin/workspace/ford-training/knowledge-folders/default/alpha.md",
              fileType: "markdown"
            },
            {
              fullPath: "C:/Users/camin/workspace/ford-training/knowledge-folders/default/beta.pdf",
              fileType: "pdf",
              page: 3
            }
          ]
        })
      )
    );
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "Which sources support this?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    const answer = await screen.findByText("The answer uses multiple sources.");
    const assistantArticle = answer.closest("article") as HTMLElement;

    expect(assistantArticle.querySelectorAll(".reference-card")).toHaveLength(2);
    expect(within(assistantArticle).getByText(/alpha\.md/)).toBeTruthy();
    expect(within(assistantArticle).getByText(/beta\.pdf/)).toBeTruthy();
  });

  it("deduplicates exact duplicate references before display", async () => {
    const duplicateReference = {
      fullPath: "C:/Users/camin/workspace/ford-training/knowledge-folders/default/duplicate.md",
      fileType: "markdown",
      section: "Policy"
    };
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          answer: "The duplicate source should appear once.",
          references: [duplicateReference, duplicateReference]
        })
      )
    );
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "Return duplicate references" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    const answer = await screen.findByText("The duplicate source should appear once.");
    const assistantArticle = answer.closest("article") as HTMLElement;

    expect(assistantArticle.querySelectorAll(".reference-card")).toHaveLength(1);
    expect(within(assistantArticle).getAllByText(/duplicate\.md/)).toHaveLength(1);
    expect(within(assistantArticle).getAllByText("Policy")).toHaveLength(1);
  });

  it("keeps same-path references distinct when locator metadata differs", async () => {
    const sharedPath =
      "C:/Users/camin/workspace/ford-training/knowledge-folders/default/manual.pdf";
    const sharedWorkbookPath =
      "C:/Users/camin/workspace/ford-training/knowledge-folders/default/readiness.xlsx";
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          answer: "The same file has distinct cited locations.",
          references: [
            {
              fullPath: sharedPath,
              fileType: "pdf",
              page: 1
            },
            {
              fullPath: sharedPath,
              fileType: "pdf",
              page: 2
            },
            {
              fullPath: sharedPath,
              fileType: "pdf",
              section: "Troubleshooting"
            },
            {
              fullPath: sharedWorkbookPath,
              fileType: "excel",
              workbookSheet: "Launch"
            },
            {
              fullPath: sharedWorkbookPath,
              fileType: "excel",
              workbookSheet: "Readiness"
            }
          ]
        })
      )
    );
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "Return distinct locators" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    const answer = await screen.findByText("The same file has distinct cited locations.");
    const assistantArticle = answer.closest("article") as HTMLElement;

    expect(assistantArticle.querySelectorAll(".reference-card")).toHaveLength(5);
    expect(within(assistantArticle).getAllByText(sharedPath)).toHaveLength(3);
    expect(within(assistantArticle).getAllByText(sharedWorkbookPath)).toHaveLength(2);
    expect(within(assistantArticle).getByText("1")).toBeTruthy();
    expect(within(assistantArticle).getByText("2")).toBeTruthy();
    expect(within(assistantArticle).getByText("Troubleshooting")).toBeTruthy();
    expect(within(assistantArticle).getByText("Launch")).toBeTruthy();
    expect(within(assistantArticle).getByText("Readiness")).toBeTruthy();
  });

  it("does not imply sources that are absent from the response references", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          answer: "The answer mentions absent-source.md but cites only one returned source.",
          references: [
            {
              fullPath: "C:/Users/camin/workspace/ford-training/knowledge-folders/default/returned-source.md",
              fileType: "markdown"
            }
          ]
        })
      )
    );
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "Do not invent sources" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    const answer = await screen.findByText(
      "The answer mentions absent-source.md but cites only one returned source."
    );
    const assistantArticle = answer.closest("article") as HTMLElement;
    const referenceSection = within(assistantArticle).getByLabelText("References for this answer");

    expect(referenceSection.querySelectorAll(".reference-card")).toHaveLength(1);
    expect(within(referenceSection as HTMLElement).getByText(/returned-source\.md/)).toBeTruthy();
    expect(within(referenceSection as HTMLElement).queryByText(/absent-source\.md/)).toBeNull();
  });

  it("does not imply optional locator metadata when a reference omits it", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          answer: "A source-backed answer without locators.",
          references: [
            {
              fullPath: "C:/Users/camin/workspace/ford-training/knowledge-folders/default/source.md",
              fileType: "markdown"
            }
          ]
        })
      )
    );
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "Which source supports this?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    const answer = await screen.findByText("A source-backed answer without locators.");
    const assistantArticle = answer.closest("article") as HTMLElement;

    expect(within(assistantArticle).getByText("File type")).toBeTruthy();
    expect(within(assistantArticle).queryByText("Sheet")).toBeNull();
    expect(within(assistantArticle).queryByText("Page")).toBeNull();
    expect(within(assistantArticle).queryByText("Section")).toBeNull();
  });

  it("opens reference details by click with full path, file type, and locator metadata", async () => {
    const referencedPath =
      "C:/Users/camin/workspace/ford-training/knowledge-folders/default/details.xlsx";
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          answer: "The answer has selectable reference details.",
          references: [
            {
              fullPath: referencedPath,
              fileType: "excel",
              workbookSheet: "Readiness",
              page: 4,
              section: "Launch risks"
            }
          ]
        })
      )
    );
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "Open reference details" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await screen.findByText("The answer has selectable reference details.");
    fireEvent.click(screen.getByRole("button", { name: /open reference details for details\.xlsx/i }));

    const details = screen.getByRole("region", { name: /reference details for details\.xlsx/i });

    expect(within(details).getByText("Full path")).toBeTruthy();
    expect(within(details).getByText(referencedPath)).toBeTruthy();
    expect(within(details).getByText("File type")).toBeTruthy();
    expect(within(details).getByText("excel")).toBeTruthy();
    expect(within(details).getByText("Sheet")).toBeTruthy();
    expect(within(details).getByText("Readiness")).toBeTruthy();
    expect(within(details).getByText("Page")).toBeTruthy();
    expect(within(details).getByText("4")).toBeTruthy();
    expect(within(details).getByText("Section")).toBeTruthy();
    expect(within(details).getByText("Launch risks")).toBeTruthy();
  });

  it("opens reference details by keyboard activation", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          answer: "Keyboard users can inspect references.",
          references: [
            {
              fullPath: "C:/Users/camin/workspace/ford-training/knowledge-folders/default/keyboard.md",
              fileType: "markdown"
            }
          ]
        })
      )
    );
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "Keyboard open reference details" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await screen.findByText("Keyboard users can inspect references.");
    const referenceButton = screen.getByRole("button", {
      name: /open reference details for keyboard\.md/i
    });
    referenceButton.focus();
    fireEvent.keyDown(referenceButton, { key: "Enter" });

    expect(screen.getByRole("region", { name: /reference details for keyboard\.md/i })).toBeTruthy();
  });

  it("closes reference details with Escape and returns focus to the originating reference card", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          answer: "Escape closes selected reference details.",
          references: [
            {
              fullPath: "C:/Users/camin/workspace/ford-training/knowledge-folders/default/escape.pdf",
              fileType: "pdf",
              page: 8
            }
          ]
        })
      )
    );
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "Escape reference details" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await screen.findByText("Escape closes selected reference details.");
    const referenceButton = screen.getByRole("button", {
      name: /open reference details for escape\.pdf/i
    });
    fireEvent.click(referenceButton);

    expect(screen.getByRole("region", { name: /reference details for escape\.pdf/i })).toBeTruthy();

    fireEvent.keyDown(document, { key: "Escape" });

    expect(screen.queryByRole("region", { name: /reference details for escape\.pdf/i })).toBeNull();
    expect(document.activeElement).toBe(referenceButton);
  });

  it("keeps only one reference details view open at a time", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          answer: "Only one reference details panel should stay open.",
          references: [
            {
              fullPath: "C:/Users/camin/workspace/ford-training/knowledge-folders/default/first.md",
              fileType: "markdown"
            },
            {
              fullPath: "C:/Users/camin/workspace/ford-training/knowledge-folders/default/second.pdf",
              fileType: "pdf",
              page: 2
            }
          ]
        })
      )
    );
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "Single details panel" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await screen.findByText("Only one reference details panel should stay open.");
    fireEvent.click(screen.getByRole("button", { name: /open reference details for first\.md/i }));
    expect(screen.getByRole("region", { name: /reference details for first\.md/i })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /open reference details for second\.pdf/i }));

    expect(screen.queryByRole("region", { name: /reference details for first\.md/i })).toBeNull();
    expect(screen.getByRole("region", { name: /reference details for second\.pdf/i })).toBeTruthy();
    expect(screen.getAllByRole("region", { name: /reference details for/i })).toHaveLength(1);
  });

  it("distinguishes reference controls with the same file name", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          answer: "Two folders can contain the same file name.",
          references: [
            {
              fullPath: "C:/Users/camin/workspace/ford-training/knowledge-folders/default/team-a/source.md",
              fileType: "markdown",
              section: "Team A"
            },
            {
              fullPath: "C:/Users/camin/workspace/ford-training/knowledge-folders/default/team-b/source.md",
              fileType: "markdown",
              section: "Team B"
            }
          ]
        })
      )
    );
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "Duplicate basenames" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await screen.findByText("Two folders can contain the same file name.");
    const referenceButtons = screen.getAllByRole("button", {
      name: /open reference details for source\.md/i
    });

    expect(referenceButtons).toHaveLength(2);
    expect(referenceButtons[0].getAttribute("aria-label")).toContain("team-a/source.md");
    expect(referenceButtons[0].getAttribute("aria-label")).toContain("section Team A");
    expect(referenceButtons[1].getAttribute("aria-label")).toContain("team-b/source.md");
    expect(referenceButtons[1].getAttribute("aria-label")).toContain("section Team B");
  });

  it("preserves prior answer references when submitting the next question", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            answer: "First grounded answer",
            references: [
              {
                fullPath: "C:/Users/camin/workspace/ford-training/knowledge-folders/default/first.md",
                fileType: "markdown"
              }
            ]
          })
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            answer: "Second grounded answer",
            references: [
              {
                fullPath: "C:/Users/camin/workspace/ford-training/knowledge-folders/default/second.md",
                fileType: "markdown"
              }
            ]
          })
        )
      );
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "First question" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText("First grounded answer");

    fireEvent.change(composer, { target: { value: "Second question" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText("Second grounded answer");

    expect(screen.getByText(/first\.md/)).toBeTruthy();
    expect(screen.getByText(/second\.md/)).toBeTruthy();
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/agent/chat",
      expect.objectContaining({
        body: JSON.stringify({
          question: "Second question",
          recentMessages: [
            { role: "user", content: "First question" },
            { role: "assistant", content: "First grounded answer" }
          ]
        })
      })
    );
  });

  it("does not present grounded answers without references as source-backed", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          answer: "This answer should not be shown as grounded.",
          references: []
        })
      )
    );
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "Give me a grounded answer." } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    const alert = await screen.findByRole("alert");

    expect(alert.textContent).toContain("The answer did not pass validation.");
    expect(screen.queryByText("This answer should not be shown as grounded.")).toBeNull();
  });

  it("fails closed when a grounded answer contains malformed references", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          answer: "Malformed reference answer",
          references: [
            {
              fullPath: "C:/Users/camin/workspace/ford-training/knowledge-folders/default/good.md",
              fileType: "markdown"
            },
            {
              fullPath: "C:/Users/camin/workspace/ford-training/knowledge-folders/default/bad.md",
              fileType: "md"
            }
          ]
        })
      )
    );
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "Return malformed references" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    const alert = await screen.findByRole("alert");

    expect(alert.textContent).toContain("The answer did not pass validation.");
    expect(screen.queryByText("Malformed reference answer")).toBeNull();
  });

  it("fails closed when a grounded answer contains an empty reference path", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          answer: "Blank source paths should not render.",
          references: [
            {
              fullPath: "",
              fileType: "markdown"
            }
          ]
        })
      )
    );
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "Return an empty reference path" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    const alert = await screen.findByRole("alert");

    expect(alert.textContent).toContain("The answer did not pass validation.");
    expect(screen.queryByText("Blank source paths should not render.")).toBeNull();
  });

  it("fails closed when locator metadata is present but empty", async () => {
    const emptyLocatorCases = [
      {
        question: "Return empty sheet metadata",
        reference: {
          fullPath: "C:/Users/camin/workspace/ford-training/knowledge-folders/default/source.xlsx",
          fileType: "excel",
          workbookSheet: ""
        }
      },
      {
        question: "Return empty section metadata",
        reference: {
          fullPath: "C:/Users/camin/workspace/ford-training/knowledge-folders/default/source.md",
          fileType: "markdown",
          section: ""
        }
      }
    ];

    for (const emptyLocatorCase of emptyLocatorCases) {
      window.sessionStorage.clear();
      vi.restoreAllMocks();
      vi.spyOn(globalThis, "fetch").mockResolvedValue(
        new Response(
          JSON.stringify({
            ok: true,
            answer: "Empty locator metadata should not create hidden distinct cards.",
            references: [emptyLocatorCase.reference]
          })
        )
      );
      const { unmount } = render(<ChatShell />);

      const composer = screen.getByLabelText<HTMLTextAreaElement>(
        "Ask a question about the configured knowledge folder."
      );

      fireEvent.change(composer, { target: { value: emptyLocatorCase.question } });
      fireEvent.click(screen.getByRole("button", { name: "Send" }));

      const alert = await screen.findByRole("alert");

      expect(alert.textContent).toContain("The answer did not pass validation.");
      expect(screen.queryByText("Empty locator metadata should not create hidden distinct cards.")).toBeNull();

      unmount();
    }
  });

  it("does not render whitespace-only answers as grounded", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          answer: "   ",
          references: [
            {
              fullPath: "C:/Users/camin/workspace/ford-training/knowledge-folders/default/source.md",
              fileType: "markdown"
            }
          ]
        })
      )
    );
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "Return whitespace answer" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    const alert = await screen.findByRole("alert");

    expect(alert.textContent).toContain("The answer did not pass validation.");
    expect(screen.queryByText(/source\.md/)).toBeNull();
  });

  it("restores stored messages when optional reference metadata is malformed", () => {
    window.sessionStorage.setItem(
      "ford-training.chatShell.messages",
      JSON.stringify([
        {
          role: "user",
          content: "Stored question"
        },
        {
          role: "assistant",
          content: "Stored answer",
          references: [{ fullPath: "C:/bad.md", fileType: "md" }]
        }
      ])
    );

    render(<ChatShell />);

    expect(screen.getByText("Stored question")).toBeTruthy();
    expect(screen.getByText("Stored answer")).toBeTruthy();
    expect(screen.queryByText(/bad\.md/)).toBeNull();
  });

  it("renders representative runtime error codes with specific next steps", async () => {
    const errorCases = [
      {
        code: "missing_folder",
        expected: "The configured Knowledge Folder is missing or unreadable."
      },
      {
        code: "prompt_load",
        expected: "Prompt instructions could not be loaded."
      },
      {
        code: "validation_failed",
        expected: "The answer did not pass validation."
      },
      {
        code: "index_unavailable",
        expected: "The knowledge index is unavailable."
      }
    ];

    for (const errorCase of errorCases) {
      window.sessionStorage.clear();
      vi.restoreAllMocks();
      vi.spyOn(globalThis, "fetch").mockResolvedValue(
        new Response(
          JSON.stringify({
            ok: false,
            references: [],
            error: {
              code: errorCase.code,
              message: "Fixture error"
            }
          })
        )
      );
      const { unmount } = render(<ChatShell />);

      const composer = screen.getByLabelText<HTMLTextAreaElement>(
        "Ask a question about the configured knowledge folder."
      );

      fireEvent.change(composer, { target: { value: `Question for ${errorCase.code}` } });
      fireEvent.click(screen.getByRole("button", { name: "Send" }));

      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toContain(errorCase.expected);

      unmount();
    }
  });

  it("keeps the visible chat usable when session storage writes fail", async () => {
    const setItemMock = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new DOMException("Quota exceeded", "QuotaExceededError");
      });
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ ok: true, references: [] })));
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "Storage can fail" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(setItemMock).toHaveBeenCalled();
    expect(await screen.findByText("Storage can fail")).toBeTruthy();
    expect(
      await screen.findByText("Request received. Answer generation will use configured sources in a later story.")
    ).toBeTruthy();
  });

  it("submits with Enter and leaves Shift+Enter for line breaks", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ ok: true, references: [] })));
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "Line one" } });
    fireEvent.keyDown(composer, { key: "Enter", shiftKey: true });
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.change(composer, { target: { value: "Line one\nLine two" } });
    fireEvent.keyDown(composer, { key: "Enter" });

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByText((_, element) => element?.textContent === "Line one\nLine two")).toBeTruthy();
  });

  it("does not render forbidden v1 surfaces", () => {
    const { container } = render(<ChatShell />);
    const visibleText = container.textContent?.toLowerCase() ?? "";

    for (const forbidden of ["login", "signup", "profile", "role selection", "upload", "folder picker"]) {
      expect(visibleText).not.toContain(forbidden);
    }
  });

  it("reserves an optional reference and diagnostics panel on desktop", () => {
    render(<ChatShell />);

    const sidePanel = screen.getByRole("complementary", {
      name: /optional reference and diagnostics space/i
    });

    expect(within(sidePanel).getByRole("heading", { name: "References" })).toBeTruthy();
    expect(sidePanel.textContent).toContain("No active references.");
  });

  it("keeps messages keyboard reachable in logical message order", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          answer: "Supported answer",
          references: [
            {
              fullPath: "C:/Users/camin/workspace/ford-training/knowledge-folders/default/source.md",
              fileType: "markdown"
            }
          ]
        })
      )
    );
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "Keyboard order question" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await screen.findByText("Supported answer");

    const messages = screen.getAllByRole("article");
    expect(messages).toHaveLength(2);
    expect(messages[0].textContent).toContain("Keyboard order question");
    expect(messages[1].textContent).toContain("Supported answer");
    expect(messages.map((message) => message.getAttribute("tabindex"))).toEqual(["0", "0"]);
  });

  it("keeps responsive CSS breakpoint and target-size guardrails in place", () => {
    const css = readFileSync(join(process.cwd(), "src/ui/chat-shell.css"), "utf8");

    expect(css).toContain("grid-template-columns: minmax(0, 1fr) minmax(280px, 360px)");
    expect(css).toContain("@media (max-width: 1023px)");
    expect(css).toContain("@media (max-width: 767px)");
    expect(css).toContain("grid-template-columns: 1fr");
    expect(css).toContain("max-width: min(760px, 100%)");
    expect(css).toMatch(/\.composer button\[type="submit"\]\s*{[\s\S]*min-height:\s*44px/);
    expect(css).toMatch(/\.(assistant-card|message-card)[\s\S]*min-height:\s*44px/);
    expect(css).toContain("overflow-wrap: anywhere");
    expect(css).toMatch(/\.reference-card\s*{[\s\S]*min-width:\s*0/);
    expect(css).toMatch(/\.reference-path-value\s*{[\s\S]*overflow-wrap:\s*anywhere/);
    expect(css).toMatch(/\.reference-path-value\s*{[\s\S]*word-break:\s*break-word/);
    expect(css).toMatch(/\.reference-path-value\s*{[\s\S]*user-select:\s*text/);
  });

  it("renders unsupported answers with warning treatment and the server message", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: false,
          references: [],
          unsupported: {
            reason: "no_relevant_source",
            message: "I cannot confirm that from the available files."
          }
        })
      )
    );
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "What is the headcount for this team?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    const unsupportedText = await screen.findByText("I cannot confirm that from the available files.");
    const article = unsupportedText.closest("article");

    expect(article?.classList.contains("warning-card")).toBe(true);
    expect(within(article as HTMLElement).getByText("Unsupported")).toBeTruthy();
    expect(within(article as HTMLElement).queryByRole("heading", { name: "References" })).toBeNull();
  });

  it("does not show references on an unsupported answer even when response includes them", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: false,
          references: [
            {
              fullPath: "C:/Users/camin/workspace/ford-training/knowledge-folders/default/phantom.md",
              fileType: "markdown"
            }
          ],
          unsupported: {
            reason: "insufficient_grounding",
            message: "I cannot confirm that from the available files."
          }
        })
      )
    );
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "Unsupported with phantom references" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    const unsupportedText = await screen.findByText("I cannot confirm that from the available files.");
    const article = unsupportedText.closest("article") as HTMLElement;

    expect(within(article).queryByRole("heading", { name: "References" })).toBeNull();
    expect(within(article).queryByText(/phantom\.md/)).toBeNull();
  });

  it("uses fallback copy when the unsupported message is empty", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: false,
          references: [],
          unsupported: {
            reason: "no_relevant_source",
            message: ""
          }
        })
      )
    );
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "Trigger fallback unsupported copy" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await screen.findByText("I cannot confirm that from the available files.");
  });

  it("renders diagnostics strip with retrieved count for a grounded answer", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          answer: "The onboarding guide is in the launch folder.",
          references: [
            {
              fullPath: "C:/Users/camin/workspace/ford-training/knowledge-folders/default/guides/onboarding.md",
              fileType: "markdown"
            }
          ],
          diagnostics: {
            retrievedCount: 3
          }
        })
      )
    );
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "Where is onboarding?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    const answer = await screen.findByText("The onboarding guide is in the launch folder.");
    const assistantArticle = answer.closest("article") as HTMLElement;
    const diagnosticsStrip = within(assistantArticle).getByLabelText("Answer diagnostics");

    expect(diagnosticsStrip).toBeTruthy();
    expect(within(diagnosticsStrip).getByText("3 sources retrieved")).toBeTruthy();
  });

  it("does not render diagnostics strip when no diagnostics are returned", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          answer: "The onboarding guide is in the launch folder.",
          references: [
            {
              fullPath: "C:/Users/camin/workspace/ford-training/knowledge-folders/default/guides/onboarding.md",
              fileType: "markdown"
            }
          ]
        })
      )
    );
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "Where is onboarding?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    const answer = await screen.findByText("The onboarding guide is in the launch folder.");
    const assistantArticle = answer.closest("article") as HTMLElement;

    expect(within(assistantArticle).queryByLabelText("Answer diagnostics")).toBeNull();
  });

  it("renders diagnostics strip on unsupported answers when diagnostics are present", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          references: [],
          unsupported: {
            reason: "no_relevant_source",
            message: "I cannot confirm that from the available files."
          },
          diagnostics: {
            retrievedCount: 0
          }
        })
      )
    );
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "Unsupported question with diagnostics" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    const unsupportedText = await screen.findByText("I cannot confirm that from the available files.");
    const article = unsupportedText.closest("article") as HTMLElement;
    const diagnosticsStrip = within(article).getByLabelText("Answer diagnostics");

    expect(diagnosticsStrip).toBeTruthy();
    expect(within(diagnosticsStrip).getByText("0 sources retrieved")).toBeTruthy();
  });

  it("does not render diagnostics strip on runtime error answers", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: false,
          references: [],
          error: { code: "gemini_call", message: "Gemini failed." },
          diagnostics: { retrievedCount: 2 }
        }),
        { status: 500 }
      )
    );
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "Error with diagnostics in response" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    const alert = await screen.findByRole("alert");

    expect(within(alert as HTMLElement).queryByLabelText("Answer diagnostics")).toBeNull();
  });

  it("renders prompt-reloaded and skipped-count diagnostics pills when present", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          answer: "Answer with full diagnostics.",
          references: [
            {
              fullPath: "C:/Users/camin/workspace/ford-training/knowledge-folders/default/source.md",
              fileType: "markdown"
            }
          ],
          diagnostics: {
            retrievedCount: 5,
            skippedSourceCount: 2,
            promptReloaded: true
          }
        })
      )
    );
    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );

    fireEvent.change(composer, { target: { value: "Full diagnostics question" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    const answer = await screen.findByText("Answer with full diagnostics.");
    const assistantArticle = answer.closest("article") as HTMLElement;
    const diagnosticsStrip = within(assistantArticle).getByLabelText("Answer diagnostics");

    expect(within(diagnosticsStrip).getByText("5 sources retrieved")).toBeTruthy();
    expect(within(diagnosticsStrip).getByText("2 sources skipped")).toBeTruthy();
    expect(within(diagnosticsStrip).getByText("Prompts reloaded")).toBeTruthy();
  });

  it("uses a stable server snapshot for session history", () => {
    const source = readFileSync(join(process.cwd(), "src/ui/chat-shell.tsx"), "utf8");

    expect(source).toContain("const EMPTY_VISIBLE_MESSAGES: VisibleMessage[] = []");
    expect(source).toContain("function getServerSessionSnapshot(): VisibleMessage[]");
    expect(source).toContain("getServerSessionSnapshot");
    expect(source).not.toContain("useSyncExternalStore(subscribeSessionHistory, getSessionSnapshot, () => [])");
  });

  it("renders an attach image button in the composer", () => {
    render(<ChatShell />);

    expect(screen.getByRole("button", { name: /attach image/i })).toBeTruthy();
  });

  it("shows a thumbnail preview after a valid image is selected", async () => {
    render(<ChatShell />);

    const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]');
    expect(fileInput).toBeTruthy();

    const file = new File([new Uint8Array([0xff, 0xd8])], "photo.jpg", { type: "image/jpeg" });
    Object.defineProperty(URL, "createObjectURL", { value: vi.fn(() => "blob:fake-url"), configurable: true });

    fireEvent.change(fileInput!, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByAltText("Image to attach")).toBeTruthy();
    });
  });

  it("shows an inline error for oversized images and does not show a preview", async () => {
    render(<ChatShell />);

    const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]');
    const bigBuffer = new Uint8Array(5 * 1024 * 1024 + 1);
    const file = new File([bigBuffer], "big.jpg", { type: "image/jpeg" });

    fireEvent.change(fileInput!, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeTruthy();
      expect(screen.getByRole("alert").textContent).toMatch(/5 MB/i);
    });
    expect(screen.queryByAltText("Image to attach")).toBeNull();
  });

  it("shows an inline error for unsupported image types and does not show a preview", async () => {
    render(<ChatShell />);

    const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]');
    const file = new File([new Uint8Array([0x47, 0x49])], "anim.gif", { type: "image/gif" });

    fireEvent.change(fileInput!, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toMatch(/jpeg|png|webp/i);
    });
    expect(screen.queryByAltText("Image to attach")).toBeNull();
  });

  it("removes the thumbnail and error when the dismiss button is clicked", async () => {
    render(<ChatShell />);

    const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]');
    const file = new File([new Uint8Array([0xff, 0xd8])], "photo.jpg", { type: "image/jpeg" });
    Object.defineProperty(URL, "createObjectURL", { value: vi.fn(() => "blob:fake-url"), configurable: true });
    Object.defineProperty(URL, "revokeObjectURL", { value: vi.fn(), configurable: true });

    fireEvent.change(fileInput!, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByAltText("Image to attach")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /remove attached image/i }));

    await waitFor(() => {
      expect(screen.queryByAltText("Image to attach")).toBeNull();
    });
  });

  it("submits as FormData when an image is attached", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ ok: true, references: [] })));

    render(<ChatShell />);
    Object.defineProperty(URL, "createObjectURL", { value: vi.fn(() => "blob:fake-url"), configurable: true });
    Object.defineProperty(URL, "revokeObjectURL", { value: vi.fn(), configurable: true });

    const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]');
    const file = new File([new Uint8Array([0xff, 0xd8])], "photo.jpg", { type: "image/jpeg" });
    fireEvent.change(fileInput!, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByAltText("Image to attach")).toBeTruthy();
    });

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );
    fireEvent.change(composer, { target: { value: "What is in this image?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/agent/chat",
        expect.objectContaining({
          method: "POST",
          body: expect.any(FormData)
        })
      );
      const call = fetchMock.mock.calls[0];
      expect(call[1]?.headers).toBeUndefined();
    });
  });

  it("submits as JSON when no image is attached (regression)", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ ok: true, references: [] })));

    render(<ChatShell />);

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );
    fireEvent.change(composer, { target: { value: "Text-only question?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/agent/chat",
        expect.objectContaining({
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: expect.stringContaining("Text-only question?")
        })
      );
    });
  });

  it("shows the image thumbnail in the user message bubble after submit", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ ok: true, references: [] }))
    );

    render(<ChatShell />);
    Object.defineProperty(URL, "createObjectURL", { value: vi.fn(() => "blob:message-thumb"), configurable: true });
    Object.defineProperty(URL, "revokeObjectURL", { value: vi.fn(), configurable: true });

    const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]');
    const file = new File([new Uint8Array([0xff, 0xd8])], "photo.jpg", { type: "image/jpeg" });
    fireEvent.change(fileInput!, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByAltText("Image to attach")).toBeTruthy();
    });

    const composer = screen.getByLabelText<HTMLTextAreaElement>(
      "Ask a question about the configured knowledge folder."
    );
    fireEvent.change(composer, { target: { value: "Describe this image." } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => {
      expect(screen.getByAltText("Attached image")).toBeTruthy();
    });
  });
});
