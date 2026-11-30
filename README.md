# Vault Life OS

> **Agent context:** Read [AGENTS.md](AGENTS.md) before editing. Log all documentation/project updates in [UPDATES.md](UPDATES.md).

Vault Life OS is a local-first, security-focused desktop vault application for managing sensitive personal information. It is designed to keep secrets encrypted on-device, provide a calm and accessible UI, and leave clean seams for future end-to-end encrypted cloud sync.

## Project status

- **Phase:** Documentation baseline / pre-implementation
- **Primary index:** [START_HERE.md](START_HERE.md)
- **Decisions:** [DECISIONS.md](DECISIONS.md)
- **Roadmap:** [ROADMAP.md](ROADMAP.md)

## v1 scope

Supported vault item types:

- **Passwords/logins** — site/app, username/email, password, URL, notes, tags.
- **Secure notes** — title, encrypted note body, tags.
- **Payment cards/identities** — cardholder/name, card number, expiry, CVV/payment details, identity fields; all sensitive fields protected by the same reveal/copy/re-auth rules.

## Approved technical direction

| Area | Decision |
|---|---|
| Desktop shell | Electron + secure preload/IPC boundary |
| UI | React + TypeScript + TailwindCSS + Lucide |
| State/data | TanStack Query for IPC-backed async data; lightweight local UI state |
| Main services | TypeScript modules: Auth/Vault, Crypto, DB, Backup, Activity, Biometrics |
| Database | Encrypted SQLite/SQLCipher (recommended) with migrations and repository layer |
| Crypto | OS keychain + audited crypto libs; Argon2id/scrypt KDF; AES-256-GCM |
| Biometrics | OS biometric gate releases OS-protected key material; master-password fallback |
| Cloud | Deferred; design for E2EE sync, stable IDs, timestamps, tombstones, migrations |

## Key documents

- [START_HERE.md](START_HERE.md) — top index and doc map
- [PRODUCT_SPEC.md](PRODUCT_SPEC.md) — product requirements
- [ARCHITECTURE.md](ARCHITECTURE.md) — system design
- [SECURITY_MODEL.md](SECURITY_MODEL.md) — security controls
- [DATA_MODEL.md](DATA_MODEL.md) — data/schema/sync seam
- [DESIGN_TOKENS.md](DESIGN_TOKENS.md) — visual token system
- [ROADMAP.md](ROADMAP.md) — phased delivery plan
- [tasks/CURRENT.md](tasks/CURRENT.md) — active tasks

## Security principles

- Secrets and crypto operations stay outside the renderer.
- Sensitive fields are masked by default.
- Reveal/copy of sensitive fields requires recent unlock/biometric re-auth.
- Clipboard is auto-cleared after sensitive copy.
- Sensitive actions are recorded in an audit/activity log.
- Recovery code can recover/unwrap keys through an explicit, user-controlled design.

## Documentation maintenance

All meaningful changes must be recorded in [UPDATES.md](UPDATES.md). See [AGENTS.md](AGENTS.md) for agent workflow and conventions.
