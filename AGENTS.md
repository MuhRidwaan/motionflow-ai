<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.


 

# MotionFlow AI — Project Development Rules

## 1. Project Overview

MotionFlow AI is a browser-based animated video editor with a local-first architecture.

The application is designed to support:
- Project management.
- Scene management.
- Media upload and library.
- Scene editing.
- Timeline editing.
- Keyframe-based animation.
- AI-assisted generation (future stage).
- Video rendering and export (future stage).

The goal is to build a functional video animation editor, not just a dashboard UI.

## 2. Technology Stack

Current stack:
- Next.js 16 App Router
- TypeScript
- Tailwind CSS
- shadcn/ui with Base UI
- Dexie / IndexedDB
- OPFS for local media storage
- GSAP for animation support

Before using any API or changing Next.js implementation:
- Read the relevant documentation in `node_modules/next/dist/docs/`.
- Follow the installed Next.js version.
- Do not assume older Next.js conventions are still valid.

## 3. Architecture Rules

MotionFlow AI uses a local-first architecture.

Mandatory rules:
- Store application data in Dexie / IndexedDB.
- Store actual media files in OPFS.
- Store media metadata and references in Dexie.
- Never store large media Blob objects in Dexie.
- Do not introduce a backend or cloud storage unless explicitly requested.
- Do not use localStorage as an alternative database.
- Keep data isolated by project and scene.
- Use existing services and hooks instead of duplicating business logic.

## 4. Database Rules

Before modifying the database:
1. Inspect existing database schema.
2. Inspect existing services and types.
3. Determine whether a schema migration is actually necessary.
4. Preserve all existing user data.
5. Use safe Dexie version migrations.
6. Never reset or delete existing user data during development.

Every new database field must have a clear purpose.

Avoid unnecessary schema changes.

## 5. UI/UX Rules

Design principles:
- Clean, modern, minimal interface.
- Easy-to-understand interactions.
- Avoid unnecessary buttons and controls.
- Prefer simple workflows.
- Maintain consistency across dashboard and editor.
- Responsive layout.

Do not redesign existing pages unless explicitly requested.

Prioritize usability over visual complexity.

## 6. Development Roadmap

Follow this roadmap strictly:

1. Dashboard UI — COMPLETE
2. Local Database Dexie — COMPLETE
3. Project Management — COMPLETE
4. Scene Management — COMPLETE
5. Media Upload — COMPLETE
6. Media Library — COMPLETE
7. Scene Editor — COMPLETE
8. Timeline & Animation — IN PROGRESS
9. AI Generation — NOT STARTED
10. Video Rendering & Export — NOT STARTED

Rules:
- Work only on the current stage.
- Do not skip stages.
- Do not start future-stage features without explicit approval.
- Do not reorder the roadmap.
- Report architectural decisions that may affect future stages.

## 7. Coding Rules

- Use TypeScript strictly.
- Avoid `any` unless absolutely necessary.
- Reuse existing components and hooks.
- Keep business logic separate from UI components.
- Avoid unnecessary dependencies.
- Avoid large refactors.
- Do not duplicate existing functionality.
- Keep code readable and maintainable.
- Handle loading, error, empty, and success states.

## 8. Testing Rules

After implementation, run:

- `npx tsc --noEmit`
- `npm run lint`
- `npm run build`

A successful build does not prove that a feature works.

Test important interactions in the browser whenever possible.

Clearly distinguish:
- Static verification.
- Browser verification.
- Automated test results.
- Manual test results.

Never claim an untested feature is working.

## 9. AI Agent Workflow

Before modifying code:
1. Inspect the existing implementation.
2. Understand related components, hooks, services, and database structures.
3. Identify the actual problem.
4. Determine the smallest safe solution.

During implementation:
- Preserve working functionality.
- Avoid unnecessary file changes.
- Do not delete existing data.
- Do not silently change the roadmap.

After implementation:
- Run required checks.
- Report files modified.
- Explain database changes.
- Report test results honestly.
- List remaining issues.

If an important architectural decision is unclear, stop and report the options before implementing it.

## 10. Important Project Principle

Build MotionFlow AI incrementally.

Prioritize:
1. Functional features.
2. Data integrity.
3. Stable editing experience.
4. Simple UX.
5. Performance.

Do not sacrifice existing functionality for unnecessary visual changes or premature complexity.
<!-- END:nextjs-agent-feedback -->
