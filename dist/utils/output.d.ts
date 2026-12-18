export declare function printResult(data: unknown, asJson: boolean): void;
export declare function confirmCharge(message: string, autoYes: boolean): Promise<boolean>;
export declare function downloadAssetToPath(assetUrl: string, outPath: string, fallbackName: string): Promise<string>;
