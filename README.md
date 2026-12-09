# instagram-mcp

Stdio MCP that controls a logged-in Instagram web session: the account form,
a profile grid, one post ficha, photo upload, feed publish, and bio edit.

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

| Tool              | Auth | Notes                                                        |
| ----------------- | ---- | ------------------------------------------------------------ |
| `ig_me`           | yes  | signed-in account (no email/phone)                           |
| `ig_posts`        | yes  | grid; `url` optional (`@user` or profile URL; default: self) |
| `ig_media`        | yes  | one post ficha (`/p/` `/reel(s)/` `/tv/` or shortcode)       |
| `ig_image`        | yes  | rupload a local jpeg/png — explicit ask                      |
| `ig_publish`      | yes  | `uploadId` + caption — explicit ask                          |
| `ig_profile_edit` | yes  | biography / name / username / site — explicit ask            |

Publish: `ig_image` then `ig_publish` with the `uploadId`. Comments stay in
ig-md. Inbox, carousel, reel encode, and convert-to-business stay out.

## Test

```bash
npm ci
npm test
npm run ci
```

Tests inject `fetchImpl` and never hit live Instagram.
