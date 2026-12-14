import type { CreatePaymentInput, SumopodConfig, SumopodEnv, SumopodPaymentMethod, SumopodPaymentResponse, VerifyWebhookSignatureParams, VerifyWebhookTokenParams, WebhookParseResult } from "./types.js";
export * from "./types.js";
export declare const SUMOPOD_BASE_URLS: Record<SumopodEnv, string>;
export declare class SumopodError extends Error {
    readonly status: number;
    readonly code: string;
    readonly details?: unknown;
    constructor(message: string, options?: {
        status?: number;
        code?: string;
        details?: unknown;
    });
}
export interface SumopodClient {
    readonly env: SumopodEnv;
    readonly baseUrl: string;
    readonly defaultPaymentMethod: SumopodPaymentMethod;
    createPayment(input: CreatePaymentInput): Promise<SumopodPaymentResponse>;
    verifyWebhookSignature(params: VerifyWebhookSignatureParams): boolean;
    verifyWebhookToken(params: VerifyWebhookTokenParams): boolean;
    verifyAndParseWebhook(request: Request): Promise<WebhookParseResult>;
}
export declare function createSumopodClient(config?: SumopodConfig): SumopodClient;
export declare function createSumopodPayment(input: CreatePaymentInput, config?: SumopodConfig): Promise<SumopodPaymentResponse>;
export declare function verifySumopodWebhookSignature(params: VerifyWebhookSignatureParams, config?: SumopodConfig): boolean;
export declare function verifySumopodWebhookToken(params: VerifyWebhookTokenParams, config?: SumopodConfig): boolean;
export declare function verifyAndParseSumopodWebhook(request: Request, config?: SumopodConfig): Promise<WebhookParseResult>;
//# sourceMappingURL=index.d.ts.map