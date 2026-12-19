import { readFileSync } from 'node:fs';

import { requireEnv } from './env.js';

type EmailKind = 'invite' | 'email-verification' | 'password-reset' | 'guest-enrolment-confirm';

/**
 * The link in the latest e-mail of this kind to this address. Without a mail
 * provider configured the backend's console e-mail service prints each one
 * as `[email] <kind> to=<address> url=<link>`; E2E_BACKEND_LOG points at the
 * file the backend's output goes to.
 */
export async function emailLink(kind: EmailKind, to: string, timeoutMs = 10_000): Promise<string> {
  const path = requireEnv('E2E_BACKEND_LOG');
  const pattern = new RegExp(`\\[email\\] ${kind} to=${escape(to)} url=(\\S+)`, 'g');
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const matches = [...readFileSync(path, 'utf8').matchAll(pattern)];
    const url = matches.at(-1)?.[1];
    if (url) return url;
    if (Date.now() > deadline) throw new Error(`No ${kind} e-mail to ${to} in ${path}`);
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
