# Self-hosted sync: how it works

Lodoc can sync notes, folders, boards and images between devices through an [Apache CouchDB](https://couchdb.apache.org/)
server the user runs themselves, the way Obsidian's Self-hosted LiveSync does. This page is for people working on the
code. The user-facing guide (setting up a server, connecting) is `site/src/content/docs/sync.md`.

Without a server set up, none of this runs: no request is made, no listener does anything, and Lodoc stays as local as
before.

## Contents of the change

| Where | What |
|---|---|
| `src/sync/couch.ts` | A small client for the parts of CouchDB's HTTP API sync needs, on plain `fetch` |
| `src/sync/engine.ts` | The sync algorithm: pull, merge, push, conflicts. No Dexie, no browser APIs |
| `src/sync/stable.ts` | Stable JSON stringify and a fast hash (cyrb53), for record fingerprints |
| `src/sync/db-store.ts` | The engine's storage over the Dexie database, plus app hooks (validation, conflict losers, open editors) |
| `src/sync/runner.ts` | When sync runs, its status for the UI, connect and disconnect |
| `src/sync/memory-store.ts`, `*.test.ts` | Tests: the engine against a fake CouchDB; one integration test against a real server |
| `src/db/db.ts` | Database version 7 (two new tables) and a middleware that announces writes |
| `src/db/versions.ts`, `NoteEditor.tsx` | Telling an open editor that its note was replaced from outside, without saving it back |
| `src/components/settings/SyncSettings.tsx` | The server part of *Settings › Backup & sync* (the overview is in `BackupSettings.tsx`) |
| `server/couchdb/` | Server setup: Docker Compose, or a script for a Proxmox LXC / any Debian 12 box |
| `site/src/content/docs/sync.md`, `privacy.md` | User docs |

## Why CouchDB, and why without PouchDB

CouchDB is made for this job. Every document carries a revision, writes based on an old revision are refused as a
conflict, and the `_changes` feed lists everything changed since a sequence number. It is free, it runs on a Raspberry
Pi, and many people already run it for Obsidian. That means Lodoc needs no server code of its own: the "server" is a
stock CouchDB with a config file.

PouchDB would bring its own local database next to Dexie, plus Node polyfills, and the app would have to keep the two
in step. The few API calls needed (`GET /db`, `GET /db/_changes`, `POST /db/_bulk_docs`, attachments) are about 150
lines with `fetch`. The Dexie database stays the one place the app reads and writes.

## Data on the server

One CouchDB document per record, with the id `<kind>:<record id>`:

```jsonc
{
  "_id": "note:0b6c…",
  "_rev": "3-a1f…",
  "kind": "note",        // folder | asset | note | board | activity | theme | device
  "lodoc": 1,            // the document format, so a later format can be told apart
  "updatedAt": 1796570200681,
  "data": { /* the record exactly as in Dexie */ }
}
```

An image (`asset:`) keeps its metadata in `data`, and its bytes as a CouchDB attachment named `blob`. Attachments are
deduplicated and streamed by CouchDB, and they don't show up in the `_changes` feed (only as stubs).

Deleting a record deletes its document. CouchDB keeps a tombstone, so other devices learn about the deletion.

Not synced: settings and the look (but own themes are, see below), Activity's messages, the Trash, and note history. These are per device by design,
and the history is where conflict losers go (see below).

### Daily backups (`backup:<day>`)

Sync mirrors deletions, so the server also keeps backups (`src/sync/server-backup.ts`). After a successful round, the
runner calls `backUpOnServer()`: once a day (local date), the first device to get there writes `backup:2026-12-21`
(`createdAt`, `device`) and then the backup file (`buildProjectBlob()`, the same as Export backup) as its attachment
`lodoc.json`. The file goes as an attachment so it doesn't count against `max_document_size` and needs no base64. A
device that finds today's document with its file keeps it (a 409 while creating it means another device was quicker);
one without the file (an upload that broke off) gets it finished. *Back up now* replaces the day's file. The newest 14
are kept (`pruneServerBackups`, deletions through `_bulk_docs`). After a failed try the next one waits 30 minutes.

`parseDocId` knows no `backup` kind, so `pull` and `push` leave these documents alone; a test in `engine.test.ts`
checks this. Settings lists them (`_all_docs` over the `backup:` range) and restores one through the usual import
dialog (merge or replace). On by default; `serverBackup: false` in the sync settings turns it off. Only the app makes
them, not the service worker: the backup file needs the look from `localStorage`.

### Own themes (`theme:<id>`, `device:<id>`)

The look is drawn from `localStorage`, before the first frame; sync works on the database. While sync is on,
`src/sync/themes.ts` carries own themes between the two: `mergeThemes()` (`theme-merge.ts`, pure) compares the look, the
`themes` table and what both agreed on last (`lodoc:sync:themes`), so an edit made here can be told from one that came
in, also after the app was closed. Themes then sync like any record, the later edit wins, and an edit beats a deletion.
A theme in use follows changes from elsewhere; deleted elsewhere, the ready-made theme with its buttons takes over, with
Undo.

Which theme is in use stays per device. Each device writes one `device:<id>` document (name, type, the own theme in
use), so the others can show "In use on Pixel"; one that hasn't been written for 30 days is no longer shown.

**New kinds and the feed.** An older version passes over documents of kinds it doesn't know, but its reading position
moves past them. So the position is stored with the kinds known then (`packSeq`), and one stored by a version that knew
fewer doesn't count: the feed is read from the start once, and known revisions are passed over.

### Activity across devices

Activity's changes and deletions are synced as `activity:<id>` documents (`data` is the `ActivityEntry`), so every
device shows what was changed where. Each line carries the device it was made on, `device: { id, name, type }`
(`src/db/device.ts`: an id made once per browser, a name guessed from the user agent and changeable in *Settings ›
Sync*, and `desktop | phone | tablet | service`). The device is only stamped, and only shown in Activity, while sync is
on: without sync it isn't looked up at all, and lines made then have none. Messages (what a toast said) stay on the device that showed them:
`dexieStore` never offers them to the engine, and `dbHooks.validate` refuses them from the server.

Typing isn't logged without sync. With sync on, editing a note or board adds one "Edited" line per stretch of work
(`editAction` in `src/db/activity.ts`): a later edit on the same device within 30 minutes moves that line's time on (at
most once a minute) instead of adding another, and editing a note just created adds nothing. Purging old lines deletes
them on the server too. Other programs writing to the database can add lines the same way; lodoc-capture names itself
as a `service`. Older versions of Lodoc skip `activity:` documents.

## Local sync state (Dexie version 7)

Two new tables, purely additive:

- `syncDocs`, keyed by document id, holds `{ key, rev, hash }` for each record. `rev` is the server revision this device
  last saw or wrote. `hash` is a fingerprint of the record as it was at that moment, or `null` if the record did not
  exist then (deleted, or never on this device).
- `syncMeta` holds `seq` (where the `_changes` feed was read up to) and `target` (the server URL and database the state
  belongs to). When the target changes, the state is cleared and everything is compared afresh.

The fingerprint is `cyrb53(stableStringify(record))`. For an image, the blob counts only by its size and type, because
an asset's bytes never change.

### Why fingerprints instead of `updatedAt`

Not every write path in the app bumps `updatedAt` (moving a note, reordering, tags, a backup import…), and folders have
no `updatedAt` at all. Comparing a record's current fingerprint with the one stored at the last sync tells for certain
whether it changed here, whatever code changed it. `updatedAt` is used only to decide which side wins a conflict.

### Knowing what to look at

A Dexie DBCore middleware (`onTableWrite` in `src/db/db.ts`) announces every write to every table, with the keys
written, or `null` for a range delete such as a backup replacing everything. The runner turns writes to `notes`,
`folders`, `boards` and `assets` into a set of dirty document ids, so a round only fingerprints what was touched. On
start, or after a range write, the set is `'all'` and every record is compared once.

That comparison (`changedKeys` in `engine.ts`) reads each table a page at a time (`LocalStore.pages`, 20 records in
the app), so a click in between is answered even with a thousand notes. It only collects the ids of records that
differ; `push` reads those again right before sending, so what goes out is what is there at that moment. A record
written while it runs may be missed by it, but that write was announced by `onTableWrite` and is in the next round.

Opening a note never waits for any of this: it is read from the device's own database, without a request to the server.

Writes made by sync itself (applying a change from the server) happen inside `dexieStore.atomic`. That sets the
`applyingRemote` flag, so those writes aren't counted as local edits.

## One sync round (`syncOnce`)

1. **Pull.** Read `_changes?since=<seq>&include_docs=true&style=main_only`, 100 at a time. For each page:
   - Fetch the bytes of new images first, because an IndexedDB transaction can't wait for the network.
   - Then, in one transaction, apply every document (rules below) and store the new `seq`.
   - Hooks run after the transaction: a note's history entry for a conflict loser, telling an open editor.
2. **Push.** For each dirty id, fingerprint the record. If it differs from the stored `hash`, send it: the record with
   the stored `_rev`, or a deletion if the record is gone. Documents go out with `_bulk_docs` in batches of up to 100
   documents or about 2 MB (notes can hold images as data URLs). For each document that is accepted, store the new
   `rev` and the fingerprint of what was sent. If the record changed again meanwhile, it still differs and goes next
   round.
3. **Conflicts.** If a document is refused with `conflict`, someone else wrote it since this device's last pull. Pull
   again, which resolves the conflict, and push what is still ours. This happens at most three times per round.

Records are applied in the order folder, asset, note, board, so notes arrive in folders that exist and images before the
notes that show them.

### Rules for a document from the server (`applyChange`)

Here `changedHere` means the local fingerprint differs from the stored one.

| Situation | Result |
|---|---|
| Same `_rev` as stored | Our own write coming back: nothing to do |
| Not changed here | Take the server's version (or delete locally if it was deleted there) |
| Deleted there, edited here | **The edit wins**: the record stays and is pushed again on top of the deletion |
| Changed on both sides, same content | Nothing to do, just remember the revision |
| Changed on both sides, different content | **Conflict**: the newer `updatedAt` wins, and ties go to the server. The loser goes to `keepLoser` |
| Not valid for this version (zod), or a newer format | **Skipped**: left alone on both sides and counted in the UI. Its revision is remembered, so an unchanged local copy isn't sent over it |

`keepLoser` (in `db-store.ts`) puts a losing note into the note's history (`keepVersion`), where the user can compare it
and bring it back, and adds an Activity entry. For boards and folders the newer change wins, with an Activity entry.
Folders have no `updatedAt`, so for them the tie rule applies: the version that reached the server first wins.

Validation uses the backup schemas (`noteSchema`, `folderSchema`, `boardSchema` from `src/lib/project-file.ts`, now
exported), plus a small asset schema. Fields the schema doesn't know are kept, so data from a newer Lodoc survives an
edit made on an older one.

## When sync runs (`runner.ts`)

- About 1.5 s after the last edit, and at most 10 s after the first one, so typing doesn't start a round per key.
- On start, when the tab comes back to the front, and when the device goes online.
- When another device writes. While the tab is visible, a long-poll on `_changes` (50 s timeout, like LiveSync) waits
  for the next change and then starts a round. It backs off after errors (5 s doubling to 5 min) and stops on 401/403
  until the settings change.
- When the tab goes to the background, one more round runs so what was just typed reaches the server. The long-poll is
  not kept open in the background.
- Pending note saves are flushed before each round (`flushPendingSaves`).
- One tab at a time: rounds run under a Web Lock (`lodoc-sync`), because all tabs share the database and the sync state.
- While Lodoc is closed (Chrome on Android): the service worker runs a round when Chrome wakes it, see below.

### In the background (service worker)

Chrome on Android can wake the service worker while no window of Lodoc is open (`background-register.ts`):

- **Background Sync** (`sync`, tag `lodoc-sync`): registered when a round could not reach the server. Chrome fires it
  once the device has a network again, on any network, so away from home it fails, and Chrome tries again a few times.
- **Periodic Background Sync** (`periodicsync`, tag `lodoc-pull`, `minInterval` 12 h): registered on start and connect,
  only for an installed app. Chrome decides when, from how much the app is used; at most about twice a day.

There is no trigger for "on the home network". The round (`background.ts`) is the app's own (`syncOnce` over
`db-store.ts`, everything compared, `dirty: 'all'`), under the same Web Lock. It runs only when no window is open
(`clients.matchAll`): an open app syncs by itself, and an open editor would not learn about notes changed from the
worker. The worker has no `localStorage`, so the settings are mirrored into a small IndexedDB of their own
(`config-store.ts`, database `lodoc-sync-meta`), which also keeps a log of the last runs for Settings › Backup & sync.

Built separately: `vite.sw.config.ts` bundles `src/sync/sw-entry.ts` into one script before the app's build, and the
`serviceWorker()` plugin in `vite.config.ts` emits it as `sync-worker-<hash>.js`, lists it for the offline copy and
loads it from `sw.js` with `importScripts` (if that fails, the app still works offline, only background sync is off).
`db.ts` (`versionchange`) and `versions.ts` (`announceNoteReplaced`) skip the page-only parts in the worker.

The status (`off | idle | syncing | offline | error`, last sync time, refused and skipped documents) is a small store
read with `useSyncExternalStore` by the settings page.

### Open editors

A note can arrive while it is open in an editor. The `applied` hook calls `announceNoteReplaced` (the event a restore
from history already used), and the editor replaces its content. `NoteEditor` now ignores the `onChange` that this
replacement fires. Before, it saved again with a new `updatedAt`, and two devices with the same note open would have
sent it back and forth forever.

The overview scratchpad is created per device on first use. When another device's one arrives, an empty local one is
deleted (`dropEmptyOverviewCopies`), so the overview doesn't end up with two.

## Connect and disconnect

- **Connect** checks the server (`ensure` creates the database if the account may, then `info`), reporting each step to
  the form (`onStep`: reaching the server, checking the account) and cancellable (`signal`). It saves the settings in
  `localStorage` (`lodoc:sync`), and runs a full round. With no stored state, every local record counts as changed and
  every server document as new, so the two sides are **merged**: nothing is deleted by connecting. Records that exist on
  both sides with different content go through the conflict rule.
- **Disconnect** stops everything, forgets the sync state and the password, and keeps the address and name for next
  time. The data stays on the device and on the server.

- **When it needs a person** is one rule (`attention.ts`), used by the sidebar's Sync row (only there while it applies)
  and the overview in Settings: the login was refused (401, 403), items could not be sent, or rounds have failed and the
  last good one is 7 days ago. Status 0 covers both "away from home" and a server that has moved or whose certificate
  ran out, hence the week. It follows how the last round ended, not the phase, so it doesn't flicker.
- **Enter password** (Settings, after a refused login) checks the new one through `connectSync` before saving it. The
  target stays the same, so the sync state is kept; disconnecting would drop it.

The password is kept in `localStorage` so sync can run without asking. It is sent as Basic auth in a header with
`credentials: 'omit'`, never as a cookie, which works across sites in every browser (including Safari's cookie rules).
The docs tell users to use a separate, non-admin account.

## Browser constraints, and the server setup they lead to

- **HTTPS is required**, also at home: lodoc.app is an HTTPS page, so the browser blocks requests to
  `http://192.168.…` (mixed content). The settings form says so before trying.
- **CORS**: the server must allow the page's origin and the `Authorization` header, and answer preflights.
  `server/couchdb/lodoc.ini` does this for `https://lodoc.app` and `http://localhost:5173`. It also requires a valid user
  for everything, and raises the document size limit for notes with images.
- Chrome may ask whether lodoc.app may access devices on the local network. While that question is open (or hidden
  behind the address bar), the first `fetch` simply waits. So every read in `couch.ts` gives up after 20 s without an
  answer (`ANSWER_TIMEOUT`, until the response starts; a long poll gets its own timeout plus 15 s; writes, which may
  carry images, have none) with a message that names the prompt. The form shows the step it is on, mentions the
  prompt after 5 s, and offers Cancel. It also checks the address and the database name before sending anything
  (`check-server.ts`).

`server/couchdb/install-lxc.sh` (Debian 12, e.g. a Proxmox LXC made by `proxmox-create-lxc.sh`) installs CouchDB from
Apache's repository, bound to localhost, and puts [Caddy](https://caddyserver.com/) in front for HTTPS in one of three
ways:

- `HTTPS=local` (default): Caddy's own CA (`tls internal`) for the container's LAN address. Each device trusts the CA
  once; it is served at `http://<address>/lodoc-ca.crt`. No domain or internet access needed.
- `HTTPS=domain`: a Let's Encrypt certificate via Cloudflare DNS-01, for a domain pointing at the LAN address.
- `HTTPS=none`: CouchDB on port 5984 for an existing reverse proxy.

`TAILSCALE=1` adds `tailscale serve` on the tailnet's HTTPS name for access away from home (optional; the container gets
`/dev/net/tun`). `setup.sh` creates the database, a `lodoc` user and the database's `_security` members, and is shared
with the Docker setup.

## Tests

- `src/sync/engine.test.ts`: 10 tests of the engine against an in-memory fake CouchDB (revisions, conflicts,
  `_changes`, `_bulk_docs`), using `memory-store.ts` as local storage. They cover new notes, edits and deletions between
  two devices, nothing to do once both sides agree, a conflict with the loser handed over, edit-beats-delete, the same
  record imported on two devices (no conflict), images with their bytes, leaving unreadable documents alone, reading the
  feed in pages and resuming, looking only at dirty records, and the stable fingerprint.
- `src/sync/server-backup.test.ts`: one backup a day across devices, *Back up now*, finishing a broken-off upload,
  keeping the newest 14.
- `src/sync/couch.test.ts`: the answer timeout, cancelling, and the long poll's longer wait.
- `src/sync/check-server.test.ts`: the form's checks.
- `src/sync/couch.integration.test.ts`: two devices syncing through a real server, with an image and a conflict.
  Skipped unless `COUCHDB_URL` is set:

  ```sh
  COUCHDB_URL=http://admin:password@127.0.0.1:5984 npx vitest run src/sync/couch.integration.test.ts
  ```

The integration test passed against `pouchdb-server` (CouchDB-compatible). Also tested by hand: two browsers syncing
live through Apache CouchDB in a Proxmox LXC set up with `proxmox-create-lxc.sh` (`HTTPS=local`).

## Known limits

- **Background sync only in Chrome on Android, at times Chrome chooses**: not when arriving home. Elsewhere, and on iOS,
  Lodoc syncs while it is open.
- **Deletions while disconnected can come back**: disconnect forgets the sync state, so after reconnecting, a note that
  another device deleted in the meantime counts as edited here and is uploaded again (edit beats delete). Nothing is
  lost; something deleted may return.
- **Whole-record conflicts**: two devices editing different paragraphs of the same note at the same moment don't merge
  paragraph by paragraph. The newer version wins and the other goes into history. Merging (e.g. with Yjs) would be a
  separate, larger step.
- **No end-to-end encryption**: the data on the server is protected by HTTPS and the account only. The docs say to keep
  the server inside the home network or tailnet. Encrypting the `data` field client-side would fit the document format
  (`lodoc: 2`) if it's wanted later.
- **Images are never changed**, only added and deleted, which the fingerprint relies on.
