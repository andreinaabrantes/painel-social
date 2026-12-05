import Link from "next/link";
import { logout, syncNow } from "@/app/actions";
import { SubmitButton } from "./buttons";

/** `back`: true volta para a lista de perfis; ou passe { href, label } para outro destino. */
export function Header({
  title,
  back = false,
}: {
  title: string;
  back?: boolean | { href: string; label: string };
}) {
  const link = back === true ? { href: "/", label: "Todos os perfis" } : back || null;
  return (
    <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        {link && (
          <Link href={link.href} className="text-sm text-zinc-500 hover:underline">
            ← {link.label}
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
