import Link from "next/link";
import { Suspense } from "react";
import { createProfile } from "@/app/actions";
import { AccountCard } from "@/components/AccountCard";
import { Header } from "@/components/Header";
import { PostList } from "@/components/PostList";
import { SubmitButton } from "@/components/buttons";
import { listAccounts, listPosts, listProfiles } from "@/lib/queries";

export const maxDuration = 300; // o botão "Sincronizar agora" roda por esta rota

type Search = Promise<{ erro?: string }>;

export default function Home({ searchParams }: { searchParams: Search }) {
  return (
    <main className="mx-auto w-full max-w-3xl p-4 sm:p-6">
      <Header title="Painel social" />
      <Suspense fallback={<p className="text-sm text-zinc-500">Carregando…</p>}>
        <Overview searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Overview({ searchParams }: { searchParams: Search }) {
  const { erro } = await searchParams;
  const [profiles, accounts, topPosts] = await Promise.all([
    listProfiles(),
    listAccounts(),
    listPosts({ sort: "semana", limit: 10 }),
  ]);

  return (
    <div className="flex flex-col gap-8">
      {erro && (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{erro}</p>
      )}

      {profiles.length === 0 && (
        <p className="text-sm text-zinc-500">
          Comece criando um perfil para cada projeto. Depois conecte as contas dentro dele.
        </p>
      )}

      {profiles.map((profile) => {
        const own = accounts.filter((a) => a.profile_id === profile.id);
        return (
          <section key={profile.id}>
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="text-lg font-semibold">{profile.name}</h2>
              <Link href={`/perfil/${profile.id}`} className="text-sm text-emerald-600 hover:underline">
                Ver posts e contas →
              </Link>
            </div>
            {own.length === 0 ? (
              <p className="text-sm text-zinc-500">Nenhuma conta conectada.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {own.map((a) => (
                  <AccountCard key={a.id} account={a} />
                ))}
              </div>
            )}
          </section>
        );
      })}

      <form action={createProfile} className="flex gap-2">
        <input
          name="nome"
          required
          maxLength={80}
          placeholder="Nome do novo perfil"
          className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
        />
        <SubmitButton variant="ghost" pendingText="Criando…">
          Criar perfil
        </SubmitButton>
      </form>

      {topPosts.length > 0 && (
        <section>
          <h2 className="mb-1 text-lg font-semibold">Posts que mais cresceram em 7 dias</h2>
          <PostList posts={topPosts} showProfile />
        </section>
      )}
    </div>
  );
}
