#!/usr/bin/env bash
# Installs CouchDB for Lodoc's sync on Debian 12 (a Proxmox LXC, a VM or any Debian box), without Docker.
# Run as root inside the container, from this folder (proxmox-create-lxc.sh does that for you):
#   ./install-lxc.sh
#
# lodoc.app is an HTTPS page, so browsers only let it talk to a server on HTTPS, also at home. How it gets HTTPS:
#   HTTPS=local    (default) Caddy with its own small certificate authority, on this container's address in your
#                  network. Works without internet or a domain; each device trusts the authority's certificate once
#                  (downloaded from http://<address>/lodoc-ca.crt).
#   HTTPS=domain   Caddy with a Let's Encrypt certificate for your own domain, pointed at this container's local
#                  address (DNS challenge through Cloudflare, so nothing needs to be reachable from outside). Trusted
#                  by every device as it is. Needs DOMAIN=sync.example.com and CF_API_TOKEN=… (Zone:DNS:Edit).
#   HTTPS=none     Plain HTTP on port 5984, for a reverse proxy you already run elsewhere (it provides the HTTPS).
#                  With TAILSCALE=1 as well, nothing listens in your network at all: only Tailscale's HTTPS reaches it.
# And optionally, in addition:
#   TAILSCALE=1    also reachable away from home, on https://<name>.<tailnet>.ts.net (default 0)
#   TS_AUTHKEY=…   log in to Tailscale without the browser link
# More:
#   LAN_IP=…         the address in your network (default: the address of eth0). Give the container a fixed one.
#   LOCAL_NAMES=…    other names devices use for it, comma separated, e.g. lodoc-sync.fritz.box (HTTPS=local)
#   LODOC_ORIGINS=…  sites Lodoc runs on, comma separated (default: https://lodoc.app, http://localhost:5173)
# Passwords come from .env; missing ones are generated and written there.
set -euo pipefail
cd "$(dirname "$0")"
[ "$(id -u)" = 0 ] || { echo "Run as root." >&2; exit 1; }

HTTPS="${HTTPS:-local}"
TAILSCALE="${TAILSCALE:-0}"
case "$HTTPS" in
  local | none) ;;
  domain) : "${DOMAIN:?HTTPS=domain needs DOMAIN=…}" "${CF_API_TOKEN:?HTTPS=domain needs CF_API_TOKEN=…}" ;;
  *) echo "HTTPS must be local, domain or none." >&2; exit 1 ;;
esac

export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq curl ca-certificates gnupg openssl iproute2 >/dev/null

LAN_IP="${LAN_IP:-$(ip -4 -o addr show dev eth0 2>/dev/null | awk '{print $4}' | cut -d/ -f1 | head -1)}"
[ -n "$LAN_IP" ] || { echo "Could not tell this container's address: set LAN_IP=…" >&2; exit 1; }

# ---- passwords ----
random() { openssl rand -base64 24 | tr -d '/+=' | cut -c1-24; }
touch .env && chmod 600 .env
# shellcheck disable=SC1091
. ./.env
add() { grep -q "^$1=" .env || echo "$1=$2" >> .env; }
if [ "${COUCHDB_PASSWORD:-change-me}" = change-me ]; then sed -i '/^COUCHDB_PASSWORD=/d' .env; add COUCHDB_PASSWORD "$(random)"; fi
if [ "${LODOC_PASSWORD:-change-me-too}" = change-me-too ]; then sed -i '/^LODOC_PASSWORD=/d' .env; add LODOC_PASSWORD "$(random)"; fi
add COUCHDB_USER admin
add LODOC_USER lodoc
add LODOC_DB lodoc
# shellcheck disable=SC1091
. ./.env

# ---- CouchDB from Apache's repository ----
# Behind Caddy or Tailscale it only listens on this container itself; without them, in the whole network
# (HTTPS=none with TAILSCALE=1: only Tailscale's own HTTPS reaches it, so also only on this container)
if [ "$HTTPS" = none ] && [ "$TAILSCALE" != 1 ]; then BIND_ADDRESS=0.0.0.0; else BIND_ADDRESS=127.0.0.1; fi
. /etc/os-release
curl -fsSL https://couchdb.apache.org/repo/keys.asc | gpg --dearmor --yes -o /usr/share/keyrings/couchdb-archive-keyring.gpg
echo "deb [signed-by=/usr/share/keyrings/couchdb-archive-keyring.gpg] https://apache.jfrog.io/artifactory/couchdb-deb/ ${VERSION_CODENAME} main" \
  > /etc/apt/sources.list.d/couchdb.list
apt-get update -qq

debconf-set-selections <<EOF
couchdb couchdb/mode select standalone
couchdb couchdb/mode seen true
couchdb couchdb/nodename string couchdb@127.0.0.1
couchdb couchdb/nodename seen true
couchdb couchdb/cookie string $(random)
couchdb couchdb/cookie seen true
couchdb couchdb/bindaddress string ${BIND_ADDRESS}
couchdb couchdb/bindaddress seen true
couchdb couchdb/adminpass password ${COUCHDB_PASSWORD}
couchdb couchdb/adminpass seen true
couchdb couchdb/adminpass_again password ${COUCHDB_PASSWORD}
couchdb couchdb/adminpass_again seen true
EOF
apt-get install -y -qq couchdb >/dev/null

# Lodoc's settings (CORS, sign-in required, large documents)
install -o couchdb -g couchdb -m 640 lodoc.ini /opt/couchdb/etc/local.d/50-lodoc.ini
if [ -n "${LODOC_ORIGINS:-}" ]; then
  sed -i "s|^origins = .*|origins = ${LODOC_ORIGINS}|" /opt/couchdb/etc/local.d/50-lodoc.ini
fi
systemctl enable --now couchdb >/dev/null
systemctl restart couchdb

# Database and the Lodoc account
COUCHDB_URL="http://127.0.0.1:5984" ./setup.sh

# ---- HTTPS in your network: Caddy in front of CouchDB ----
ADDRESSES=()
CA_NOTE=""
if [ "$HTTPS" != none ]; then
  if ! command -v caddy >/dev/null; then
    curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
    curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt > /etc/apt/sources.list.d/caddy-stable.list
    apt-get update -qq
    apt-get install -y -qq caddy >/dev/null
  fi

  if [ "$HTTPS" = local ]; then
    NAMES=("$LAN_IP")
    IFS=',' read -ra EXTRA <<< "${LOCAL_NAMES:-}"
    for name in "${EXTRA[@]}"; do
      name="$(echo "$name" | xargs)"
      if [ -n "$name" ]; then NAMES+=("$name"); fi
    done
    HTTPS_SITES="$(printf 'https://%s, ' "${NAMES[@]}")"
    HTTP_SITES="$(printf 'http://%s, ' "${NAMES[@]}")"
    mkdir -p /srv/lodoc-ca
    cat > /etc/caddy/Caddyfile <<EOF
# Lodoc sync: CouchDB over HTTPS in the home network, with Caddy's own certificate authority (install-lxc.sh)
{
	default_bind ${LAN_IP}
}

${HTTPS_SITES%, } {
	tls internal
	reverse_proxy 127.0.0.1:5984
}

# The authority's certificate, for devices to trust once; everything else goes to HTTPS
${HTTP_SITES%, } {
	handle /lodoc-ca.crt {
		header Content-Type application/x-x509-ca-cert
		root * /srv/lodoc-ca
		file_server
	}
	handle {
		redir https://{host}{uri}
	}
}
EOF
    for name in "${NAMES[@]}"; do ADDRESSES+=("https://$name"); done
  else
    # The Cloudflare DNS module: Caddy swaps in a build that has it (held, so apt doesn't swap it back; update with
    # `caddy upgrade`)
    caddy list-modules 2>/dev/null | grep -q dns.providers.cloudflare || caddy add-package github.com/caddy-dns/cloudflare
    apt-mark hold caddy >/dev/null
    install -m 600 /dev/null /etc/caddy/lodoc.env
    echo "CF_API_TOKEN=${CF_API_TOKEN}" > /etc/caddy/lodoc.env
    mkdir -p /etc/systemd/system/caddy.service.d
    printf '[Service]\nEnvironmentFile=/etc/caddy/lodoc.env\n' > /etc/systemd/system/caddy.service.d/lodoc.conf
    systemctl daemon-reload
    cat > /etc/caddy/Caddyfile <<EOF
# Lodoc sync: CouchDB over HTTPS in the home network, with a Let's Encrypt certificate for ${DOMAIN} (install-lxc.sh)
{
	default_bind ${LAN_IP}
}

${DOMAIN} {
	tls {
		dns cloudflare {env.CF_API_TOKEN}
	}
	reverse_proxy 127.0.0.1:5984
}
EOF
    ADDRESSES+=("https://${DOMAIN}")
  fi

  caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null
  systemctl enable caddy >/dev/null
  systemctl restart caddy

  if [ "$HTTPS" = local ]; then
    ROOT=/var/lib/caddy/.local/share/caddy/pki/authorities/local/root.crt
    for _ in $(seq 1 30); do [ -f "$ROOT" ] && break; sleep 1; done
    [ -f "$ROOT" ] || { echo "Caddy made no certificate authority (journalctl -u caddy)." >&2; exit 1; }
    install -m 644 "$ROOT" /srv/lodoc-ca/lodoc-ca.crt
    CA_NOTE="
  Before connecting, each device trusts the certificate once: open http://${LAN_IP}/lodoc-ca.crt on it and
  install it (iPhone/iPad: then also Settings › General › About › Certificate Trust Settings › turn it on).
  Give this container a fixed address: the certificate is made for ${LAN_IP}."
  fi
fi

# ---- optionally also away from home: Tailscale ----
if [ "$TAILSCALE" = 1 ]; then
  if [ ! -c /dev/net/tun ]; then
    echo "No /dev/net/tun in this container: Tailscale can't run. Give the container the tun device (see proxmox-create-lxc.sh) and run again." >&2
    exit 1
  fi
  command -v tailscale >/dev/null || curl -fsSL https://tailscale.com/install.sh | sh
  systemctl enable --now tailscaled >/dev/null
  if ! tailscale status >/dev/null 2>&1; then
    echo "Logging in to Tailscale (open the link if one is shown)…"
    tailscale up --hostname "$(hostname)" ${TS_AUTHKEY:+--authkey "$TS_AUTHKEY"}
  fi
  # HTTPS certificates must be on for the tailnet (admin console › DNS › HTTPS Certificates)
  tailscale serve --bg --https=443 http://127.0.0.1:5984
  NAME="$(tailscale status --json | sed -n 's/.*"DNSName": *"\([^"]*\)\.".*/\1/p' | head -1)"
  if [ -n "$NAME" ]; then ADDRESSES+=("https://${NAME}  (Tailscale, also away from home)"); else ADDRESSES+=("(Tailscale: see tailscale serve status)"); fi
fi

if [ "$HTTPS" = none ] && [ "$TAILSCALE" != 1 ]; then
  ADDRESSES+=("http://${LAN_IP}:5984  (put your reverse proxy with HTTPS in front; Lodoc needs the HTTPS address)")
fi

echo
echo "CouchDB for Lodoc is running."
echo
echo "  In Lodoc › Settings › Sync:"
first=1
for address in "${ADDRESSES[@]}"; do
  if [ $first = 1 ]; then echo "    Server address  $address"; first=0; else echo "                or  $address"; fi
done
cat <<EOF
    Database        ${LODOC_DB}
    Name            ${LODOC_USER}
    Password        ${LODOC_PASSWORD}
${CA_NOTE}

  The passwords are in $(pwd)/.env (the admin one too, for Fauxton at <server>/_utils).
EOF
