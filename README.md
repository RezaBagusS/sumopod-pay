# sumopod-pay

Reusable zero-dependency TypeScript/JavaScript client for **SumoPod Managed Payment** (QRIS & QRIS Instant), supporting **Sandbox** and **Production** environments.

## Install

### Local (Development / Same Machine)
```bash
npm install file:../sumopod-pay
```

### Via GitHub (Recommended for Production / Vercel)
Push folder ini ke repository GitHub (public atau private), lalu install di project mana pun:
```bash
npm install github:<username>/sumopod-pay
```

> Catatan: Folder `dist/` ikut di-commit agar `npm install github:<username>/sumopod-pay` langsung siap pakai tanpa perlu build step tambahan saat deploy di Vercel/CI.

## Environment Variables

```env
# "sandbox" | "production"
SUMOPOD_ENV="sandbox"

# Opsi 1: Single key per environment (cocok untuk Vercel env per branch)
SUMOPOD_API_KEY="your_api_key"
SUMOPOD_WEBHOOK_SECRET="whsec_..."
SUMOPOD_WEBHOOK_TOKEN="whtok_..."

# Opsi 2: Simpan Sandbox & Production sekaligus (cukup ubah SUMOPOD_ENV)
# SUMOPOD_SANDBOX_API_KEY="..."
# SUMOPOD_SANDBOX_WEBHOOK_SECRET="whsec_..."
# SUMOPOD_SANDBOX_WEBHOOK_TOKEN="whtok_..."
# SUMOPOD_PRODUCTION_API_KEY="..."
# SUMOPOD_PRODUCTION_WEBHOOK_SECRET="whsec_..."
# SUMOPOD_PRODUCTION_WEBHOOK_TOKEN="whtok_..."

# Opsional: "QRIS" (default, H+2) atau "QRIS_INSTANT" (H+0)
SUMOPOD_PAYMENT_METHOD="QRIS"

# Opsional: override base URL jika endpoint live berbeda
# SUMOPOD_BASE_URL="https://api-pay.sumopod.com/api/v1"
```

## Usage

### Create Payment (Next.js App Router)
```ts
import { createSumopodPayment } from "sumopod-pay";

const payment = await createSumopodPayment({
  orderId: "INV-2026-001",
  amount: 50000,
  successReturnUrl: "https://yourapp.com/?payment=success",
  cancelReturnUrl: "https://yourapp.com/?payment=cancel",
});

// Redirect user to payment.paymentUrl
```

### Verify & Parse Webhook (Next.js App Router)
```ts
import { verifyAndParseSumopodWebhook } from "sumopod-pay";

export async function POST(req: Request) {
  const result = await verifyAndParseSumopodWebhook(req);
  if (!result.ok) {
    return new Response(result.error, { status: result.status });
  }

  const { event } = result;
  if (event.event_type === "payment.completed") {
    const { order_id, amount } = event.data;
    // Fulfill order
  }

  return new Response("OK", { status: 200 });
}
```
