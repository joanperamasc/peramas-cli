import { randomUUID } from "node:crypto";
import { PERAMAS_MCP_URL } from "../constants.js";

interface JsonRpcEnvelope<T = unknown> {
  jsonrpc?: string;
  id?: string | number | null;
  result?: T;
  error?: { code?: number; message?: string };
}

interface McpToolCallResult {
  content?: Array<{ type?: string; text?: string }>;
  structuredContent?: unknown;
  isError?: boolean;
}

export class McpClientError extends Error {
  readonly code: string;
  readonly statusCode: number;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function parseMcpEnvelope<T>(rawText: string): JsonRpcEnvelope<T> {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new McpClientError(502, "EMPTY_RESPONSE", "Empty response from MCP server.");
  }
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    const parsed = JSON.parse(trimmed) as JsonRpcEnvelope<T> | Array<JsonRpcEnvelope<T>>;
    return Array.isArray(parsed) ? parsed[0] : parsed;
  }
  let lastData: JsonRpcEnvelope<T> | null = null;
  for (const line of trimmed.split(/\r?\n/)) {
    if (!line.startsWith("data:")) continue;
    const payload = line.slice(5).trim();
    if (!payload || payload === "[DONE]") continue;
    try {
      lastData = JSON.parse(payload) as JsonRpcEnvelope<T>;
    } catch {
      // ignore keepalive chunks
    }
  }
  if (!lastData) {
    throw new McpClientError(502, "INVALID_STREAM", "Could not parse MCP SSE stream.");
  }
  return lastData;
}

export async function callMcpTool<TOutput = Record<string, unknown>>(params: {
  toolName: string;
  args: Record<string, unknown>;
  accessToken: string;
  mcpUrl?: string;
  fetchImpl?: typeof fetch;
}): Promise<TOutput> {
  const fetchFn = params.fetchImpl ?? fetch;
  const res = await fetchFn(params.mcpUrl ?? PERAMAS_MCP_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      Authorization: `Bearer ${params.accessToken}`,
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: randomUUID(),
      method: "tools/call",
      params: {
        name: params.toolName,
        arguments: params.args,
      },
    }),
    signal: AbortSignal.timeout(45_000),
  });

  if (res.status === 401) {
    throw new McpClientError(401, "UNAUTHORIZED", "Session expired. Run `peramas auth login`.");
  }
  if (!res.ok) {
    throw new McpClientError(res.status, "HTTP_ERROR", `MCP HTTP ${res.status}`);
  }

  const envelope = parseMcpEnvelope<McpToolCallResult>(await res.text());
  if (envelope.error) {
    throw new McpClientError(400, "RPC_ERROR", envelope.error.message ?? "MCP RPC error.");
  }
  const result = envelope.result;
  if (!result) {
    throw new McpClientError(502, "EMPTY_RESULT", "Missing MCP tool result.");
  }
  if (result.isError) {
    const rawErr = result.content?.find((c) => typeof c.text === "string")?.text ?? "Tool error";
    let code = "TOOL_ERROR";
    let msg = rawErr;
    try {
      const parsed = JSON.parse(rawErr) as { code?: string; message?: string };
      if (parsed.code) code = parsed.code;
      if (parsed.message) msg = parsed.message;
    } catch {
      // keep raw message
    }
    throw new McpClientError(400, code, msg);
  }

  if (result.structuredContent !== undefined) {
    return result.structuredContent as TOutput;
  }
  const text = result.content?.find((c) => typeof c.text === "string")?.text;
  if (!text) {
    throw new McpClientError(502, "EMPTY_PAYLOAD", "Missing structured tool output.");
  }
  return JSON.parse(text) as TOutput;
}

export async function pollJobUntilDone(params: {
  modality: "image" | "video" | "audio" | "image_edit";
  recordId: string;
  accessToken: string;
  intervalMs?: number;
  maxAttempts?: number;
  fetchImpl?: typeof fetch;
  onTick?: (status: string, attempt: number) => void;
}): Promise<Record<string, unknown>> {
  const intervalMs = params.intervalMs ?? 3000;
  const maxAttempts = params.maxAttempts ?? 60;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const data = await callMcpTool<Record<string, unknown>>({
      toolName: "get_generation_status",
      args: { modality: params.modality, recordId: params.recordId },
      accessToken: params.accessToken,
      fetchImpl: params.fetchImpl,
    });
    const status = String(data.status ?? "processing");
    params.onTick?.(status, attempt);
    if (status === "completed" || status === "failed") {
      return data;
    }
    if (attempt < maxAttempts) {
      await new Promise((r) => setTimeout(r, intervalMs));
    }
  }
  throw new McpClientError(408, "POLL_TIMEOUT", `Timed out waiting for job ${params.recordId}.`);
}
