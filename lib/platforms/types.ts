export type PlatformId = "youtube" | "instagram" | "tiktok";

export type TokenSet = {
  accessToken: string;
  /** Nem toda resposta traz um novo refresh token; mantenha o antigo nesse caso. */
  refreshToken?: string;
  expiresAt?: Date;
};

export type AccountInfo = {
  externalId: string;
  title: string;
  handle: string | null;
  thumbnail: string | null;
  followers: number | null;
  totalViews: number | null;
  postCount: number | null;
};

export type PostInfo = {
  externalId: string;
  title: string;
  url: string;
  thumbnail: string | null;
  publishedAt: Date;
  durationSeconds: number | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
};

/** Erro que indica que o usuário precisa conectar a conta de novo. */
export class ReauthError extends Error {}

/**
 * Contrato de uma plataforma. Para adicionar Instagram ou TikTok,
 * implemente esta interface e registre em lib/platforms/index.ts.
 */
export interface PlatformAdapter {
  id: PlatformId;
  label: string;
  /**
   * Antecedência para renovar o token antes de expirar (padrão: 5 minutos).
   * Tokens longos, como os de 60 dias do Instagram, renovam bem antes do fim.
   */
  refreshBeforeMs?: number;
  /** true quando as variáveis de ambiente da plataforma estão preenchidas. */
  configured(): boolean;
  authUrl(state: string, redirectUri: string): string;
  exchangeCode(code: string, redirectUri: string): Promise<TokenSet>;
  refresh(refreshToken: string): Promise<TokenSet>;
  fetchAccount(accessToken: string): Promise<AccountInfo>;
  fetchPosts(accessToken: string, account: AccountInfo): Promise<PostInfo[]>;
}
