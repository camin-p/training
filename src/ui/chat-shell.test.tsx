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
    expect(css).toMatch(/\.composer button\s*{[\s\S]*min-height:\s*44px/);
    expect(css).toMatch(/\.(assistant-card|message-card)[\s\S]*min-height:\s*44px/);
    expect(css).toContain("overflow-wrap: anywhere");
    expect(css).toMatch(/\.reference-card\s*{[\s\S]*min-width:\s*0/);
    expect(css).toMatch(/\.reference-path-value\s*{[\s\S]*overflow-wrap:\s*anywhere/);
    expect(css).toMatch(/\.reference-path-value\s*{[\s\S]*word-break:\s*break-word/);
    expect(css).toMatch(/\.reference-path-value\s*{[\s\S]*user-select:\s*text/);
  });

  it("uses a stable server snapshot for session history", () => {
    const source = readFileSync(join(process.cwd(), "src/ui/chat-shell.tsx"), "utf8");

    expect(source).toContain("const EMPTY_VISIBLE_MESSAGES: VisibleMessage[] = []");
    expect(source).toContain("function getServerSessionSnapshot(): VisibleMessage[]");
    expect(source).toContain("getServerSessionSnapshot");
    expect(source).not.toContain("useSyncExternalStore(subscribeSessionHistory, getSessionSnapshot, () => [])");
  });
});
