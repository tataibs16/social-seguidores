import { logger } from "./logger";

const API_URL = "https://peakerr.com/api/v2";

function apiKey(): string {
  const key = process.env.PEAKERR_API_KEY;
  if (!key) throw new Error("PEAKERR_API_KEY is not set");
  return key;
}

async function callApi(params: Record<string, string | number>): Promise<unknown> {
  const body = new URLSearchParams();
  body.set("key", apiKey());
  for (const [k, v] of Object.entries(params)) {
    body.set(k, String(v));
  }

  const res = await fetch(API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
    signal: AbortSignal.timeout(15_000),
  });

  if (!res.ok) {
    throw new Error(`Peakerr HTTP ${res.status}`);
  }

  return res.json();
}

export type PeakerrPlaceResult =
  | { ok: true; orderId: number }
  | { ok: false; error: string };

export async function placeOrder(
  link: string,
  quantity: number,
  serviceId: number,
): Promise<PeakerrPlaceResult> {
  try {
    const data = await callApi({ action: "add", service: serviceId, link, quantity });
    const d = data as Record<string, unknown>;
    if (d.error) return { ok: false, error: String(d.error) };
    if (typeof d.order !== "number" && typeof d.order !== "string") {
      return { ok: false, error: `Unexpected response: ${JSON.stringify(d)}` };
    }
    return { ok: true, orderId: Number(d.order) };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.error({ err, serviceId, link, quantity }, "Peakerr placeOrder failed");
    return { ok: false, error: msg };
  }
}

export interface PeakerrOrderStatus {
  status: string;
  charge: string;
  startCount: string;
  remains: string;
  currency: string;
}

export type PeakerrStatusResult =
  | { ok: true; data: PeakerrOrderStatus }
  | { ok: false; error: string };

export async function getOrderStatus(orderId: number): Promise<PeakerrStatusResult> {
  try {
    const data = await callApi({ action: "status", order: orderId });
    const d = data as Record<string, unknown>;
    if (d.error) return { ok: false, error: String(d.error) };
    return {
      ok: true,
      data: {
        status: String(d.status ?? ""),
        charge: String(d.charge ?? "0"),
        startCount: String(d.start_count ?? "0"),
        remains: String(d.remains ?? "0"),
        currency: String(d.currency ?? "USD"),
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.error({ err, orderId }, "Peakerr getOrderStatus failed");
    return { ok: false, error: msg };
  }
}

export type PeakerrBalanceResult =
  | { ok: true; balance: string; currency: string }
  | { ok: false; error: string };

export async function getBalance(): Promise<PeakerrBalanceResult> {
  try {
    const data = await callApi({ action: "balance" });
    const d = data as Record<string, unknown>;
    if (d.error) return { ok: false, error: String(d.error) };
    return {
      ok: true,
      balance: String(d.balance ?? "0"),
      currency: String(d.currency ?? "USD"),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.error({ err }, "Peakerr getBalance failed");
    return { ok: false, error: msg };
  }
}
