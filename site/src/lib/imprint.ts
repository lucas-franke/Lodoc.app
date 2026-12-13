// The Impressum's contents come from the build's environment, never from the code: the repository is public, and
// whoever builds their own copy of Lodoc must not publish somebody else's address. Set them as a secret in GitHub
// (.github/workflows/deploy.yml) and as build variables at Cloudflare. Without IMPRINT_ADDRESS there is no page
// and no link to one.

/** Name and postal address, one line each: separated by line breaks or "|" */
export const imprintAddress = (process.env.IMPRINT_ADDRESS ?? '')
  .split(/[\n|]/)
  .map((line) => line.trim())
  .filter(Boolean)

/** Optional */
export const imprintEmail = (process.env.IMPRINT_EMAIL ?? '').trim()

export const hasImprint = imprintAddress.length > 0
