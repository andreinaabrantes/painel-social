import postgres from "postgres";

type Sql = ReturnType<typeof postgres>;
const globalForDb = globalThis as unknown as { __sql?: Sql };

/** Conexão única por instância. Criada sob demanda para o build não exigir banco. */
export function db(): Sql {
  if (!globalForDb.__sql) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL não definida.");
    globalForDb.__sql = postgres(url, {
      max: Number(process.env.DATABASE_POOL_MAX) || 5,
      prepare: false, // compatível com poolers (Supabase/Neon)
      onnotice: () => {},
      types: {
        // bigint chega como número; os valores aqui cabem com folga em 2^53
        bigint: {
          to: 20,
          from: [20],
          serialize: (v: number) => String(v),
          parse: (v: string) => Number(v),
        },
      },
    });
  }
  return globalForDb.__sql;
}

/** Fuso usado para definir o "dia" de cada snapshot. */
export const TIMEZONE = process.env.APP_TIMEZONE || "America/Sao_Paulo";
