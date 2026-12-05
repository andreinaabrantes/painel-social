/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { disconnectAccount } from "@/app/actions";
import { fmt, fmtDateTime, fmtDelta } from "@/lib/format";
import { platformLabel } from "@/lib/platforms";
import type { AccountView } from "@/lib/queries";
import { SubmitButton } from "./buttons";

function Stat({ label, value, delta }: { label: string; value: string; delta?: string | null }) {
  return (
    <div>
      <div className="text-xs text-zinc-500">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{value}</div>
      <div className="text-xs tabular-nums text-zinc-500">{delta ? `${delta} em 7 dias` : " "}</div>
    </div>
  );
}

export function AccountCard({
  account,
  manage = false,
  link = true,
}: {
  account: AccountView;
  manage?: boolean;
  /** Título leva à página de gráficos da conta. */
  link?: boolean;
}) {
  return (
    <div className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
      <div className="flex items-center gap-3">
        {account.thumbnail && (
          <img src={account.thumbnail} alt="" className="size-10 rounded-full" referrerPolicy="no-referrer" />
        )}
        <div className="min-w-0 flex-1">
          <div className="text-xs font-medium uppercase tracking-wide text-emerald-600">
            {platformLabel(account.platform)}
          </div>
          {link ? (
            <Link href={`/conta/${account.id}`} className="block truncate font-medium hover:underline">
              {account.title} <span className="text-zinc-400">→</span>
            </Link>
          ) : (
            <div className="truncate font-medium">{account.title}</div>
          )}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        <Stat label="Seguidores" value={fmt(account.followers)} delta={fmtDelta(account.followers_7d)} />
        <Stat label="Views totais" value={fmt(account.total_views)} delta={fmtDelta(account.views_7d)} />
        <Stat label="Posts" value={fmt(account.post_count)} />
      </div>

      {account.status !== "ok" && (
        <p className="mt-3 rounded-lg bg-red-50 p-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {account.last_error ?? "Erro na última sincronização."}{" "}
          {account.status === "reconectar" && (
            <a className="underline" href={`/api/auth/${account.platform}/start?profile=${account.profile_id}`}>
              Reconectar
            </a>
          )}
        </p>
      )}

      <div className="mt-3 flex items-center justify-between text-xs text-zinc-500">
        <span>Atualizado: {fmtDateTime(account.last_synced_at)}</span>
        {manage && (
          <form action={disconnectAccount}>
            <input type="hidden" name="id" value={account.id} />
            <SubmitButton
              variant="danger"
              pendingText="Removendo…"
              confirm={`Desconectar ${account.title}? O histórico dessa conta será apagado.`}
            >
              Desconectar
            </SubmitButton>
          </form>
        )}
      </div>
    </div>
  );
}
