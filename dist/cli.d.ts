import { callMcpTool } from "./client/mcpClient.js";
import { confirmCharge } from "./utils/output.js";
export interface CliDeps {
    getAccessToken?: () => Promise<string>;
    callTool?: typeof callMcpTool;
    confirm?: typeof confirmCharge;
}
export declare function runCli(rawArgs: string[], deps?: CliDeps): Promise<number>;
