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
          res.writeHead(400, { "Content-Type": "text/plain" }).end("Authorization failed.");
          server.close();
          reject(new Error(err || "Invalid OAuth callback state."));
          return;
        }
        res
          .writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
          .end("<h1>Peramas CLI connected.</h1><p>You can close this tab.</p>");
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
