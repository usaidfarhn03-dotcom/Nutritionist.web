# Pür & Simple — Website Backend + Admin Portal

This gives your existing site a real backend so your client can update the
**menu (names, descriptions, prices, photos)**, **discount coupons**,
**homepage headline text**, and see **newsletter signups** and
**careers/franchise/gift-card leads** — all without touching code.

## What's inside

```
pur-and-simple/
└── backend/
    ├── server.js        Express API server
    ├── db.js / seed.js  tiny JSON-file database (no install/setup needed)
    ├── data/
    │   ├── db.json      your live data (menu, coupons, settings, leads…)
    │   └── uploads/     photos uploaded from the admin portal
    ├── public/
    │   └── index.html   your website (now pulls menu/content from the API)
    └── admin/
        ├── index.html   admin portal UI
        └── admin.js     admin portal logic
```

**One server does three jobs:** it serves your public website, the admin
portal, and the API that connects them — so there's only one thing to run
and one thing to deploy.

## Running it locally

Requires [Node.js](https://nodejs.org) 18 or newer.

```bash
cd backend
npm install       # installs dependencies
npm run seed      # creates data/db.json with your current menu + an admin login
npm start         # starts the server
```

Then open:
- **Website:** http://localhost:4000
- **Admin portal:** http://localhost:4000/admin

**Default admin login** (created by `npm run seed`):
- Username: `admin`
- Password: `changeme123`

⚠️ **Change this password immediately** — log in, go to *Account* in the
sidebar, and set a new one. You can also set your own username/password
before seeding by creating a `.env` file (copy `.env.example` to `.env`
first) with `SEED_ADMIN_USER` and `SEED_ADMIN_PASS`.

## What the client can do in the admin portal

| Section | What it does |
|---|---|
| **Menu** | Add/edit/delete dishes — name, description, price, category tag, a "Bestseller"-style badge, and a photo (upload a file or paste an image URL). Toggle items live/hidden without deleting them. |
| **Coupons** | Create discount codes (percent-off or dollar-off), set an expiration date and a usage limit, toggle active/inactive. Codes are checked live against a box on the site's menu section. |
| **Site Content** | Edit the homepage headline, subheading, hero photo, and the menu section's title/subtitle. |
| **Leads** | See everyone who clicked "Buy a Gift Card," "See Open Roles," or "Start the Conversation" on the site, with their contact info and message. Mark leads New/Contacted/Closed. |
| **Newsletter** | See everyone who signed up on the homepage newsletter form. |
| **Account** | Change the admin password. |

Everything the client edits appears on the live site immediately — no
redeploy needed, since the site loads menu/content from the API at page load.

## How it works (for whoever maintains this)

- **Database:** a single JSON file (`backend/data/db.json`) read/written by
  `db.js`. This keeps setup to zero (no database server to install) and is
  fine for a single-restaurant/small-chain site. If the client's needs grow
  (many admins, heavy concurrent writes, need for backups/replication),
  swap this for Postgres or MySQL — every route in `server.js` only calls
  the functions exported from `db.js`, so that file is the only thing
  you'd need to rewrite.
- **Auth:** `bcryptjs` hashes the admin password; `jsonwebtoken` issues a
  12-hour login token. Only one role exists (`admin`) — every admin route
  requires a valid token.
- **Image uploads:** handled by `multer`, saved to `backend/data/uploads/`,
  served at `/uploads/…`. 8MB limit, images only (jpg/png/webp/gif).
- **Public API** (no login required): `GET /api/menu`, `GET /api/settings`,
  `GET /api/coupons/validate/:code`, `POST /api/newsletter`, `POST /api/leads`.
- **Admin API** (requires `Authorization: Bearer <token>`): everything under
  `/api/admin/*`, plus `/api/auth/*`.

## Deploying it for real

This is a normal Node.js app, so it runs on any Node host: Render, Railway,
Fly.io, a DigitalOcean droplet, etc. Basic steps for most platforms:

1. Push this project to a Git repo (the `.gitignore` already excludes
   `node_modules`, `.env`, and your live `data/db.json` — you don't want
   your real menu/leads data sitting in git history).
2. On the host, set environment variables from `.env.example` — **especially
   `JWT_SECRET`**, which must be a long random string in production (the
   default is only for local testing).
3. Set the start command to `npm install && npm run seed && npm start`
   (the `seed` step is a no-op if `data/db.json` already exists, so it's
   safe to include every deploy — it just won't overwrite your data).
4. **Important:** `data/db.json` and `data/uploads/` need to live on
   **persistent storage** — most container platforms wipe the filesystem
   on redeploy. Render/Railway both support attaching a persistent disk;
   mount it at `backend/data`. Without this, uploaded photos and menu
   edits will disappear on the next deploy.
5. Point your domain at the deployed app. The public site and the admin
   portal (`/admin`) are both served from the same URL.

If you'd rather not manage a server yourself, any of Render, Railway, or
Fly.io have a free/cheap tier that works well for a site this size — happy
to walk through whichever one you pick.

## Security notes

- Change the default admin password before giving this to a client.
- Set a real `JWT_SECRET` before deploying (see step 2 above).
- This system has a single admin role with no signup page — the only way
  to create a login is by running `npm run seed` once, or by an existing
  admin sharing their credentials. There's no public registration, which
  is intentional.
