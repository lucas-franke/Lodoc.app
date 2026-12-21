#!/usr/bin/env bash
# Gives a running Lodoc sync container (install-lxc.sh) a name of your own, like sync.example.com, on HTTPS.
# Why: the *.ts.net name exists only in Tailscale's resolver. Browsers with "secure DNS" (Chrome on a PC that uses
# 1.1.1.1 or 8.8.8.8) ask their own resolver instead and never find it. A name in public DNS works everywhere, and gives
# a certificate every device trusts as it is.
#
# What it does, inside the container, as root:
#   - installs Caddy with the Cloudflare DNS module and gets a Let's Encrypt certificate through a DNS check (nothing is
#     opened to the internet)
#   - makes Caddy answer HTTPS on one address of this container (ON=…), in place of `tailscale serve`
#   - creates the DNS record  <DOMAIN> -> that address  in Cloudflare (DNS only, grey cloud). Both kinds of address are
#     unreachable from outside (a home address, or one inside your tailnet), so the record gives away nothing usable.
#
#   DOMAIN=sync.example.com CF_API_TOKEN=… ./use-domain.sh
#   ON=lan        (default) the container's address in your home network: sync works at home only, no Tailscale needed.
#                 LAN_IP=… to name it, default: the address of eth0.
#   ON=tailscale  the container's Tailscale address (needs TAILSCALE=1 at install): works away from home too, on devices
#                 that run Tailscale.
# The token needs Zone › DNS › Edit for the zone of that domain. CF_MAKE_RECORD=0 skips making the record (do it yourself).
# Some routers block DNS answers that point to local addresses ("DNS rebind protection", e.g. FRITZ!Box): allow the domain.
set -euo pipefail
cd "$(dirname "$0")"
[ "$(id -u)" = 0 ] || { echo "Run as root." >&2; exit 1; }
: "${DOMAIN:?Set DOMAIN=sync.example.com}" "${CF_API_TOKEN:?Set CF_API_TOKEN=… (Zone › DNS › Edit)}"
ON="${ON:-lan}"
case "$ON" in
  lan)
    TS_IP="${LAN_IP:-$(ip -4 -o addr show dev eth0 2>/dev/null | awk '{print $4}' | cut -d/ -f1 | head -1)}"
    [ -n "$TS_IP" ] || { echo "Could not tell this container's address: set LAN_IP=…" >&2; exit 1; } ;;
  tailscale)
    command -v tailscale >/dev/null || { echo "Tailscale isn't installed here: run install-lxc.sh with TAILSCALE=1 first." >&2; exit 1; }
    TS_IP="$(tailscale ip -4 | head -1)"
    [ -n "$TS_IP" ] || { echo "Tailscale has no address: is this container logged in? (tailscale status)" >&2; exit 1; } ;;
  *) echo "ON must be lan or tailscale." >&2; exit 1 ;;
esac

export DEBIAN_FRONTEND=noninteractive
apt-get install -y -qq curl ca-certificates gnupg >/dev/null

if [ "${CF_MAKE_RECORD:-1}" = 1 ]; then
  api() { curl -fsS -H "Authorization: Bearer ${CF_API_TOKEN}" -H 'Content-Type: application/json' "$@"; }
  # The zone is the longest suffix of DOMAIN that Cloudflare has: try sync.example.com, then example.com
  ZONE_ID=""
  name="$DOMAIN"
  while [ -z "$ZONE_ID" ] && [[ "$name" == *.* ]]; do
    name="${name#*.}"
    ZONE_ID="$(api "https://api.cloudflare.com/client/v4/zones?name=${name}" | sed -n 's/.*"result":\[{"id":"\([a-f0-9]*\)".*/\1/p')"
  done
  [ -n "$ZONE_ID" ] || { echo "No Cloudflare zone found for $DOMAIN (or the token can't see it)." >&2; exit 1; }
  BODY="{\"type\":\"A\",\"name\":\"${DOMAIN}\",\"content\":\"${TS_IP}\",\"ttl\":300,\"proxied\":false,\"comment\":\"Lodoc sync (Tailscale address)\"}"
  RECORD_ID="$(api "https://api.cloudflare.com/client/v4/zones/${ZONE_ID}/dns_records?type=A&name=${DOMAIN}" | sed -n 's/.*"result":\[{"id":"\([a-f0-9]*\)".*/\1/p')"
  if [ -n "$RECORD_ID" ]; then
    api -X PUT "https://api.cloudflare.com/client/v4/zones/${ZONE_ID}/dns_records/${RECORD_ID}" -d "$BODY" >/dev/null
  else
    api -X POST "https://api.cloudflare.com/client/v4/zones/${ZONE_ID}/dns_records" -d "$BODY" >/dev/null
  fi
  echo "DNS record: ${DOMAIN} -> ${TS_IP}"
fi

if ! command -v caddy >/dev/null; then
  curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -qq
  apt-get install -y -qq caddy >/dev/null
fi
# The Cloudflare DNS module: Caddy swaps in a build that has it (held, so apt doesn't swap it back; update: `caddy upgrade`)
caddy list-modules 2>/dev/null | grep -q dns.providers.cloudflare || caddy add-package github.com/caddy-dns/cloudflare
apt-mark hold caddy >/dev/null
install -m 600 /dev/null /etc/caddy/lodoc.env
echo "CF_API_TOKEN=${CF_API_TOKEN}" > /etc/caddy/lodoc.env
mkdir -p /etc/systemd/system/caddy.service.d
# A Tailscale address exists only once tailscaled is up: then Caddy starts after it (and tries again if it is late)
if [ "$ON" = tailscale ]; then AFTER="After=tailscaled.service
Wants=tailscaled.service"; else AFTER=""; fi
cat > /etc/systemd/system/caddy.service.d/lodoc.conf <<EOF
[Unit]
${AFTER}
[Service]
EnvironmentFile=/etc/caddy/lodoc.env
Restart=on-failure
RestartSec=5
EOF
systemctl daemon-reload

# Port 443 on the Tailscale address was `tailscale serve`'s: Caddy takes it over (or it is no longer wanted)
if command -v tailscale >/dev/null; then tailscale serve --https=443 off >/dev/null 2>&1 || true; fi

cat > /etc/caddy/Caddyfile <<EOF
# Lodoc sync: CouchDB over HTTPS on this container's ${ON} address, with a Let's Encrypt certificate for ${DOMAIN} (use-domain.sh)
{
	default_bind ${TS_IP}
}

${DOMAIN} {
	tls {
		dns cloudflare {env.CF_API_TOKEN}
	}
	reverse_proxy 127.0.0.1:5984
}
EOF
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null
systemctl enable caddy >/dev/null
systemctl restart caddy

echo
echo "Lodoc sync is now at https://${DOMAIN} (${ON} address ${TS_IP}). In Lodoc › Settings › Sync use that address."
echo "The certificate is fetched in the first minute: if it isn't there yet, see: journalctl -u caddy -n 50"
