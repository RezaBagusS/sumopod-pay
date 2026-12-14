import crypto from "node:crypto";
import type {
  CreatePaymentInput,
  HeaderMap,
  SumopodConfig,
  SumopodEnv,
  SumopodPaymentMethod,
  SumopodPaymentResponse,
  SumopodRawPaymentResponse,
  SumopodWebhookEvent,
  VerifyWebhookSignatureParams,
  VerifyWebhookTokenParams,
  WebhookParseResult,
} from "./types.js";

export * from "./types.js";

export const SUMOPOD_BASE_URLS: Record<SumopodEnv, string> = {
  sandbox: "https://api-pay-sandbox.sumopod.com/api/v1",
  production: "https://api-pay.sumopod.com/api/v1",
};

export class SumopodError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(
    message: string,
    options: { status?: number; code?: string; details?: unknown } = {}
  ) {
    super(message);
    this.name = "SumopodError";
    this.status = options.status ?? 500;
    this.code = options.code ?? "SUMOPOD_ERROR";
    this.details = options.details;
  }
}

function resolveEnv(env?: SumopodEnv): SumopodEnv {
  const raw = (env ?? process.env.SUMOPOD_ENV ?? "sandbox")
    .trim()
    .toLowerCase();
  if (raw === "production" || raw === "live" || raw === "prod") {
    return "production";
  }
  return "sandbox";
}

function resolveEnvScopedSecret(
  env: SumopodEnv,
  explicit: string | undefined,
  sandboxKey: string,
  prodKey: string,
  genericKey: string
): string {
  if (explicit && explicit.trim()) return explicit.trim();
  const scoped =
    env === "production" ? process.env[prodKey] : process.env[sandboxKey];
  if (scoped && scoped.trim()) return scoped.trim();
  return (process.env[genericKey] ?? "").trim();
}

function resolveBaseUrl(env: SumopodEnv, explicit?: string): string {
  const url =
    explicit?.trim() ||
    (env === "production"
      ? process.env.SUMOPOD_PRODUCTION_BASE_URL?.trim()
      : process.env.SUMOPOD_SANDBOX_BASE_URL?.trim()) ||
    process.env.SUMOPOD_BASE_URL?.trim() ||
    SUMOPOD_BASE_URLS[env];
  return url.replace(/\/+$/, "");
}

function getHeader(headers: HeaderMap, name: string): string {
  const lower = name.toLowerCase();
  if (typeof (headers as Headers).get === "function") {
    return ((headers as Headers).get(lower) ?? "").trim();
  }
  const record = headers as Record<string, string | string[] | undefined>;
  for (const [key, value] of Object.entries(record)) {
    if (key.toLowerCase() === lower) {
      if (Array.isArray(value)) return (value[0] ?? "").trim();
      return (value ?? "").trim();
    }
  }
  return "";
}

function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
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

export function createSumopodClient(config: SumopodConfig = {}): SumopodClient {
  const env = resolveEnv(config.env);
  const baseUrl = resolveBaseUrl(env, config.baseUrl);
  const apiKey = resolveEnvScopedSecret(
    env,
    config.apiKey,
    "SUMOPOD_SANDBOX_API_KEY",
    "SUMOPOD_PRODUCTION_API_KEY",
    "SUMOPOD_API_KEY"
  );
  const webhookSecret = resolveEnvScopedSecret(
    env,
    config.webhookSecret,
    "SUMOPOD_SANDBOX_WEBHOOK_SECRET",
    "SUMOPOD_PRODUCTION_WEBHOOK_SECRET",
    "SUMOPOD_WEBHOOK_SECRET"
  );
  const webhookToken = resolveEnvScopedSecret(
    env,
    config.webhookToken,
    "SUMOPOD_SANDBOX_WEBHOOK_TOKEN",
    "SUMOPOD_PRODUCTION_WEBHOOK_TOKEN",
    "SUMOPOD_WEBHOOK_TOKEN"
  );
  const defaultPaymentMethod: SumopodPaymentMethod =
    config.defaultPaymentMethod ??
    (process.env.SUMOPOD_PAYMENT_METHOD?.trim() || "QRIS");
  const defaultToleranceSeconds = config.webhookToleranceSeconds ?? 300;
  const fetchFn = config.fetchImpl ?? globalThis.fetch;

  async function createPayment(
    input: CreatePaymentInput
  ): Promise<SumopodPaymentResponse> {
    if (!apiKey) {
      throw new SumopodError(
        `Missing SumoPod API key for env "${env}". Set SUMOPOD_API_KEY or SUMOPOD_${env.toUpperCase()}_API_KEY.`,
        { status: 500, code: "MISSING_API_KEY" }
      );
    }

    if (!input.orderId || !input.orderId.trim()) {
      throw new SumopodError("orderId is required.", {
        status: 400,
        code: "INVALID_ORDER_ID",
      });
    }

    if (!Number.isFinite(input.amount) || input.amount <= 0) {
      throw new SumopodError("amount must be a positive number.", {
        status: 400,
        code: "INVALID_AMOUNT",
      });
    }

    const expiresInHours =
      input.expiresInHours !== undefined
        ? Math.min(Math.max(Math.floor(input.expiresInHours), 1), 24)
        : 24;

    const payload: Record<string, unknown> = {
      order_id: input.orderId.trim(),
      amount: Math.round(input.amount),
      currency: input.currency ?? "IDR",
      expires_in_hours: expiresInHours,
      payment_method_type_code: input.paymentMethod ?? defaultPaymentMethod,
    };

    if (input.successReturnUrl) {
      payload.success_return_url = input.successReturnUrl;
    }
    if (input.cancelReturnUrl) {
      payload.cancel_return_url = input.cancelReturnUrl;
    }

    const response = await fetchFn(`${baseUrl}/payments`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Api-Key": apiKey,
      },
      body: JSON.stringify(payload),
    });

    const text = await response.text();
    let data: SumopodRawPaymentResponse | Record<string, unknown>;
    try {
      data = text ? (JSON.parse(text) as SumopodRawPaymentResponse) : {};
    } catch {
      throw new SumopodError(
        `SumoPod returned non-JSON response (${response.status}): ${text.slice(0, 200)}`,
        { status: response.status, code: "INVALID_RESPONSE", details: text }
      );
    }

    if (!response.ok) {
      const message =
        typeof (data as Record<string, unknown>).message === "string"
          ? ((data as Record<string, unknown>).message as string)
          : typeof (data as Record<string, unknown>).error === "string"
            ? ((data as Record<string, unknown>).error as string)
            : `SumoPod create payment failed (${response.status})`;
      throw new SumopodError(message, {
        status: response.status,
        code: "API_ERROR",
        details: data,
      });
    }

    const raw = data as SumopodRawPaymentResponse;
    if (!raw.payment_link_url) {
      throw new SumopodError("SumoPod response missing payment_link_url.", {
        status: 502,
        code: "MISSING_PAYMENT_URL",
        details: raw,
      });
    }

    return {
      paymentId: raw.payment_id,
      orderId: raw.order_id,
      amount: Number(raw.amount),
      fee: Number(raw.fee ?? 0),
      netAmount: Number(raw.net_amount ?? raw.amount),
      paymentUrl: raw.payment_link_url,
      status: raw.status,
      expiresAt: raw.expires_at,
      raw,
    };
  }

  function verifyWebhookSignature(
    params: VerifyWebhookSignatureParams
  ): boolean {
    const secret = (params.secret ?? webhookSecret).trim();
    if (!secret) return false;

    const svixId = getHeader(params.headers, "svix-id");
    const svixTimestamp = getHeader(params.headers, "svix-timestamp");
    const svixSignature = getHeader(params.headers, "svix-signature");

    if (!svixId || !svixTimestamp || !svixSignature) {
      return false;
    }

    const tolerance = params.toleranceSeconds ?? defaultToleranceSeconds;
    if (tolerance > 0) {
      const ts = Number(svixTimestamp);
      if (!Number.isFinite(ts)) return false;
      const nowSeconds = Math.floor(Date.now() / 1000);
      if (Math.abs(nowSeconds - ts) > tolerance) {
        return false;
      }
    }

    const normalizedSecret = secret.startsWith("whsec_")
      ? secret.slice("whsec_".length)
      : secret;

    const secretBytes = Buffer.from(normalizedSecret, "base64");
    const signedContent = `${svixId}.${svixTimestamp}.${params.rawBody}`;
    const expectedSignature = crypto
      .createHmac("sha256", secretBytes)
      .update(signedContent)
      .digest("base64");

    const candidates = svixSignature
      .split(/\s+/)
      .map((entry) => entry.trim())
      .filter(Boolean)
      .map((entry) => {
        const commaIndex = entry.indexOf(",");
        if (commaIndex === -1) return "";
        const version = entry.slice(0, commaIndex);
        if (version !== "v1") return "";
        return entry.slice(commaIndex + 1);
      })
      .filter(Boolean);

    return candidates.some((candidate) =>
      timingSafeEqualString(candidate, expectedSignature)
    );
  }

  function verifyWebhookToken(params: VerifyWebhookTokenParams): boolean {
    const expected = (params.token ?? webhookToken).trim();
    if (!expected) return false;
    const received = getHeader(params.headers, "x-webhook-token");
    if (!received) return false;
    return timingSafeEqualString(received, expected);
  }

  async function verifyAndParseWebhook(
    request: Request
  ): Promise<WebhookParseResult> {
    const rawBody = await request.text();
    let method: "signature" | "token" | null = null;

    if (webhookSecret) {
      const validSig = verifyWebhookSignature({
        rawBody,
        headers: request.headers,
      });
      if (validSig) {
        method = "signature";
      }
    }

    if (!method && webhookToken) {
      const validTok = verifyWebhookToken({
        headers: request.headers,
      });
      if (validTok) {
        method = "token";
      }
    }

    if (!webhookSecret && !webhookToken) {
      return {
        ok: false,
        status: 500,
        error:
          "Missing SumoPod webhook verification secret/token in environment.",
      };
    }

    if (!method) {
      return {
        ok: false,
        status: 401,
        error: "Invalid SumoPod webhook signature or token.",
      };
    }

    try {
      const event = JSON.parse(rawBody) as SumopodWebhookEvent;
      if (!event || !event.event_type || !event.data) {
        return {
          ok: false,
          status: 400,
          error: "Malformed SumoPod webhook payload.",
        };
      }
      return { ok: true, method, event };
    } catch {
      return {
        ok: false,
        status: 400,
        error: "Invalid JSON body in SumoPod webhook.",
      };
    }
  }

  return {
    env,
    baseUrl,
    defaultPaymentMethod,
    createPayment,
    verifyWebhookSignature,
    verifyWebhookToken,
    verifyAndParseWebhook,
  };
}

export async function createSumopodPayment(
  input: CreatePaymentInput,
  config?: SumopodConfig
): Promise<SumopodPaymentResponse> {
  return createSumopodClient(config).createPayment(input);
}

export function verifySumopodWebhookSignature(
  params: VerifyWebhookSignatureParams,
  config?: SumopodConfig
): boolean {
  return createSumopodClient(config).verifyWebhookSignature(params);
}

export function verifySumopodWebhookToken(
  params: VerifyWebhookTokenParams,
  config?: SumopodConfig
): boolean {
  return createSumopodClient(config).verifyWebhookToken(params);
}

export async function verifyAndParseSumopodWebhook(
  request: Request,
  config?: SumopodConfig
): Promise<WebhookParseResult> {
  return createSumopodClient(config).verifyAndParseWebhook(request);
}

