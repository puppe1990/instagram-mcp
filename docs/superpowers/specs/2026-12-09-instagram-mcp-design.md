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
| `ig_publish`      | POST `/api/v1/media/configure/`                         | yes      |
| `ig_profile_edit` | GET form + POST `/api/v1/web/accounts/edit/`            | yes      |

Out: comments, DMs, carousel, reel, convert_account, bump.

## Publish (Network Listener 2026-12-09, tab ig-purple-stock)

1. JPEG/PNG bytes → rupload with `x-entity-*` and
   `x-instagram-rupload-params` (`share_type: feed`, width/height).
2. Response `{ upload_id, status: "ok" }`.
3. Form `upload_id` + `caption` + `source_type=library` +
   `media_share_flow=creation_flow` → configure. `media.code` is the shortcode.

`upload_id` is unix ms. GraphQL Polaris after share is UI-only.

## Compact

- me: `username`, `fullName`, `biography`, `externalUrl`, `chainingEnabled`
- posts: `shortcode`, `mediaId`, `url`, `caption`, `takenAt`, `commentCount`,
  `likeCount`, `productType`
- media: + `image`, `title`
- upload: `uploadId`, `status`, `width`, `height`, `mime`
- published: `shortcode`, `mediaId`, `url`, `caption`, `productType`

No email, phone, cookie, claim.

## Stack

Node 22 ESM, `@modelcontextprotocol/sdk`, zod, `node --test` + faker.
`fetchImpl` injected. No Impit (ig-md fetch + Chrome UA is enough).
