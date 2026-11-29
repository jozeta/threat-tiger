// Git sync: branch list, file browser, finding models in a repository, and switching between saved targets (1.26.0).
// The GitHub API is faked with page.route; nothing reaches the network.
const crypto = require('node:crypto');
const { test } = require('@playwright/test');
const { openApp, demoSession, openSettingsTab, clickControl, expect } = require('./helpers');

const TOKEN = 'ghp_TESTTOKEN0123456789'; // secret-scan:allow
const PASS = 'correct horse battery';
const sha = (t) => { const b = Buffer.from(t); return crypto.createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex'); };
const model = (title, name) => JSON.stringify({ appVersion: '1.25.0', schemaVersion: 1, projectTitle: title, elements: [{ id: 'n1', type: 'process', name, x: 0, y: 0, width: 200, height: 80 }], flows: [], threats: [] }, null, 2);

async function fakeGitHub(page) {
  const files = new Map([
    ['models/pay.threat-tiger.json', model('Payments', 'Pay API')],
    ['models/shop/threat-model.json', model('Shop', 'Cart')],
    ['package.json', JSON.stringify({ name: 'x', version: '1.0.0' })],
    ['README.md', '# hi'],
  ]);
  const calls = [];
  await page.route('https://api.github.com/**', async (route) => {
    const req = route.request(), url = new URL(req.url());
    const cors = { 'access-control-allow-origin': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, PUT, OPTIONS' } });
    calls.push(`${req.method()} ${url.pathname}${url.search}`);
    const p = url.pathname;
    if (p === '/users/acme/repos') return route.fulfill({ headers: cors, json: [{ full_name: 'acme/models', default_branch: 'main', private: false, description: 'Our models' }, { full_name: 'acme/site', default_branch: 'main', private: false }] });
    if (p === '/repos/acme/models') return route.fulfill({ headers: cors, json: { default_branch: 'main', permissions: { push: true } } });
    if (p === '/repos/acme/models/branches') return route.fulfill({ headers: cors, json: [{ name: 'main' }, { name: 'dev' }, { name: 'feature/x' }] });
    if (p.startsWith('/repos/acme/models/git/trees/')) {
      const tree = [{ path: 'models', type: 'tree' }, { path: 'models/shop', type: 'tree' }, ...[...files.keys()].map(k => ({ path: k, type: 'blob' }))];
      return route.fulfill({ headers: cors, json: { tree, truncated: false } });
    }
    const m = p.match(/^\/repos\/acme\/models\/contents\/(.+)$/);
    if (m) {
      const key = decodeURIComponent(m[1]), f = files.get(key);
      if (req.method() === 'GET') return f ? route.fulfill({ headers: cors, json: { sha: sha(f), encoding: 'base64', content: Buffer.from(f).toString('base64') } }) : route.fulfill({ status: 404, headers: cors, json: { message: 'Not Found' } });
      if (req.method() === 'PUT') { const t = Buffer.from(req.postDataJSON().content, 'base64').toString('utf8'); files.set(key, t); return route.fulfill({ status: 200, headers: cors, json: { content: { sha: sha(t) } } }); }
    }
    return route.fulfill({ status: 404, headers: cors, json: { message: 'Not Found' } });
  });
  return { files, calls };
}

test('Settings → Sync lists the branches and browses folders and files', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await fakeGitHub(page);
  await openApp(page, { session: demoSession() });
  await openSettingsTab(page, 'sync');
  await page.fill('#git-repo', 'acme/models');
  await page.fill('#git-token', TOKEN);
  await page.click('#btn-git-branches');
  await expect(page.locator('#git-branch-list option')).toHaveCount(3);
  expect(await page.locator('#git-branch-list option').evaluateAll(o => o.map(x => x.value))).toEqual(['main', 'dev', 'feature/x']);
  await page.click('#btn-git-browse');
  const list = page.locator('#git-browse-list');
  await expect(list.getByRole('button', { name: /models\/pay\.threat-tiger\.json/ })).toBeVisible();
  await expect(list.getByRole('button', { name: 'README.md' })).toHaveCount(0);   // only folders and .json files
  await list.getByRole('button', { name: /models\/pay\.threat-tiger\.json/ }).click();
  await expect(page.locator('#git-path')).toHaveValue('models/pay.threat-tiger.json');
  await page.click('#btn-git-browse');
  await list.getByRole('button', { name: /^Folder models\/shop/ }).click();
  await expect(page.locator('#git-path')).toHaveValue('models/shop/threat-model.json');
});

test('Import from git: browse a repository, see only its threat models, and open one', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  const gh = await fakeGitHub(page);
  await openApp(page, { session: demoSession() });
  await clickControl(page, '#btn-import-git');
  await page.fill('#git-import-repo', 'acme/models');
  await page.click('#btn-git-import-browse');
  const list = page.locator('#git-import-list');
  await expect(list.getByRole('button')).toHaveCount(2);
  await expect(list).toContainText('Payments');
  await expect(list).toContainText('models/shop/threat-model.json');
  await expect(list).not.toContainText('package.json');
  expect(gh.calls.filter(c => c.includes('/contents/package.json')).length).toBeLessThanOrEqual(1);
  await list.getByRole('button', { name: /Shop/ }).click();
  await expect(page.locator('#modal-git-import')).toBeHidden();
  await expect.poll(() => page.evaluate(() => app.state.projectTitle)).toBe('Shop');
});

test('Import from git: a GitHub user name lists their repositories first', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await fakeGitHub(page);
  await openApp(page, { session: demoSession() });
  await clickControl(page, '#btn-import-git');
  await page.fill('#git-import-repo', 'acme');
  await page.click('#btn-git-import-browse');
  const list = page.locator('#git-import-list');
  await expect(list.getByRole('button', { name: /acme\/models/ })).toBeVisible();
  await list.getByRole('button', { name: /acme\/models/ }).click();
  await expect(list).toContainText('Payments');
});

test('several sync targets: a menu next to Sync switches between the models', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  const gh = await fakeGitHub(page);
  await openApp(page, { session: demoSession() });
  const connect = async (path) => {
    await openSettingsTab(page, 'sync');
    await page.fill('#git-repo', 'acme/models'); await page.fill('#git-branch', 'main'); await page.fill('#git-path', path);
    if (!(await page.evaluate(() => app.gitTokens.size))) { await page.fill('#git-token', TOKEN); await page.fill('#git-passphrase', PASS); await page.fill('#git-passphrase2', PASS); }
    await page.click('#btn-git-connect');
    await expect(page.locator('#modal-settings')).toBeHidden();
  };
  // Both files already exist in the repository: the first sync asks, and "Take theirs" loads them.
  const syncTakingTheirs = async () => {
    await page.click('#btn-git-sync');
    await page.click('#btn-git-take-theirs');
    await expect(page.locator('#btn-git-sync')).not.toHaveClass(/syncing/);
  };
  await connect('models/pay.threat-tiger.json');
  await syncTakingTheirs();
  await expect.poll(() => page.evaluate(() => app.state.projectTitle)).toBe('Payments');
  await connect('models/shop/threat-model.json');
  await syncTakingTheirs();
  await expect.poll(() => page.evaluate(() => app.state.projectTitle)).toBe('Shop');
  await expect(page.locator('#btn-git-targets')).toBeVisible();
  await page.click('#btn-git-targets');
  const items = page.locator('#git-targets-menu [data-target-key]');
  await expect(items).toHaveCount(2);
  await items.filter({ hasText: 'pay.threat-tiger.json' }).click();
  await expect.poll(() => page.evaluate(() => app.state.gitSync && app.state.gitSync.path)).toBe('models/pay.threat-tiger.json');
  await expect.poll(() => page.evaluate(() => app.state.projectTitle)).toBe('Payments');
  expect(gh.files.size).toBe(4);   // switching only reads
  // Unsynced changes: switching asks first, and Cancel keeps everything as it is.
  await page.evaluate(() => { app.state.scopeDefinition = 'edited, not synced'; app.saveSessionToLocalStorage(); });
  await page.click('#btn-git-targets');
  await page.locator('#git-targets-menu [data-target-key]').filter({ hasText: 'threat-model.json' }).click();
  await expect(page.locator('#modal-confirm-delete')).toContainText('Switch without syncing?');
  await expect(page.locator('#btn-confirm-delete')).toBeFocused();
  await page.click('#btn-confirm-cancel');
  await expect(page.locator('#modal-confirm-delete')).toBeHidden();
  expect(await page.evaluate(() => [app.state.projectTitle, app.state.scopeDefinition])).toEqual(['Payments', 'edited, not synced']);
});
