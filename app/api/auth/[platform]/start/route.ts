import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getAdapter, redirectUri } from "@/lib/platforms";
import { getProfile } from "@/lib/queries";

// Inicia o login OAuth de uma plataforma para um perfil: /api/auth/youtube/start?profile=1
export async function GET(request: NextRequest, ctx: { params: Promise<{ platform: string }> }) {
  const { platform } = await ctx.params;
  const adapter = getAdapter(platform);
  const fail = (msg: string) =>
    NextResponse.redirect(new URL(`/?erro=${encodeURIComponent(msg)}`, request.url));

  if (!adapter) return fail("Plataforma ainda não disponível.");
  if (!adapter.configured()) return fail(`Credenciais de ${adapter.label} não configuradas no ambiente.`);

  const profileId = Number(request.nextUrl.searchParams.get("profile"));
  if (!Number.isInteger(profileId) || !(await getProfile(profileId))) return fail("Perfil inválido.");

  const state = randomBytes(24).toString("base64url");
  const res = NextResponse.redirect(adapter.authUrl(state, redirectUri(platform)));
  res.cookies.set(`oauth_${platform}`, JSON.stringify({ state, profileId }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 600,
    path: "/",
  });
  return res;
}
