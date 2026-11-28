import type { CartLine } from "./types";

const KEY = "misk-cart-v1";

export function loadCart(): { id: string; qty: number }[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (line): line is { id: string; qty: number } =>
        Boolean(line) &&
        typeof (line as { id?: unknown }).id === "string" &&
        Number.isInteger((line as { qty?: unknown }).qty) &&
        (line as { qty: number }).qty > 0,
    );
  } catch {
    return [];
  }
}

export function saveCart(lines: CartLine[]) {
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify(lines.map((line) => ({ id: line.product.id, qty: line.qty }))),
    );
  } catch {
    /* storage unavailable */
  }
}
