# instagram-mcp

Stdio MCP that controls a logged-in Instagram web session: the account form,
linked handles, account switch, professional convert, professional insights, a
profile grid, one post ficha, photo upload, reel upload, feed/reel publish,
bio edit, and profile photo.

[![CI](https://github.com/puppe1990/instagram-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/puppe1990/instagram-mcp/actions/workflows/ci.yml)

It talks to logged-in `www.instagram.com` (Polaris GraphQL for the grid,
REST `/api/v1` for account and publish). Node 22+. Sibling of
[ig-md](https://github.com/puppe1990/ig-md) (comments dump). Same cookie file.

## Install

```bash
git clone https://github.com/puppe1990/instagram-mcp.git
cd instagram-mcp
npm ci
npm start
```

## Auth

Cookie of a logged-in `www.instagram.com` session:

- env `IG_COOKIE` (optional `IG_CSRF`), or
- `~/.config/instagram/config.json` (`cookie`, optional `csrf`, mode `0600`)

Env wins per field when it is non-empty. `csrftoken` is read from the cookie
when `csrf` is omitted. Do not commit the file. Do not put the cookie in
`config.toml` / `mcp.json`. Recapture: cookie-recapture `--profile ig-md`
or `--profile instagram`.

## Tools

| Tool              | Auth | Notes                                                          |
| ----------------- | ---- | -------------------------------------------------------------- |
| `ig_me`           | yes  | signed-in account (no email/phone)                             |
| `ig_accounts`     | yes  | linked handles (Switch accounts); no pics                      |
| `ig_switch`       | yes  | FXCAL SSO login + persist Set-Cookie — explicit ask            |
| `ig_convert`      | yes  | personal → Business/Creator — explicit ask                     |
| `ig_insights`     | yes  | professional dashboard (views, visits, top content)            |
| `ig_posts`        | yes  | grid; `url` optional (`@user` or profile URL; default: self)   |
| `ig_media`        | yes  | one post ficha + stats (`/p/` `/reel(s)/` `/tv/` or shortcode) |
| `ig_image`        | yes  | rupload a local jpeg/png — explicit ask                        |
| `ig_video`        | yes  | rupload a local mp4 + jpeg cover — explicit ask                |
| `ig_publish`      | yes  | `uploadId` + caption; `productType` `clips` for reel           |
| `ig_profile_edit` | yes  | biography / name / username / site — explicit ask              |
| `ig_profile_pic`  | yes  | set profile photo from a local jpeg/png — explicit ask         |

Publish a photo: `ig_image` then `ig_publish` with the `uploadId`. Publish a
reel: `ig_video` then `ig_publish` with `productType: "clips"`. Cover jpeg is
optional (`cover`); without it ffmpeg extracts the first frame as 1080×1920
`yuvj420p`. Profile photo: `ig_profile_pic` with a local jpeg/png (rupload
without `share_type`, then GraphQL `PolarisUserActionSetProfilePicMutation`).
Clips poll `configure_to_clips` up to 24×7s. If the tool returns
`pending: true`, do not republish the same `uploadId` — check `ig_posts`.
`ig_switch` writes `sessionid` from Set-Cookie into
`~/.config/instagram/config.json` (0600). If `IG_COOKIE` is set, load still
uses the env (`envCookieWins: true`). `ig_convert` POSTs Polariz
`/api/v1/business/account/convert_account/` (`accountType` business|creator,
required `categoryId`, `showCategory`). It makes the profile public and skips
contact, WhatsApp and Facebook Page (those stay in the Brave hopper).
`ig_insights` reads Polariz GraphQL `PolarisAccountInsights*` for the signed-in
Business/Creator account (`timeframe` 7|14|30|90, default 30). The window runs
from the start of the day (America/Los_Angeles) N days ago through 23:59:59 of
the current PST day, so posts published today already count — the backend
buckets by day and drops the day of `currentPeriodEnd` (Network Listener
capture 2026-12-14: end "now" returned 0 views, end of the PST day returned 4). Compact
keeps views, viewers, reach, interactions, accounts engaged, profile visits,
followers, `viewsByType` (`clips` / `feed` / `carousel` / `stories` / `other`,
decoded from the numeric media-type dimension: 16 = reel, 9 = carousel,
2 = post) and top content (no CDN thumbs). Personal accounts fail with a
professional-only message. `ig_media` reads REST `/api/v1/media/{id}/info/`
(shortcode → pk, then the item) and returns likes, comments, reel views
(`play_count`), carousel slide count, media type and owner; when that call
fails it falls back to the og HTML of the post. Polariz carousel hopper stays
in Brave. Comments stay in ig-md. Inbox and carousel stay out.

## Test

```bash
npm ci
npm test
npm run ci
```

Tests inject `fetchImpl` and never hit live Instagram.
