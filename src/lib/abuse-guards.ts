/**
 * Disposable email guard matching Nogah's signup protection.
 * Blocks temporary throwaway email domains plus any custom `BLOCKED_EMAIL_DOMAINS` env entries.
 */

const DISPOSABLE_DOMAINS = new Set([
  '10minutemail.com',
  '10minutemail.net',
  'guerrillamail.com',
  'guerrillamail.net',
  'guerrillamail.org',
  'mailinator.com',
  'maildrop.cc',
  'tempmail.com',
  'temp-mail.org',
  'temp-mail.io',
  'throwawaymail.com',
  'yopmail.com',
  'yopmail.fr',
  'yopmail.net',
  'trashmail.com',
  'trashmail.net',
  'getnada.com',
  'nada.email',
  'sharklasers.com',
  'dispostable.com',
  'fakeinbox.com',
  'mintemail.com',
  'mohmal.com',
  'emailondeck.com',
  'burnermail.io',
  'mailnesia.com',
  'inboxkitten.com',
  'dropmail.me',
  'moakt.com',
  'mytemp.email',
]);

export const DISPOSABLE_EMAIL_ERROR =
  'Temporary or disposable email addresses are not allowed. Please use a regular email address.';

export function isDisposableEmail(email: string): boolean {
  const clean = String(email || '').trim().toLowerCase();
  const at = clean.lastIndexOf('@');
  if (at < 1) return false;
  const domain = clean.slice(at + 1);
  if (DISPOSABLE_DOMAINS.has(domain)) return true;

  const extra = (process.env.BLOCKED_EMAIL_DOMAINS || '')
    .split(',')
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
  return extra.includes(domain);
}
