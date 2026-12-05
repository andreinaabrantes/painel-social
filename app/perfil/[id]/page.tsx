import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { deleteProfile } from "@/app/actions";
import { AccountCard } from "@/components/AccountCard";
import { Header } from "@/components/Header";
import { PostList } from "@/components/PostList";
import { SubmitButton } from "@/components/buttons";
import { PLATFORMS, getAdapter } from "@/lib/platforms";
import { SORTS, getProfile, listAccounts, listPosts, type SortKey } from "@/lib/queries";

export const maxDuration = 300;

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ordem?: string; plataforma?: string }>;
};

export default function ProfilePage(props: Props) {
  return (
    <main className="mx-auto w-full max-w-3xl p-4 sm:p-6">
      <Suspense fallback={<p className="text-sm text-zinc-500">Carregando…</p>}>
        <ProfileContent {...props} />
      </Suspense>
    </main>
  );
}

const chip = (active: boolean) =>
  `rounded-full px-3 py-1 text-sm whitespace-nowrap ${
    active
      ? "bg-emerald-600 text-white"
      : "border border-zinc-300 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
  }`;

async function ProfileContent({ params, searchParams }: Props) {
  const id = Number((await params).id);
  const profile = Number.isInteger(id) ? await getProfile(id) : undefined;
  if (!profile) notFound();

  const query = await searchParams;
  const sort: SortKey = query.ordem && query.ordem in SORTS ? (query.ordem as SortKey) : "recentes";
  const platform = PLATFORMS.some((p) => p.id === query.plataforma) ? query.plataforma : undefined;

  const [accounts, posts] = await Promise.all([
    listAccounts(profile.id),
    listPosts({ profileId: profile.id, platform, sort, limit: 200 }),
  ]);

  const href = (next: { ordem?: string; plataforma?: string }) => {
    const merged = { ordem: sort, plataforma: platform, ...next };
    const qs = new URLSearchParams();
    if (merged.ordem && merged.ordem !== "recentes") qs.set("ordem", merged.ordem);
    if (merged.plataforma) qs.set("plataforma", merged.plataforma);
    const s = qs.toString();
    return `/perfil/${profile.id}${s ? `?${s}` : ""}`;
  };

  return (
    <div className="flex flex-col gap-8">
      <Header title={profile.name} back />

      <section>
        <h2 className="mb-3 text-lg font-semibold">Contas</h2>
        {accounts.length > 0 && (
          <div className="mb-4 grid gap-3 sm:grid-cols-2">
            {accounts.map((a) => (
              <AccountCard key={a.id} account={a} manage />
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {PLATFORMS.map((p) =>
            getAdapter(p.id) ? (
              <a key={p.id} href={`/api/auth/${p.id}/start?profile=${profile.id}`} className={chip(false)}>
                + Conectar {p.label}
              </a>
            ) : (
              <span key={p.id} className={`${chip(false)} cursor-not-allowed opacity-50`}>
                {p.label} (em breve)
              </span>
            ),
          )}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Posts</h2>
        <div className="mb-2 flex gap-2 overflow-x-auto pb-1">
          {(Object.keys(SORTS) as SortKey[]).map((key) => (
            <Link key={key} href={href({ ordem: key })} className={chip(key === sort)}>
              {SORTS[key]}
            </Link>
          ))}
        </div>
        <div className="mb-2 flex gap-2 overflow-x-auto pb-1">
          <Link href={href({ plataforma: undefined })} className={chip(!platform)}>
            Todas
          </Link>
          {PLATFORMS.map((p) => (
            <Link key={p.id} href={href({ plataforma: p.id })} className={chip(platform === p.id)}>
              {p.label}
            </Link>
          ))}
        </div>
        <PostList posts={posts} />
      </section>

      <form action={deleteProfile} className="border-t border-zinc-200 pt-4 dark:border-zinc-800">
        <input type="hidden" name="id" value={profile.id} />
        <SubmitButton
          variant="danger"
          pendingText="Excluindo…"
          confirm={`Excluir o perfil "${profile.name}" com todas as contas e o histórico?`}
        >
          Excluir perfil
        </SubmitButton>
      </form>
    </div>
  );
}
