// Sessão simples por senha única. Usa Web Crypto para funcionar também no proxy.

export const SESSION_COOKIE = "painel_sessao";

async function hmacHex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Valor esperado do cookie. Muda se a senha ou o segredo mudarem. */
export async function expectedSessionToken(): Promise<string | null> {
  const secret = process.env.APP_SECRET;
  const password = process.env.DASHBOARD_PASSWORD;
  if (!secret || !password) return null;
  return hmacHex(secret, `sessao:${password}`);
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function isValidSession(token: string | undefined): Promise<boolean> {
  const expected = await expectedSessionToken();
  return !!expected && !!token && safeEqual(token, expected);
}
