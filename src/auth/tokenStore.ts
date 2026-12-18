import { chmod, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export interface StoredTokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number; // epoch ms
  tokenType: string;
  scope?: string;
}

export function getTokenFilePath(): string {
  const override = process.env.PERAMAS_CONFIG_DIR;
  const baseDir =
    override ||
    (process.platform === "win32" && process.env.APPDATA
      ? join(process.env.APPDATA, "peramas")
      : join(homedir(), ".config", "peramas"));
  return join(baseDir, "auth.json");
}

export async function loadTokens(): Promise<StoredTokens | null> {
  try {
    const raw = await readFile(getTokenFilePath(), "utf8");
    const parsed = JSON.parse(raw) as Partial<StoredTokens>;
    if (!parsed.accessToken || typeof parsed.expiresAt !== "number") {
      return null;
    }
    return {
      accessToken: parsed.accessToken,
      refreshToken: parsed.refreshToken,
      expiresAt: parsed.expiresAt,
      tokenType: parsed.tokenType ?? "Bearer",
      scope: parsed.scope,
    };
  } catch {
    return null;
  }
}

export async function saveTokens(tokens: StoredTokens): Promise<void> {
  const filePath = getTokenFilePath();
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(tokens, null, 2), {
    encoding: "utf8",
    mode: 0o600,
  });
  if (process.platform !== "win32") {
    await chmod(filePath, 0o600).catch(() => {});
  }
}

export async function clearTokens(): Promise<void> {
  await rm(getTokenFilePath(), { force: true });
}
