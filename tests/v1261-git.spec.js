// Git browser, branch list, repository browser and the switch menu: regression tests for the 1.26.1 fixes.
// Every git server is faked with page.route; anything else outside the test server is aborted.
const crypto = require('node:crypto');
const { test } = require('@playwright/test');
const { openApp, demoSession, openSettingsTab, clickControl, expect } = require('./helpers');

const TOKEN = 'ghp_TESTTOKEN0123456789'; // secret-scan:allow
const sha = (t) => { const b = Buffer.from(t); return crypto.createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex'); };
const model = (title, name, extra = {}) => JSON.stringify({ appVersion: '1.25.0', schemaVersion: 1, projectTitle: title, elements: [{ id: 'n1', type: 'process', name, x: 0, y: 0, width: 200, height: 80, ...extra }], flows: [], threats: [] }, null, 2);
const CORS = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'link, x-ratelimit-remaining' };
const fileJson = (text) => ({ json: { sha: sha(text), encoding: 'base64', content: Buffer.from(text).toString('base64') } });

/**
 * Fakes git servers. handler(url, req) → { status, json, headers, delay } or null (404). Records "<host><path><search>".
 */
async function fakeServers(page, handler) {
  const calls = [];
  await page.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, r => r.abort());
  for (const host of ['https://api.github.com/**', 'https://gitlab.com/**', 'https://code.example.com/**']) {
    await page.route(host, async (route) => {
      const req = route.request(), url = new URL(req.url());
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...CORS, 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, PUT, POST, OPTIONS' } });
      calls.push(`${url.host}${url.pathname}${url.search}`);
      const r = await handler(url, req);
      if (!r) return route.fulfill({ status: 404, headers: CORS, json: { message: 'Not Found' } });
      if (r.delay) await new Promise(res => setTimeout(res, r.delay));
      return route.fulfill({ status: r.status || 200, headers: { ...CORS, ...(r.headers || {}) }, json: r.json });
    });
  }
  return calls;
}
const gh = (target) => ({ provider: 'github', host: 'https://api.github.com', repo: 'acme/models', branch: 'main', path: target });

// Bug 2: the image question after "Switch anyway" was ignored (the shared dialog was still closing) → "Did not import".
test('switch with unsynced changes to a model with outside images asks about the images as well', async ({ page }) => {
  const files = new Map([['pay.json', model('Payments', 'Pay')], ['img.json', model('Images', 'Img', { imageUrl: 'https://img.example.com/a.png' })]]);
  await fakeServers(page, (url) => {
    const m = url.pathname.match(/^\/repos\/acme\/models\/contents\/(.+)$/);
    const f = m && files.get(decodeURIComponent(m[1]));
    return f ? fileJson(f) : null;
  });
  await openApp(page, { session: demoSession() });
  await page.evaluate(([a, b]) => {
    app.gitTokens.set('github https://api.github.com', 'tok');
    app.approveGitTarget(a); app.approveGitTarget(b);
    app.state.projectTitle = 'Local work';
    app.state.gitSync = b; app.recordGitTarget(b);
    app.state.gitSync = a; app.recordGitTarget(a);
    app.saveSessionToLocalStorage(); app.renderGitSyncButton();
  }, [gh('pay.json'), gh('img.json')]);
  await page.click('#btn-git-targets');
  await page.locator('#git-targets-menu [data-target-key]').filter({ hasText: 'img.json' }).click();
  await expect(page.locator('#modal-confirm-delete-title')).toHaveText('Switch without syncing?');
  await page.click('#btn-confirm-delete');
  await expect(page.locator('#modal-confirm-delete.show #modal-confirm-delete-title')).toHaveText('Load images from other websites?');
  await page.click('#btn-confirm-cancel');   // import without them
  await expect.poll(() => page.evaluate(() => [app.state.projectTitle, app.state.gitSync && app.state.gitSync.path])).toEqual(['Images', 'img.json']);
});

test('confirmAction waits for a closing dialog before it shows the next one', async ({ page }) => {
  await openApp(page, { session: demoSession() });
  const out = page.evaluate(() => new Promise(resolve => {
    const log = [];
    app.confirmAction({ title: 'First', body: '', onConfirm: () => {
      log.push('first');
      app.confirmAction({ title: 'Second', body: '', onConfirm: () => { log.push('second'); resolve(log); }, onCancel: () => resolve([...log, 'second cancelled']), onDismiss: () => resolve([...log, 'second dismissed']) });
    } });
    setTimeout(() => document.getElementById('btn-confirm-delete').click(), 400);
    setTimeout(() => {
      const el = document.getElementById('modal-confirm-delete');
      if (!el.classList.contains('show')) { resolve([...log, 'second not shown']); return; }
      document.getElementById('btn-confirm-delete').click();
    }, 1500);
  }));
  expect(await out).toEqual(['first', 'second']);
});

// Bug 4: a slow reply for repository A was shown after the user typed repository B, or after Settings was closed.
test('Settings → Browse and Branches drop a slow answer for a repository that is no longer typed', async ({ page }) => {
  await fakeServers(page, (url) => {
    if (url.pathname === '/repos/acme/a/git/trees/main') return { delay: 1200, json: { tree: [{ path: 'only-in-a.json', type: 'blob' }], truncated: false } };
    if (url.pathname === '/repos/acme/a/branches') return { delay: 1200, json: [{ name: 'a-branch' }] };
    return null;
  });
  await openApp(page, { session: demoSession() });
  await openSettingsTab(page, 'sync');
  await page.fill('#git-repo', 'acme/a');
  await page.click('#btn-git-browse');
  await page.waitForTimeout(200);
  await page.fill('#git-repo', 'acme/b');
  await page.waitForTimeout(1500);
  await expect(page.locator('#git-browse-list button')).toHaveCount(0);
  await expect(page.locator('#git-browse-status')).not.toContainText('JSON file');
  // Branches: same.
  await page.fill('#git-repo', 'acme/a');
  await page.click('#btn-git-branches');
  await page.waitForTimeout(200);
  await page.fill('#git-repo', 'acme/b');
  await page.waitForTimeout(1500);
  await expect(page.locator('#git-branch-list option')).toHaveCount(0);
  await expect(page.locator('#git-browse-status')).not.toContainText('branch');
  // Close Settings while browsing; the answer must not be waiting when it opens again.
  await page.fill('#git-repo', 'acme/a');
  await page.click('#btn-git-browse');
  await page.waitForTimeout(200);
  await page.keyboard.press('Escape');
  await expect(page.locator('#modal-settings')).toBeHidden();
  await page.waitForTimeout(1500);
  await page.evaluate(() => app.openSettings('sync'));
  await expect(page.locator('#modal-settings')).toBeVisible();
  await expect(page.locator('#git-browse-list button')).toHaveCount(0);
  await expect(page.locator('#git-browse-status')).toHaveText('');
});

// Bug 8: GitLab's file list stopped at 1000 entries without saying so.
test('Settings → Browse on GitLab says when the list is cut off', async ({ page }) => {
  await fakeServers(page, (url) => {
    if (url.pathname.endsWith('/repository/tree')) { const p = Number(url.searchParams.get('page')); return { json: Array.from({ length: 100 }, (_, i) => ({ path: `f${p}/m${i}.json`, type: 'blob' })) }; }
    return null;
  });
  await openApp(page, { session: demoSession() });
  await openSettingsTab(page, 'sync');
  await page.selectOption('#git-provider', 'gitlab');
  await page.fill('#git-host', 'https://gitlab.com');
  await page.fill('#git-repo', 'grp/proj');
  await page.click('#btn-git-browse');
  await expect(page.locator('#git-browse-status')).toContainText('too large to list completely');
});

// Bug 9: on a self-hosted server every GitLab failure fell back to GitHub Enterprise and hid GitLab's own error.
test('Import → Browse on a self-hosted server shows the GitLab error and tries GitHub Enterprise only after a 404', async ({ page }) => {
  let gitlab401 = true;
  const calls = await fakeServers(page, (url) => {
    if (url.host !== 'code.example.com') return null;
    if (url.pathname.startsWith('/api/v4/')) return gitlab401 ? { status: 401, json: { message: '401 Unauthorized' } } : null;
    if (url.pathname === '/api/v3/repos/acme/models') return { json: { default_branch: 'main' } };
    if (url.pathname === '/api/v3/repos/acme/models/git/trees/main') return { json: { tree: [], truncated: false } };
    return null;
  });
  await openApp(page, { session: demoSession() });
  await clickControl(page, '#btn-import-git');
  await page.fill('#git-import-repo', 'https://code.example.com/team/sub/proj');
  await page.click('#btn-git-import-browse');
  await expect(page.locator('#git-import-status')).toContainText('rejected the access token');
  expect(calls.some(c => c.includes('/api/v3/'))).toBe(false);
  await page.fill('#git-import-repo', 'https://code.example.com/acme/models');
  await page.click('#btn-git-import-browse');
  await expect(page.locator('#git-import-status')).toContainText('rejected the access token');
  expect(calls.some(c => c.includes('/api/v3/'))).toBe(false);
  // GitLab says 404 for a two-part path: that may be GitHub Enterprise.
  gitlab401 = false;
  await page.click('#btn-git-import-browse');
  await expect(page.locator('#git-import-status')).toContainText('No Threat Tiger models found in acme/models (main)');
  expect(calls.some(c => c.includes('/api/v3/repos/acme/models'))).toBe(true);
  // A three-part path that GitLab does not know is not GitHub: GitLab's own message.
  calls.length = 0;
  await page.fill('#git-import-repo', 'https://code.example.com/team/sub/proj');
  await page.click('#btn-git-import-browse');
  await expect(page.locator('#git-import-status')).toContainText('team/sub/proj');
  expect(calls.some(c => c.includes('/api/v3/'))).toBe(false);
});

// Bug 16: two quick switches both ran and the slower, older one won.
test('a second switch while one is running is ignored', async ({ page }) => {
  const files = new Map([['pay.json', model('Payments', 'Pay')], ['b.json', model('Bee', 'B')], ['c.json', model('Cee', 'C')]]);
  let reads = 0;
  await fakeServers(page, (url) => {
    const m = url.pathname.match(/contents\/(.+)$/);
    if (!m) return null;
    reads++;
    return { delay: m[1] === 'b.json' ? 400 : 100, ...fileJson(files.get(decodeURIComponent(m[1]))) };
  });
  await openApp(page, { session: demoSession() });
  const out = await page.evaluate(async ([p, b, c]) => {
    app.gitTokens.set('github https://api.github.com', 'tok');
    [p, b, c].forEach(t => app.approveGitTarget(t));
    app.state.gitSync = p; app.saveSessionToLocalStorage();
    app.writeGitSyncState(p, { remoteId: 'x', hash: await app.gitModelHash(app.state) });
    await Promise.all([app.switchGitTarget(b), app.switchGitTarget(c)]);
    return [app.state.projectTitle, app.state.gitSync.path, app.gitSyncBusy];
  }, [gh('pay.json'), gh('b.json'), gh('c.json')]);
  expect(out).toEqual(['Bee', 'b.json', false]);
  expect(reads).toBe(1);
});

// Bug 17: Open did nothing while Browse was still reading files.
test('Import → Open is disabled while Browse is reading the repository', async ({ page }) => {
  await fakeServers(page, (url) => {
    if (url.pathname === '/repos/acme/models') return { json: { default_branch: 'main' } };
    if (url.pathname === '/repos/acme/models/git/trees/main') return { json: { tree: [{ path: 'm1.json', type: 'blob' }, { path: 'm2.json', type: 'blob' }], truncated: false } };
    if (url.pathname.includes('/contents/')) return { delay: 600, ...fileJson(model('T', 'x')) };
    return null;
  });
  await openApp(page, { session: demoSession() });
  await clickControl(page, '#btn-import-git');
  await page.fill('#git-import-repo', 'acme/models');
  await page.click('#btn-git-import-browse');
  await expect(page.locator('#git-import-status')).toContainText('Looking for threat models');
  await expect(page.locator('#btn-git-import-go')).toBeDisabled();
  await expect(page.locator('#git-import-status')).toContainText('2 threat models');
  await expect(page.locator('#btn-git-import-go')).toBeEnabled();
});

// Bug 18: addresses with .git, /tree/<branch>, /blob/<branch>/…, /-/tree/<branch>, or a user's page.
test('Import → Browse understands .git, branch links and a GitHub user page', async ({ page }) => {
  const calls = await fakeServers(page, (url) => {
    if (url.pathname === '/repos/acme/models') return { json: { default_branch: 'main' } };
    if (url.pathname.startsWith('/repos/acme/models/git/trees/')) return { json: { tree: [], truncated: false } };
    if (url.pathname === '/users/acme/repos') return { json: [{ full_name: 'acme/models', default_branch: 'main' }] };
    if (url.pathname === '/api/v4/projects/grp%2Fproj/repository/tree') return { json: [] };
    if (url.pathname === '/api/v4/projects/grp%2Fproj') return { json: { default_branch: 'main' } };
    return null;
  });
  await openApp(page, { session: demoSession() });
  await clickControl(page, '#btn-import-git');
  const browse = async (input, status) => {
    calls.length = 0;
    await page.fill('#git-import-repo', input);
    await page.click('#btn-git-import-browse');
    await expect(page.locator('#git-import-status')).toContainText(status);
    return [...calls];
  };
  let c = await browse('https://github.com/acme/models.git', 'No Threat Tiger models found in acme/models (main)');
  expect(c.some(x => x.includes('models.git'))).toBe(false);
  c = await browse('https://github.com/acme/models/tree/dev', 'acme/models (dev)');
  expect(c).toContain('api.github.com/repos/acme/models/git/trees/dev?recursive=1');
  c = await browse('https://github.com/acme/models/blob/dev/x/y.json', 'acme/models (dev)');
  expect(c).toContain('api.github.com/repos/acme/models/git/trees/dev?recursive=1');
  c = await browse('https://gitlab.com/grp/proj/-/tree/dev', 'grp/proj (dev)');
  expect(c.some(x => x.includes('ref=dev'))).toBe(true);
  c = await browse('https://gitlab.com/grp/proj.git', 'grp/proj (main)');
  await browse('https://github.com/acme', '1 repository: choose one.');
});

// Bug 19: branches and a user's repositories stopped at 100; Import → Browse ignored a cut-off file list.
test('branch and repository lists follow the next pages, and Import → Browse says when the file list is cut off', async ({ page }) => {
  const nextHeader = (path, page_) => ({ link: `<https://api.github.com${path}?per_page=100&page=${page_}>; rel="next"` });
  const calls = await fakeServers(page, (url) => {
    const pg = Number(url.searchParams.get('page') || 1);
    if (url.pathname === '/repos/acme/models/branches') return pg === 1 ? { json: Array.from({ length: 100 }, (_, i) => ({ name: `b${i}` })), headers: nextHeader(url.pathname, 2) } : { json: [{ name: 'last' }] };
    if (url.pathname === '/users/acme/repos') return pg === 1 ? { json: Array.from({ length: 100 }, (_, i) => ({ full_name: `acme/r${i}`, default_branch: 'main' })), headers: nextHeader(url.pathname, 2) } : { json: [{ full_name: 'acme/models', default_branch: 'main' }] };
    if (url.pathname === '/repos/acme/models') return { json: { default_branch: 'main' } };
    if (url.pathname.startsWith('/repos/acme/models/git/trees/')) return { json: { tree: [], truncated: true } };
    return null;
  });
  await openApp(page, { session: demoSession() });
  await openSettingsTab(page, 'sync');
  await page.fill('#git-repo', 'acme/models');
  await page.click('#btn-git-branches');
  await expect(page.locator('#git-branch-list option')).toHaveCount(101);
  await page.keyboard.press('Escape');
  await expect(page.locator('#modal-settings')).toBeHidden();
  await clickControl(page, '#btn-import-git');
  await page.fill('#git-import-repo', 'acme');
  await page.click('#btn-git-import-browse');
  await expect(page.locator('#git-import-list button')).toHaveCount(101);
  await page.locator('#git-import-list button').filter({ hasText: 'acme/models' }).click();
  await expect(page.locator('#git-import-status')).toContainText('too large to list completely');
  expect(calls.filter(c => c.startsWith('api.github.com/users/acme/repos')).length).toBe(2);
});

test('a long branch list that is cut off still offers the default branch', async ({ page }) => {
  await fakeServers(page, (url) => {
    const pg = Number(url.searchParams.get('page') || 1);
    if (url.pathname === '/repos/acme/models/branches') return { json: Array.from({ length: 100 }, (_, i) => ({ name: `p${pg}-${i}` })), headers: { link: `<https://api.github.com/repos/acme/models/branches?per_page=100&page=${pg + 1}>; rel="next"` } };
    if (url.pathname === '/repos/acme/models') return { json: { default_branch: 'trunk' } };
    return null;
  });
  await openApp(page, { session: demoSession() });
  await openSettingsTab(page, 'sync');
  await page.fill('#git-repo', 'acme/models');
  await page.click('#btn-git-branches');
  await expect(page.locator('#git-browse-status')).toContainText('type the name');
  const values = await page.locator('#git-branch-list option').evaluateAll(o => o.map(x => x.value));
  expect(values).toContain('trunk');
  expect(values.length).toBe(1001);
});

test('a next-page link to another host is not followed', async ({ page }) => {
  const calls = await fakeServers(page, (url) => {
    if (url.pathname === '/repos/acme/models/branches') return { json: [{ name: 'main' }], headers: { link: '<https://code.example.com/steal?page=2>; rel="next"' } };
    return null;
  });
  await openApp(page, { session: demoSession() });
  await openSettingsTab(page, 'sync');
  await page.fill('#git-repo', 'acme/models');
  await page.fill('#git-token', TOKEN);
  await page.click('#btn-git-branches');
  await expect(page.locator('#git-branch-list option')).toHaveCount(1);
  expect(calls.some(c => c.startsWith('code.example.com'))).toBe(false);
});

// GitHub's "Get a tree" takes a branch name; a "/" in it stays a path separator.
test('the file list of a branch with "/" in its name asks for that branch', async ({ page }) => {
  const calls = await fakeServers(page, (url) => url.pathname.startsWith('/repos/acme/models/git/trees/') ? { json: { tree: [], truncated: false } } : null);
  await openApp(page, { session: demoSession() });
  await openSettingsTab(page, 'sync');
  await page.fill('#git-repo', 'acme/models');
  await page.fill('#git-branch', 'release/1.0');
  await page.click('#btn-git-browse');
  await expect(page.locator('#git-browse-status')).toContainText('Branch release/1.0');
  expect(calls).toContain('api.github.com/repos/acme/models/git/trees/release/1.0?recursive=1');
});

// Bug 20a: a token saved but locked was ignored and the user was told to enter one.
test('listing a private repository with a saved but locked token says how to unlock it', async ({ page }) => {
  await fakeServers(page, () => null);   // everything 404, as GitHub answers for private repositories without a token
  await openApp(page, { session: demoSession() });
  await page.evaluate(() => localStorage.setItem('git_sync_secrets', JSON.stringify({ 'github https://api.github.com': { v: 1, salt: 'x', iv: 'x', data: 'x' } })));
  await openSettingsTab(page, 'sync');
  await page.fill('#git-repo', 'acme/models');
  await page.click('#btn-git-branches');
  await expect(page.locator('#git-browse-status')).toContainText('A token is saved for this server but locked');
  await page.click('#btn-git-browse');
  await expect(page.locator('#git-browse-status')).toContainText('A token is saved for this server but locked');
  await page.keyboard.press('Escape');
  await expect(page.locator('#modal-settings')).toBeHidden();
  await clickControl(page, '#btn-import-git');
  await page.fill('#git-import-repo', 'acme/models');
  await page.click('#btn-git-import-browse');
  await expect(page.locator('#git-import-status')).toContainText('A token is saved for this server but locked');
});

// Bug 20b: a server error while reading the files was reported as "no models found".
test('Import → Browse reports a server error while reading the files', async ({ page }) => {
  await fakeServers(page, (url) => {
    if (url.pathname === '/repos/acme/models') return { json: { default_branch: 'main' } };
    if (url.pathname === '/repos/acme/models/git/trees/main') return { json: { tree: [{ path: 'threat-model.json', type: 'blob' }], truncated: false } };
    if (url.pathname.includes('/contents/')) return { status: 502, json: { message: 'Bad Gateway' } };
    return null;
  });
  await openApp(page, { session: demoSession() });
  await clickControl(page, '#btn-import-git');
  await page.fill('#git-import-repo', 'acme/models');
  await page.click('#btn-git-import-browse');
  await expect(page.locator('#git-import-status')).toContainText('502');
  await expect(page.locator('#git-import-status')).not.toContainText('No Threat Tiger models');
});

// Bug 20c: names that cannot be synced were listed and then failed at Connect.
test('branches and files the app cannot sync are left out, and the status says so', async ({ page }) => {
  await fakeServers(page, (url) => {
    if (url.pathname === '/repos/acme/models/branches') return { json: [{ name: 'main' }, { name: 'feature/ä' }, { name: 'with space' }] };
    if (url.pathname.startsWith('/repos/acme/models/git/trees/')) return { json: { tree: [{ path: 'ok.json', type: 'blob' }, { path: 'bad!.json', type: 'blob' }, { path: 'dir(1)', type: 'tree' }, { path: 'good', type: 'tree' }], truncated: false } };
    if (url.pathname === '/users/acme/repos') return { json: [{ full_name: 'acme/odd', default_branch: 'ü' }] };
    return null;
  });
  await openApp(page, { session: demoSession() });
  await openSettingsTab(page, 'sync');
  await page.fill('#git-repo', 'acme/models');
  await page.click('#btn-git-branches');
  await expect(page.locator('#git-browse-status')).toContainText('2 branches with other characters are not listed');
  expect(await page.locator('#git-branch-list option').evaluateAll(o => o.map(x => x.value))).toEqual(['main']);
  await page.click('#btn-git-browse');
  await expect(page.locator('#git-browse-list')).toBeVisible();
  const items = await page.locator('#git-browse-list button').allTextContents();
  expect(items).toEqual(['/ (top of the repository)', 'good/', 'ok.json']);
  await expect(page.locator('#git-browse-status')).toContainText('2 with other characters are not listed');
  await page.keyboard.press('Escape');
  await expect(page.locator('#modal-settings')).toBeHidden();
  await clickControl(page, '#btn-import-git');
  await page.fill('#git-import-repo', 'acme');
  await page.click('#btn-git-import-browse');
  await page.locator('#git-import-list button').filter({ hasText: 'acme/odd' }).click();
  await expect(page.locator('#git-import-status')).toContainText('The branch name "ü" has characters');
});

// Bug 20d: a rejected token stayed cached after a failed switch.
test('a switch the server refuses with 401 forgets the token for this page', async ({ page }) => {
  await fakeServers(page, (url) => url.pathname.includes('/contents/') ? { status: 401, json: { message: 'Bad credentials' } } : null);
  await openApp(page, { session: demoSession() });
  const has = await page.evaluate(async ([p, b]) => {
    app.gitTokens.set('github https://api.github.com', 'tok');
    app.approveGitTarget(p); app.approveGitTarget(b);
    app.state.gitSync = p; app.saveSessionToLocalStorage();
    app.writeGitSyncState(p, { remoteId: 'x', hash: await app.gitModelHash(app.state) });
    await app.switchGitTarget(b);
    return app.gitTokens.has('github https://api.github.com');
  }, [gh('pay.json'), gh('b.json')]);
  expect(has).toBe(false);
});

// Review of 1.26.1: branch links whose branch name has "/" and branch links on GitHub Enterprise.
test('Import → Browse resolves a branch link whose branch name contains "/"', async ({ page }) => {
  const calls = await fakeServers(page, (url) => {
    if (url.pathname === '/repos/acme/models') return { json: { default_branch: 'main' } };
    if (url.pathname === '/repos/acme/models/branches') return { json: [{ name: 'main' }, { name: 'release' }, { name: 'release/2.0' }] };
    if (url.pathname === '/repos/acme/models/git/trees/release/2.0') return { json: { tree: [], truncated: false } };
    if (url.pathname === '/api/v4/projects/grp%2Fproj') return { json: { default_branch: 'main' } };
    if (url.pathname === '/api/v4/projects/grp%2Fproj/repository/branches') return { json: [{ name: 'main' }, { name: 'feature/login' }] };
    if (url.pathname === '/api/v4/projects/grp%2Fproj/repository/tree') return { json: [] };
    return null;
  });
  await openApp(page, { session: demoSession() });
  await clickControl(page, '#btn-import-git');
  const browse = async (input, status) => {
    calls.length = 0;
    await page.fill('#git-import-repo', input);
    await page.click('#btn-git-import-browse');
    await expect(page.locator('#git-import-status')).toContainText(status);
    return [...calls];
  };
  let c = await browse('https://github.com/acme/models/tree/release/2.0', 'acme/models (release/2.0)');
  expect(c).toContain('api.github.com/repos/acme/models/git/trees/release/2.0?recursive=1');
  c = await browse('https://github.com/acme/models/blob/release/2.0/models/a.json', 'acme/models (release/2.0)');
  c = await browse('https://gitlab.com/grp/proj/-/tree/feature/login/docs', 'grp/proj (feature/login)');
  expect(c.some(x => x.includes('ref=feature%2Flogin') || x.includes('ref=feature/login'))).toBe(true);
});

test('Import → Browse falls back to GitHub Enterprise for a branch link too', async ({ page }) => {
  const calls = await fakeServers(page, (url) => {
    if (url.host !== 'code.example.com') return null;
    if (url.pathname === '/api/v3/repos/acme/models') return { json: { default_branch: 'main' } };
    if (url.pathname === '/api/v3/repos/acme/models/git/trees/dev') return { json: { tree: [], truncated: false } };
    return null;   // GitLab's /api/v4 answers 404
  });
  await openApp(page, { session: demoSession() });
  await clickControl(page, '#btn-import-git');
  await page.fill('#git-import-repo', 'https://code.example.com/acme/models/tree/dev');
  await page.click('#btn-git-import-browse');
  await expect(page.locator('#git-import-status')).toContainText('acme/models (dev)');
  expect(calls).toContain('code.example.com/api/v3/repos/acme/models/git/trees/dev?recursive=1');
});
