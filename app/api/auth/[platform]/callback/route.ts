import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getAdapter, redirectUri } from "@/lib/platforms";
import { safeEqual } from "@/lib/session";
import { saveAccountData, saveTokens } from "@/lib/sync";

export const maxDuration = 300;

// Volta do login OAuth: troca o código por tokens, grava a conta e faz a primeira coleta.
export async function GET(request: NextRequest, ctx: { params: Promise<{ platform: string }> }) {
  const { platform } = await ctx.params;
  const cookieName = `oauth_${platform}`;
  const done = (path: string) => {
    const res = NextResponse.redirect(new URL(path, request.url));
    res.cookies.delete(cookieName);
    return res;
  };
  const fail = (msg: string) => done(`/?erro=${encodeURIComponent(msg)}`);

  const adapter = getAdapter(platform);
  if (!adapter) return fail("Plataforma ainda não disponível.");

  const query = request.nextUrl.searchParams;
  if (query.get("error")) return fail(`Login cancelado ou negado (${query.get("error")}).`);

  let saved: { state?: string; profileId?: number } = {};
  try {
    saved = JSON.parse(request.cookies.get(cookieName)?.value ?? "{}");
  } catch {}
  const state = query.get("state");
  const code = query.get("code");
  if (!code || !state || !saved.state || !saved.profileId || !safeEqual(state, saved.state)) {
    return fail("Sessão de login expirada. Tente conectar de novo.");
  }

  try {
    const tokens = await adapter.exchangeCode(code, redirectUri(platform));
    const info = await adapter.fetchAccount(tokens.accessToken);

    const sql = db();
    const [account] = await sql<{ id: number }[]>`
      insert into accounts (profile_id, platform, external_id, title, handle, thumbnail)
      values (${saved.profileId}, ${platform}, ${info.externalId}, ${info.title}, ${info.handle}, ${info.thumbnail})
      on conflict (platform, external_id) do update set
        profile_id = excluded.profile_id, title = excluded.title,
        handle = excluded.handle, thumbnail = excluded.thumbnail
      returning id`;
    await saveTokens(account.id, tokens);

    const posts = await adapter.fetchPosts(tokens.accessToken, info);
    await saveAccountData(account.id, info, posts);

    return done(`/perfil/${saved.profileId}`);
  } catch (err) {
    console.error("Falha no callback OAuth", err);
    return fail(err instanceof Error ? err.message : "Falha ao conectar a conta.");
  }
}
