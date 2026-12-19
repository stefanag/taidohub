# TaidoHub on Hetzner: staging and production

Two servers in Helsinki, one per environment. Each runs the same three containers with Docker Compose:

| Container | What | Exposed |
| --- | --- | --- |
| `web` | Caddy: TLS, the SPA, and a reverse proxy to `app` | Ports 80 and 443 |
| `app` | NestJS backend, including better-auth and the MCP server | No, internal only |
| `db` | PostgreSQL 18 | Only on the server's `127.0.0.1` (reach it through an SSH tunnel) |

Each environment is a single origin: `https://www.taidohub.se` and `https://staging.taidohub.se`.
Caddy sends `/api/*` and `/.well-known/oauth-*` to the backend, serves uploaded public files at
`/files/*` from the `uploads` volume, and everything else to the SPA. On
production, Caddy also answers `taidohub.se` and redirects every request there to
`https://www.taidohub.se`.

**Backups:** `pg_dump` and a tar of the uploaded files every night and before every deploy,
encrypted and sent to a Hetzner Storage Box with restic. Hetzner Backup also takes a daily snapshot of the whole production server.

**Deploys:** GitHub Actions builds two images per environment, pushes them to GitHub Container
Registry (GHCR) and runs `deploy.sh` on the server over SSH. Staging deploys automatically when CI
passes on `main`; production is a manual run that needs a reviewer's approval.

**Both servers run.** The first staging server was turned into production on 2026-12-07 with
[PROMOTE-STAGING-TO-PRODUCTION.md](PROMOTE-STAGING-TO-PRODUCTION.md); a new staging server was set up
afterwards as in that runbook's last section. While the repository variable `STAGING_AUTO_DEPLOY`
is `false`, staging deploys only when run by hand.

**Copies of production:** a manual, approved workflow copies production's database to staging,
pseudonymised by default (section 9).

## Cost

List prices excluding VAT, November 2026.

| Item | Per month |
| --- | --- |
| 2 × CX23 (2 vCPU, 4 GB), IPv4 included | 2 × €5.99 |
| Hetzner Backup for the production server (20% of the server price) | about €1.20 |
| Storage Box BX11 (1 TB) for backups | €3.20 |
| **Total** | **about €16** |

If CX23 cannot be ordered (Hetzner marked plans unavailable several times in 2026), the nearest
option is CPX22 in Helsinki at €16.99 per server, about €41 in total. `provision.sh` checks what can
be ordered and stops with a list if your server type is missing.

## 0. Before you start

- **Email is not wired up.** The backend only has `ConsoleEmailService`, so invites and password
  resets are written to the log and never sent. That is fine for staging; it must be solved before
  real users are invited (a separate change, with an EU-hosted SMTP provider).
- **Seeding is safe for deployed environments.** `seed.sh` creates the sysadmin and the reference
  data. The STAF club roster (real names, shared dev password) is skipped because
  `SEED_CLUB_MEMBERS` defaults to `false` when `NODE_ENV=production`, which both servers use.

## 1. Create the servers

On your own machine, with [hcloud](https://github.com/hetznercloud/cli) and `jq` installed:

```bash
cd deploy/hetzner
hcloud context use taidohub        # or: export HCLOUD_TOKEN=... (Hetzner Console › project › Security › API tokens, Read & Write)
./provision.sh                     # or: ./provision.sh staging
```

The script creates:

- the SSH key `taidohub-admin`;
- the firewall `taidohub-web` (SSH, HTTP and HTTPS from anywhere). SSH has to be reachable from
  GitHub Actions, whose runner addresses change; the servers accept SSH keys only, root login is
  off and fail2ban blocks repeated failures;
- the servers `taidohub-staging` and `taidohub-production`. Production gets Hetzner Backup and
  protection against deletion.

At the end it prints the DNS records to create.

`cloud-init.yaml` runs on first boot. It installs Docker, ufw, fail2ban, automatic security updates
and a 2 GB swapfile. It also creates the `deploy` user, with the same SSH key, and turns off root
login and passwords over SSH.

## 2. DNS

Create these records at your domain registrar:

```
www.taidohub.se        A     <production IPv4>
www.taidohub.se        AAAA  <production IPv6>
taidohub.se            A     <production IPv4>
taidohub.se            AAAA  <production IPv6>
staging.taidohub.se    A     <staging IPv4>
staging.taidohub.se    AAAA  <staging IPv6>
```

Caddy gets certificates from Let's Encrypt on first start, but only once DNS points at the server.
On production it needs one for `www.taidohub.se` and one for `taidohub.se` (for the redirect), so
both names must point at the server.

## 3. Prepare each server

```bash
ssh deploy@<ip>
cloud-init status --wait          # wait for first boot to finish
cd /opt/taidohub
```

Create `.env` from `env.example`:

```bash
nano .env                         # paste the contents of env.example
sed -i "s/^POSTGRES_PASSWORD=$/POSTGRES_PASSWORD=$(openssl rand -hex 24)/" .env
sed -i "s/^BETTER_AUTH_SECRET=$/BETTER_AUTH_SECRET=$(openssl rand -hex 32)/" .env
chmod 600 .env
```

On the production server, change:

- `SITE_DOMAIN=www.taidohub.se`
- `SITE_REDIRECT_FROM=taidohub.se`
- `ENABLE_SWAGGER=false`
- `RESTIC_REPOSITORY=sftp:storagebox:taidohub-production`

Keep both `.env` files in a password manager. Without `POSTGRES_PASSWORD` and the restic password,
the backups are useless.

GHCR packages are private by default. Log in once on each server with a personal access token that
has only `read:packages`:

```bash
echo "<token>" | docker login ghcr.io -u stefanag --password-stdin
```

## 4. GitHub Actions

1. Create a dedicated deploy key on your machine:
   `ssh-keygen -t ed25519 -f taidohub-deploy -C github-actions`.
2. Append the public key to `/home/deploy/.ssh/authorized_keys` on both servers.
3. Under Settings › Environments, create `staging` and `production` with:
   - secrets `DEPLOY_HOST` (the server's IPv4), `DEPLOY_SSH_KEY` (the contents of
     `taidohub-deploy`) and `DEPLOY_KNOWN_HOSTS` (the output of `ssh-keyscan -t ed25519 <ip>`);
   - the variable `SITE_URL`: `https://staging.taidohub.se` and `https://taidohub.se` respectively;
   - for `production`: add yourself under Required reviewers.
4. Under Settings › Secrets and variables › Actions › Variables, set the repository variable
   `DEPLOY_ENABLED=true`. Until then the Deploy workflow skips every run. The variable
   `STAGING_AUTO_DEPLOY=false` turns off only the automatic staging deploy after CI.

## 5. First deploy

1. **Staging:** push to `main`, or Actions › Deploy › Run workflow › staging. The workflow builds and
   pushes the images, copies `compose.yaml` and the scripts to `/opt/taidohub/`, runs the migrations,
   starts the app and finally checks `/api/health`, including that its `commit` is the one just
   deployed. `/api/health` answers 503 when the database does not answer, so a database that is
   down or a full disk fails the check. Once the app is healthy, `deploy.sh` removes the `app` and
   `web` images of older deploys and keeps the previous tag for `--rollback`. The images carry the commit, its date and the environment (build arguments
   `APP_COMMIT`, `APP_COMMIT_DATE`, `APP_ENVIRONMENT`); `deploy.sh` records `DEPLOYED_AT`. The app
   shows them at the bottom of the menu and under **About TaidoHub**.
2. **Create the sysadmin and the reference data**, once per environment:

   ```bash
   ssh deploy@<ip>
   /opt/taidohub/seed.sh admin@taidohub.se    # asks for a password, at least 12 characters
   ```

   It creates organisations, belt systems, classifications, techniques, patterns and the federation's
   grading requirements (STF training matrix and dan rules), but no members.
   Running it again does not duplicate anything.

   To test staging with data (for example the MCP server), add fictional demo data:

   ```bash
   SEED_DEMO_DATA=true /opt/taidohub/seed.sh admin@taidohub.se
   ```

   It also asks for one password for the demo accounts and creates "Demo Taido Club (fictional)"
   with `demo.orgadmin@example.com`, `demo.instructor@example.com` and six students
   (`demo.student1…6@example.com`), all named "(DEMO)", with gradings and some progress. The app
   refuses to do this on production.
3. **Production:** Actions › Deploy › Run workflow › production, approve, then run `seed.sh` on the
   production server.

## 6. Backups to a Storage Box

1. Order a Storage Box BX11 in Hetzner Console, preferably in Finland, and enable SSH access in its
   settings.
2. On **each** server, as root (see [Root access](#root-access)):

   ```bash
   ssh-keygen -t ed25519 -f /root/.ssh/storagebox -N ''
   cat /root/.ssh/storagebox.pub | ssh -p 23 u12345@u12345.your-storagebox.de install-ssh-key
   cat >> /root/.ssh/config <<'EOF'
   Host storagebox
     HostName u12345.your-storagebox.de
     User u12345
     Port 23
     IdentityFile /root/.ssh/storagebox
   EOF
   openssl rand -hex 32 > /root/.restic-password && chmod 600 /root/.restic-password
   set -a; source /opt/taidohub/.env; set +a
   restic init
   /opt/taidohub/backup.sh                     # first run; check the output
   systemctl enable --now taidohub-backup.timer
   ```

   Replace `u12345` with your Storage Box user. Check the `install-ssh-key` step against Hetzner's
   Storage Box documentation; it is the one step here that has not been verified.
3. Copy `/root/.restic-password` from both servers into the password manager.
4. **Practise a restore on staging** before real data exists:
   `/opt/taidohub/restore.sh --latest-offsite`, as root.

Retention is 14 daily, 8 weekly and 12 monthly snapshots. At worst one day of data is lost (RPO 24
hours). If that is not good enough later, add WAL archiving (for example WAL-G); it is not needed to
start.

## 7. Email through Brevo

Invitations, admin-triggered password resets and "Forgot password?" links are sent over SMTP
through Brevo (free tier: 300 emails a day). Without `SMTP_HOST` the app still starts, but emails
only end up in `docker compose logs app`.

1. Create an account at brevo.com and add the domain `emails.taidohub.se` (the subdomain, not
   `taidohub.se`) under **Senders, domains and dedicated IPs → Domains**. Sending from a subdomain
   keeps Brevo's reputation and DNS records apart from any other mail on `taidohub.se`.
2. Brevo shows the DNS records to add in the `taidohub.se` zone at the registrar. They look like
   this; copy the exact values from Brevo and choose the two-CNAME DKIM option if offered:

   ```
   emails                       TXT    brevo-code:<code from Brevo>
   brevo1._domainkey.emails     CNAME  b1.<value from Brevo>.dkim.brevo.com
   brevo2._domainkey.emails     CNAME  b2.<value from Brevo>.dkim.brevo.com
   _dmarc.emails                TXT    v=DMARC1; p=none; rua=mailto:admin@taidohub.se
   ```

   Most DNS editors append `.taidohub.se` to the name themselves, so enter `emails`, not
   `emails.taidohub.se`. No SPF record is needed on Brevo's shared IPs: DMARC passes through DKIM.
   Start DMARC with `p=none` and tighten it to `quarantine` once Brevo's reports look clean; the
   record covers only the subdomain.
3. Wait until Brevo marks the domain as authenticated, then add `noreply@emails.taidohub.se` as a
   sender. If Brevo asks for a code sent to that address, forward it to a real mailbox for the
   verification.
4. Under **SMTP & API → SMTP**, create an SMTP key. Put the login and key in `/opt/taidohub/.env`
   on each server (`SMTP_USER`, `SMTP_PASSWORD`), never in the repo or a workflow.
5. Restart the app: `docker compose up -d app`. Test with **Forgot password?** on the sign-in page
   and with an invitation from **Admin → Users**.

Use the same Brevo account and domain for staging and production; each server gets its own SMTP
key, so one can be revoked without affecting the other.

## 8. Google sign-in

Optional. With `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` set, the sign-in page offers "Sign in
with Google" and, while `self-registration` is on, the registration page offers "Register with
Google". Google only signs in existing accounts (linked by their verified email); a new account
can only be created from the registration page, after date of birth, federation and the platform's
texts are checked.

1. In Google Cloud Console, create a project (for example `taidohub`) and set up the **OAuth
   consent screen**: type External, app name TaidoHub, support email, authorised domain
   `taidohub.se`, links to `https://www.taidohub.se/legal/platform/privacy?audience=self_registered`
   and the terms. Scopes: only `openid`, `email` and `profile`, which need no Google review.
2. Under **Credentials → Create credentials → OAuth client ID**, create a **Web application**
   client per environment:
   - staging: authorised redirect URI `https://staging.taidohub.se/api/auth/callback/google`
   - production: `https://www.taidohub.se/api/auth/callback/google`
3. Put the client ID and secret in `/opt/taidohub/.env` on that server (`GOOGLE_CLIENT_ID`,
   `GOOGLE_CLIENT_SECRET`), never in the repo or a workflow. They take effect at the next deploy,
   or with `docker compose up -d app`.
4. Publish the consent screen (status "In production") once it works on staging; while it is in
   "Testing", only the test users listed there can sign in.
5. Mention Google as a way to sign in in the platform's privacy notice.

Signed-in users can also connect or remove Google under **Profile → Ways to sign in**, including a
Google account with another address than their TaidoHub account. Nothing to configure: the same
redirect URI is used.

## 9. Copying production to staging

**Actions › Copy production to staging › Run workflow** replaces staging's database with a copy of
production's. Choose a mode:

- **pseudonymised** (default): names, e-mail addresses, birth dates (only the year is kept),
  addresses and free text are replaced or emptied.
- **raw**: personal data is copied unchanged. Only Stefan Agnvall approves it, staging must have
  `SMTP_HOST` unset, staging's backups skip the database while it holds the copy, and after 7 days
  the copy is pseudonymised in place.

Both modes drop passwords, sessions, OAuth tokens, signing keys, MCP clients, the audit log and
pending operations. Every table and column is classified in
`apps/backend/src/infrastructure/database/copy/copy-policy.ts`, and a unit test fails when the
schema gains a column that is not.

How it runs: `export-copy.sh` on production copies the database into a throwaway Postgres container
kept in memory, cleans it there with the production app image and streams it out, followed by the
uploaded files: the public ones (belt pictures) in both modes, the private ones in a raw copy only.
The workflow pipes the stream straight into `import-copy.sh` on staging, which dumps staging's
database and files for rollback, loads the copy, migrates it with staging's image, puts staging's
feature flags back, replaces the files and starts the app. Any failure restores the dump and the
files. When a raw copy is pseudonymised after 7 days, its private files are deleted. Nothing is
stored on GitHub.

### One-time setup

1. Both servers run an image that has the copy code, and both have the scripts (any deploy after this
   change copies `export-copy.sh` and `import-copy.sh` to `/opt/taidohub`).
2. On your own machine, make three keys without a passphrase:

   ```bash
   ssh-keygen -t ed25519 -N '' -C copy-pseudonymised -f copy-pseudonymised
   ssh-keygen -t ed25519 -N '' -C copy-raw -f copy-raw
   ssh-keygen -t ed25519 -N '' -C copy-import -f copy-import
   ```

3. On **production**, as `deploy`, add two lines to `~/.ssh/authorized_keys`, each locked to one
   mode:

   ```text
   restrict,command="/opt/taidohub/export-copy.sh pseudonymised" <contents of copy-pseudonymised.pub>
   restrict,command="/opt/taidohub/export-copy.sh raw" <contents of copy-raw.pub>
   ```

4. On **staging**, as `deploy`, add one line to `~/.ssh/authorized_keys`, and the daily expiry of raw
   copies to `crontab -e`:

   ```text
   restrict,command="/opt/taidohub/import-copy.sh" <contents of copy-import.pub>
   ```

   ```text
   17 3 * * * /opt/taidohub/import-copy.sh --expire >> /opt/taidohub/copy-expire.log 2>&1
   ```

5. In GitHub, Settings › Environments, create `copy-to-staging` (required reviewers: the sysadmins)
   and `copy-to-staging-raw` (required reviewer: Stefan Agnvall). Give both the secrets
   `PRODUCTION_HOST`, `PRODUCTION_KNOWN_HOSTS`, `STAGING_HOST`, `STAGING_KNOWN_HOSTS` and
   `STAGING_COPY_KEY` (the private `copy-import`), and `PRODUCTION_COPY_KEY`: the private
   `copy-pseudonymised` in `copy-to-staging`, the private `copy-raw` in `copy-to-staging-raw`.
   Then delete the private key files from your machine.
6. Before the first run, both modes are entered in the federation's record of processing
   activities (registerförteckning).

### Each copy

1. **Raw only:** on staging, remove `SMTP_HOST` from `.env` and restart the app
   (`docker compose --env-file .env --env-file .image.env up -d app`). The import refuses otherwise.
2. Run the workflow and approve it.
3. Nobody from production can sign in to staging. Create a staging sysadmin with
   `./seed.sh <address>`, using an address that is not an account in production, and look at the
   app as a member through impersonation.
4. `/opt/taidohub/.copy-state` on staging says which kind of copy it holds and since when.

If the copy has migrations that staging's image does not, the import stops and restores staging:
deploy staging first.

## Day-to-day operations

```bash
# on the server, as deploy, in /opt/taidohub
./deploy.sh staging-3f2c1ab                               # deploy a specific tag
./deploy.sh --rollback                                    # back to the previous tag (migrations are not reverted)
docker compose --env-file .env --env-file .image.env logs -f app
docker compose --env-file .env --env-file .image.env exec db psql -U taidohub

# as root (see Root access below)
/opt/taidohub/restore.sh /var/backups/taidohub/taidohub-<timestamp>.dump   # and the .files.tar beside it

# from your machine: Postgres through an SSH tunnel, e.g. for Drizzle Studio or TablePlus
ssh -N -L 5433:127.0.0.1:5432 deploy@<ip>
# then connect to postgres://taidohub:<POSTGRES_PASSWORD>@localhost:5433/taidohub
```

### Root access

Root cannot log in over SSH, and `deploy` has no `sudo`. For the root tasks above (Storage Box
setup, restores, fail2ban), open the server in Hetzner Console, start its web console (`>_`) and log
in as `root`. Servers created with an SSH key have no root password; set one with
`hcloud server reset-password <server>` (shown once), then change it with `passwd` and keep it in
the password manager.

## Before real member data goes in

- [ ] Email works: Brevo is set up as in section 7 and an invitation and a password reset
      have been received on both servers.
- [ ] A data processing agreement (AVV) with Hetzner is signed in Hetzner Console.
- [ ] A restore from the Storage Box has been tested on staging.
- [ ] External monitoring of `https://www.taidohub.se/api/health` (for example Better Stack or
      UptimeRobot, free tier).
- [ ] `fail2ban-client status sshd`, run as root, shows the SSH jail running on both servers.
- [ ] Note: a new major PostgreSQL version later needs a dump and restore, not just a new image tag.

## What has been verified

| Part | Status |
| --- | --- |
| Backend bundle (`pnpm deploy`): build, migrate, seed and start against Postgres | Tested (Node 22, PostgreSQL 16) |
| Seed fix (`nest-cli.json` assets, `SEED_CLUB_MEMBERS`) | Typecheck, lint, unit tests |
| `compose.yaml` | Validated with `docker compose config` |
| Shell scripts | `bash -n` and shellcheck with no warnings |
| Copy scripts (`export-copy.sh`, `import-copy.sh`) and `copy-clean.cli.js` | Run end to end against two local PostgreSQL 16 databases, with a stand-in for `docker`: both modes, the SMTP refusal, the backup skip, the 7-day expiry and the rollback. With uploaded files (December 2026): public only in a pseudonymised copy, private too in a raw one, private deleted at expiry, rollback of files, a stream cut short, and a version 1 copy from an older production. Not run on the servers yet |
| `backup.sh` and `restore.sh` with uploaded files | Run with the same stand-in: the dump and the `.files.tar` pair, restore of both, and an older dump without files. Not run on the servers yet |
| Docker images | Not built yet: Docker Hub was not reachable from the environment that wrote this |
| `Caddyfile`, `cloud-init.yaml`, `provision.sh` against the Hetzner API, the workflow | Not run; YAML syntax checked |

The first real run on staging is therefore the test for the last two rows. Check in particular that
deep links (for example `/admin/users`) load and that sign-in works.
