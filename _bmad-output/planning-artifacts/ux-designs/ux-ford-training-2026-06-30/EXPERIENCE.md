---
name: Grounded Folder Assistant
status: draft
created: 2026-06-30
updated: 2026-06-30
sources:
  - ../../prds/prd-ford-training-2026-06-30/prd.md
---

# Grounded Folder Assistant - Experience Spine

This spine owns how the product works. `DESIGN.md` owns how it looks, including the named tokens referenced here. If a mockup conflicts with this spine, the spine wins.

## Foundation

Single-surface responsive web app. [ASSUMPTION] Implement with shadcn/ui-style component behavior on Next.js and Tailwind unless architecture chooses another UI system. The product is an internal prototype with no authentication, no roles, no end-user folder picker, no upload workflow, and no admin prompt editor in v1.

`DESIGN.md` is the visual identity reference. This experience is optimized for an internal team member asking questions against configured local knowledge folders and verifying answers through file-level references.

## Information Architecture

| Surface | Reached from | Purpose |
|---|---|---|
| Chat | App open | Ask natural-language questions, read grounded answers, inspect references |
| Answer reference details | Reference card click / keyboard select | Inspect full file path, file type, and optional page, sheet, or section metadata |
| Runtime error state | Automatic on request/config failure | Explain missing folder, unreadable source, Gemini configuration, validation, or server failure |
| Builder prompt-change check | Same Chat surface after prompt files change | Builder verifies that guard rail, validation, workflow instruction, or output restriction changes took effect |

Desktop composition: chat takes the main column; references and operational details may sit in a right-side panel synchronized to the selected answer. Mobile composition: single column with references directly below each answer.

Composition reference: `mockups/chat-ready.html`, `mockups/chat-grounded-answer.html`, `mockups/chat-unsupported-answer.html`. Spine wins on conflict.

## Voice and Tone

Microcopy should be direct, cautious, and source-aware. Brand posture lives in `DESIGN.md`.

| Do | Don't |
|---|---|
| "I found support in these files." | "Here is the answer." when grounding is uncertain |
| "I cannot confirm that from the available files." | "I don't know anything about that." |
| "No relevant source was found in the configured folder." | "Try again later." when the issue is source coverage |
| "Gemini is not configured. Ask a builder to check the server settings." | "Something went wrong." as the only error text |
| "References" | "Citations" if only file-level paths are available |

Answers should avoid cheerleading. The system can be helpful without overstating confidence.

## Component Patterns

Behavioral rules. Visual specs live in `DESIGN.md.Components`.

| Component | Use | Behavioral rules |
|---|---|---|
| Chat composer | Chat | Plain-text question entry. `Enter` submits when focus is in single-line mode; `Shift+Enter` inserts a line break. Submit is disabled for empty questions. |
| User message | Chat | Preserves the submitted question exactly as visible conversation history for the active browser session. |
| Assistant answer | Chat | Shows answer text, answer state, and references if source-backed. Supports streaming or loading state; [ASSUMPTION] streaming is preferred when implementation cost is low. |
| Reference card | Assistant answer | Shows full file path; includes workbook/sheet for Excel when available; may include page or section when available. Click opens reference details. Deduplicate by file where appropriate. |
| Unsupported answer panel | Assistant answer | Used when retrieved content is insufficient. Must not include unsupported claims. May suggest rephrasing or adding the relevant file to the configured folder. |
| Operational status strip | Chat | Optional compact status: configured folder present, indexing/scanning state, model configuration, and prompt reload state. Do not expose secrets or sensitive document content. |
| Runtime error panel | Chat | Explains recoverable configuration or request errors with a builder-oriented next step when needed. |

## State Patterns

| State | Surface | Treatment |
|---|---|---|
| Cold ready | Chat | Empty conversation, focused composer, compact status strip if runtime status is available. No onboarding wall. |
| Generating | Chat | Keep user question visible. Show loading row or streamed answer. Composer may stay enabled unless backend cannot handle concurrent requests. |
| Grounded answer | Chat | Answer text plus "References" section. If multiple files contribute, show multiple reference cards. |
| Unsupported answer | Chat | Warning treatment. State that the answer cannot be confirmed from available files. Include checked-source summary only if the backend provides it. |
| Missing or unreadable folder | Runtime error state | Error panel explains the configured Knowledge Folder is missing or unreadable. User can ask a builder to check configuration. |
| Unsupported/corrupt source skipped | Chat or status strip | Do not block the entire chat. Surface only aggregated operational status in UI; full reason belongs in logs. |
| Missing Gemini configuration | Runtime error state | Error panel says Gemini is not configured or credentials failed. Do not expose credential values. |
| Validation repair | Chat | Keep a neutral loading state while the system attempts repair. |
| Validation failed after repair | Runtime error state | Clear failure response: "The answer did not pass validation." No fabricated fallback answer. |
| Prompt reload changed behavior | Builder prompt-change check | Builder asks a known test question and verifies new behavior in the same chat UI. |

## Interaction Primitives

- Keyboard-first basics: `Tab` traverses composer, submit, message actions, and references in reading order.
- `Enter` submits from composer; `Shift+Enter` inserts newline.
- `Esc` closes reference detail overlays or returns focus to the composer.
- Reference cards are selectable by mouse and keyboard.
- Long file paths wrap and remain copyable.
- Conversation history is session-visible only in v1; no saved chat library.
- No drag-and-drop upload affordance in v1.
- No end-user folder selection in v1.

## Accessibility Floor

Behavioral floor. Visual contrast is governed by `DESIGN.md`.

- WCAG 2.2 AA target for the responsive web surface.
- Composer has an accessible name such as "Ask a question about the configured knowledge folder."
- Loading and streaming answer states use `aria-live="polite"`; fatal errors use assertive announcement.
- Reference cards expose file path as readable text and copyable text, not only tooltip text.
- Unsupported answer and error panels include text labels, not color alone.
- Focus order follows message order, then reference cards, then composer.
- Tap/click targets meet at least 44px by 44px.

## Responsive & Platform

| Breakpoint | Behavior |
|---|---|
| `>= 1024px` | Main chat column with optional right-side reference/diagnostic panel. Composer anchored to chat column. |
| `768px-1023px` | Single-column chat; references stay under answers. Status strip may wrap to two lines. |
| `< 768px` | Single-column mobile web. Composer remains reachable without covering the latest answer. Reference detail opens inline or as one overlay, never stacked. |

The app is responsive web, not a native mobile app. Phone support is for asking and checking answers; desktop/laptop remains the primary prototype evaluation surface. [ASSUMPTION]

## Key Flows

### Flow 1 - Ask about known training material (Mali, internal team member, preparing for a workshop)

1. Mali opens the website and lands directly on Chat.
2. The composer is focused. No login or folder picker appears.
3. Mali asks, "What are the key steps in the onboarding training?"
4. The system retrieves relevant content from the configured Knowledge Folder and generates an answer.
5. The answer appears with a References section listing the full file paths used.
6. Mali selects a reference card and copies or manually opens the source file path.
7. **Climax:** Mali trusts the answer enough to use it because the supporting files are visible and verifiable.

Failure: Gemini configuration is missing -> runtime error panel explains the builder action. No partial answer is shown.

### Flow 2 - Ask for unsupported information (Arun, internal team member, checking a detail that may not exist)

1. Arun asks, "What was the vendor's final 2027 renewal price?"
2. The system searches the configured folder.
3. Retrieved content is insufficient.
4. The answer area shows an Unsupported Answer panel.
5. It states that the answer cannot be confirmed from available files and suggests rephrasing or adding the relevant source file.
6. **Climax:** Arun avoids acting on a hallucinated answer and knows the next step is source coverage, not prompt tweaking.

Failure: no relevant source was found -> the panel says so directly if backend supplies that signal.

### Flow 3 - Verify prompt behavior changed (Nok, builder, tuning output restriction)

1. Nok edits a prompt file in `prompts/output-restriction/`.
2. Without restarting the server, Nok returns to Chat.
3. Nok asks a known test question.
4. The assistant answer follows the updated output restriction.
5. If validation fails, the system attempts one repair before returning a clear failure response.
6. **Climax:** Nok confirms prompt-layer behavior changed through the product surface without touching application code.

Failure: prompt reload fails -> runtime error or status strip exposes the problem without leaking prompt internals.

## Open Questions

1. Which exact in-repository Knowledge Folder path should the UI name in runtime status?
2. Should v1 show a visible "sources checked" count, or only show references when an answer is grounded?
3. Should answer streaming be required for the prototype or left as an implementation option?
4. Which sample files should be used for the first usability test across image, PDF, Word, Markdown, and Excel?
