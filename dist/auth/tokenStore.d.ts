export interface StoredTokens {
    accessToken: string;
    refreshToken?: string;
    expiresAt: number;
    tokenType: string;
    scope?: string;
}
export declare function getTokenFilePath(): string;
export declare function loadTokens(): Promise<StoredTokens | null>;
export declare function saveTokens(tokens: StoredTokens): Promise<void>;
export declare function clearTokens(): Promise<void>;
