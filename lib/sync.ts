import { db, TIMEZONE } from "./db";
import { decrypt, encrypt } from "./crypto";
import { getAdapter } from "./platforms";
import { ReauthError, type AccountInfo, type PostInfo, type TokenSet } from "./platforms/types";

type AccountRow = {
  id: number;
  platform: string;
  access_token: string | null;
  refresh_token: string | null;
  token_expires_at: Date | null;
};

export type SyncResult = { accountId: number; ok: boolean; posts?: number; error?: string };

/** Grava os números atuais da conta e dos posts, e o snapshot do dia. */
export async function saveAccountData(accountId: number, info: AccountInfo, allPosts: PostInfo[]) {
  // A plataforma pode devolver o mesmo post duas vezes (ex.: paginação da playlist de
  // envios do YouTube). Repetidos no mesmo insert quebram o "on conflict do update".
  const posts = [...new Map(allPosts.map((p) => [p.externalId, p])).values()];
  const sql = db();
  await sql.begin(async (tx) => {
    const [{ day }] = await tx<{ day: string }[]>`
      select (now() at time zone ${TIMEZONE})::date::text as day`;

    await tx`
      update accounts set
        title = ${info.title}, handle = ${info.handle}, thumbnail = ${info.thumbnail},
        followers = ${info.followers}, total_views = ${info.totalViews}, post_count = ${info.postCount},
        status = 'ok', last_error = null, last_synced_at = now()
      where id = ${accountId}`;

    await tx`
      insert into account_snapshots (account_id, day, followers, total_views, post_count)
      values (${accountId}, ${day}, ${info.followers}, ${info.totalViews}, ${info.postCount})
      on conflict (account_id, day) do update set
        followers = excluded.followers, total_views = excluded.total_views, post_count = excluded.post_count`;

    for (let i = 0; i < posts.length; i += 100) {
      const rows = posts.slice(i, i + 100).map((p) => ({
        account_id: accountId,
        external_id: p.externalId,
        title: p.title,
        url: p.url,
        thumbnail: p.thumbnail,
        published_at: p.publishedAt,
        duration_seconds: p.durationSeconds,
        views: p.views,
        likes: p.likes,
        comments: p.comments,
        shares: p.shares,
      }));
      const saved = await tx<{ id: number; views: number | null; likes: number | null; comments: number | null; shares: number | null }[]>`
        insert into posts ${tx(rows)}
        on conflict (account_id, external_id) do update set
          title = excluded.title, url = excluded.url, thumbnail = excluded.thumbnail,
          published_at = excluded.published_at, duration_seconds = excluded.duration_seconds,
          views = excluded.views, likes = excluded.likes, comments = excluded.comments,
          shares = excluded.shares, updated_at = now()
        returning id, views, likes, comments, shares`;

      const snaps = saved.map((s) => ({
        post_id: s.id,
        day,
        views: s.views,
        likes: s.likes,
        comments: s.comments,
        shares: s.shares,
      }));
      await tx`
        insert into post_snapshots ${tx(snaps)}
        on conflict (post_id, day) do update set
          views = excluded.views, likes = excluded.likes,
          comments = excluded.comments, shares = excluded.shares`;
    }
  });
}

export async function saveTokens(accountId: number, tokens: TokenSet) {
  const sql = db();
  await sql`
    update accounts set
      access_token = ${encrypt(tokens.accessToken)},
      refresh_token = coalesce(${tokens.refreshToken ? encrypt(tokens.refreshToken) : null}, refresh_token),
      token_expires_at = ${tokens.expiresAt ?? null}
    where id = ${accountId}`;
}

async function validAccessToken(account: AccountRow): Promise<string> {
  const adapter = getAdapter(account.platform)!;
  const fresh =
    account.access_token &&
    account.token_expires_at &&
    account.token_expires_at.getTime() - Date.now() > (adapter.refreshBeforeMs ?? 5 * 60_000);
  if (fresh) return decrypt(account.access_token!);

  if (!account.refresh_token) throw new ReauthError("Conta sem refresh token. Conecte de novo.");
  const tokens = await adapter.refresh(decrypt(account.refresh_token));
  await saveTokens(account.id, tokens);
  return tokens.accessToken;
}

export async function syncAccount(accountId: number): Promise<SyncResult> {
  const sql = db();
  const [account] = await sql<AccountRow[]>`
    select id, platform, access_token, refresh_token, token_expires_at
    from accounts where id = ${accountId}`;
  if (!account) return { accountId, ok: false, error: "Conta não encontrada." };

  const adapter = getAdapter(account.platform);
  if (!adapter) return { accountId, ok: false, error: `Plataforma ${account.platform} ainda não implementada.` };

  try {
    const token = await validAccessToken(account);
    const info = await adapter.fetchAccount(token);
    const posts = await adapter.fetchPosts(token, info);
    await saveAccountData(account.id, info, posts);
    return { accountId, ok: true, posts: posts.length };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const status = err instanceof ReauthError ? "reconectar" : "erro";
    await sql`update accounts set status = ${status}, last_error = ${message} where id = ${accountId}`;
    return { accountId, ok: false, error: message };
  }
}

/** Sincroniza todas as contas, uma por vez (poupa cota e conexões). */
export async function syncAll(): Promise<SyncResult[]> {
  const sql = db();
  const accounts = await sql<{ id: number }[]>`select id from accounts order by id`;
  const results: SyncResult[] = [];
  for (const a of accounts) results.push(await syncAccount(a.id));
  return results;
}
