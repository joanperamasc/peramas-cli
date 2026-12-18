import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import {
  PERAMAS_AUTH_DOMAIN,
  PERAMAS_OAUTH_CLIENT_ID,
  PERAMAS_OAUTH_SCOPES,
} from "../constants.js";
import { loadTokens, saveTokens, type StoredTokens } from "./tokenStore.js";

export interface PkcePair {
  codeVerifier: string;
  codeChallenge: string;
  state: string;
}

export function generatePkcePair(): PkcePair {
  const codeVerifier = randomBytes(32).toString("base64url");
  const codeChallenge = createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");
  const state = randomBytes(16).toString("base64url");
  return { codeVerifier, codeChallenge, state };
}

export function buildAuthorizeUrl(params: {
  redirectUri: string;
  codeChallenge: string;
  state: string;
  authDomain?: string;
  clientId?: string;
  scope?: string;
}): string {
  const url = new URL(`${params.authDomain ?? PERAMAS_AUTH_DOMAIN}/oauth2/authorize`);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", params.clientId ?? PERAMAS_OAUTH_CLIENT_ID);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("scope", params.scope ?? PERAMAS_OAUTH_SCOPES);
  url.searchParams.set("state", params.state);
  url.searchParams.set("code_challenge", params.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  return url.toString();
}

function openBrowser(url: string): void {
  try {
    if (process.platform === "win32") {
      // Use rundll32 directly so cmd.exe never splits the OAuth URL on `&` characters
      const child = spawn("rundll32", ["url.dll,FileProtocolHandler", url], {
        detached: true,
        stdio: "ignore",
      });
      child.unref();
      return;
    }
    const cmd = process.platform === "darwin" ? "open" : "xdg-open";
    const child = spawn(cmd, [url], { detached: true, stdio: "ignore" });
    child.unref();
  } catch {
    // User can open URL printed to stderr manually
  }
}

export async function exchangeCodeForTokens(params: {
  code: string;
  codeVerifier: string;
  redirectUri: string;
  fetchImpl?: typeof fetch;
}): Promise<StoredTokens> {
  const fetchFn = params.fetchImpl ?? fetch;
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: PERAMAS_OAUTH_CLIENT_ID,
    code: params.code,
    redirect_uri: params.redirectUri,
    code_verifier: params.codeVerifier,
  });
  const res = await fetchFn(`${PERAMAS_AUTH_DOMAIN}/oauth2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
  if (!res.ok) {
    throw new Error(`OAuth token exchange failed (${res.status}).`);
  }
  const json = (await res.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
    token_type?: string;
    scope?: string;
  };
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token,
    expiresAt: Date.now() + json.expires_in * 1000,
    tokenType: json.token_type ?? "Bearer",
    scope: json.scope,
  };
}

export async function refreshAccessToken(
  refreshToken: string,
  fetchImpl: typeof fetch = fetch,
): Promise<StoredTokens> {
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: PERAMAS_OAUTH_CLIENT_ID,
    refresh_token: refreshToken,
  });
  const res = await fetchImpl(`${PERAMAS_AUTH_DOMAIN}/oauth2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
  if (!res.ok) {
    throw new Error("Session expired. Please run `peramas auth login` again.");
  }
  const json = (await res.json()) as {
    access_token: string;
    expires_in: number;
    token_type?: string;
    scope?: string;
  };
  return {
    accessToken: json.access_token,
    refreshToken,
    expiresAt: Date.now() + json.expires_in * 1000,
    tokenType: json.token_type ?? "Bearer",
    scope: json.scope,
  };
}

export async function getValidAccessToken(): Promise<string> {
  const existing = await loadTokens();
  if (!existing) {
    throw new Error("Not authenticated. Run `peramas auth login` first.");
  }
  if (existing.expiresAt > Date.now() + 60_000) {
    return existing.accessToken;
  }
  if (!existing.refreshToken) {
    throw new Error("Session expired. Run `peramas auth login` again.");
  }
  const refreshed = await refreshAccessToken(existing.refreshToken);
  await saveTokens(refreshed);
  return refreshed.accessToken;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderCallbackHtml(ok: boolean, detail?: string): string {
  const accent = ok ? "#87E64B" : "#F87171";
  const badgeBg = ok ? "rgba(135,230,75,.14)" : "rgba(248,113,113,.14)";
  const icon = ok
    ? `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="${accent}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`
    : `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="${accent}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
  const title = ok ? "Peramás CLI connected" : "Authorization failed";
  const body = ok
    ? "Your account is linked securely. You can close this tab and return to your terminal."
    : escapeHtml(detail || "Could not complete sign-in. Please run peramas auth login again.");
  const hint = ok ? "peramas balance" : "peramas auth login";

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${title} — Peramás</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{min-height:100vh;display:flex;align-items:center;justify-content:center;background:#000;background-image:radial-gradient(circle at 50% 0%,rgba(135,230,75,.12),transparent 55%);color:#fff;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,sans-serif;padding:24px}
  .card{width:100%;max-width:420px;background:#12161C;border:1px solid rgba(255,255,255,.1);border-radius:24px;padding:36px 28px;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,.6)}
  .badge{width:56px;height:56px;border-radius:16px;background:${badgeBg};border:1px solid ${accent}44;display:inline-flex;align-items:center;justify-content:center;margin-bottom:20px}
  .brand{font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:${accent};margin-bottom:8px}
  h1{font-size:24px;font-weight:800;letter-spacing:-.02em;margin-bottom:10px}
  p{font-size:14px;line-height:1.55;color:rgba(255,255,255,.7);margin-bottom:22px}
  .cmd{display:inline-block;background:#0A0D12;border:1px solid rgba(255,255,255,.1);border-radius:999px;padding:8px 16px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;color:${accent}}
  .foot{margin-top:24px;font-size:12px;color:rgba(255,255,255,.4)}
</style>
</head>
<body>
  <main class="card">
    <div class="badge">${icon}</div>
    <div class="brand">Peramás · CLI</div>
    <h1>${title}</h1>
    <p>${body}</p>
    <code class="cmd">$ ${hint}</code>
    <div class="foot">peramas.com</div>
  </main>
</body>
</html>`;
}

export async function loginWithPkceLoopback(options?: {
  port?: number;
  noBrowser?: boolean;
}): Promise<StoredTokens> {
  const pkce = generatePkcePair();
  const port = options?.port ?? 54821;
  const redirectUri = `http://127.0.0.1:${port}/callback`;

  const code = await new Promise<string>((resolve, reject) => {
    const server = createServer((req, res) => {
      try {
        const reqUrl = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);
        if (reqUrl.pathname !== "/callback") {
          res.writeHead(404).end("Not found");
          return;
        }
        const err = reqUrl.searchParams.get("error");
        const state = reqUrl.searchParams.get("state");
        const authCode = reqUrl.searchParams.get("code");
        if (err || !authCode || state !== pkce.state) {
          res
            .writeHead(400, { "Content-Type": "text/html; charset=utf-8" })
            .end(renderCallbackHtml(false, err || "Invalid OAuth callback state."));
          server.close();
          reject(new Error(err || "Invalid OAuth callback state."));
          return;
        }
        res
          .writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
          .end(renderCallbackHtml(true));
        server.close();
        resolve(authCode);
      } catch (e) {
        server.close();
        reject(e);
      }
    });

    server.on("error", reject);
    server.listen(port, "127.0.0.1", () => {
      const authUrl = buildAuthorizeUrl({
        redirectUri,
        codeChallenge: pkce.codeChallenge,
        state: pkce.state,
      });
      process.stderr.write(`\nOpen this URL to sign in to Peramas:\n${authUrl}\n\n`);
      if (!options?.noBrowser) {
        openBrowser(authUrl);
      }
    });
  });

  const tokens = await exchangeCodeForTokens({
    code,
    codeVerifier: pkce.codeVerifier,
    redirectUri,
  });
  await saveTokens(tokens);
  return tokens;
}
