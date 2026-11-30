# Main Process

Trusted process boundary for Vault Life OS desktop.

- `ipc/` - typed IPC registration and validated handlers (zod).
- `services/` - Auth/Vault/Crypto/DB/Backup/Activity/Biometrics business logic.
- `repositories/` - storage interfaces and implementations (SQLite/SQLCipher in Phase 02).
- `domain/` - main-only domain models/DTOs if needed.

**Rule:** No secrets/crypto logic in renderer. Validate all IPC inputs here.

Electron hardening (CSP, permission denial, navigation/webview guards) is configured in `index.ts` and `window.ts`.
