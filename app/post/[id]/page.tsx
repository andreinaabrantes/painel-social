/* eslint-disable @next/next/no-img-element */
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Header } from "@/components/Header";
import { TrendChart } from "@/components/TrendChart";
import { engagement, fmt, fmtDate, fmtDelta, fmtDuration } from "@/lib/format";
import { platformLabel } from "@/lib/platforms";
import { getPost, postHistory } from "@/lib/queries";

type Props = { params: Promise<{ id: string }> };

export default function PostPage(props: Props) {
  return (
    <main className="mx-auto w-full max-w-3xl p-4 sm:p-6">
      <Suspense fallback={<p className="text-sm text-zinc-500">Carregando…</p>}>
        <PostContent {...props} />
      </Suspense>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs text-zinc-500">{label}</div>
      <div className="text-lg font-semibold">{value}</div>
    </div>
  );
}

async function PostContent({ params }: Props) {
  const id = Number((await params).id);
  const post = Number.isInteger(id) ? await getPost(id) : undefined;
  if (!post) notFound();
  const history = await postHistory(post.id, 90);

  return (
    <div className="flex flex-col gap-8">
      <Header title="Post" back={{ href: `/perfil/${post.profile_id}`, label: post.profile_name }} />

      <section className="flex flex-col gap-4 sm:flex-row">
        {post.thumbnail && (
          <img
            src={post.thumbnail}
            alt=""
            referrerPolicy="no-referrer"
            className="aspect-video w-full rounded-lg object-cover sm:w-64"
          />
        )}
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold">{post.title || "(sem título)"}</h2>
          <p className="mt-1 text-sm text-zinc-500">
            {platformLabel(post.platform)} · {post.account_title} · {fmtDate(post.published_at)}
            {post.duration_seconds != null && ` · ${fmtDuration(post.duration_seconds)}`}
          </p>
          <a href={post.url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm text-emerald-600 hover:underline">
            Abrir na plataforma ↗
          </a>
        </div>
      </section>

      <section className="grid grid-cols-3 gap-4 sm:grid-cols-6">
        <Stat label="Views" value={fmt(post.views)} />
        <Stat label="7 dias" value={fmtDelta(post.views_7d) ?? "—"} />
        <Stat label="Curtidas" value={fmt(post.likes)} />
        <Stat label="Comentários" value={fmt(post.comments)} />
        <Stat label="Compart." value={fmt(post.shares)} />
        <Stat label="Engaj." value={engagement(post.views, post.likes, post.comments)} />
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">Evolução nos últimos 90 dias</h2>
        <TrendChart title="Views por dia" unit="views" mode="diario" points={history.views} />
        <TrendChart title="Views acumuladas" unit="views" mode="total" points={history.views} />
      </section>
    </div>
  );
}
