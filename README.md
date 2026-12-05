# Painel social

Painel próprio para acompanhar o desempenho de vários perfis (YouTube, Instagram e TikTok) por conta e por post, com histórico diário.

**Estado atual:** YouTube funcionando. Instagram e TikTok entram como novos adaptadores em `lib/platforms/`.

## Como funciona

- **Perfil** = um projeto seu. Cada perfil agrupa uma conta de cada plataforma.
- Você conecta cada conta por OAuth. Os tokens ficam cifrados no banco (AES-256-GCM).
- Um cron diário (`/api/cron/sync`, 6h de Brasília) grava os números de cada conta e de cada post. É esse histórico que gera as colunas "em 7 dias".
- O painel tem uma senha única (`DASHBOARD_PASSWORD`).

## Configuração

### 1. Banco

Crie um Postgres (Supabase ou Neon têm plano grátis) e copie a URL de conexão.

### 2. Google Cloud (YouTube)

1. Crie um projeto em https://console.cloud.google.com.
2. Ative **YouTube Data API v3** e **YouTube Analytics API**.
3. Configure a tela de consentimento OAuth (tipo Externo) e adicione seus e-mails como usuários de teste.
4. Crie um **ID do cliente OAuth** do tipo "Aplicativo da Web" com estes URIs de redirecionamento:
   - `http://localhost:3000/api/auth/youtube/callback`
   - `https://SEU-DOMINIO/api/auth/youtube/callback`

> Com o app em modo "Teste", o Google expira o refresh token em 7 dias e a conta passa a pedir "Reconectar". Para uso contínuo, publique o app ("Em produção"). Não precisa de verificação para uso próprio; aparece só um aviso de app não verificado no login.

### 3. Variáveis de ambiente

```bash
cp .env.example .env.local   # e preencha
```

### 4. Rodar

```bash
npm install
npm run db:setup   # cria as tabelas
npm run dev
```

Abra http://localhost:3000, entre com a senha, crie um perfil e clique em **Conectar YouTube** dentro dele. Se a conta Google tiver mais de um canal, o Google pergunta qual usar.

## Deploy na Vercel

1. Suba o repositório e importe o projeto na Vercel.
2. Cadastre as variáveis do `.env.example`, com `APP_URL` igual ao domínio final.
3. O `vercel.json` já agenda o cron diário. A Vercel envia o `CRON_SECRET` automaticamente.
4. Rode `npm run db:setup` uma vez apontando para o banco de produção.

## Instalar no celular

O painel é um app instalável (PWA). Com ele publicado, abra o endereço no celular:

- **iPhone (Safari):** Compartilhar → Adicionar à Tela de Início.
- **Android (Chrome):** menu ⋮ → Adicionar à tela inicial / Instalar app.

## Estrutura

```
app/                      páginas, server actions e rotas de API
  api/auth/[platform]/    início e retorno do OAuth
  api/cron/sync/          sincronização diária
lib/platforms/            um adaptador por plataforma (youtube.ts é o modelo)
lib/sync.ts               renovação de token e gravação de snapshots
lib/queries.ts            consultas do painel
db/schema.sql             tabelas
proxy.ts                  exige login em tudo, menos /login e o cron
```

## Limites conhecidos

- Coleta os 500 vídeos mais recentes de cada canal por sincronização.
- A Data API do YouTube não informa compartilhamentos; a coluna fica vazia.
- As variações de 7 dias só aparecem depois de uma semana de coleta (posts novos mostram desde a publicação).

## Próximos passos

- Instagram (Graph API) e TikTok (API oficial ou importação de CSV).
- Retenção e fontes de tráfego via YouTube Analytics API (o escopo já é pedido no login).
- Gráficos de evolução por conta e por post.
