export const PERAMAS_MCP_URL = process.env.PERAMAS_MCP_URL || "https://mcp.peramas.com/mcp";
export const PERAMAS_OAUTH_CLIENT_ID = process.env.PERAMAS_OAUTH_CLIENT_ID || "67u30jeeu431a360i0pdadle3o";
export const PERAMAS_AUTH_DOMAIN = process.env.PERAMAS_AUTH_DOMAIN || "https://auth.peramas.com";
export const PERAMAS_OAUTH_SCOPES = [
    "openid",
    "email",
    "peramas-mcp/catalog:read",
    "peramas-mcp/account:read",
    "peramas-mcp/image:generate",
    "peramas-mcp/audio:generate",
    "peramas-mcp/downloads:execute",
    "peramas-mcp/video:generate",
].join(" ");
export const CLI_VERSION = "0.1.0";
