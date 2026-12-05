import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AccountCard } from "@/components/AccountCard";
import { Header } from "@/components/Header";
import { PostList } from "@/components/PostList";
import { TrendChart } from "@/components/TrendChart";
import { platformLabel } from "@/lib/platforms";
import { accountHistory, getAccount, getProfile, listPosts } from "@/lib/queries";

export const maxDuration = 300;

type Props = { params: Promise<{ id: string }> };

export default function AccountPage(props: Props) {
  return (
    <main className="mx-auto w-full max-w-3xl p-4 sm:p-6">
      <Suspense fallback={<p className="text-sm text-zinc-500">Carregando…</p>}>
        <AccountContent {...props} />
      </Suspense>
    </main>
  );
}

async function AccountContent({ params }: Props) {
  const id = Number((await params).id);
  const account = Number.isInteger(id) ? await getAccount(id) : undefined;
  if (!account) notFound();

  const [profile, history, posts] = await Promise.all([
    getProfile(account.profile_id),
    accountHistory(account.id, 90),
    listPosts({ accountId: account.id, sort: "semana", limit: 20 }),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <Header
        title={`${account.title} · ${platformLabel(account.platform)}`}
        back={{ href: `/perfil/${account.profile_id}`, label: profile?.name ?? "Perfil" }}
      />

      <AccountCard account={account} link={false} />

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">Evolução nos últimos 90 dias</h2>
        <TrendChart title="Seguidores" unit="seguidores" mode="total" points={history.followers} />
        <TrendChart
          title="Views por dia"
          unit="views"
          mode="diario"
          points={history.views}
          note={
            history.viewsFromPosts
              ? "A plataforma não informa o total da conta; soma das views dos posts coletados."
              : "Ganho diário nas views totais da conta."
          }
        />
      </section>

      <section>
        <h2 className="mb-1 text-lg font-semibold">Posts que mais cresceram em 7 dias</h2>
        <PostList posts={posts} />
      </section>
    </div>
  );
}
