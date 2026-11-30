# Renderer

React + TypeScript + TailwindCSS UI.

- Use `@shared/*` contracts/types and `lib/ipc-client.ts` for IPC.
- Never import `electron` or `@main/*` directly.
- Sensitive fields masked by default; reveal/copy requires re-auth flows (Phase 03).
- Use design tokens from `src/styles/tokens.css`.
