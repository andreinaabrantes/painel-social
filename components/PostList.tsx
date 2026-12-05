/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { engagement, fmt, fmtDate, fmtDelta, fmtDuration } from "@/lib/format";
import { platformLabel } from "@/lib/platforms";
import type { PostView } from "@/lib/queries";

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="text-right">
      <div className="text-[11px] text-zinc-500">{label}</div>
      <div className="text-sm font-medium tabular-nums">{value}</div>
    </div>
  );
}

export function PostList({ posts, showProfile = false }: { posts: PostView[]; showProfile?: boolean }) {
  if (posts.length === 0) {
    return <p className="py-6 text-sm text-zinc-500">Nenhum post coletado ainda.</p>;
  }
  return (
    <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
      {posts.map((p) => (
        <li key={p.id} className="py-3">
          <Link href={`/post/${p.id}`} className="flex gap-3">
            {p.thumbnail && (
              <img
                src={p.thumbnail}
                alt=""
                loading="lazy"
                referrerPolicy="no-referrer"
                className="h-14 w-24 shrink-0 rounded-md object-cover"
              />
            )}
            <div className="min-w-0">
              <div className="line-clamp-2 text-sm font-medium">{p.title || "(sem título)"}</div>
              <div className="mt-1 text-xs text-zinc-500">
                {platformLabel(p.platform)}
                {showProfile && ` · ${p.profile_name}`} · {fmtDate(p.published_at)}
                {p.duration_seconds != null && ` · ${fmtDuration(p.duration_seconds)}`}
              </div>
            </div>
          </Link>
          <div className="mt-2 grid grid-cols-5 gap-2">
            <Metric label="Views" value={fmt(p.views)} />
            <Metric label="7 dias" value={fmtDelta(p.views_7d) ?? "—"} />
            <Metric label="Curtidas" value={fmt(p.likes)} />
            <Metric label="Coment." value={fmt(p.comments)} />
            <Metric label="Engaj." value={engagement(p.views, p.likes, p.comments)} />
          </div>
        </li>
      ))}
    </ul>
  );
}
