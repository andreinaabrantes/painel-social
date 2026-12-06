import { ReauthError, type AccountInfo, type PlatformAdapter, type PostInfo, type TokenSet } from "./types";

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const API = "https://www.googleapis.com/youtube/v3";

// O escopo de Analytics já é pedido para a etapa de retenção não exigir novo login.
const SCOPES = [
  "https://www.googleapis.com/auth/youtube.readonly",
  "https://www.googleapis.com/auth/yt-analytics.readonly",
];

/** Limite de vídeos por canal a cada sincronização (mais recentes primeiro). */
const MAX_POSTS = 500;

function credentials() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET não definidos.");
  return { clientId, clientSecret };
}

async function tokenRequest(params: Record<string, string>): Promise<TokenSet> {
  const { clientId, clientSecret } = credentials();
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, ...params }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (body.error === "invalid_grant") {
      throw new ReauthError("O acesso ao canal expirou ou foi revogado. Conecte de novo.");
    }
    throw new Error(`Google OAuth: ${body.error_description || body.error || res.status}`);
  }
  return {
    accessToken: body.access_token,
    refreshToken: body.refresh_token,
    expiresAt: body.expires_in ? new Date(Date.now() + body.expires_in * 1000) : undefined,
  };
}

async function api<T>(accessToken: string, path: string, params: Record<string, string>): Promise<T> {
  const res = await fetch(`${API}/${path}?${new URLSearchParams(params)}`, {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 401) throw new ReauthError("Token do YouTube recusado. Conecte de novo.");
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(`YouTube API (${path}): ${body.error?.message || res.status}`);
  }
  return res.json() as Promise<T>;
}

const num = (v: string | undefined): number | null => (v === undefined ? null : Number(v));

/** "PT1H2M3S" -> segundos */
export function parseDuration(iso: string | undefined): number | null {
  const m = iso?.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (!m) return null;
  const [, d, h, min, s] = m;
  return Number(d || 0) * 86400 + Number(h || 0) * 3600 + Number(min || 0) * 60 + Number(s || 0);
}

type Thumbs = Record<string, { url: string } | undefined> | undefined;
const thumb = (t: Thumbs) => t?.medium?.url || t?.high?.url || t?.default?.url || null;

type ChannelsResponse = {
  items?: {
    id: string;
    snippet: { title: string; customUrl?: string; thumbnails?: Thumbs };
    statistics: { subscriberCount?: string; viewCount?: string; videoCount?: string; hiddenSubscriberCount?: boolean };
  }[];
};
type PlaylistItemsResponse = {
  nextPageToken?: string;
  items?: { contentDetails: { videoId: string } }[];
};
type VideosResponse = {
  items?: {
    id: string;
    snippet: { title: string; publishedAt: string; thumbnails?: Thumbs };
    statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
    contentDetails?: { duration?: string };
  }[];
};

export const youtube: PlatformAdapter = {
  id: "youtube",
  label: "YouTube",

  configured: () => !!process.env.GOOGLE_CLIENT_ID && !!process.env.GOOGLE_CLIENT_SECRET,

  authUrl(state, redirectUri) {
    const { clientId } = credentials();
    return `${AUTH_URL}?${new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: SCOPES.join(" "),
      access_type: "offline", // devolve refresh token
      prompt: "consent select_account", // garante refresh token e deixa escolher o canal
      include_granted_scopes: "true",
      state,
    })}`;
  },

  exchangeCode: (code, redirectUri) =>
    tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri }),

  refresh: (refreshToken) => tokenRequest({ grant_type: "refresh_token", refresh_token: refreshToken }),

  async fetchAccount(accessToken): Promise<AccountInfo> {
    const data = await api<ChannelsResponse>(accessToken, "channels", {
      part: "snippet,statistics",
      mine: "true",
    });
    const ch = data.items?.[0];
    if (!ch) throw new Error("Essa conta Google não tem um canal do YouTube.");
    return {
      externalId: ch.id,
      title: ch.snippet.title,
      handle: ch.snippet.customUrl ?? null,
      thumbnail: thumb(ch.snippet.thumbnails),
      followers: ch.statistics.hiddenSubscriberCount ? null : num(ch.statistics.subscriberCount),
      totalViews: num(ch.statistics.viewCount),
      postCount: num(ch.statistics.videoCount),
    };
  },

  async fetchPosts(accessToken, account): Promise<PostInfo[]> {
    // A playlist de envios de um canal "UC..." é sempre "UU...".
    const uploads = `UU${account.externalId.slice(2)}`;

    const ids: string[] = [];
    let pageToken: string | undefined;
    do {
      const page = await api<PlaylistItemsResponse>(accessToken, "playlistItems", {
        part: "contentDetails",
        playlistId: uploads,
        maxResults: "50",
        ...(pageToken ? { pageToken } : {}),
      }).catch((err) => {
        // Canal sem nenhum vídeo: a playlist de envios não existe.
        if (ids.length === 0 && /not ?found/i.test(String(err.message))) return {} as PlaylistItemsResponse;
        throw err;
      });
      // A playlist de envios às vezes repete um vídeo entre páginas.
      for (const item of page.items ?? []) {
        if (!ids.includes(item.contentDetails.videoId)) ids.push(item.contentDetails.videoId);
      }
      pageToken = page.nextPageToken;
    } while (pageToken && ids.length < MAX_POSTS);

    const posts: PostInfo[] = [];
    for (let i = 0; i < ids.length; i += 50) {
      const data = await api<VideosResponse>(accessToken, "videos", {
        part: "snippet,statistics,contentDetails",
        id: ids.slice(i, i + 50).join(","),
        maxResults: "50",
      });
      for (const v of data.items ?? []) {
        posts.push({
          externalId: v.id,
          title: v.snippet.title,
          url: `https://www.youtube.com/watch?v=${v.id}`,
          thumbnail: thumb(v.snippet.thumbnails),
          publishedAt: new Date(v.snippet.publishedAt),
          durationSeconds: parseDuration(v.contentDetails?.duration),
          views: num(v.statistics?.viewCount),
          likes: num(v.statistics?.likeCount),
          comments: num(v.statistics?.commentCount),
          shares: null, // a Data API não informa compartilhamentos
        });
      }
    }
    return posts;
  },
};
