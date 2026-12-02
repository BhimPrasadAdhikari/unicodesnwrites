import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Write token for reading progress, bound to one signed-in account.
 *
 * GET /api/reading-progress hands the reader a token made from their session's
 * user id. Every PUT must send it back and is refused (409, nothing written)
 * unless it matches the session making the PUT. So a tab that loaded as one
 * account can't save under another after a sign-out or account switch: an old
 * timer, visibility event or cleanup write carries the old account's token.
 * The token is an HMAC, so it reveals nothing and can't be made for another
 * account; identity always comes from the session.
 */
export function signReadingToken(userId: string, secret: string) {
  return createHmac('sha256', secret).update(`reading-progress:v1:${userId}`).digest('base64url');
}

export function verifyReadingToken(token: string | undefined | null, userId: string, secret: string) {
  if (!token) return false;
  const expected = Buffer.from(signReadingToken(userId, secret));
  const given = Buffer.from(token);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
