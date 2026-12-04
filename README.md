# Vault Life OS

A local-first, security-focused desktop vault for managing sensitive personal information.

> **Status:** View-only preview. Source is publicly visible for evaluation only at this time.  
> **License:** UNLICENSED (all rights reserved unless a license is added later).

## What it is

Vault Life OS is an Electron desktop app designed to keep secrets encrypted on-device with a calm, accessible UI. It focuses on secure local storage, strict secret-handling boundaries, and a foundation that can support future end-to-end encrypted sync.

## Core capabilities

- **Encrypted local vault** — Sensitive data stored locally with encryption at rest.
- **Vault item types** — Passwords/logins, secure notes, payment cards/identities.
- **Sensitive-data UX** — Masked fields by default, re-auth/reveal controls, clipboard safety, activity logging.
- **Desktop app stack** — Electron + React + TypeScript + TailwindCSS.
- **Security-first architecture** — Secrets and crypto operations kept in main-process services; renderer uses typed IPC.

## Tech stack

| Area | Technology |
|---|---|
| Desktop shell | Electron |
| UI | React, TypeScript, TailwindCSS, Lucide |
| State/data | TanStack Query, lightweight local UI state |
| Local data | Encrypted SQLite / SQLCipher |
| Crypto | OS keychain integration, audited crypto libraries, Argon2id/scrypt KDF, AES-256-GCM |

## Project status

This repository is currently shared as a **view-only** project preview. Features, structure, and documentation may change.

## Security note

If you discover a security issue, please **do not open a public issue** with exploit details. Contact the repository owner privately.

## License

**UNLICENSED** — All rights reserved. No permission is granted to use, copy, modify, or distribute this code unless a license is explicitly added.
