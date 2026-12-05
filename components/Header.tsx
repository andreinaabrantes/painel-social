import Link from "next/link";
import { logout, syncNow } from "@/app/actions";
import { SubmitButton } from "./buttons";

export function Header({ title, back = false }: { title: string; back?: boolean }) {
  return (
    <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        {back && (
          <Link href="/" className="text-sm text-zinc-500 hover:underline">
            ← Todos os perfis
          </Link>
        )}
        <h1 className="truncate text-2xl font-semibold">{title}</h1>
      </div>
      <div className="flex gap-2">
        <form action={syncNow}>
          <SubmitButton pendingText="Sincronizando…">Sincronizar agora</SubmitButton>
        </form>
        <form action={logout}>
          <SubmitButton variant="ghost">Sair</SubmitButton>
        </form>
      </div>
    </header>
  );
}
