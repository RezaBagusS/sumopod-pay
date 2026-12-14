export type SumopodEnv = "sandbox" | "production";
export type SumopodPaymentMethod = "QRIS" | "QRIS_INSTANT" | (string & {});
export type SumopodWebhookEventType = "payment.completed" | "payment.failed" | "payment.expired" | "payment.test";
export type HeaderMap = Headers | Record<string, string | string[] | undefined>;
export interface SumopodConfig {
    /**
     * Target environment: "sandbox" or "production".
     * Defaults to process.env.SUMOPOD_ENV || "sandbox".
     */
    env?: SumopodEnv;
    /**
     * API Key for SumoPod Managed Payment.
     * Defaults to SUMOPOD_{ENV}_API_KEY or SUMOPOD_API_KEY.
     */
    apiKey?: string;
    /**
     * Signing secret (whsec_...) for Svix HMAC webhook verification.
     * Defaults to SUMOPOD_{ENV}_WEBHOOK_SECRET or SUMOPOD_WEBHOOK_SECRET.
     */
    webhookSecret?: string;
    /**
     * Webhook token (whtok_...) for direct header verification.
     * Defaults to SUMOPOD_{ENV}_WEBHOOK_TOKEN or SUMOPOD_WEBHOOK_TOKEN.
     */
    webhookToken?: string;
    /**
     * Custom base URL override (without trailing slash).
     * Defaults to sandbox: https://api-pay-sandbox.sumopod.com/api/v1
     * or production: https://api-pay.sumopod.com/api/v1
     */
    baseUrl?: string;
    /**
     * Default payment_method_type_code when omitted in createPayment().
     * Defaults to process.env.SUMOPOD_PAYMENT_METHOD || "QRIS".
     */
    defaultPaymentMethod?: SumopodPaymentMethod;
    /**
     * Allowed timestamp drift in seconds for Svix webhook verification.
     * Defaults to 300 (5 minutes). Set to 0 to disable timestamp check.
     */
    webhookToleranceSeconds?: number;
    /**
     * Custom fetch implementation (useful for testing).
     */
    fetchImpl?: typeof fetch;
}
export interface CreatePaymentInput {
    orderId: string;
    amount: number;
    currency?: "IDR" | (string & {});
    /**
     * Expiry duration in hours (optional, default 24, max 24).
     */
    expiresInHours?: number;
    successReturnUrl?: string;
    cancelReturnUrl?: string;
    /**
     * Overrides default payment method ("QRIS" or "QRIS_INSTANT").
     */
    paymentMethod?: SumopodPaymentMethod;
}
export interface SumopodRawPaymentResponse {
    payment_id: string;
    order_id: string;
    amount: number;
    fee: number;
    net_amount: number;
    payment_link_url: string;
    status: string;
    expires_at: string;
    [key: string]: unknown;
}
export interface SumopodPaymentResponse {
    paymentId: string;
    orderId: string;
    amount: number;
    fee: number;
    netAmount: number;
    paymentUrl: string;
    status: string;
    expiresAt: string;
    raw: SumopodRawPaymentResponse;
}
export interface SumopodWebhookData {
    payment_id: string;
    order_id: string;
    amount: number;
    fee: number;
    net_amount: number;
    status: string;
    payment_method: string;
    paid_at?: string;
    settled_at?: string;
    completed_at?: string;
    [key: string]: unknown;
}
export interface SumopodWebhookEvent {
    event_type: SumopodWebhookEventType;
    data: SumopodWebhookData;
}
export interface VerifyWebhookSignatureParams {
    rawBody: string;
    headers: HeaderMap;
    secret?: string;
    toleranceSeconds?: number;
}
export interface VerifyWebhookTokenParams {
    headers: HeaderMap;
    token?: string;
}
export type WebhookParseResult = {
    ok: true;
    method: "signature" | "token";
    event: SumopodWebhookEvent;
} | {
    ok: false;
    status: number;
    error: string;
};
//# sourceMappingURL=types.d.ts.map