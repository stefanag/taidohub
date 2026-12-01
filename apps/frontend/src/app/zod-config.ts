import { z } from 'zod';

/**
 * Zod probes for `new Function` the first time it parses an object, to decide
 * whether it may compile fast parsers. The Content-Security-Policy forbids
 * eval, so the probe would only produce a CSP violation report. Turn the
 * compiled parsers off up front. Imported first in `main.tsx`.
 */
z.config({ jitless: true });
