interface JsonRpcEnvelope<T = unknown> {
    jsonrpc?: string;
    id?: string | number | null;
    result?: T;
    error?: {
        code?: number;
        message?: string;
    };
}
export declare class McpClientError extends Error {
    readonly code: string;
    readonly statusCode: number;
    constructor(statusCode: number, code: string, message: string);
}
export declare function parseMcpEnvelope<T>(rawText: string): JsonRpcEnvelope<T>;
export declare function callMcpTool<TOutput = Record<string, unknown>>(params: {
    toolName: string;
    args: Record<string, unknown>;
    accessToken: string;
    mcpUrl?: string;
    fetchImpl?: typeof fetch;
}): Promise<TOutput>;
export declare function pollJobUntilDone(params: {
    modality: "image" | "video" | "audio" | "image_edit";
    recordId: string;
    accessToken: string;
    intervalMs?: number;
    maxAttempts?: number;
    fetchImpl?: typeof fetch;
    onTick?: (status: string, attempt: number) => void;
}): Promise<Record<string, unknown>>;
export {};
