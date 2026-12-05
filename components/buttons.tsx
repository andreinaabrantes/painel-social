"use client";

import { useFormStatus } from "react-dom";

const base =
  "rounded-lg px-3 py-2 text-sm font-medium transition disabled:opacity-60 disabled:cursor-wait";
const styles = {
  primary: `${base} bg-emerald-600 text-white hover:bg-emerald-500`,
  ghost: `${base} border border-zinc-300 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800`,
  danger: `${base} text-red-600 hover:bg-red-50 dark:hover:bg-red-950`,
};

/** Botão de formulário que mostra o estado de envio. */
export function SubmitButton({
  children,
  pendingText,
  variant = "primary",
  confirm,
}: {
  children: React.ReactNode;
  pendingText?: string;
  variant?: keyof typeof styles;
  /** Se definido, pede confirmação antes de enviar. */
  confirm?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={styles[variant]}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {pending ? (pendingText ?? "Aguarde…") : children}
    </button>
  );
}
