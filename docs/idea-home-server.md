# Idea: an optional home server (sync, voice notes, smart home)

**Status: sync built** (branch `feat/sync`), with CouchDB instead of the SQLite service sketched below: see `docs/sync.md` (how it works), `src/sync/`,
`server/couchdb/` and the docs page `site/src/content/docs/sync.md`. Voice notes and Home Assistant are still ideas.

## The idea

A small server at home (used mini PC, e.g. ThinkCentre M720q / OptiPlex Micro / N100 box, 16 GB RAM) runs
Home Assistant and, next to it, an **optional** Lodoc sync server. Phone, PC and the ESP32 voice-note device then
share the same notes. Nothing is reachable from the public internet.

Lodoc stays local-first: without a server configured, nothing changes.

Smart home today: Google Home app with Philips Hue, Innr (Zigbee, pairs with the Hue Bridge) and one Lohas bulb
(Wi-Fi, likely Tuya/Smart Life). Moving to Home Assistant: Hue integration covers Hue and Innr; no Zigbee stick needed.

## Network

- **Tailscale** for phone and PC: no port forwarding, works away from home too.
- **HTTPS is required.** lodoc.app is an HTTPS page, so the browser blocks requests to `http://192.168.x.x`
  (mixed content). Use `tailscale serve` / `tailscale cert` for a valid certificate on `server.<tailnet>.ts.net`.
- The server must answer CORS for the lodoc.app origin and Chrome's Private Network Access preflight
  (`Access-Control-Allow-Private-Network: true`). Test this early on Android and iOS.
- The **ESP32** can't run Tailscale: it talks to the server over the home Wi-Fi (LAN address, its own token and
  endpoint), which fits "sync when on Wi-Fi".

## Sync sketch

- Server: small Node/Bun service with SQLite.
  - `GET /changes?since=…`, `POST /changes`: notes, folders, boards as JSON records
  - `PUT/GET /assets/:id`: images, separate from records (like the `assets` table)
  - `POST /inbox`: the ESP32 uploads audio → local Whisper → a dated entry, like sharing to Collected (`src/lib/collect.ts`)
  - optional: Markdown export to a folder, so the Obsidian workflow keeps working (`src/lib/export-markdown.ts`)
- Lodoc: a setting with server URL and token; sync when the app opens or gains focus (no background sync in iOS PWAs).
- Conflicts: last write wins per record by `updatedAt`; the losing version of a note goes into its history
  (`src/db/versions.ts`), so nothing is lost silently. CRDTs (Yjs) only if real simultaneous editing is needed.
- Missing in the data model (`src/db/schema.ts`): `updatedAt` on folders, deletion tombstones (not only the Trash),
  a per-device "last synced" mark. The backup zod schemas (`src/lib/project-file.ts`) can validate on the server.
- Docs: `site/src/content/docs/privacy.md` says Lodoc has no server; add the optional own server.

## Ideas with Home Assistant

- One local Whisper for both: ESP32 voice notes into Lodoc, and Home Assistant's voice assistant (Assist).
- Events in the daily journal (weather, "washing machine done", arriving home).
- A checklist note read out or filled by voice, or shown on the ESP32 display.
