// The sync form's checks before anything is sent (SyncSettings.tsx ConnectForm)

/** CouchDB's rule for database names */
const DB_NAME = /^[a-z][a-z0-9_$()+/-]*$/

/** What is wrong with the address and database before anything is sent, or null */
export function checkServerInput(url: string, db: string, pageProtocol = location.protocol): string | null {
  let parsed: URL
  try {
    parsed = new URL(url.trim())
  } catch {
    return 'This is not a web address. It starts with https:// (for example https://192.168.1.50)'
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return 'The address starts with https:// (for example https://192.168.1.50)'
  if (parsed.username || parsed.password) return 'Put the name and password in their own fields, not in the address'
  if (parsed.search || parsed.hash) return 'The address ends before any ? or #'
  if (pageProtocol === 'https:' && parsed.protocol === 'http:' && !/^(localhost|127\.0\.0\.1)$/i.test(parsed.hostname))
    return 'This page is on HTTPS, so the browser only lets it talk to a server on HTTPS too, also at home. The setup guide shows how your server gets it.'
  if (db && !DB_NAME.test(db)) return 'A database name starts with a letter and has only small letters, digits and _ $ ( ) + - /'
  return null
}
