# Instagram MCP (control)

Date: 2026-12-09

## Goal

Stdio MCP that controls a logged-in Instagram **web** session. Inspired by
ig-md (cookie, client, Polaris grid) and facebook-marketplace (explicit
upload then publish). Comments stay in ig-md.

## Auth

Same file as ig-md: `IG_COOKIE` / `IG_CSRF` or
`~/.config/instagram/config.json` (`cookie`, optional `csrf`, 0600). Recapture
`--profile ig-md` or `--profile instagram`. Never echo cookie, csrf,
`sessionid`, `fb_dtsg`, `lsd`, `x-ig-www-claim`.

Web app-id `936619743392459`. Do not mix Android app-id / UA with the web
cookie.

## Tools (v1)

| Tool              | Hop                                                     | Explicit |
| ----------------- | ------------------------------------------------------- | -------- |
| `ig_me`           | GET `/api/v1/accounts/edit/web_form_data/`              | no       |
| `ig_accounts`     | POST `/api/v1/web/fxcal/ig_sso_users/`                  | no       |
| `ig_switch`       | POST `/api/v1/web/fxcal/ig_sso_login/` + persist cookie | yes      |
| `ig_convert`      | POST `/api/v1/business/account/convert_account/`        | yes      |
| `ig_insights`     | GraphQL `PolarisAccountInsights*` `/accounts/insights/` | no       |
| `ig_posts`        | PolarisProfilePostsQuery + connection                   | no       |
| `ig_media`        | GET post HTML, og tags                                  | no       |
| `ig_image`        | POST `i.instagram.com/rupload_igphoto/fb_uploader_{id}` | yes      |
| `ig_video`        | GET+POST `rupload_igvideo` + cover `rupload_igphoto`    | yes      |
| `ig_publish`      | POST `configure/` (foto) or `configure_to_clips/`       | yes      |
| `ig_profile_edit` | GET form + POST `/api/v1/web/accounts/edit/`            | yes      |
| `ig_profile_pic`  | rupload_igphoto (no `share_type`) + GraphQL set pic     | yes      |

Out: comments, DMs, carousel, bump, contact/WABA/Facebook Page on convert,
Conversations/Content-grid Insights.
Polariz hopper (`configure_sidecar`) stays in Brave. MCP switch writes
`~/.config/instagram/config.json`; it does not change Brave cookies.

## Publish (Network Listener 2026-12-09, tab ig-purple-stock)

1. JPEG/PNG bytes → rupload with `x-entity-*` and
   `x-instagram-rupload-params` (`share_type: feed`, width/height).
2. Response `{ upload_id, status: "ok" }`.
3. Form `upload_id` + `caption` + `source_type=library` +
   `media_share_flow=creation_flow` → configure. `media.code` is the shortcode.

`upload_id` is unix ms. GraphQL Polaris after share is UI-only.

## Reel (Network Listener 2026-12-10, tab ig-hora-solar)

1. GET `i.instagram.com/rupload_igvideo/fb_uploader_{id}` → `{ dc, offset: 0 }`.
2. POST same path, raw mp4, `x-instagram-rupload-params` with
   `is_clips_video: "1"`, `media_type: 2`, duration/width/height.
3. POST cover jpeg to `rupload_igphoto/fb_uploader_{same id}` (`media_type: 2`).
4. POST form `www.instagram.com/api/v1/media/configure_to_clips/` until
   `media.code` (transcode poll, default 24×7s). Pending only when the body
   says transcode/not finished. `{status:"ok"}` without `media.code` is an
   error. On timeout, look up the signed-in grid for the same caption; if
   still missing, return `{pending:true,uploadId}` and do not republish.
   `signed_body=SIGNATURE.{json}` is a literal prefix, not HMAC.
   `productType` on `ig_publish` is `clips`. Cover extract is jpeg 1080×1920
   `yuvj420p`.

## Switch (Network Listener 2026-12-13, Polariz hopper Settings)

FXCAL SSO, not Accounts Center GraphQL / convert_account.

1. POST `www.instagram.com/api/v1/web/fxcal/ig_sso_users/` form
   `fb_dtsg` + `jazoest` → `{ igAccounts: [{ userId, username, … }], status }`.
   Compact drops pics, Facebook, 2fa. SSO often omits the signed-in handle;
   prepend `session.channel` with `current: true`.
2. POST `/api/v1/web/fxcal/ig_sso_login/` form `igUsername` + `waterfall_id`
   (UUID) + `jazoest` + `fb_dtsg` → `{ authenticated, failure_message, status }`.
   Persist `Set-Cookie` (`sessionid`, `ds_user_id`, `csrftoken`) into the
   config file at 0600. `sessionid` must appear on a Set-Cookie line (old
   sessionid in the merged Cookie is not enough). Env `IG_COOKIE` still wins
   on load; then return `envCookieWins: true`.

## Convert (Polariz web 2026-12-13, `/accounts/convert_to_professional_account/`)

Web hop is REST, not GraphQL. `PolarisInstapi.apiPost` to
`/api/v1/business/account/convert_account/`. `encodeInterestAccountType`:
personal `1`, business `2`, creator (`media_creator`) `3`. Entry point
`ig_web_settings`. Body:

- `category_id`
- `to_account_type` (`2` business / `3` creator)
- `should_show_category` `1`/`0`
- `set_public` true
- `should_bypass_contact_check` true (contact stays hopper)
- `create_business_id` false (skip Facebook Page)
- `entry_point=ig_web_settings`

Contact is a later POST `/api/v1/accounts/update_business_info/` — out of
this tool. Compact:
`{ username, accountType, categoryId, showCategory, converted }` (no
email/phone). Example category Software `2211`. Conversion makes the
account public.

## Insights (Polariz hopper 2026-12-13, `/accounts/insights/?timeframe=30`)

Account overview GraphQL on `www.instagram.com/api/graphql`, cookie session,
empty `access_token`. `query_params.id` is `ds_user_id` (IG pk, not the
Facebook `user.id` `17841…`). Polariz `DateTime.now(Timezone.PST8PDT)`:
account metrics use start-of-day windows; top content uses a rolling
`now - N days`. `timeframe` 7|14|30|90 (default 30). Compact:
`{ username, timeframe, views, viewers, reach, interactions,
accountsEngaged, profileVisits, bioLinkClicks, followers, viewsByType,
topContent }` (no CDN thumbs). Personal accounts have no
`business_manager` — error `insights só na conta profissional`. Content
grid `/accounts/insights/content/` and Conversations stay hopper.

doc_ids (13/12/2026): Views `30199798146294065`, Interactions
`29472679752386265`, Profile `28984645091217413`, Followers
`26423774523944994`, ViewsByContent `29309017955434696`, TopViews
`29799683436381654`, TopInteractions `29741011412197136`.

## Profile photo (Brave hopper 2026-12-13, tab ig-selo-certo-pic)

1. JPEG/PNG bytes → rupload `i.instagram.com/rupload_igphoto/fb_uploader_{id}`
   with `media_type: 1`, width/height, `provenance_metadata` origin EXTERNAL.
   **No** `share_type: feed` (that is feed publish).
2. Response `{ upload_id, status: "ok" }`.
3. POST `www.instagram.com/api/graphql` Relay
   `PolarisUserActionSetProfilePicMutation` (`doc_id` `28293585443628449`)
   with `variables: { "upload_id": "<id>" }`. Compact:
   `{ username, uploadId, status, width, height, mime }` (no CDN URL).

## Compact

- me: `username`, `fullName`, `biography`, `externalUrl`, `chainingEnabled`
- accounts: `current`, `accounts: [{ username, userId, current }]`
- switch: `username`, `switched`, optional `envCookieWins`
- convert: `username`, `accountType`, `categoryId`, `showCategory`, `converted`
- insights: `username`, `timeframe`, `views`, `viewers`, `reach`,
  `interactions`, `accountsEngaged`, `profileVisits`, `bioLinkClicks`,
  `followers`, `viewsByType`, `topContent[{ mediaId, productType, views,
accountsEngaged, takenAt }]`
- posts: `shortcode`, `mediaId`, `url`, `caption`, `takenAt`, `commentCount`,
  `likeCount`, `productType`
- media: + `image`, `title`
- upload: `uploadId`, `status`, `width`, `height`, `mime` (+ `durationMs` on reel)
- profile pic: `username`, `uploadId`, `status`, `width`, `height`, `mime`
- published: `shortcode`, `mediaId`, `url`, `caption`, `productType`

No email, phone, cookie, claim, pics.

## Stack

Node 22 ESM, `@modelcontextprotocol/sdk`, zod, `node --test` + faker.
`fetchImpl` injected. No Impit (ig-md fetch + Chrome UA is enough).
