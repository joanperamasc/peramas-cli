# Security Policy

## Security Design

`peramas-cli` follows a strict zero-secrets, MCP-First architecture:

- **No static API keys or client secrets:** Authenticates exclusively via OAuth 2.0 Authorization Code flow with **PKCE (`S256`)** against `https://auth.peramas.com` using a temporary loopback listener on `127.0.0.1`.
- **Restricted local token storage:** Tokens are stored only on the user's machine (`~/.config/peramas/auth.json` with mode `0600`, or `%APPDATA%\peramas\auth.json` on Windows) and are never uploaded to third parties.
- **Explicit credit confirmation:** Every billable operation requires interactive `y/N` confirmation (or explicit `--yes` in automation/CI) and passes `idempotencyKey` (UUID v4) to prevent duplicate charges.
- **HTTPS-only assets:** Remote URLs passed to edit/download tools are strictly validated server-side against SSRF and allowlist rules in `https://mcp.peramas.com/mcp`.

## Supported Versions

| Version | Supported |
| :--- | :---: |
| `0.1.x` | Yes |

## Reporting a Vulnerability

If you discover a security issue, please **do not** open a public GitHub issue. Contact the Peramás team privately via [peramas.com](https://peramas.com) with reproduction steps and impact details.
