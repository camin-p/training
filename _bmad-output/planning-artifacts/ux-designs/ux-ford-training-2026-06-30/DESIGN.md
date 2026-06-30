---
name: Grounded Folder Assistant
description: Internal retrieval chat for asking questions against configured local knowledge folders, with visible file-level grounding.
status: draft
created: 2026-06-30
updated: 2026-06-30
sources:
  - ../../prds/prd-ford-training-2026-06-30/prd.md
colors:
  surface-base: '#F7F8FA'
  surface-panel: '#FFFFFF'
  surface-muted: '#EEF2F6'
  ink-primary: '#17202A'
  ink-secondary: '#5A6775'
  ink-muted: '#7C8794'
  border-subtle: '#D8DEE6'
  border-strong: '#AAB4C0'
  primary: '#1F6FEB'
  primary-foreground: '#FFFFFF'
  accent: '#0F766E'
  accent-foreground: '#FFFFFF'
  warning: '#B45309'
  warning-surface: '#FFF7ED'
  danger: '#B42318'
  danger-surface: '#FEF3F2'
  success: '#147A4A'
  success-surface: '#ECFDF3'
typography:
  display:
    fontFamily: 'Inter, Segoe UI, system-ui, sans-serif'
    fontSize: 28px
    fontWeight: '650'
    lineHeight: '1.2'
    letterSpacing: '0'
  heading:
    fontFamily: 'Inter, Segoe UI, system-ui, sans-serif'
    fontSize: 20px
    fontWeight: '650'
    lineHeight: '1.3'
    letterSpacing: '0'
  body:
    fontFamily: 'Inter, Segoe UI, system-ui, sans-serif'
    fontSize: 15px
    fontWeight: '400'
    lineHeight: '1.55'
    letterSpacing: '0'
  label:
    fontFamily: 'Inter, Segoe UI, system-ui, sans-serif'
    fontSize: 13px
    fontWeight: '600'
    lineHeight: '1.35'
    letterSpacing: '0'
  code:
    fontFamily: 'Cascadia Mono, Consolas, ui-monospace, monospace'
    fontSize: 12px
    fontWeight: '400'
    lineHeight: '1.45'
    letterSpacing: '0'
rounded:
  sm: 4px
  md: 6px
  lg: 8px
  full: 9999px
spacing:
  '1': 4px
  '2': 8px
  '3': 12px
  '4': 16px
  '5': 20px
  '6': 24px
  '8': 32px
  panel-gap: 16px
  page-gutter-mobile: 16px
  page-gutter-desktop: 24px
components:
  primary-button:
    background: '{colors.primary}'
    foreground: '{colors.primary-foreground}'
    radius: '{rounded.md}'
  chat-composer:
    background: '{colors.surface-panel}'
    border: '{colors.border-strong}'
    radius: '{rounded.lg}'
  assistant-answer:
    background: '{colors.surface-panel}'
    border: '{colors.border-subtle}'
    radius: '{rounded.lg}'
  reference-card:
    background: '{colors.surface-muted}'
    border: '{colors.border-subtle}'
    radius: '{rounded.md}'
  unsupported-answer:
    background: '{colors.warning-surface}'
    foreground: '{colors.warning}'
    border: '{colors.warning}'
    radius: '{rounded.md}'
---

## Brand & Style

Grounded Folder Assistant is an internal work tool. It should feel dependable, compact, and verification-oriented. The visual language supports a user who is trying to answer a real question from internal files, not admire an AI product shell.

The first viewport is the chat surface. No marketing hero, illustration-first onboarding, or ornamental dashboard is part of v1. The brand posture is "answer, show your work, let me verify." Source references are treated as core interface material, not footnotes.

## Colors

The palette balances neutral work surfaces with a small set of semantic colors.

- **Work Surface (`{colors.surface-base}`)** is the app canvas. It keeps the page quiet and lets chat content and references carry priority.
- **Panel Surface (`{colors.surface-panel}`)** is used for answers, composer surfaces, dialogs, and persistent side panels.
- **Primary Blue (`{colors.primary}`)** is reserved for submit, active navigation, selected tabs, and focused interactive controls.
- **Grounding Teal (`{colors.accent}`)** signals verified or source-backed material. Use it sparingly for reference counts, retrieval-complete indicators, and source-backed labels.
- **Warning Orange (`{colors.warning}` / `{colors.warning-surface}`)** marks unsupported answers and caution states.
- **Danger Red (`{colors.danger}` / `{colors.danger-surface}`)** marks configuration failures, validation failures, and unrecoverable request errors.

Avoid decorative gradients, large color washes, and generic AI-purple surfaces. Color must communicate system state or interaction priority.

## Typography

Use a system sans stack anchored by Inter-like proportions. The tool is content dense, so type must stay legible at small sizes without turning the UI into a display piece.

`{typography.display}` appears only in empty states or page-level titles. Chat messages use `{typography.body}`. File paths, sheet names, and extraction metadata use `{typography.code}` so references are scannable and distinct from generated prose.

No negative letter spacing. Labels should be sentence case, not all caps, so operational UI remains readable under pressure.

## Layout & Spacing

Use a responsive web layout with a persistent chat column and a source/diagnostics column on desktop. On narrower screens, the source column collapses below the selected answer or into a tabbed view.

Spacing follows a 4px base scale. Dense operational surfaces use `{spacing.3}` and `{spacing.4}`; only page-level separation should use `{spacing.6}` or `{spacing.8}`. Keep the composer anchored near the bottom of the chat surface with enough room for multi-line questions.

The reference area must never feel detached from the answer. Keep reference cards immediately below the answer they support, or in a synchronized source panel with clear selection state.

## Elevation & Depth

Depth is minimal. Panels use borders and tonal contrast before shadows. If shadows are used, keep them subtle and reserve them for overlays such as settings dialogs or an expanded source viewer.

## Shapes

Corners are restrained: `{rounded.sm}` for inputs and small controls, `{rounded.md}` for reference cards, `{rounded.lg}` for chat answers and composer surfaces. Avoid pill-heavy UI except for compact status badges where the shape helps distinguish metadata from prose.

## Components

- **Chat composer** - `{components.chat-composer}`. Multi-line plain-text entry, submit button, and optional character or attachment status if architecture later exposes limits. No upload affordance in v1.
- **Assistant answer** - `{components.assistant-answer}`. Generated answer text, validation status, and references. References are visually subordinate to the answer but never hidden.
- **Reference card** - `{components.reference-card}`. Shows full file path, file type, and optional workbook sheet, page, or extracted section. Long paths wrap cleanly using `{typography.code}`.
- **Unsupported answer panel** - `{components.unsupported-answer}`. Used when available sources do not support the answer. It should read as caution, not failure.
- **Operational status strip** - Compact line near the top of the chat surface for configured folder, model, indexing, and prompt reload status when available.
- **Error panel** - Uses `{colors.danger-surface}` and `{colors.danger}` for missing folder, unreadable configuration, Gemini credential failure, or validation failure after repair.

## Do's and Don'ts

| Do | Don't |
|---|---|
| Make the chat usable on the first screen | Add login, signup, profile, or marketing intro surfaces in v1 |
| Keep source references attached to the answer they support | Hide references in a collapsible footnote by default |
| Use teal only for grounded/source-backed indicators | Use accent color as decoration |
| Wrap long file paths and preserve full-path visibility | Truncate the only visible copy of a reference path |
| Use warning treatment for unsupported answers | Make unsupported answers look like normal confident answers |
| Keep the UI compact and operational | Turn the prototype into a decorative AI landing page |
