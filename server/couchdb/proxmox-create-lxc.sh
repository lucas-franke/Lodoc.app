#!/usr/bin/env bash
# Run on the Proxmox host, from this folder (copy it over first, e.g. `scp -r server/couchdb root@proxmox:lodoc-couchdb`):
#   ./proxmox-create-lxc.sh
# Creates an unprivileged Debian 12 container, copies this folder into it and runs install-lxc.sh there.
# Settings (environment), with their defaults:
#   CTID=<next free id>  CT_HOSTNAME=lodoc-sync  CORES=1  MEMORY=1024  DISK=8 (GB)
#   STORAGE=local-lvm (root disk)  TEMPLATE_STORAGE=local  BRIDGE=vmbr0
#   IP=dhcp, better a fixed one: IP=192.168.1.50/24,gw=192.168.1.1 (or a DHCP reservation in your router)
# Passed on to install-lxc.sh (see there):
#   HTTPS=local|domain|none  DOMAIN=  CF_API_TOKEN=  LOCAL_NAMES=  LODOC_ORIGINS=  TAILSCALE=0|1  TS_AUTHKEY=
set -euo pipefail
cd "$(dirname "$0")"
command -v pct >/dev/null || { echo "Run this on the Proxmox host." >&2; exit 1; }

CTID="${CTID:-$(pvesh get /cluster/nextid)}"
CT_HOSTNAME="${CT_HOSTNAME:-lodoc-sync}"
CORES="${CORES:-1}"
MEMORY="${MEMORY:-1024}"
DISK="${DISK:-8}"
STORAGE="${STORAGE:-local-lvm}"
TEMPLATE_STORAGE="${TEMPLATE_STORAGE:-local}"
BRIDGE="${BRIDGE:-vmbr0}"
IP="${IP:-dhcp}"
TAILSCALE="${TAILSCALE:-0}"
HTTPS="${HTTPS:-local}"

# ---- the newest Debian 12 template ----
pveam update >/dev/null
TEMPLATE="$(pveam available --section system | awk '/debian-12-standard/ {print $2}' | sort -V | tail -1)"
[ -n "$TEMPLATE" ] || { echo "No Debian 12 template found (pveam available)." >&2; exit 1; }
if ! pveam list "$TEMPLATE_STORAGE" | grep -q "$TEMPLATE"; then pveam download "$TEMPLATE_STORAGE" "$TEMPLATE"; fi

# ---- the container ----
echo "Creating container $CTID ($CT_HOSTNAME) from $TEMPLATE…"
pct create "$CTID" "$TEMPLATE_STORAGE:vztmpl/$TEMPLATE" \
  --hostname "$CT_HOSTNAME" \
  --cores "$CORES" --memory "$MEMORY" --swap 512 \
  --rootfs "$STORAGE:$DISK" \
  --net0 "name=eth0,bridge=$BRIDGE,ip=$IP" \
  --unprivileged 1 --features nesting=1 \
  --onboot 1

if [ "$TAILSCALE" = 1 ]; then
  # Tailscale needs the tun device, which an unprivileged container doesn't get by default
  cat >> "/etc/pve/lxc/$CTID.conf" <<EOF
lxc.cgroup2.devices.allow: c 10:200 rwm
lxc.mount.entry: /dev/net/tun dev/net/tun none bind,create=file
EOF
fi

if [ "$IP" = dhcp ] && [ "$HTTPS" = local ]; then
  echo "Note: the container gets its address by DHCP. The certificate is made for that address: reserve it in your router" >&2
  echo "      (or use IP=192.168.x.y/24,gw=…), or run install-lxc.sh again inside the container when it changes." >&2
fi

pct start "$CTID"
echo "Waiting for the network…"
pct exec "$CTID" -- sh -c 'for i in $(seq 1 60); do getent hosts deb.debian.org >/dev/null && exit 0; sleep 1; done; exit 1'

# ---- this folder into the container, then the installer ----
pct exec "$CTID" -- mkdir -p /root/lodoc-couchdb
for file in install-lxc.sh setup.sh lodoc.ini .env; do
  if [ -f "$file" ]; then pct push "$CTID" "$file" "/root/lodoc-couchdb/$file"; fi
done
pct exec "$CTID" -- chmod +x /root/lodoc-couchdb/install-lxc.sh /root/lodoc-couchdb/setup.sh

pct exec "$CTID" -- env \
  HTTPS="$HTTPS" \
  DOMAIN="${DOMAIN:-}" \
  CF_API_TOKEN="${CF_API_TOKEN:-}" \
  LOCAL_NAMES="${LOCAL_NAMES:-}" \
  LODOC_ORIGINS="${LODOC_ORIGINS:-}" \
  TAILSCALE="$TAILSCALE" \
  TS_AUTHKEY="${TS_AUTHKEY:-}" \
  /root/lodoc-couchdb/install-lxc.sh

echo
echo "Container $CTID is set up. Back up the CouchDB data with Proxmox's own backups (vzdump) of this container."
