# Painel social

Painel próprio para acompanhar o desempenho de vários perfis (YouTube, Instagram e TikTok) por conta e por post, com histórico diário.

**Estado atual:** YouTube e Instagram funcionando, com gráficos de evolução por conta e por post. TikTok entra como novo adaptador em `lib/platforms/`.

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

### 3. Meta (Instagram)

Funciona com contas **profissionais** (Empresa ou Criador de conteúdo). Não precisa de página do Facebook.

1. Em https://developers.facebook.com crie um app do tipo **Empresa** e adicione o produto **Instagram** → **API com login do Instagram**.
2. Em "Configurar login comercial do Instagram", cadastre os URIs de redirecionamento:
   - `http://localhost:3000/api/auth/instagram/callback` (a Meta pode exigir HTTPS; nesse caso teste direto no domínio publicado)
   - `https://SEU-DOMINIO/api/auth/instagram/callback`
3. Copie o **ID do app do Instagram** e a **chave secreta do app do Instagram** (são diferentes dos do app do Facebook) para `INSTAGRAM_APP_ID` e `INSTAGRAM_APP_SECRET`.
4. Em "Funções do app", adicione suas contas do Instagram como **testadoras** e aceite o convite no Instagram (Configurações → Apps e sites). Em modo de desenvolvimento só essas contas conseguem conectar, o que basta para uso próprio.

O token do Instagram dura 60 dias e o painel o renova sozinho na sincronização diária. Se o cron ficar parado por mais de dois meses, a conta pede "Reconectar".

### 4. Variáveis de ambiente

```bash
cp .env.example .env.local   # e preencha
```

### 5. Rodar

```bash
npm install
npm run db:setup   # cria as tabelas
npm run dev
```

Abra http://localhost:3000, entre com a senha, crie um perfil e clique em **Conectar YouTube** ou **Conectar Instagram** dentro dele. Se a conta Google tiver mais de um canal, o Google pergunta qual usar.

Clique no nome de uma conta para ver os gráficos de seguidores e de views por dia (últimos 90 dias). Clique num post para ver a curva de views dele.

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
  conta/[id]/             gráficos de uma conta
  post/[id]/              gráficos de um post
components/TrendChart.tsx gráfico de linha/colunas em SVG, sem dependências
lib/platforms/            um adaptador por plataforma (youtube.ts é o modelo)
lib/sync.ts               renovação de token e gravação de snapshots
lib/queries.ts            consultas do painel
db/schema.sql             tabelas
proxy.ts                  exige login em tudo, menos /login e o cron
```

## Limites conhecidos

- Coleta os 500 vídeos mais recentes de cada canal e os 200 posts mais recentes de cada Instagram por sincronização.
- A Data API do YouTube não informa compartilhamentos; a coluna fica vazia.
- O Instagram não informa views totais da conta. No gráfico, "views por dia" usa a soma das views dos posts coletados; no cartão o total fica vazio.
- Posts do Instagram publicados antes de a conta virar profissional não têm views nem compartilhamentos.
- Se o cron falhar em algum dia, o gráfico de views por dia mostra a média diária do intervalo.
- As variações de 7 dias só aparecem depois de uma semana de coleta (posts novos mostram desde a publicação).

## Próximos passos

- TikTok (API oficial ou importação de CSV).
- Retenção e fontes de tráfego via YouTube Analytics API (o escopo já é pedido no login).
- Alcance e salvamentos do Instagram (o escopo de insights já é pedido no login).
