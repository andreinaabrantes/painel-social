// Cria as tabelas no banco. Uso: npm run db:setup
import postgres from "postgres";
import { fileURLToPath } from "node:url";
import path from "node:path";

if (!process.env.DATABASE_URL) {
  console.error("Defina DATABASE_URL no .env.local antes de rodar.");
  process.exit(1);
}

const schema = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "db", "schema.sql");
const sql = postgres(process.env.DATABASE_URL, { prepare: false, onnotice: () => {} });

try {
  await sql.file(schema);
  console.log("Tabelas criadas/atualizadas.");
} finally {
  await sql.end();
}
