# Vault Life OS — Case Study

**Project:** Vault Life OS  
**Type:** Desktop security/product case study  
**Last updated:** 2026-12-04

## TL;DR

Vault Life OS is a local-first desktop app for managing the sensitive parts of everyday digital life. It started as an encrypted vault, but the product direction is bigger than a password manager: a private, calm, on-device workspace where secrets, notes, and personal records live under one security model.

The name is deliberate:

- **Vault** — secrets are encrypted at rest, masked by default, and only revealed through explicit, authenticated actions.
- **Life** — the app is built around real personal information people actually carry: logins, secure notes, payment cards, identities, and the workflows around them.
- **OS** — the long-term shape is a modular personal operating layer, not a single-purpose utility screen.

## The problem

Most people split sensitive personal information across browser password managers, notes apps, screenshots, spreadsheets, and memory. That creates three bad outcomes:

1. **Security drift.** Sensitive data ends up in places not designed for it.
2. **Context fragmentation.** A login, its recovery note, a related card, and a reminder live in different tools.
3. **Trust fatigue.** Cloud convenience is useful, but many users want a clear answer to “where is my data, and who can read it?”

Vault Life OS targets that gap: a desktop-first, local-first vault that feels usable every day, not like a security chore.

## Why it’s named “Vault Life OS”

### Vault — the security promise

“Vault” is the non-negotiable core. The app treats sensitive data as dangerous by default:

- **Local-first encrypted storage.** Vault data is stored locally in encrypted SQLite/SQLCipher.
- **Main-process secrets.** Crypto, key handling, database access, and sensitive operations live in Electron main-process services; the renderer does not get direct secret storage.
- **Masked by default.** Sensitive fields stay hidden until the user intentionally reveals them.
- **Recent re-auth for sensitive actions.** Reveal/copy flows require recent unlock or biometric re-auth.
- **Clipboard safety.** Sensitive copies auto-clear after a configured timeout.
- **Audit trail.** Sensitive actions are recorded as metadata-only activity/audit events.
- **Recovery path.** Recovery code flows exist so users are not trapped behind a single forgotten-password dead end, while keeping key recovery explicit and user-controlled.

The name “Vault” sets the expectation before the UI does: convenience never outranks protection.

### Life — the real scope of personal information

“Life” reflects what people actually need to protect. Vault Life OS v1 is not just passwords. It covers the sensitive records that show up in daily life:

- **Passwords/logins** — site/app, username/email, password, URL, notes, tags.
- **Secure notes** — encrypted note bodies for recovery details, private instructions, and sensitive personal text.
- **Payment cards/identities** — card and identity fields handled under the same reveal/copy/re-auth rules.

The product direction goes further: dashboard, notes, tasks, calendar, income tracking, folders/favorites, profile, settings, and activity history. That broader scope is why “password manager” was too small a name. The app is being built as a place for private life data, with vault-grade handling.

### OS — a personal operating layer

“OS” is the product shape, not a claim that it replaces Windows/macOS/Linux. It means the app behaves like a small, coherent operating layer for personal information:

- **Modular app shell.** Navigation and settings are structured as system sections, not disconnected screens.
- **Consistent rules across modules.** The same security and UX rules apply wherever sensitive data appears.
- **Tools, not just storage.** Password generator, backup/export, recovery, auto-lock, clipboard safety, biometrics, appearance, and data controls make the vault usable.
- **Extensible foundation.** The architecture leaves clean seams for future end-to-end encrypted sync and multi-device support without making cloud a requirement for v1 trust.

“OS” signals intent: one calm system for managing private digital life, with clear boundaries and predictable behavior.

## What we built

The implementation moved from documentation baseline to a shipped desktop foundation and P8 release-gated product surface.

### Security and vault core

- **Master password setup/unlock/lock** with Argon2id-derived key wrapping and a data encryption key (VEK/DEK model).
- **Encrypted local SQLite/SQLCipher** storage with migrations and repository/service boundaries.
- **Vault CRUD** for passwords/logins, secure notes, payment cards, and identities.
- **Sensitive-field protection** — masked by default, recent re-auth for reveal/copy, metadata-only audit events.
- **Clipboard auto-clear** with configurable timeout.
- **Biometric unlock/re-auth** where supported, with master password fallback. Windows Hello Option 1 bridge wired and user-validated; production hardening follow-up remains.
- **Recovery code flows** — generate/regenerate/use with explicit user-controlled recovery and audit metadata.
- **Master password change** while preserving vault data through key rewrap.
- **Encrypted backup/export foundation** and gated data controls.

### Product surface

- **Modular desktop shell** with sidebar navigation and settings sections.
- **Dashboard** with quick actions and recent-item flows that respect the same sensitive-data rules.
- **Locker** with clear item types, masked previews, detail/edit flows, folder/favorite metadata, and guarded sensitive operations.
- **Notes module** for secure note workflows.
- **Password generator** using CSPRNG (`crypto.randomInt`), configurable rules, strength/regenerate/copy, and “Use in new credential” flow into Locker.
- **Settings** sections for Account, Appearance, Security, Data, and About.
- **Activity log** foundations and UI work for visibility into sensitive actions without logging secrets.
- **Appearance controls** including theme/system behavior and privacy-conscious website icon handling.
- **Account profile** with display name/avatar, stored under app-controlled local paths.

### Engineering and release discipline

- **Spec-first delivery.** Features move through specs, acceptance criteria, tests, and documented updates.
- **Test gates.** Typecheck, lint, unit/UI tests, build, and GUI smoke checks are run and recorded.
- **Security gates.** IPC boundaries, Zod validation, no renderer secret storage, no secret logging, and safe external-open constraints are treated as product requirements.
- **Release readiness.** P8 scope re-audit/release readiness documented; unsigned test installers produced for Linux, Windows, and macOS.

## Design principles

| Principle | How it shows up in Vault Life OS |
|---|---|
| **Local-first by default** | Data stays on-device; cloud sync is deferred, not assumed. |
| **Secure by default** | Sensitive fields masked, re-auth required, clipboard clears, audit logs metadata only. |
| **Calm over clever** | The UI aims to be clear and low-friction, especially around security prompts. |
| **One system, many modules** | Vault, notes, generator, settings, and future life modules share common rules. |
| **Inspectable decisions** | ADRs, specs, task tracking, and update logs make changes traceable. |

## Technical shape

Vault Life OS is built as an Electron desktop app with a strict boundary between UI and privileged operations:

- **Renderer:** React + TypeScript + TailwindCSS + Lucide, focused on UI state and user flows.
- **Preload/IPC:** typed, validated channels; renderer invokes narrow capabilities, not raw Node/DB access.
- **Main services:** Auth/Vault, Crypto, DB, Backup, Activity, Biometrics, Settings, Profile, Icons, Clipboard.
- **Data:** encrypted SQLite/SQLCipher, migrations, repository layer, stable IDs/timestamps/tombstones for future sync seams.
- **Security posture:** OS keychain/biometric integration where available, audited crypto libraries, Argon2id/scrypt KDF choices per decision records, AES-256-GCM encryption.

## Why this matters

The case for Vault Life OS is simple: people need a private place for sensitive digital life, and they need it to be both trustworthy and usable. A vault that is secure but annoying gets bypassed. A life app that is convenient but vague about trust gets dangerous.

Vault Life OS tries to earn both: **vault-grade security, life-scope usefulness, OS-like coherence**.
