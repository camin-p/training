import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChatShell } from "./chat-shell";

describe("ChatShell", () => {
  afterEach(() => {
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
});
