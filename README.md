# Fairway

A card-table game for learning six-card Golf: play against computer opponents, pass one device around
with friends, and ask an in-game caddie for help.

## Run it

    npm install
    npm run dev          # http://localhost:5173
    npx vitest run       # rules engine and AI tests
    npm run build

## What's inside

- `src/game` — pure rules engine, computer players (rookie / club / pro), move advice, tests
- `src/ui` — playing cards drawn in SVG, with a 3D flip
- `src/screens` — login, home, how to play, the table, caddie, scorecard
- `api/` — serverless functions (Vercel): accounts and the caddie
- `server/` — the same endpoints served by the Vite dev server

## Configuration

Copy `.env.example` to `.env.local`. Everything is optional for local development.

| Variable | What it does |
|---|---|
| `ANTHROPIC_API_KEY` | The caddie answers through Claude. Without it, answers come from a built-in rulebook. |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Database for accounts. Locally, a file in `.data/` is used when these are missing. |

## Accounts

Passwords are hashed with scrypt and a per-user random salt. Sessions are random tokens in an HttpOnly,
SameSite=Strict cookie; the database stores only a hash of the token. Login attempts and sign-ups are
rate limited. Guests can play without an account.

## Caddie safety

`/api/coach` only accepts same-origin JSON requests, is rate limited per IP, treats the question and
table state as untrusted data, and strips markup and links from replies.
