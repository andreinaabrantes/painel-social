import { db, TIMEZONE } from "./db";

export type Profile = { id: number; name: string };

export type AccountView = {
  id: number;
  profile_id: number;
  platform: string;
  title: string;
  handle: string | null;
  thumbnail: string | null;
  followers: number | null;
  total_views: number | null;
  post_count: number | null;
  status: string;
  last_error: string | null;
  last_synced_at: Date | null;
  /** Variação em relação ao snapshot de 7 dias atrás; null se ainda não há histórico. */
  followers_7d: number | null;
  views_7d: number | null;
};

export type PostView = {
  id: number;
  platform: string;
  account_title: string;
  profile_id: number;
  profile_name: string;
  title: string;
  url: string;
  thumbnail: string | null;
  published_at: Date;
  duration_seconds: number | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  /** Views ganhas nos últimos 7 dias; null se o post é antigo e ainda não há histórico. */
  views_7d: number | null;
};

export const SORTS = {
  recentes: "Mais recentes",
  views: "Mais views",
  semana: "Views em 7 dias",
  curtidas: "Mais curtidas",
  comentarios: "Mais comentários",
} as const;
export type SortKey = keyof typeof SORTS;

export async function listProfiles(): Promise<Profile[]> {
  return db()<Profile[]>`select id, name from profiles order by id`;
}

export async function getProfile(id: number): Promise<Profile | undefined> {
  const [row] = await db()<Profile[]>`select id, name from profiles where id = ${id}`;
  return row;
}

export async function listAccounts(profileId?: number, accountId?: number): Promise<AccountView[]> {
  const sql = db();
  return sql<AccountView[]>`
    select a.id, a.profile_id, a.platform, a.title, a.handle, a.thumbnail,
           a.followers, a.total_views, a.post_count, a.status, a.last_error, a.last_synced_at,
           a.followers - s.followers as followers_7d,
           a.total_views - s.total_views as views_7d
    from accounts a
    left join lateral (
      select followers, total_views from account_snapshots
      where account_id = a.id and day <= (now() at time zone ${TIMEZONE})::date - 7
      order by day desc limit 1
    ) s on true
    where true
      ${profileId ? sql`and a.profile_id = ${profileId}` : sql``}
      ${accountId ? sql`and a.id = ${accountId}` : sql``}
    order by a.profile_id, a.platform, a.id`;
}

export async function listPosts(opts: {
  profileId?: number;
  accountId?: number;
  platform?: string;
  sort?: SortKey;
  limit?: number;
}): Promise<PostView[]> {
  const sql = db();
  const order = {
    recentes: sql`p.published_at desc`,
    views: sql`p.views desc nulls last`,
    semana: sql`views_7d desc nulls last, p.views desc nulls last`,
    curtidas: sql`p.likes desc nulls last`,
    comentarios: sql`p.comments desc nulls last`,
  }[opts.sort ?? "recentes"];

  return sql<PostView[]>`
    select p.id, a.platform, a.title as account_title, pr.id as profile_id, pr.name as profile_name,
           p.title, p.url, p.thumbnail, p.published_at, p.duration_seconds,
           p.views, p.likes, p.comments, p.shares,
           p.views - coalesce(
             s.views,
             case when p.published_at > now() - interval '7 days' then 0 end
           ) as views_7d
    from posts p
    join accounts a on a.id = p.account_id
    join profiles pr on pr.id = a.profile_id
    left join lateral (
      select views from post_snapshots
      where post_id = p.id and day <= (now() at time zone ${TIMEZONE})::date - 7
      order by day desc limit 1
    ) s on true
    where true
      ${opts.profileId ? sql`and a.profile_id = ${opts.profileId}` : sql``}
      ${opts.accountId ? sql`and a.id = ${opts.accountId}` : sql``}
      ${opts.platform ? sql`and a.platform = ${opts.platform}` : sql``}
    order by ${order}
    limit ${opts.limit ?? 100}`;
}

/** Ponto diário de uma série. `day` vem como "AAAA-MM-DD". */
export type SeriesPoint = { day: string; value: number | null };

export type AccountHistory = {
  followers: SeriesPoint[];
  /** Views totais da conta; se a plataforma não informa, soma das views dos posts coletados. */
  views: SeriesPoint[];
  viewsFromPosts: boolean;
};

export async function getAccount(id: number): Promise<AccountView | undefined> {
  const [row] = await listAccounts(undefined, id);
  return row;
}

export async function accountHistory(accountId: number, days = 90): Promise<AccountHistory> {
  const sql = db();
  const rows = await sql<{ day: string; followers: number | null; total_views: number | null; post_views: number | null }[]>`
    select s.day::text as day, s.followers, s.total_views,
           (select sum(ps.views) from post_snapshots ps
              join posts p on p.id = ps.post_id
             where p.account_id = s.account_id and ps.day = s.day)::bigint as post_views
    from account_snapshots s
    where s.account_id = ${accountId}
      and s.day > (now() at time zone ${TIMEZONE})::date - ${days}::int
    order by s.day`;
  const viewsFromPosts = rows.every((r) => r.total_views == null);
  return {
    followers: rows.map((r) => ({ day: r.day, value: r.followers })),
    views: rows.map((r) => ({ day: r.day, value: viewsFromPosts ? r.post_views : r.total_views })),
    viewsFromPosts,
  };
}

export async function getPost(id: number): Promise<PostView | undefined> {
  const sql = db();
  const [row] = await sql<PostView[]>`
    select p.id, a.platform, a.title as account_title, pr.id as profile_id, pr.name as profile_name,
           p.title, p.url, p.thumbnail, p.published_at, p.duration_seconds,
           p.views, p.likes, p.comments, p.shares,
           p.views - coalesce(
             s.views,
             case when p.published_at > now() - interval '7 days' then 0 end
           ) as views_7d
    from posts p
    join accounts a on a.id = p.account_id
    join profiles pr on pr.id = a.profile_id
    left join lateral (
      select views from post_snapshots
      where post_id = p.id and day <= (now() at time zone ${TIMEZONE})::date - 7
      order by day desc limit 1
    ) s on true
    where p.id = ${id}`;
  return row;
}

export async function postHistory(postId: number, days = 90): Promise<{ views: SeriesPoint[]; likes: SeriesPoint[] }> {
  const sql = db();
  const rows = await sql<{ day: string; views: number | null; likes: number | null }[]>`
    select day::text as day, views, likes from post_snapshots
    where post_id = ${postId}
      and day > (now() at time zone ${TIMEZONE})::date - ${days}::int
    order by day`;
  return {
    views: rows.map((r) => ({ day: r.day, value: r.views })),
    likes: rows.map((r) => ({ day: r.day, value: r.likes })),
  };
}
