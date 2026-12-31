/**
 * What a ledgerly://auth/callback link carries. Any website or app can open
 * that link, so only the PKCE `code` is accepted: it works solely with the
 * secret this phone stored when it asked for the email. Links with ready-made
 * `#access_token=…` sessions are refused, because one could silently sign you
 * into someone else's account and your next entries would land there.
 */
export type AuthLink = { kind: 'code'; code: string } | { kind: 'error'; errorCode: string } | { kind: 'none' };

export function parseAuthLink(url: string): AuthLink {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { kind: 'none' };
  }
  const query = parsed.searchParams;
  const hash = new URLSearchParams(parsed.hash.replace(/^#/, ''));
  if (query.get('error') || hash.get('error') || query.get('error_description') || hash.get('error_description')) {
    // Only the code is used: the description is free text from the link.
    const errorCode = query.get('error_code') ?? hash.get('error_code') ?? 'auth_link_error';
    return { kind: 'error', errorCode };
  }
  const code = query.get('code');
  return code ? { kind: 'code', code } : { kind: 'none' };
}
