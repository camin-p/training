# Story 6.1: Attach Image to Chat Message for Inline Gemini Analysis

## Story

**As an** internal user,
**I want** to attach an image alongside my text question in the chat composer,
**So that** Gemini can analyze the image and answer questions about it directly in the chat.

## Status

ready-for-dev

## Acceptance Criteria

**Given** the chat composer is displayed
**When** the user views the composer
**Then** an image attach button (paperclip or camera icon) is visible next to the submit button
**And** clicking it opens a native file picker filtered to `image/jpeg`, `image/png`, `image/webp`.

**Given** the user selects an image file
**When** the file is accepted
**Then** a thumbnail preview of the image appears in the composer area
**And** a dismiss button allows removing the image before sending
**And** files larger than 5 MB or of unsupported type are rejected with an inline error message.

**Given** the user has typed a question and optionally attached an image
**When** the user submits the message
**Then** the message is sent as `multipart/form-data` containing `question`, optional `recentMessages` (JSON string), and optional `image` file
**And** if no image is attached the request falls back to JSON (existing behavior unchanged).

**Given** the backend receives a request with both `question` and an `image` file
**When** the route handler processes the request
**Then** the image bytes and MIME type are extracted and passed to `generateAnswer` as `imageParts`
**And** `generateAnswer` passes those `imageParts` to `gemini.generate()`.

**Given** `gemini.generate()` receives `imageParts`
**When** the Gemini call is made
**Then** `buildContents` composes the prompt with both text and `inlineData` parts (already implemented)
**And** the response is returned through the existing `{ ok, answer, references, unsupported, error, diagnostics }` envelope.

**Given** the backend returns a successful answer
**When** the answer is rendered in chat
**Then** the user message area shows the image thumbnail alongside the submitted question text
**And** the assistant answer appears in the normal grounded-answer or unsupported-answer treatment.

**Given** no image is attached
**When** the user submits a text-only question
**Then** behavior is identical to the existing flow — no regression.

## Tasks / Subtasks

- [ ] `src/domain/types.ts` — add optional `imageAttachment?: { mimeType: string; data: string }` to `ChatRequest` (base64 data for JSON path; populated by route for internal service handoff)
- [ ] `src/application/chat-service.ts` — add optional `imageParts?: GeminiImagePart[]` param to `generateAnswer`; pass through to `gemini.generate(contextWindow, imageParts)`
- [ ] `app/api/agent/chat/route.ts` — detect `Content-Type: multipart/form-data`; parse via `request.formData()`; extract `question`, `recentMessages`, and `image` file; convert image to `Buffer` + mimeType; validate type and size (≤ 5 MB, jpg/png/webp only); call `generateAnswer` with `imageParts`; JSON path unchanged
- [ ] `src/ui/chat-shell.tsx` — add hidden `<input type="file" accept="image/jpeg,image/png,image/webp">`, attach button, thumbnail preview with dismiss; on submit, use `FormData` when image is present, `JSON` otherwise; show image thumbnail in user message bubble
- [ ] Add client-side validation: reject files > 5 MB or wrong type before sending; show inline error in composer
- [ ] Verify text-only path unchanged (regression)
- [ ] Verify image + text path: image visible in message bubble, answer reflects image content

## Dev Notes

### What Is Already Implemented (Do Not Rewrite)

`src/adapters/gemini/gemini-adapter.ts` already has full multimodal support:
- `GeminiImagePart` type imported from `@/src/domain/ports`
- `buildContents(prompt, imageParts?)` composes `inlineData` parts when image is present
- `generate(prompt, imageParts?)` signature already accepts optional `imageParts`

**Do not modify `gemini-adapter.ts`** — it is already correct.

### Domain Types Change

`src/domain/types.ts` — extend `ChatRequest`:

```typescript
export type ChatRequest = {
  question: string;
  recentMessages?: ChatMessage[];
  imageAttachment?: { mimeType: string; data: string }; // base64, server-side only
};
```

`GeminiImagePart` is defined in `src/domain/ports.ts`. Check its exact shape before using it in `chat-service.ts`.

### Route Handler Change

`app/api/agent/chat/route.ts` — the `POST` handler currently calls `request.json()`. Change to:

```typescript
const contentType = request.headers.get("content-type") ?? "";
if (contentType.includes("multipart/form-data")) {
  // parse FormData path
  const formData = await request.formData();
  const question = formData.get("question");
  const imageFile = formData.get("image"); // File | null
  // validate question, validate image type/size, build imageParts
} else {
  // existing JSON path — unchanged
  body = await request.json();
}
```

Image validation (server-side):
- Accept only `image/jpeg`, `image/png`, `image/webp`
- Reject if `file.size > 5 * 1024 * 1024` → return `errorResponse("Image must be under 5 MB.", 400)`
- Convert to `Buffer`: `Buffer.from(await imageFile.arrayBuffer())`

### chat-service.ts Change

Add `imageParts?: GeminiImagePart[]` to `GenerateAnswerOptions` and pass to `gemini.generate()`:

```typescript
// existing:
const geminiResult = await options.gemini.generate(contextWindow);
// change to:
const geminiResult = await options.gemini.generate(contextWindow, options.imageParts);
```

Same change for the repair call if you want images to carry through repair (optional — can omit for simplicity).

### UI Changes (`src/ui/chat-shell.tsx`)

- Add `useState<File | null>` for `pendingImage`
- Hidden `<input type="file" ref={fileInputRef} accept="image/jpeg,image/png,image/webp" onChange={...}>`
- Attach button triggers `fileInputRef.current?.click()`
- Client-side guard: `if (file.size > 5 * 1024 * 1024 || !allowedTypes.includes(file.type))` → set error state
- Thumbnail preview: `URL.createObjectURL(pendingImage)` with dismiss `×` button
- On submit with image: build `FormData`, append `question`, `recentMessages` as JSON string, `image` as File
- On submit without image: existing JSON path unchanged
- User message bubble: store `imageUrl` alongside message content; render `<img>` thumbnail in the bubble

### Regression Invariants

- Text-only submit must continue using `application/json` — do not break existing JSON path
- `isChatRequest` validator in route — update to handle both paths (FormData path bypasses it; JSON path still uses it)
- Do not modify `gemini-adapter.ts`, `gemini-config.ts`, prompt files, or knowledge folder files
- Existing unit tests must still pass

### File List (expected changes)

- `src/domain/types.ts` — add `imageAttachment` to `ChatRequest`
- `src/application/chat-service.ts` — add `imageParts` to options + pass to generate
- `app/api/agent/chat/route.ts` — multipart detection + FormData parsing branch
- `src/ui/chat-shell.tsx` — attach button, preview, FormData submit, image in message bubble

### Dev Agent Record

#### Agent Model Used

(fill in)

#### Debug Log References

(fill in)

#### Completion Notes List

(fill in)

#### File List

(fill in)
