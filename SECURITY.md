# Security Policy

## Reporting a vulnerability

Please **do not open a public issue** for security problems.

Report it privately through GitHub instead: go to the **Security** tab of this repository and click
**Report a vulnerability** ([direct link](https://github.com/jozeta/threat-tiger/security/advisories/new)).
Include what you found, how to reproduce it, and the impact you expect.

This is a personal project maintained in spare time. You can expect an acknowledgement within a
week. Fixes are released as soon as practical, and you'll be credited in the advisory unless you
prefer otherwise.

## Scope

Threat models describe weaknesses of real systems, so of particular interest are: script execution
through imported models, templates or images (XSS / CSP bypass), any data leaving the browser without
the user's consent, and weaknesses in the Docker image or nginx configuration in `deploy/`.

## Import from git

**☰ → Import threat model from git…** downloads one file, only when you press *Open*, from the server named in the link
you pasted (GitHub, GitHub Enterprise or GitLab API; redirects are not followed). The file is validated like any imported
model. A token typed in that dialog is used for that request only and never stored; without one, the token saved for that
server in Settings → Sync is used after you enter its passphrase, and only if the file cannot be read without a token.

**Browse a repository** (in the same dialog) lists the repository's branches, files or a GitHub user's public repositories and reads
up to 25 JSON files to find models, only when you press *Browse* and only from the server you entered. The same token rules apply.

## Import a diagram

**☰ → Import diagram…** reads the file in the browser; nothing is sent. Files are untrusted: XML goes through `DOMParser`
(a DOCTYPE is dropped first, no external entities), labels are reduced to plain text, PNG text chunks are only unpacked for
the keywords a diagram uses, all unpacking for one file shares a 20 MB budget, and shapes, connections and cells are capped.
The result is validated by `normalizeSession` like any imported model. *Copy prompt* only copies text to the clipboard.

## Git sync (GitHub / GitLab)

Git sync is off until you set it up under **☰ → Settings…**. Then, and only when you press the sync button,
the model is sent to and loaded from the server you entered (GitHub, GitLab, or a self-hosted instance). The branch list and
file browser in Settings → Sync and the switch menu next to the sync button contact that server only when you press them;
switching only loads models you connected or synced before (the list is kept in this browser, `git_sync_targets`).

- The access token is stored in this browser's localStorage **encrypted** with AES-GCM; the key is derived
  from your passphrase with PBKDF2-SHA-256 (310,000 iterations) and bound to the server address. The
  passphrase is never stored; the unlocked token is kept in memory only until the page is closed.
- The model and its exports contain the sync settings (service, server, repository, branch, file), never the token.
- A loaded repository file is treated like any imported model (validated, never rendered as markup).
- A model can name a sync target, but nothing is sent until you confirm that exact target (server, repository,
  branch, file, and the readable copy's kind and file name) with **Connect** in this browser; loading the
  repository copy never changes the target or the readable copy settings.
- The optional readable copy (a Markdown file, `README.md` by default) is generated from the model with every
  value Markdown-escaped, overwrites the file of that name, and is never read back.
- To allow self-hosted servers, the page's Content-Security-Policy permits `connect-src https:`. The app itself
  only connects to the server in your sync settings; the wider policy means a script injection bug could reach any
  https host, so reports about escaping bugs are especially welcome.
- Use a token limited to the one repository (GitHub fine-grained token with Contents: Read and write; GitLab
  project access token), and keep the repository private.

## Live status

Live status is off until you turn it on (**☰ → View → Live status**, or **Settings → Live status**); the switch,
the refresh interval and the hosts you allowed are kept in this browser only. When it is on, the browser contacts:

- each **status source** in the model (a Google Sheet, CSV or JSON address): a `GET` request for that address;
- for a **Web** check, the address you entered (`GET`; if the server does not allow CORS, a second `no-cors` `GET`
  that only tells whether it answered); for a **Reachability** check, a `HEAD` request to it;
- for a **DNS** check, the DNS-over-HTTPS service you chose (Cloudflare `cloudflare-dns.com` or Google `dns.google`),
  which receives the **host name** being looked up. Approval is per provider **and** name (for example
  `cloudflare-dns.com/api.example.com`), so a model cannot send other names to a provider you allowed once.

Requests carry no cookies or credentials (`credentials: 'omit'`), no referrer, and are not cached; the browser's IP
address and user agent are visible to each host, as with any request. **Redirects are not followed**
(`redirect: 'manual'`), so a source, DNS or readable Web request never reaches a host you did not allow: a source that
redirects reports an error (Google's "Publish to web" CSV links redirect to `googleusercontent.com`, so use the
sheet's share link instead), and a Web check counts a redirect as "up". The one exception is the reply-less `no-cors`
request of a Reachability or non-CORS Web check, for which browsers require redirects to be followed; its reply cannot
be read and it carries no cookies. Addresses must be `https://` without a user name or password;
plain `http://` stays blocked by the Content-Security-Policy, which is unchanged (`connect-src https:`).

- **Nothing is contacted before you allow its host in this browser.** The first time a host is needed, Settings →
  Live status lists it and asks; allowed hosts are stored under `threat_tiger_live_approved` and removed by
  "Forget all allowed hosts" or "Clear all data in this browser". A model from someone else can name any host,
  but it cannot make the browser contact one you have not allowed; until then its shapes show a grey "waiting
  for approval" dot.
- **Files on the app's own site need no approval.** A status source may also be a path next to the app (for
  example `samples/status-servers.csv`, or a full address on the app's own origin, which is stored as its path).
  Only a safe path is accepted (letters, digits, `. _ ~ % -`, `/` and an optional query; no `..`, no scheme, no
  `//`, at most 300 characters), it is resolved against the page's own address and must stay on its origin, so
  the request goes nowhere the page itself did not come from (`connect-src 'self'`). Opened as a `file://` page,
  such a source reports an error instead of being read.
- **Build from status file** (☰ → Model) and **Test check** (Properties → Status check) fetch with the same rules:
  host approval first (same-origin files exempt), no cookies, no redirects, 2 MB, a timeout. Test check works with
  live status off but only runs when you press it. A status file is untrusted: names, groups and descriptions are
  plain text and clipped, at most 200 rows and 500 connections, colours `#rgb`/`#rrggbb`, icons Bootstrap icon
  names, unknown types and connections are skipped with a warning shown before anything is built.
- Sources and rules are part of the model and its exports; **results are not**: they stay in memory in the open
  tab and never reach the model, undo history, History snapshots or JSON exports. A PNG export or print shows
  the colours on screen at that moment. A change of state (for example up → down) is written to the activity log.
- Everything read from a source is untrusted: CSV and JSON are parsed as data, values are only shown as text,
  replies over 2 MB are refused, and every model field (addresses, columns, rule values, colours `#rrggbb` only,
  icons as Bootstrap icon names, labels) is validated on import.
- Review mode freezes the layout only, so status rules and sources stay editable in it (like other properties
  and the git sync settings).

## Supported versions

Only the latest version on the `main` branch receives security fixes.
