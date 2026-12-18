import { type StoredTokens } from "./tokenStore.js";
export interface PkcePair {
    codeVerifier: string;
    codeChallenge: string;
    state: string;
}
export declare function generatePkcePair(): PkcePair;
export declare function buildAuthorizeUrl(params: {
    redirectUri: string;
    codeChallenge: string;
    state: string;
    authDomain?: string;
    clientId?: string;
    scope?: string;
}): string;
export declare function exchangeCodeForTokens(params: {
    code: string;
    codeVerifier: string;
    redirectUri: string;
    fetchImpl?: typeof fetch;
}): Promise<StoredTokens>;
export declare function refreshAccessToken(refreshToken: string, fetchImpl?: typeof fetch): Promise<StoredTokens>;
export declare function getValidAccessToken(): Promise<string>;
export declare function loginWithPkceLoopback(options?: {
    port?: number;
    noBrowser?: boolean;
}): Promise<StoredTokens>;
