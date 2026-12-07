#!/usr/bin/env sh
# Creates Lodoc's database and an account that may use only that database. Run once, after `docker compose up -d`.
# Reads .env (COUCHDB_USER/PASSWORD, LODOC_USER/PASSWORD, LODOC_DB). COUCHDB_URL defaults to http://127.0.0.1:5984.
set -eu
cd "$(dirname "$0")"
[ -f .env ] && . ./.env
URL="${COUCHDB_URL:-http://127.0.0.1:5984}"
ADMIN="${COUCHDB_USER:-admin}:${COUCHDB_PASSWORD:?Set COUCHDB_PASSWORD in .env}"
USER="${LODOC_USER:-lodoc}"
PASS="${LODOC_PASSWORD:?Set LODOC_PASSWORD in .env}"
DB="${LODOC_DB:-lodoc}"

echo "Waiting for CouchDB at $URL…"
until curl -fs -u "$ADMIN" "$URL/_up" >/dev/null; do sleep 1; done

# The system databases a single node needs (already there is fine)
for sys in _users _replicator; do curl -s -u "$ADMIN" -X PUT "$URL/$sys" >/dev/null; done

curl -s -u "$ADMIN" -X PUT "$URL/$DB" >/dev/null
curl -fs -u "$ADMIN" -X PUT "$URL/_users/org.couchdb.user:$USER" -H 'Content-Type: application/json' \
  -d "{\"name\":\"$USER\",\"password\":\"$PASS\",\"roles\":[],\"type\":\"user\"}" >/dev/null \
  || echo "(the account $USER exists already; its password was left as it is)"
# Only this account (and admins) may read and write the database
curl -fs -u "$ADMIN" -X PUT "$URL/$DB/_security" -H 'Content-Type: application/json' \
  -d "{\"admins\":{\"names\":[],\"roles\":[]},\"members\":{\"names\":[\"$USER\"],\"roles\":[]}}" >/dev/null

echo "Done. In Lodoc › Settings › Sync use database \"$DB\", name \"$USER\" and its password."
