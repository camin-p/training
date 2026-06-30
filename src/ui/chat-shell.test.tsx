import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ChatShell } from "./chat-shell";

describe("ChatShell", () => {
  it("renders the first-screen chat experience", () => {
    render(<ChatShell />);

    expect(screen.getByRole("main", { name: /grounded folder assistant chat/i })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Grounded Folder Assistant" })).toBeTruthy();
    expect(
      screen.getByLabelText("Ask a question about the configured knowledge folder.")
    ).toBeTruthy();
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

  it("does not render forbidden v1 surfaces", () => {
    const { container } = render(<ChatShell />);
    const visibleText = container.textContent?.toLowerCase() ?? "";

    for (const forbidden of ["login", "signup", "profile", "role selection", "upload", "folder picker"]) {
      expect(visibleText).not.toContain(forbidden);
    }
  });
});
