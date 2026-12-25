# Security Policy

[English](SECURITY.md) | [日本語](SECURITY.ja.md)

## Supported versions

Only the latest release is supported with security updates.

## Reporting a vulnerability

Please do **not** open a public issue for a security vulnerability.
Use GitHub's private vulnerability reporting (the "Report a
vulnerability" button under the repository's Security tab) so the
maintainer can review the report before it becomes public. Include a
description of the vulnerability and its impact, steps to reproduce if
available, and the affected version.

## Handling secrets

- Keep the bot token only in `.env` (git-ignored) or your process
  manager's environment; never commit it or paste it into chat/issues.
- If a token leaks, reset it immediately in the Discord Developer
  Portal.
- The Message Content privileged intent is opt-in
  (`ENABLE_MESSAGE_CONTENT_INTENT=true`); leave it off if you do not
  need text commands.
