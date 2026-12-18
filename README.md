# Peramás CLI

Official command-line interface for **[Peramás AI](https://peramas.com)**, powered directly by the production MCP server (`https://mcp.peramas.com/mcp`).

Generate images (`21` models up to `8K`), async videos (`24` models up to `4K`), audio (TTS, SFX, music up to `60s`), run Magnific Pro edits (`upscale`, `relight`, `style_transfer`, `remove-bg`), and search/download licensed stock assets — all from your terminal with your existing Peramás credit balance.

![CI](https://github.com/joanperamasc/peramas-cli/actions/workflows/ci.yml/badge.svg)
[![License: MIT](https://img.shields.io/badge/License-MIT-87E64B.svg)](./LICENSE)
[![Node >=20](https://img.shields.io/badge/Node-%3E%3D20-black.svg)](https://nodejs.org)

---

## Requirements

- **Node.js 20+**
- A [Peramás](https://peramas.com) account

## Quick Start

### Option 1 — Install globally (recommended, works on Windows / macOS / Linux)

```bash
npm install -g https://github.com/joanperamasc/peramas-cli/archive/refs/heads/main.tar.gz

peramas auth login
peramas balance
```

### Option 2 — Run without installing (`npx`)

```bash
npx github:joanperamasc/peramas-cli auth login
npx github:joanperamasc/peramas-cli balance
```

> **Tip (always latest version):** Add `--prefer-online` to refresh the `npx` cache after updates:  
> `npx --prefer-online github:joanperamasc/peramas-cli auth login`

### Option 3 — Clone & link locally

```bash
git clone https://github.com/joanperamasc/peramas-cli.git
cd peramas-cli
npm install && npm run build
npm link

peramas auth login
peramas balance
```

### Windows Compatibility

`peramas auth login` launches the browser via `rundll32 url.dll,FileProtocolHandler` so `cmd.exe` never truncates OAuth URLs containing `&`, and renders a local Peramás Dark-First confirmation page once linked.

---

## Commands

| Command | Description | Credits |
| :--- | :--- | :---: |
| `peramas auth login [--port <n>] [--no-browser]` | Sign in via OAuth 2.0 (browser loopback on `127.0.0.1:54821`) | `0` |
| `peramas auth status [--json]` | Show current local session state | `0` |
| `peramas auth logout` | Remove local stored tokens | `0` |
| `peramas balance [--json]` | Check active plan, credits & daily download quota | `0` |
| `peramas models [--modality image\|video\|audio]` | List public AI capabilities | `0` |
| `peramas creations [--modality ...] [--limit <n>]` | Browse your recent creations | `0` |
| `peramas stock search "<query>" [--type ...] [--limit <n>]` | Search photos, vectors & PSDs | `0` |
| `peramas stock download <url> [--yes]` | Download licensed Envato / Freepik / Magnific asset | `1 quota` |
| `peramas image gen "<prompt>" [--model ...] [--ratio ...] [--out <path>] [--yes]` | Generate image(s) synchronously | `1–10 cr` |
| `peramas image upscale --url <https> [--engine precision\|creative] [--scale 2\|4\|8] [--wait] [--yes]` | Magnific Creative / Precision V2 upscale | `3–10 cr` |
| `peramas image relight --url <https> [--mode relight\|style_transfer] [--prompt "<p>"] [--yes]` | Magnific Relight or Style Transfer Pro | `5 cr` |
| `peramas image remove-bg --url <https> [--out <path>] [--yes]` | Transparent PNG background removal | `1 cr` |
| `peramas video gen "<prompt>" [--model ...] [--duration 5\|10] [--resolution ...] [--wait] [--yes]` | Queue async AI video generation & optionally poll | `8–160 cr` |
| `peramas video status <recordId> [--modality video\|image\|audio\|image_edit]` | Poll job status | `0` |
| `peramas audio <tts\|sfx\|music> "<prompt>" [--seconds <n>] [--out <path>] [--yes]` | Generate speech, SFX or music up to `60s` | `1–45 cr` |

### Examples

```bash
# Check balance as JSON (pipe-friendly for jq / CI)
peramas balance --json

# Search stock assets (free)
peramas stock search "obsidian minimal studio" --type photo --limit 6

# Generate an image and save it locally
peramas image gen "minimalist obsidian product shot" \
  --model nano-banana-3 --ratio 16:9 --out ./output.png --yes

# Queue a video and wait until completed
peramas video gen "slow drone shot over misty mountains at sunrise" \
  --model seedance_2_5 --duration 5 --wait --yes

# Remove background and download transparent PNG
peramas image remove-bg --url "https://example.com/photo.png" --out ./cutout.png --yes
```

---

## Automation & Output

- `--json` outputs **pure JSON** to `stdout` (progress and errors go to `stderr`).
- `--yes` / `-y` explicitly confirms billable commands in non-interactive shells or CI.
- `--wait` polls async `video` and `image_edit` jobs until completion or failure.
- `--out <file-or-dir>` downloads the generated asset straight to disk.

---

## Security

- **Zero static API keys:** Uses OAuth 2.0 with PKCE (`S256`) and automatic token refresh.
- **Local loopback only:** Sign-in opens a temporary server exclusively on `127.0.0.1` and closes it immediately after receiving the authorization code.
- **Private local storage:** Tokens stay on your machine (`~/.config/peramas/auth.json` with mode `0600` on macOS/Linux, `%APPDATA%\peramas\auth.json` on Windows).
- **Idempotent & safe billing:** Every paid command uses a fresh UUID v4 `idempotencyKey` and requires confirmation before spending credits.

See [SECURITY.md](./SECURITY.md) for more details.

---

## Ecosystem

- **CLI Setup Guide:** [peramas.com/mcp?tab=cli](https://peramas.com/mcp?tab=cli)
- **MCP Hub (`v0.8.0` · 12 tools):** [peramas.com/mcp](https://peramas.com/mcp)
- **Agent Skill (`peramas-ai@0.8.0`):** [peramas.com/skills](https://peramas.com/skills)
- **Telegram Bot:** [@PeramasAIBot](https://t.me/PeramasAIBot) ([guide](https://peramas.com/mcp?tab=telegram))
- **Plans & Pricing:** [peramas.com/plans](https://peramas.com/plans)

## License

[MIT](./LICENSE) © Peramás
