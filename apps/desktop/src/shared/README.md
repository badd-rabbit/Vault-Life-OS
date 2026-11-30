# Shared

Code/types shared across main, preload, and renderer.

- `ipc/` - channel names, zod contracts, typed request/response shapes.
- `domain/` - shared domain DTOs/types (vault, auth, audit).
- `utils/` - pure utilities only (no secrets, no OS/DB side effects).

**Rule:** Shared code must stay safe for all process boundaries.
