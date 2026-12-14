# Installable App and Offline Protocols Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development`
> (recommended) or `superpowers:executing-plans` to implement this plan task-by-task.

Status: **agreed** 2026-12-13 (decisions 1–7). Stages 1–3 done.

**Goal:** TaidoHub can be installed as a web app and starts without a network. An examiner can
record a grading protocol with no network for a whole grading; the changes are kept on the
device and sent when the app is open with a network again. Nothing is lost silently.

**Architecture:** frontend and Caddy only. A Workbox service worker (`vite-plugin-pwa`) caches
the built app; the API is never cached by it. The protocol's marks and text changes, already
TanStack Query mutations, are persisted to IndexedDB and resumed in order. The server keeps
every rule it has today: each examiner's own protocol, locking and approval.

**Tech Stack:** React 19, Vite 8, TanStack Query 5, `vite-plugin-pwa` 2 (Workbox 7),
`@tanstack/react-query-persist-client`, `@tanstack/query-async-storage-persister`,
`idb-keyval`, Playwright (`context.setOffline`).

**Spec:** the proposal "Installerbar app och offline-protokoll – förslag och plan" (Claude doc,
in Swedish, 2026-12-13), decision 6 of the mobile layout proposal
(`2026-12-13-mobile-layout.md`).

## 1. Decisions

1. **Offline scope.** Only recording a protocol works without a network: marks, notes, good
   and bad points, the general comment and the written score, for gradings where the user is
   an examiner. Every other page says the app is offline.
2. **Dependencies** (approved): `vite-plugin-pwa` with its Workbox peers (`workbox-build`,
   `workbox-window`), `@tanstack/react-query-persist-client`,
   `@tanstack/query-async-storage-persister` and `idb-keyval`.
3. **Sync.** The queue is sent when the app is open and has a network, on every device. No
   Background Sync: Safari on iOS does not have it.
4. **Install.** An "Install the app" item in the user menu and a help article. No automatic
   banner.
5. **Data on the device.**
   - Only gradings where the user is an examiner, from the day before to the day after.
   - Synced data is removed at sign-out and three days after the grading.
   - Unsynced changes are never removed automatically.
6. **New versions.** The app asks the user to reload. It never reloads by itself.
7. **Flag.** Installation ships without a flag; the offline protocol is behind
   `offline-protocols` until it has been tried at a real grading.

Answers to the open questions (2026-12-13):

- **Network.** It is rarely missing, but when it is, it can be missing for a long time. The
  queue must hold a whole grading.
- **Devices.** Examiners use a computer or a tablet and never share one. Stage 4 tries a
  tablet and a computer.
- **Privacy notice.** It does not need to mention protocol data on the examiner's device.

## 2. Global constraints

- The service worker never caches `/api/*`, `/api/auth/*` or `/.well-known/*`; navigations to
  them are never answered with `index.html`.
- `sw.js`, `registerSW.js` and `manifest.webmanifest` are served with `Cache-Control: no-cache`.
  The CSP needs no change: `worker-src` and `manifest-src` fall back to `'self'`.
- MSW's `mockServiceWorker.js` is for Storybook only and lives in `.storybook/public`, so the
  production build holds one service worker.
- The other Playwright projects block service workers (`serviceWorkers: 'block'`), so their
  network handling stays as it was; the PWA tests allow them.
- No database or contract change; the server receives the same requests as today.
- Every new string in en/sv/fi; the new help article is a draft in sv and fi, as before.

## 3. Stages

1. **Installable app:**
   - a manifest (`TaidoHub`, `standalone`, `/dashboard`, theme colours) and icons rendered
     from `logo-mark.svg` (192, 512, maskable 512, apple-touch 180);
   - a service worker caching the built app, with `index.html` as the fallback for other
     navigations;
   - "A new version is available – reload";
   - Caddy headers, and MSW out of the build;
   - "Install the app" in the user menu (the browser's prompt where it has one, the help
     article otherwise) and the help article;
   - Playwright: the manifest, the service worker, and a start without a network.
   - Found while testing: offline, the app's boot request for the feature flags waits for the
     network, so the app loaded for ever. The boot now says the app is offline and carries on
     by itself when the network is back (`app/router/boot.tsx`).
2. **Starting without a network:**
   - the sign-in guard accepts the last known session for the protocol pages when the server
     cannot be reached;
   - other pages say the app is offline;
   - an offline line in the top bar.
   - Done as: the last flag map and session in localStorage (`shared/lib/offline`; no token,
     never while impersonating, forgotten at sign-out and when the server says there is no
     session). "The server cannot be reached" also covers a 5xx, so a backend that is down
     behind Caddy counts. Besides the protocol page, the grading's own page opens offline, so an
     examiner can move between students; only uuid paths count. The `offline-protocols` flag
     (off, migration 0056) gates both; without it every signed-in page says it needs a network.
     Offline, those pages open but their data is not there yet ("not found"): stage 3 brings it.
3. **Offline protocol**, behind `offline-protocols`:
   - preparing a grading;
   - the persisted, ordered queue;
   - the status with the number of waiting changes, and rejected changes kept and shown;
   - done, approve and changing the checklist disabled offline;
   - clean-up and persistent storage;
   - Playwright with `context.setOffline`.
   - Done as: preparing a grading also **starts the examiner's own protocols** that are not
     started yet (decided 2026-12-14), since a protocol is created by the server and the marks
     need its id. What is kept is a "kept set" per grading (`shared/lib/offline/kept.ts`) of
     the grading's and its protocols' query keys, until three days after; only those queries
     and the waiting changes are written to IndexedDB, and nothing at all with the flag off.
     The persister writes at once (no throttle) and marks a change that was being sent as
     paused, so it is sent again at the next start; restored waiting changes are applied on
     top of the restored protocols. Changes wait (retry) while the server cannot be reached
     or answers 429; any other 4xx is final at once and the change is kept as rejected
     (localStorage), shown on the protocol page and in the top bar until sent again or
     discarded. Starting a protocol needs a network too. Sign-out asks first while changes
     are unsent or rejected. Each change carries the grading id, for the link to it, not an
     app version: the server's error is shown instead, which says the same.
4. **Trial at a real grading** on staging, in airplane mode, on a tablet and a computer; then
   `offline-protocols` on in production.
