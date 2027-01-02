---
title: Sync with your own server
description: Your notes on all your devices, through a CouchDB server you run yourself.
order: 6.5
---

Lodoc keeps everything on your device. If you want the same notes on your phone and your computer, you can run a small server of your own and let Lodoc sync through it, the way Obsidian's Self-hosted LiveSync does. Lodoc has no sync service of its own, and nothing goes anywhere until you set this up.

## What you need

- A computer at home that is on most of the time: a Proxmox server, a mini PC, a Raspberry Pi or a NAS. It runs [Apache CouchDB](https://couchdb.apache.org/), a free database that is built for syncing.
- An **HTTPS** address for it, also if it is only used at home. lodoc.app is an HTTPS page, and browsers don't let such a page talk to a plain `http://192.168.…` address. The setup below takes care of that.

Sync works in your home network. Away from home, changes wait on the device and go out when you're back, unless you also add [Tailscale](#also-away-from-home-tailscale).

## On Proxmox, in a container (LXC)

No Docker needed: CouchDB runs directly in a small Debian container (1 core, 1 GB of memory and 8 GB of disk are plenty). Copy the `server/couchdb` folder to the Proxmox host and run, as root on the host:

```sh
cd lodoc-couchdb
IP=192.168.1.50/24,gw=192.168.1.1 ./proxmox-create-lxc.sh
```

Use a free address in your network. A fixed one matters: the server's certificate is made for it. The script makes an unprivileged Debian 12 container that starts with the host, installs CouchDB and [Caddy](https://caddyserver.com/) (for HTTPS) in it, sets up the database and an account for Lodoc, and prints what to fill in in Lodoc. The passwords are generated and kept in `/root/lodoc-couchdb/.env` in the container. More settings go in front of the command the same way (`CTID=120 STORAGE=local-zfs …`); the script lists them all at the top.

In a container or VM you made yourself (Debian 12), copy the folder in and run `./install-lxc.sh` there: it does the same, without creating the container.

Back up the container with Proxmox's own backups: that keeps the whole database.

### HTTPS at home: three ways

Chosen with `HTTPS=…` in front of the command:

- **`HTTPS=local`** (the default): Caddy acts as a small certificate authority of its own. No domain and no internet access needed. Each device trusts that authority once: open `http://192.168.1.50/lodoc-ca.crt` on it (your address) and install the certificate.
  - *iPhone, iPad:* install the downloaded profile in *Settings*, then turn it on under *Settings › General › About › Certificate Trust Settings*.
  - *Android:* *Settings › Security › Encryption & credentials › Install a certificate › CA certificate*.
  - *Windows:* open the file › *Install Certificate* › *Local Machine* › *Trusted Root Certification Authorities*. *macOS:* add it to the System keychain in Keychain Access and set it to *Always Trust*. Firefox has its own list: *Settings › Privacy & Security › Certificates › View Certificates › Import*.
  - If your router gives devices a name (like `lodoc-sync.fritz.box`), add `LOCAL_NAMES=lodoc-sync.fritz.box` so that name works too.
- **`HTTPS=domain`**: a real Let's Encrypt certificate that every device trusts as it is, with nothing to install. Needs a domain whose DNS is at Cloudflare: add a record such as `sync.example.com → 192.168.1.50` (the local address; *DNS only*, grey cloud), make an API token with *Zone › DNS › Edit*, and run with `HTTPS=domain DOMAIN=sync.example.com CF_API_TOKEN=…`. The certificate comes through a DNS check, so nothing at home is opened to the internet. Some routers block DNS answers that point to local addresses ("DNS rebind protection", e.g. on a FRITZ!Box): allow your domain there.
- **`HTTPS=none`**: plain HTTP on port 5984, for a reverse proxy you already run (Nginx Proxy Manager, Caddy, Traefik): point it at `http://192.168.1.50:5984` and use the proxy's HTTPS address in Lodoc.

### Also away from home: Tailscale

Optional, on top of any of the above: add `TAILSCALE=1` (and log in once with the link it shows, or pass `TS_AUTHKEY=…`). Turn on **HTTPS Certificates** in the Tailscale admin console (*DNS*) first. The server is then also at `https://lodoc-sync.<tailnet>.ts.net`, for your devices with Tailscale, wherever they are. On those devices, use that address in Lodoc: it works at home too.

Tailscale alone is enough, too: `HTTPS=none TAILSCALE=1` leaves nothing listening in your home network, and the server is only reachable through Tailscale's HTTPS address (every device needs the Tailscale app).

The `*.ts.net` name has a catch: only Tailscale's own resolver knows it. A browser with *secure DNS* (Chrome on a computer set to 1.1.1.1 or 8.8.8.8 does this by itself) asks its own resolver instead and reports that the server can't be found. A name of your own in public DNS avoids this: in the container, `DOMAIN=sync.example.com CF_API_TOKEN=… ./use-domain.sh` adds Caddy with a Let's Encrypt certificate and the DNS record at Cloudflare, pointing at the container's home address (`ON=lan`, the default, sync at home only) or at its Tailscale address (`ON=tailscale`).

## With Docker instead

Anywhere with Docker, `server/couchdb/docker-compose.yml` runs CouchDB on port 5984 of that machine:

```sh
cd server/couchdb
cp .env.example .env      # choose the passwords
docker compose up -d
./setup.sh                # the database, and an account for Lodoc
```

Then put HTTPS in front of it, as above (a reverse proxy, or `tailscale serve --bg --https=443 http://127.0.0.1:5984`).

## Allowing lodoc.app (CORS)

The browser only lets lodoc.app talk to your server if the server allows it. `server/couchdb/lodoc.ini` already does this for `https://lodoc.app`. If you open Lodoc at another address (the GitHub one, or your own copy), add it with `LODOC_ORIGINS=…` when installing, or under `origins` in that file, and restart CouchDB.

## Connect Lodoc

In Lodoc, open **Settings › Backup & sync** (also from **Backup & sync settings…** in the backup menu at the bottom of the sidebar) and fill in:

- **Server address:** what the install printed, e.g. `https://192.168.1.50`
- **Database:** `lodoc`
- **Name** and **Password:** printed by the install too (`LODOC_USER`, `LODOC_PASSWORD` in `.env`)

Choose **Connect and sync**. Do the same on your other devices. What each device already had is merged: connecting never deletes anything.

If the browser asks whether lodoc.app may access devices on your local network, allow it. That question sometimes hides behind the address bar: while it is open, Lodoc waits. The form shows what it is doing, points to the question after a few seconds, and gives up after 20 seconds without an answer; **Cancel** stops sooner. "The server could not be reached" usually means the device doesn't trust the certificate yet: open the server address in the browser once to see.

## Backups on your server

With sync on, Lodoc also keeps a backup on your server every day: the first device that syncs on a day saves the same file as **Export… → Backup file** there, and the newest 14 are kept. That protects against what sync can't: a note deleted by mistake is deleted on every device, but yesterday's backup still has it. No folder on the computer is needed then.

Under **Backups on your server** in **Settings › Backup & sync**:

- **Back up every day** turns it off and on.
- **Back up now** saves today's backup again, with everything as it is now.
- **Show backups** lists them by date and device. **Restore…** opens the usual import, where you choose **Merge** or **Replace all…**.
- Quicker: **Import…** in the backup menu at the bottom of the sidebar lists the latest five under *On your server*, and **Export…** has **Back up on your server now**.

The backups sit in the same database, as `backup:2026-12-21` documents; sync itself leaves them alone. Proxmox's backups of the container keep them too.

## How syncing works

- Each change goes to the server a moment after you make it, and from there to your other devices while Lodoc is open on them. When Lodoc opens or comes back to the front, it catches up.
- On Android, with Lodoc installed from Chrome, it also syncs now and then while it is closed: when the phone has a network again after changes could not be sent, and every so often (Chrome decides when, at most about twice a day). There is no "sync when I get home": open Lodoc, and it catches up at once. *Settings › Backup & sync* shows when it last synced in the background.
- Offline, changes wait and go out once the server can be reached.
- **If something is wrong,** the sidebar shows an amber **Sync** row above *Backup*: when your server refuses the login, when something could not be sent, or when nothing has synced for a week. Click it to see what it is. Did you change the password on the server? **Enter password** is right there. While all is well, or you are just offline for a while, there is no such row.
- **Edited on two devices at once?** The newer edit is kept. For a note, the other version goes into the note's history (*History…* in the note's menu), so you can compare and bring it back. For a board, the newer change wins; for a folder, the change that reached the server first.
- An edit beats a deletion: if one device deleted a note while another edited it, the note stays.
- Synced: notes, folders, boards and their images, [your own themes](../appearance/#your-own-themes), and Activity's list of changes. Not synced: which theme you use, light or dark and other settings, Activity's messages, the Trash and note history, which stay on each device.
- **Who changed what:** while sync is on and you use more than one device, each line in *Activity* says which device the change was made on, and you can show one device's changes only. With sync on, editing a note or board also adds an "Edited" line (one per stretch of work), so you can see which notes another device changed. Name this device in *Settings › Backup & sync*.

## Good to know

- Your password is kept in the browser on each device, so Lodoc can sync without asking again. Use the separate Lodoc account, not the CouchDB admin.
- The data on your server isn't encrypted beyond HTTPS: keep the server in your home network (and Tailscale, if you use it), not open to the internet.
- On iPhone and iPad, the Home Screen app only syncs while it is open: iOS doesn't let web apps run in the background. The same goes for computers.
- Sync copies mistakes too: a note deleted on one device goes on all of them, though it stays in the Trash of the device it was deleted on. That's what the [daily backups on your server](#backups-on-your-server) are for.
