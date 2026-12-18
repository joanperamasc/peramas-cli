import { mkdir, writeFile } from "node:fs/promises";
import { basename, extname, join } from "node:path";
import { createInterface } from "node:readline/promises";

export function printResult(data: unknown, asJson: boolean): void {
  if (asJson) {
    process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
    return;
  }
  if (typeof data === "string") {
    process.stdout.write(`${data}\n`);
    return;
  }
  process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
}

export async function confirmCharge(message: string, autoYes: boolean): Promise<boolean> {
  if (autoYes) return true;
  if (!process.stdin.isTTY) {
    throw new Error("Non-interactive session requires --yes to confirm billable actions.");
  }
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  try {
    const answer = await rl.question(`${message} [y/N]: `);
    return /^y(es)?$/i.test(answer.trim());
  } finally {
    rl.close();
  }
}

export async function downloadAssetToPath(
  assetUrl: string,
  outPath: string,
  fallbackName: string,
): Promise<string> {
  const res = await fetch(assetUrl, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) {
    throw new Error(`Failed to download output asset (${res.status}).`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  let target = outPath;
  if (!extname(outPath)) {
    await mkdir(outPath, { recursive: true });
    const parsedName = basename(new URL(assetUrl).pathname) || fallbackName;
    target = join(outPath, parsedName);
  }
  await writeFile(target, buf);
  return target;
}
