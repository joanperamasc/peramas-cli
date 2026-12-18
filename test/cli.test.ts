import { describe, expect, it, vi } from "vitest";
import { buildAuthorizeUrl, generatePkcePair } from "../src/auth/pkce.js";
import { parseMcpEnvelope } from "../src/client/mcpClient.js";
import { runCli } from "../src/cli.js";

describe("@peramas/cli (BL-029)", () => {
  it("generates valid PKCE S256 authorize URL", () => {
    const pkce = generatePkcePair();
    expect(pkce.codeVerifier.length).toBeGreaterThanOrEqual(43);
    const url = buildAuthorizeUrl({
      redirectUri: "http://127.0.0.1:54821/callback",
      codeChallenge: pkce.codeChallenge,
      state: pkce.state,
    });
    expect(url).toContain("code_challenge_method=S256");
    expect(url).toContain("response_type=code");
    expect(url).toContain(pkce.codeChallenge);
  });

  it("parses JSON and SSE MCP envelopes", () => {
    const j = parseMcpEnvelope('{"jsonrpc":"2.0","id":"1","result":{"content":[]}}');
    expect(j.id).toBe("1");

    const sse = parseMcpEnvelope(
      'event: message\ndata: {"jsonrpc":"2.0","id":"2","result":{"isError":false}}\n\n',
    );
    expect(sse.id).toBe("2");
  });

  it("routes balance and stock search commands without confirmation", async () => {
    const stdoutSpy = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const callTool = vi.fn(async ({ toolName }) => ({ toolName, ok: true }));
    const confirm = vi.fn(async () => true);

    const code1 = await runCli(["balance", "--json"], {
      getAccessToken: async () => "tok-test",
      callTool: callTool as never,
      confirm,
    });
    expect(code1).toBe(0);
    expect(callTool).toHaveBeenCalledWith(
      expect.objectContaining({ toolName: "get_account_summary" }),
    );
    expect(confirm).not.toHaveBeenCalled();

    const code2 = await runCli(["stock", "search", "obsidian backdrop", "--limit", "4", "--json"], {
      getAccessToken: async () => "tok-test",
      callTool: callTool as never,
      confirm,
    });
    expect(code2).toBe(0);
    expect(callTool).toHaveBeenCalledWith(
      expect.objectContaining({
        toolName: "search_stock_assets",
        args: expect.objectContaining({ query: "obsidian backdrop", limit: 4 }),
      }),
    );
    stdoutSpy.mockRestore();
  });

  it("requires confirmation for billable image gen and respects --yes", async () => {
    const stdoutSpy = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const callTool = vi.fn(async () => ({ imageUrls: [] }));

    const cancelled = await runCli(["image", "gen", "neon cat"], {
      getAccessToken: async () => "tok-test",
      callTool: callTool as never,
      confirm: async () => false,
    });
    expect(cancelled).toBe(1);
    expect(callTool).not.toHaveBeenCalled();

    const confirmed = await runCli(["image", "gen", "neon cat", "--yes", "--json"], {
      getAccessToken: async () => "tok-test",
      callTool: callTool as never,
      confirm: async (_msg, autoYes) => autoYes,
    });
    expect(confirmed).toBe(0);
    expect(callTool).toHaveBeenCalledWith(
      expect.objectContaining({
        toolName: "generate_image",
        args: expect.objectContaining({
          prompt: "neon cat",
          userConfirmed: true,
        }),
      }),
    );
    stdoutSpy.mockRestore();
  });
});
