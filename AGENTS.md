# instagram-mcp — regras pra agentes

Stdio MCP de controle da conta logada no Instagram web (`www.instagram.com` GraphQL Polaris + REST `/api/v1`). Skill `/instagram`. Mesmo cookie do ig-md. Sem comentários (fica no ig-md). Sem postar no log.

## Comandos

```bash
npm ci
npm test            # node --test + @faker-js/faker
npm run lint
npm run format:check
npm run ci          # prettier + lint + test
npm start           # stdio MCP
```

Pre-commit: lint-staged + `npm test`. CI GitHub Actions = `npm run ci`.

## Code style

- Functions: 4–20 lines. Files: alvo 200–300, teto 500.
- One thing per function, one responsibility per module.
- Names greppable. Evite `data`, `handler`, `Manager`, `util`.
- JS sem TypeScript. JSDoc nos exports públicos: intent + um exemplo.
- Sem duplicação. Early returns. Max 2 níveis de indentação no fluxo.
- Erro inclui valor recebido e forma esperada.

## Comments

- WHY / proveniência. Não apague intent comments no refactor.
- Sem comentário que restabelece o óbvio.
- `doc_id` da grade em `src/constants.js` (Polaris 2026-12-08; eles rotacionam).
- Publish foto = REST rupload_igphoto + `/api/v1/media/configure/` (captura 2026-12-09).
- Foto de perfil = rupload_igphoto sem `share_type` + GraphQL `PolarisUserActionSetProfilePicMutation` `doc_id` 28293585443628449 (Brave hopper 2026-12-13).
- Publish reel = GET+POST rupload_igvideo + capa rupload_igphoto (mesmo upload_id, media_type 2) + poll `/api/v1/media/configure_to_clips/` (Polariz 2026-12-10). GraphQL só atualiza a UI.
- Switch = POST FXCAL `ig_sso_users` / `ig_sso_login` (Polariz hopper 2026-12-13). Persist Set-Cookie; env `IG_COOKIE` vence no load.
- Convert = POST `/api/v1/business/account/convert_account/` (Polariz 2026-12-13, `entry_point=ig_web_settings`). `to_account_type` 2=business 3=creator. Sem `update_business_info`.
- Insights = GraphQL `PolarisAccountInsights*` (Polariz hopper 2026-12-13, `/accounts/insights/?timeframe=`). `query_params.id` = `ds_user_id`. Janela `America/Los_Angeles` (`Timezone.PST8PDT`), do início do dia N dias atrás até 23:59:59 do dia PST corrente (captura NL 2026-12-14: o backend agrupa por dia UTC e descarta o dia do `currentPeriodEnd`; fechar em `startOfDay-1` ou em "agora" zerava o dia corrente). Sem Conversations/Content grid.
- `views_by_media_and_follow_types` vem com código numérico no `dimension_values[0]` (NL 2026-12-14: 16 reel, 9 carrossel, 2 post) e o tipo de follow em `[1]`. Código desconhecido cai em `other`.
- Mídia = REST `/api/v1/media/{pk}/info/` (captura NL 2026-12-14). `play_count`/`ig_play_count` = views do reel; carrossel traz `carousel_media_count`. Shortcode→pk em `shortcode.js`. Fallback: og HTML do post.

## Tests

- Um comando: `npm test`. TDD com faker. Sem www.instagram.com ao vivo.
- Factories em `test/factories.js` (`faker.seed(20261209)`).
- Espelho: `src/foo.js` ↔ `test/foo.test.js`.
- Cada função nova ganha teste. Bugfix ganha regressão.
- `fetchImpl` injetado. `writeIgConfig` grava tmp 0600.

## Dependencies

- `fetchImpl` injetado em client/me/posts/media/image/publish. Default: `fetch`.
- Cookie só em `src/config.js` (`loadIgConfig` / `requireIgAuth`). Arquivo `~/.config/instagram/config.json` (mesmo do ig-md).
- Não logar cookie, csrf, `fb_dtsg`, `lsd`, `sessionid`, `x-ig-www-claim`.
- `ig_image` / `ig_video` / `ig_publish` / `ig_profile_edit` / `ig_profile_pic` / `ig_switch` / `ig_convert` só com pedido explícito.
- Inbox/DM, carousel e dump de comentários ficam fora. Convert: POST Polariz `/api/v1/business/account/convert_account/` (`ig_web_settings`, `to_account_type` 2 business / 3 creator). Contato, WABA e Facebook Page ficam no hopper. Insights: GraphQL account overview da conta logada (Business/Creator).
- Switch: POST FXCAL `ig_sso_users` / `ig_sso_login`. Persist Set-Cookie em `config.json` 0600. Env `IG_COOKIE` vence no load (`envCookieWins`). Polariz hopper fica no Brave.
- Reel: poll `configure_to_clips` 24×7s até `media.code`. Pendente só com mensagem de transcode. `{status:ok}` sem code é erro. Timeout consulta o grid (mesma caption) ou devolve `{pending:true,uploadId}` — não republicar. Sem circuit breaker.

## Structure

```
src/config.js           IG_COOKIE / ~/.config/instagram/config.json
src/constants.js        app-id web, doc_ids da grade, UA
src/session.js          csrf/lsd/dtsg/jazoest/rollout + og
src/ig-http.js          timedFetch, igFetch, wrapNetwork, IgHttpError
src/client.js           GET HTML + GraphQL + REST v1
src/rupload.js          GET+POST i.instagram.com rupload (photo/video)
src/shortcode.js        URL /reel(s)|/p/|/tv/ e media_id
src/profile.js          @usuario / instagram.com/{usuario}
src/compact.js          me / accounts / post / media sem PII
src/dimensions.js       largura/altura jpeg e png
src/video-probe.js      ftyp + tkhd/mdhd do mp4
src/read-local-bytes.js arquivo local com erro contendo o path
src/me.js               GET /api/v1/accounts/edit/web_form_data/
src/accounts.js         POST /api/v1/web/fxcal/ig_sso_users/
src/switch.js           POST /api/v1/web/fxcal/ig_sso_login/ + persist cookie
src/convert.js          POST /api/v1/business/account/convert_account/ (business/creator)
src/insights.js         GraphQL PolarisAccountInsights* (dashboard profissional)
src/posts.js            PolarisProfilePostsQuery + connection
src/media.js            ficha do post (REST media info + fallback og)
src/image.js            POST i.instagram.com/rupload_igphoto
src/clips-cover.js      ffmpeg 1080×1920 yuvj420p
src/video.js            GET+POST rupload_igvideo + capa jpeg
src/configure-body.js   form configure/ + signed_body clips (SIGNATURE. literal)
src/publish-result.js   compact published / pending clips
src/publish.js          POST /api/v1/media/configure/ (foto)
src/publish-clips.js    poll configure_to_clips + pending/grid
src/profile-edit.js     POST /api/v1/web/accounts/edit/
src/profile-pic.js      rupload_igphoto (sem share_type) + PolarisUserActionSetProfilePicMutation
src/tools.js            ig_me, ig_accounts, ig_switch, ig_convert, ig_insights … ig_profile_pic
src/tool-defs.js        schemas MCP
src/index.js            stdio MCP name instagram
test/                   node:test; src/foo.js ↔ test/foo.test.js
```

## Formatting

- Prettier + ESLint. Não discuta estilo. `npm run format` / `npm run lint:fix`.

## Logging

- Stdio MCP: JSON nas tools. `console.error` só no boot. Sem cookie no log.

## Defensive

- Timeout 20s; 60s no rupload.
- 401/403/login → `sessão Instagram expirada — recarregue o cookie`.
- Outro HTTP → `HTTP {status} {path}` sem body.
- Sem retry genérico. Reel faz poll limitado em `configure_to_clips` (24×7s). Sem circuit breaker.
