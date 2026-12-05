import type { PlatformAdapter, PlatformId } from "./types";
import { instagram } from "./instagram";
import { youtube } from "./youtube";

/** Plataformas já implementadas. TikTok entra aqui depois. */
const adapters: Partial<Record<PlatformId, PlatformAdapter>> = { youtube, instagram };

export const PLATFORMS: { id: PlatformId; label: string }[] = [
  { id: "youtube", label: "YouTube" },
  { id: "instagram", label: "Instagram" },
  { id: "tiktok", label: "TikTok" },
];

export function getAdapter(id: string): PlatformAdapter | undefined {
  return adapters[id as PlatformId];
}

export function platformLabel(id: string): string {
  return PLATFORMS.find((p) => p.id === id)?.label ?? id;
}

export function redirectUri(platform: string): string {
  const base = (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
  return `${base}/api/auth/${platform}/callback`;
}
