import { ReauthError, type AccountInfo, type PlatformAdapter, type PostInfo, type TokenSet } from "./types";

// API do Instagram com login do Instagram (contas profissionais: Business ou Creator).
// Não exige página do Facebook. Docs: developers.facebook.com/docs/instagram-platform
const AUTH_URL = "https://www.instagram.com/oauth/authorize";
const SHORT_TOKEN_URL = "https://api.instagram.com/oauth/access_token";
const GRAPH = "https://graph.instagram.com";

const SCOPES = ["instagram_business_basic", "instagram_business_manage_insights"];

/** Limite de posts por conta a cada sincronização (mais recentes primeiro). */
const MAX_POSTS = 200;

/** Posts cujas métricas são buscadas em paralelo quando é preciso pedir uma a uma. */
const CONCURRENCY = 5;

const MEDIA_FIELDS =
  "id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count";

function credentials() {
  const clientId = process.env.INSTAGRAM_APP_ID;
  const clientSecret = process.env.INSTAGRAM_APP_SECRET;
  if (!clientId || !clientSecret) throw new Error("INSTAGRAM_APP_ID/INSTAGRAM_APP_SECRET não definidos.");
  return { clientId, clientSecret };
}

type GraphError = { error?: { message?: string; code?: number; type?: string; error_subcode?: number } };

async function readJson<T>(res: Response, what: string): Promise<T> {
  const body = (await res.json().catch(() => ({}))) as T & GraphError & { error_message?: string };
  if (!res.ok || body.error) {
    const code = body.error?.code;
    // 190 = token inválido/expirado; 10 e 200 = permissão retirada
    if (code === 190 || ((code === 10 || code === 200) && res.status === 403)) {
      throw new ReauthError("O acesso ao Instagram expirou ou foi revogado. Conecte de novo.");
    }
    const msg = body.error?.message || body.error_message || String(res.status);
    throw new Error(`Instagram (${what}): ${msg}`);
  }
  return body;
}

async function graph<T>(accessToken: string, path: string, params: Record<string, string> = {}): Promise<T> {
  const url = path.startsWith("https://") ? new URL(path) : new URL(`${GRAPH}/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  if (!url.searchParams.has("access_token")) url.searchParams.set("access_token", accessToken);
  return readJson<T>(await fetch(url), path.startsWith("https://") ? new URL(path).pathname.replace(/^\//, "") : path);
}

type LongToken = { access_token: string; expires_in?: number };

function toTokenSet(t: LongToken): TokenSet {
  // O token de longa duração é renovado com ele mesmo, então serve de refresh token.
  return {
    accessToken: t.access_token,
    refreshToken: t.access_token,
    expiresAt: t.expires_in ? new Date(Date.now() + t.expires_in * 1000) : undefined,
  };
}

type Insight = { name: string; values?: { value: number }[]; total_value?: { value: number } };
type Media = {
  id: string;
  caption?: string;
  media_type?: string;
  media_product_type?: string;
  media_url?: string;
  thumbnail_url?: string;
  permalink: string;
  timestamp: string;
  like_count?: number;
  comments_count?: number;
  insights?: { data?: Insight[] };
};
type MediaPage = { data?: Media[]; paging?: { next?: string } };

const insightValue = (list: Insight[] | undefined, name: string): number | null => {
  const item = list?.find((i) => i.name === name);
  const v = item?.total_value?.value ?? item?.values?.[0]?.value;
  return typeof v === "number" ? v : null;
};

/** Primeira linha da legenda, curta o bastante para a lista. */
export function captionTitle(caption: string | undefined): string {
  const line = (caption ?? "").split("\n").find((l) => l.trim())?.trim() ?? "";
  return line.length > 150 ? `${line.slice(0, 147)}…` : line;
}

async function mediaInsights(accessToken: string, id: string): Promise<Insight[] | undefined> {
  try {
    const res = await graph<{ data?: Insight[] }>(accessToken, `${id}/insights`, { metric: "views,shares" });
    return res.data;
  } catch (err) {
    if (err instanceof ReauthError) throw err;
    // Posts antigos (de antes da conta virar profissional) e alguns formatos não têm métricas.
    return undefined;
  }
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

export const instagram: PlatformAdapter = {
  id: "instagram",
  label: "Instagram",

  // Renova o token de 60 dias quando faltar menos de 30 (a renovação exige token com mais de 24h).
  refreshBeforeMs: 30 * 24 * 60 * 60 * 1000,

  configured: () => !!process.env.INSTAGRAM_APP_ID && !!process.env.INSTAGRAM_APP_SECRET,

  authUrl(state, redirectUri) {
    const { clientId } = credentials();
    return `${AUTH_URL}?${new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: SCOPES.join(","),
      state,
    })}`;
  },

  async exchangeCode(code, redirectUri) {
    const { clientId, clientSecret } = credentials();
    const short = await readJson<{ access_token: string }>(
      await fetch(SHORT_TOKEN_URL, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          grant_type: "authorization_code",
          redirect_uri: redirectUri,
          code: code.replace(/#_$/, ""),
        }),
      }),
      "login",
    );
    // O token curto vale 1 hora; troca pelo de 60 dias.
    const long = await graph<LongToken>(short.access_token, "access_token", {
      grant_type: "ig_exchange_token",
      client_secret: clientSecret,
    });
    return toTokenSet(long);
  },

  async refresh(refreshToken) {
    const long = await graph<LongToken>(refreshToken, "refresh_access_token", { grant_type: "ig_refresh_token" });
    return toTokenSet(long);
  },

  async fetchAccount(accessToken): Promise<AccountInfo> {
    const me = await graph<{
      id: string;
      user_id?: string;
      username: string;
      name?: string;
      profile_picture_url?: string;
      followers_count?: number;
      media_count?: number;
    }>(accessToken, "me", {
      fields: "id,user_id,username,name,profile_picture_url,followers_count,media_count",
    });
    return {
      externalId: me.user_id ?? me.id,
      title: me.name || me.username,
      handle: `@${me.username}`,
      thumbnail: me.profile_picture_url ?? null,
      followers: me.followers_count ?? null,
      totalViews: null, // a API não dá um total de views da conta; o painel usa a soma dos posts
      postCount: me.media_count ?? null,
    };
  },

  async fetchPosts(accessToken): Promise<PostInfo[]> {
    const first = new URL(`${GRAPH}/me/media`);
    first.searchParams.set("fields", `${MEDIA_FIELDS},insights.metric(views,shares)`);
    first.searchParams.set("limit", "50");

    const media: Media[] = [];
    let next: string | undefined = first.toString();
    while (next && media.length < MAX_POSTS) {
      let page: MediaPage;
      try {
        // Tenta trazer as métricas junto com os posts (uma chamada por página).
        page = await graph<MediaPage>(accessToken, next);
      } catch (err) {
        if (err instanceof ReauthError) throw err;
        // Algum post da página não tem métricas: pede a página sem elas e completa uma a uma.
        const plain = new URL(next);
        plain.searchParams.set("fields", MEDIA_FIELDS);
        page = await graph<MediaPage>(accessToken, plain.toString());
        const items = page.data ?? [];
        const insights = await mapLimit(items, CONCURRENCY, (m) => mediaInsights(accessToken, m.id));
        items.forEach((m, i) => (m.insights = { data: insights[i] }));
        // A próxima página herdaria os campos sem métricas; volta a pedi-las.
        if (page.paging?.next) {
          const u = new URL(page.paging.next);
          u.searchParams.set("fields", `${MEDIA_FIELDS},insights.metric(views,shares)`);
          page.paging.next = u.toString();
        }
      }
      media.push(...(page.data ?? []));
      next = page.paging?.next;
    }

    return media.slice(0, MAX_POSTS).map((m) => ({
      externalId: m.id,
      title: captionTitle(m.caption),
      url: m.permalink,
      thumbnail: (m.media_type === "VIDEO" ? m.thumbnail_url : m.media_url) ?? m.thumbnail_url ?? null,
      publishedAt: new Date(m.timestamp),
      durationSeconds: null,
      views: insightValue(m.insights?.data, "views"),
      likes: m.like_count ?? null,
      comments: m.comments_count ?? null,
      shares: insightValue(m.insights?.data, "shares"),
    }));
  },
};
