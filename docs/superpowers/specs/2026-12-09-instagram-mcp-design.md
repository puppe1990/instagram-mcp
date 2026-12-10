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
| `ig_posts`        | PolarisProfilePostsQuery + connection                   | no       |
| `ig_media`        | GET post HTML, og tags                                  | no       |
| `ig_image`        | POST `i.instagram.com/rupload_igphoto/fb_uploader_{id}` | yes      |
| `ig_video`        | GET+POST `rupload_igvideo` + cover `rupload_igphoto`    | yes      |
| `ig_publish`      | POST `configure/` (foto) or `configure_to_clips/`       | yes      |
| `ig_profile_edit` | GET form + POST `/api/v1/web/accounts/edit/`            | yes      |

Out: comments, DMs, carousel, convert_account, bump.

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

## Compact

- me: `username`, `fullName`, `biography`, `externalUrl`, `chainingEnabled`
- posts: `shortcode`, `mediaId`, `url`, `caption`, `takenAt`, `commentCount`,
  `likeCount`, `productType`
- media: + `image`, `title`
- upload: `uploadId`, `status`, `width`, `height`, `mime` (+ `durationMs` on reel)
- published: `shortcode`, `mediaId`, `url`, `caption`, `productType`

No email, phone, cookie, claim.

## Stack

Node 22 ESM, `@modelcontextprotocol/sdk`, zod, `node --test` + faker.
`fetchImpl` injected. No Impit (ig-md fetch + Chrome UA is enough).
