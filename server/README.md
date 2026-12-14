# ASL Pad server

A small Cloudflare Worker that keeps the pad data of a pilot (logbook, calendar, alarms, home screen) in step
between devices. Sign-in is the pilot's Air Serbia Virtual account (VATSIM CID + PIN on the pilot dashboard): the pad sends its account
token, the worker asks the dashboard (`/api/me`) who it is and stores the data under that VATSIM CID. No passwords and no secrets in this repo or in the pad.

## Switching it on (once)

1. Free Cloudflare account → `npx wrangler login`
2. In this folder: `npx wrangler kv namespace create PAD` and put the printed id into `wrangler.toml`
3. `npx wrangler deploy` – it prints the address, e.g. `https://asl-pad.<name>.workers.dev`
4. Put that address into `va/server.json` (`"url"`) and commit. The pad syncs from then on for every pilot
   who is signed in with the account. Empty `url` = no server, everything stays on the device as before.

## Push notifications (3.0)

The same worker sends notifications to pads that are closed (`push.js`): slot changes from vIFF CDM, a reminder 30 minutes before
off-block and new notices of the airline. A cron trigger runs it every 2 minutes (`wrangler.toml`). To switch it on, after the steps above:

1. `node tools/vapid-keys.mjs` (from the repo root) – prints a public and a private key
2. In `server/`: `npx wrangler secret put VAPID_PUBLIC` and `npx wrangler secret put VAPID_PRIVATE` (paste the keys; the private key never goes into the repo)
3. `npx wrangler deploy` again

Pilots then switch it on in Settings → Notifications when closed (on the iPad: pad on the home screen, iPadOS 16.4 or newer).
The free Cloudflare plan is enough: the worker only writes to KV when something changes.

## Not yet

E-mail needs a mail service and comes later.
