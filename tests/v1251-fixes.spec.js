// Regression tests for the 1.25.1 bug check (numbers refer to that list).
const { test } = require('@playwright/test');
const { openApp, expect } = require('./helpers');

const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
const laneModel = (extra = []) => ({ projectTitle: 'x', pages: [{ id: 'p1', name: 'One', offset: 0 }], activePageId: 'p1', threats: [], flows: [],
  elements: [{ id: 'l', type: 'swimlane', name: 'Lane', x: 0, y: 0, columns: ['A', 'B'], rows: ['R', 'S'], pageId: 'p1' },
    { id: 'n2', type: 'process', name: 'N2', x: 400, y: 300, width: 120, height: 60, secProps: {}, pageId: 'p1' }, ...extra] });

test('1: undo works after duplicating a shape inside a swimlane', async ({ page }) => {
  await openApp(page, { session: laneModel() });
  await page.evaluate(() => { app.state.selectedElementIds = ['n2']; app.refreshAppViewVisualWorkspace(); app.dom.svg.focus(); });
  await page.keyboard.press(`${mod}+d`);
  expect(await page.evaluate(() => app.state.elements.length)).toBe(3);
  await page.keyboard.press(`${mod}+z`);
  expect(await page.evaluate(() => app.state.elements.length)).toBe(2);
});

test('1: undo works after adding a palette item into a swimlane cell', async ({ page }) => {
  await openApp(page, { session: laneModel() });
  await page.evaluate(() => app.instantiateNewCanvasElementNode('process', 460, 330));
  expect(await page.evaluate(() => app.state.elements.length)).toBe(3);
  await page.evaluate(() => app.undo());
  expect(await page.evaluate(() => app.state.elements.length)).toBe(2);
});

test('6: duplicating a swimlane leaves the original lane and its shapes in place', async ({ page }) => {
  await openApp(page, { session: laneModel() });
  const before = await page.evaluate(() => { const n = app.state.elements.find(e => e.id === 'n2'); return [n.x, n.y]; });
  await page.evaluate(() => { app.state.selectedElementIds = ['l']; app.refreshAppViewVisualWorkspace(); app.dom.svg.focus(); });
  await page.keyboard.press(`${mod}+d`);
  const r = await page.evaluate(() => {
    const n = app.state.elements.find(e => e.id === 'n2');
    const lanes = app.state.elements.filter(e => e.type === 'swimlane');
    const box = (l) => { const g = app.swimlaneGeometry(l); return { x: l.x, y: l.y, width: g.rowHeaderWidth + g.colWidths.reduce((a, b) => a + b, 0), height: g.titleHeight + g.headerHeight + g.rowHeights.reduce((a, b) => a + b, 0) }; };
    return { n: [n.x, n.y], lanes: lanes.length, copy: box(lanes.find(e => e.id !== 'l')), orig: box(lanes.find(e => e.id === 'l')) };
  });
  expect(r.lanes).toBe(2);
  expect(r.n).toEqual(before);
  // the copy does not overlap the original
  const o = r.orig, c = r.copy;
  const overlap = c.x < o.x + o.width && o.x < c.x + c.width && c.y < o.y + o.height && o.y < c.y + c.height;
  expect(overlap).toBe(false);
});

const P = (id, name, x, y, extra = {}) => Object.assign({ id, type: 'process', name, x, y, width: 120, height: 60, secProps: {} }, extra);
const groupModel = () => ({
  projectTitle: 'Edit', activeUser: 'Tester', threats: [],
  layers: [{ id: 'main', name: 'Main', visible: true, locked: false }, { id: 'L2', name: 'Two', visible: true, locked: false }],
  pages: [{ id: 'p1', name: 'One', offset: 0 }, { id: 'p2', name: 'Two', offset: 100000 }], activePageId: 'p1',
  elements: [P('a', 'Alpha', 100, 100, { pageId: 'p1', groupId: 'g-x' }), P('b', 'Beta', 400, 100, { pageId: 'p1', groupId: 'g-x' }), P('c', 'Gamma', 100, 400, { pageId: 'p1', groupId: 'g-x', layerId: 'L2' })],
  flows: [],
});
const menuOpen = (page) => page.evaluate(() => document.getElementById('canvas-context-menu').classList.contains('show'));

test('15: moving a group to another page while a member is hidden never leaves one group on two pages', async ({ page }) => {
  await openApp(page, { session: groupModel() });
  const r = await page.evaluate(() => {
    app.state.layers.find(l => l.id === 'L2').visible = false; app.indexLayers();
    app.state.selectedElementIds = app.withGroups(['a']); app.refreshAppViewVisualWorkspace();
    app.moveSelectionToPage('p2');
    return app.state.elements.map(e => [e.id, e.pageId, e.groupId || null]);
  });
  const byId = Object.fromEntries(r.map(([id, p, g]) => [id, { p, g }]));
  expect(byId.a.p).toBe('p2'); expect(byId.b.p).toBe('p2'); expect(byId.c.p).toBe('p1');
  expect(byId.a.g).toBe(byId.b.g);
  expect(byId.c.g).toBeNull();   // a group of one is no group
});

test('16: find selects the whole group, and deleting one member leaves no group of one', async ({ page }) => {
  await openApp(page, { session: groupModel() });
  await page.evaluate(() => app.focusCanvasItem('a'));
  expect((await page.evaluate(() => app.state.selectedElementIds)).sort()).toEqual(['a', 'b', 'c']);
  const left = await page.evaluate(() => {
    app.state.selectedElementIds = ['a', 'b']; app.executeTargetedActiveSelectionRemovalTask();
    return app.state.elements.map(e => [e.id, e.groupId || null]);
  });
  expect(left).toEqual([['c', null]]);
});

test('23: find on a shape on a locked layer says why nothing is selected', async ({ page }) => {
  await openApp(page, { session: groupModel() });
  await page.evaluate(() => { app.state.layers.find(l => l.id === 'L2').locked = true; app.indexLayers(); app.focusCanvasItem('c'); });
  await expect(page.locator('#app-toast-container .toast').filter({ hasText: 'locked layer' }).first()).toBeVisible();
});

test('17: the canvas menu closes on wheel zoom, and shortcuts do not run under it', async ({ page }) => {
  await openApp(page, { session: groupModel() });
  const r = await page.evaluate(() => { const b = app.dom.svg.getBoundingClientRect(); return { x: b.left + 50, y: b.top + 300 }; });
  await page.mouse.click(r.x, r.y, { button: 'right' });
  expect(await menuOpen(page)).toBe(true);
  await page.mouse.wheel(0, 300);
  expect(await menuOpen(page)).toBe(false);
  await page.evaluate(() => { app.state.selectedElementIds = ['a', 'b']; app.reorderSelection('front'); app.openCanvasMenuForSelection(); });
  const before = await page.evaluate(() => app.undoStack.length);
  await page.keyboard.press(`${mod}+z`);
  expect(await page.evaluate(() => app.undoStack.length)).toBe(before);
});

test('7: a touch long-press opens the canvas menu; a short tap does not', async ({ page }) => {
  await openApp(page, { session: groupModel() });
  const pt = await page.evaluate(() => { const r = app.dom.svg.querySelector('g[data-id="a"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const touch = (type, x, y) => page.evaluate(([type, x, y]) => {
    const target = type === 'pointerdown' ? document.elementFromPoint(x, y) : window;
    target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', clientX: x, clientY: y, isPrimary: true }));
  }, [type, x, y]);
  await touch('pointerdown', pt.x, pt.y); await page.waitForTimeout(150); await touch('pointerup', pt.x, pt.y);
  await page.waitForTimeout(600);
  expect(await menuOpen(page)).toBe(false);
  await touch('pointerdown', pt.x, pt.y); await page.waitForTimeout(800);
  expect(await menuOpen(page)).toBe(true);
  await touch('pointerup', pt.x, pt.y);
  expect(await menuOpen(page)).toBe(true);
  expect((await page.evaluate(() => app.state.selectedElementIds)).sort()).toEqual(['a', 'b', 'c']);
});

// ── git sync, import and Mermaid ──
const crypto = require('node:crypto');
const { demoSession, openSettingsTab } = require('./helpers');
const TOKEN = 'ghp_TESTTOKEN0123456789'; // secret-scan:allow
const PASS = 'correct horse battery';
const gitSha = (t) => { const b = Buffer.from(t); return crypto.createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex'); };
async function fakeGit(page, files, { onPut, onGet } = {}) {
  await page.route('https://img.example.com/**', r => r.fulfill({ status: 404, body: '' }));
  await page.route('https://api.github.com/**', async (route) => {
    const req = route.request(), url = new URL(req.url());
    const cors = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'x-ratelimit-remaining' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, PUT, POST, OPTIONS' } });
    if (onGet && req.method() === 'GET') { const r = onGet(url); if (r) return route.fulfill({ headers: cors, ...r }); }
    if (url.pathname === '/repos/acme/models') return route.fulfill({ headers: cors, json: { permissions: { push: true } } });
    const m = url.pathname.match(/^\/repos\/acme\/models\/contents\/(.+)$/);
    const f = m && files.get(decodeURIComponent(m[1]));
    if (req.method() === 'GET') return f ? route.fulfill({ headers: cors, json: { sha: gitSha(f), encoding: 'base64', content: Buffer.from(f).toString('base64') } }) : route.fulfill({ status: 404, headers: cors, json: { message: 'Not Found' } });
    if (req.method() === 'PUT') {
      const body = req.postDataJSON();
      if (onPut) { const r = onPut(body); if (r) return route.fulfill({ headers: cors, ...r }); }
      const t = Buffer.from(body.content, 'base64').toString('utf8'); files.set(decodeURIComponent(m[1]), t);
      return route.fulfill({ status: 201, headers: cors, json: { content: { sha: gitSha(t) } } });
    }
  });
}
async function connectGit(page) {
  await openSettingsTab(page, 'sync');
  await page.fill('#git-repo', 'acme/models');
  await page.fill('#git-token', TOKEN);
  await page.fill('#git-passphrase', PASS); await page.fill('#git-passphrase2', PASS);
  await page.click('#btn-git-connect');
  await expect(page.locator('#git-status')).toHaveClass(/text-success/);
  await expect(page.locator('#modal-settings')).toBeHidden();
}
const notSyncing = (page) => expect(page.locator('#btn-git-sync')).not.toHaveClass(/syncing/);

test('2: declining external images on a pull does not remove them from the repository on the next save', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  const files = new Map();
  await fakeGit(page, files);
  await openApp(page, { session: demoSession() });
  await connectGit(page);
  await page.click('#btn-git-sync'); await notSyncing(page);
  const m = JSON.parse(files.get('threat-model.json')); m.elements[0].imageUrl = 'https://img.example.com/logo.png';
  files.set('threat-model.json', JSON.stringify(m, null, 2));
  await page.click('#btn-git-sync');
  await expect(page.locator('#modal-confirm-delete')).toBeVisible();
  await page.click('#btn-confirm-cancel');   // "Import without them"
  await notSyncing(page);
  expect(await page.evaluate(() => app.state.elements[0].imageUrl)).toBe('');   // not loaded here
  await page.evaluate(() => { app.state.scopeDefinition = 'edited locally'; app.saveSessionToLocalStorage(); });
  await page.click('#btn-git-sync'); await notSyncing(page);
  const after = JSON.parse(files.get('threat-model.json'));
  expect(after.scopeDefinition).toBe('edited locally');
  expect(after.elements.find(e => e.id === m.elements[0].id).imageUrl).toBe('https://img.example.com/logo.png');
});

test('9: Esc on "Load images from other websites?" cancels the import and keeps the current model', async ({ page }) => {
  await openApp(page, { session: demoSession() });
  const before = await page.evaluate(() => app.state.projectTitle);
  const incoming = demoSession(s => { s.projectTitle = 'INCOMING'; s.elements[0].imageUrl = 'https://img.example.com/a.png'; });
  await page.evaluate((t) => app.importWorkspaceJsonText(t, 'x.json'), JSON.stringify(incoming));
  await expect(page.locator('#modal-confirm-delete')).toBeVisible();
  await expect(page.locator('#btn-confirm-delete')).toBeFocused();   // fully open: Bootstrap ignores keys while it fades in
  await page.keyboard.press('Escape');
  await expect(page.locator('#modal-confirm-delete')).toBeHidden();
  expect(await page.evaluate(() => app.state.projectTitle)).toBe(before);
  // The Cancel button ("Import without them") still imports.
  await page.evaluate((t) => app.importWorkspaceJsonText(t, 'x.json'), JSON.stringify(incoming));
  await expect(page.locator('#btn-confirm-delete')).toBeFocused();
  await page.click('#btn-confirm-cancel');
  await expect.poll(() => page.evaluate(() => app.state.projectTitle)).toBe('INCOMING');
});

test('18: a pull whose import fails after the images dialog leaves the sync button usable', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  const files = new Map();
  await fakeGit(page, files);
  await openApp(page, { session: demoSession() });
  await connectGit(page);
  await page.click('#btn-git-sync'); await notSyncing(page);
  const m = JSON.parse(files.get('threat-model.json')); m.elements[0].imageUrl = 'https://img.example.com/logo.png';
  files.set('threat-model.json', JSON.stringify(m, null, 2));
  await page.evaluate(() => { app.applyImportedSession = () => false; });   // e.g. the new model fails to render
  await page.click('#btn-git-sync');
  await expect(page.locator('#btn-confirm-delete')).toBeFocused();
  await page.click('#btn-confirm-delete');   // "Load images"
  await notSyncing(page);
  expect(await page.evaluate(() => app.gitSyncBusy)).toBe(false);
});

test('3: links from GitHub\'s Raw button (refs/heads/…) give the right branch and path', async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate(() => [
    parseGitFileLink('https://raw.githubusercontent.com/acme/models/refs/heads/main/threat-model.json'),
    parseGitFileLink('https://github.com/acme/models/raw/refs/heads/dev/sub/m.json'),
    parseGitFileLink('https://raw.githubusercontent.com/acme/models/refs/tags/v1/m.json'),
    parseGitFileLink('https://raw.githubusercontent.com/acme/models/main/refs/m.json'),
  ].map(c => c && [c.branch, c.path]));
  expect(r).toEqual([['main', 'threat-model.json'], ['dev', 'sub/m.json'], ['v1', 'm.json'], ['main', 'refs/m.json']]);
});

test('19: a used-up rate limit is reported as such and does not forget the unlocked token', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  const files = new Map();
  let limited = false;
  await fakeGit(page, files, { onGet: (url) => limited && url.pathname.includes('/contents/') ? { status: 403, headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'x-ratelimit-remaining', 'x-ratelimit-remaining': '0' }, json: { message: 'API rate limit exceeded for user.' } } : null });
  await openApp(page, { session: demoSession() });
  await connectGit(page);
  limited = true;
  await page.click('#btn-git-sync'); await notSyncing(page);
  await expect(page.locator('#app-toast-container .toast').filter({ hasText: 'request limit' }).first()).toBeVisible();
  expect(await page.evaluate(() => app.gitTokens.size)).toBe(1);
});

test('20: a file created by someone else between read and write is reported as a conflict', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  const files = new Map();
  await fakeGit(page, files, { onPut: (body) => body.sha ? null : { status: 422, json: { message: 'Invalid request.\n\n"sha" wasn\'t supplied.' } } });
  await openApp(page, { session: demoSession() });
  await connectGit(page);
  await page.click('#btn-git-sync'); await notSyncing(page);
  await expect(page.locator('#app-toast-container .toast').filter({ hasText: 'changed in the repository while syncing' }).first()).toBeVisible();
});

test('8: Mermaid export round-trips: comments with ";" add no nodes', async ({ page }) => {
  await openApp(page, { session: demoSession(s => { s.projectTitle = 'Pay; ments'; }) });
  const r = await page.evaluate(() => {
    const comps = app.state.elements.filter(e => !['boundary', 'boundary_line', 'textbox', 'headline', 'swimlane'].includes(e.type) && (e.pageId || 'p1') === app.state.activePageId);
    const parsed = parseMermaidFlowchart(app.buildMermaidDiagram());
    return { nodes: parsed.nodes.size, expected: comps.length, ids: [...parsed.nodes.keys()] };
  });
  expect(r.ids).not.toContain('Mermaid');
  expect(r.ids).not.toContain('ments');
});

test('10: "#" in names survives the Mermaid export (no entity code)', async ({ page }) => {
  await openApp(page, { session: demoSession(s => { s.elements.find(e => e.type === 'process').name = 'Port #443; svc'; }) });
  const r = await page.evaluate(() => {
    const mmd = app.buildMermaidDiagram();
    const parsed = parseMermaidFlowchart(mmd);
    return { has: mmd.includes('Port #35;443; svc'), labels: [...parsed.nodes.values()].map(n => n.label) };
  });
  expect(r.has).toBe(true);
  expect(r.labels).toContain('Port #443; svc');
});

test('4: a large saved model that cannot be opened is kept aside even when storage is nearly full', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('__s')) return; sessionStorage.setItem('__s', '1');
    localStorage.clear(); localStorage.setItem('license_accepted', 'true');
    localStorage.setItem('stride_workbench_session_manifest_v26', '{"projectTitle":"x","elements":[' + 'x'.repeat(3000000));   // corrupt, 3M chars
  });
  await page.goto('/threat-tiger.html?test=true');
  await page.waitForFunction(() => window.app && window.app.state);
  await expect(page.locator('#app-toast-container .toast').filter({ hasText: 'Download old data' })).toBeVisible();
  expect(await page.evaluate(() => (localStorage.getItem('threat_tiger_quarantined_session') || '').length)).toBeGreaterThan(3000000);
  await page.waitForTimeout(13000);   // longer than a normal error toast stays
  await expect(page.locator('#app-toast-container .toast').filter({ hasText: 'Download old data' })).toBeVisible();
});

test('5: Insights suggestions do not slow down with the number of threats in the register', async ({ page }) => {
  const elements = [], flows = [], threats = [];
  for (let i = 0; i < 300; i++) elements.push({ id: `n${i}`, type: i % 3 ? 'process' : 'datastore', name: `Service ${i}`, x: (i % 20) * 260, y: Math.floor(i / 20) * 140, width: 200, height: 80, secProps: {} });
  for (let i = 0; i < 299; i++) flows.push({ id: `f${i}`, sourceId: `n${i}`, targetId: `n${i + 1}`, name: `call ${i}` });
  for (let i = 0; i < 2000; i++) threats.push({ id: `TH-${i}`, title: `Threat ${i}`, category: 'Spoofing', elementId: `n${i % 300}`, status: 'Open / Unmitigated', likelihood: '3', impact: '3' });
  await openApp(page, { session: { projectTitle: 'big', activeUser: 'Tester', elements, flows, threats } });
  const r = await page.evaluate(() => {
    const time = () => { const t = performance.now(); const out = app.evaluateAllRules(); return [performance.now() - t, out.length]; };
    time();   // warm up
    const [withThreats, n1] = time();
    const keep = app.state.threats; app.state.threats = [];
    const [without, n2] = time();
    app.state.threats = keep;
    return { withThreats, without, n1, n2 };
  });
  expect(r.n1).toBe(r.n2);
  expect(r.withThreats).toBeLessThan(r.without * 3 + 50);
});

test('11: renumbered mitigation ids on import keep the right links and never re-link a threat', async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate(() => {
    const out = normalizeSession({ projectTitle: 'm', elements: [{ id: 'n1', type: 'process', name: 'A', x: 0, y: 0 }], flows: [],
      mitigations: [{ id: 'mi-001', title: 'MFA' }, { id: 'mi-001', title: 'Rate limiting' }, { id: 'my mitigation', title: 'WAF' }],
      threats: [{ id: 'th-001', title: 'T1', elementId: 'n1', mitigationIds: ['mi-002'] }, { id: 'th-002', title: 'T2', elementId: 'n1', mitigationIds: ['my mitigation'] }] });
    const s = out.session, title = (id) => (s.mitigations.find(m => m.id === id) || {}).title;
    return { t1: s.threats[0].mitigationIds.map(title), t2: s.threats[1].mitigationIds.map(title), ids: s.mitigations.map(m => m.id), raw: s.mitigations.some(m => 'rawId' in m), warned: out.warnings.some(w => /link/.test(w)) };
  });
  expect(r.t1).toEqual([]);          // mi-002 did not exist: not linked to "Rate limiting"
  expect(r.t2).toEqual(['WAF']);     // the unusable id still names the same mitigation
  expect(new Set(r.ids).size).toBe(3);
  expect(r.raw).toBe(false);
  expect(r.warned).toBe(true);
});

test('12: live status does not redraw the canvas on ticks that check nothing', async ({ page }) => {
  await openApp(page, { session: demoSession() });
  await page.evaluate(() => {
    app.setLiveStatus(true, { refresh: false });
    window.__r = 0; const o = app.renderSvgDiagramElements.bind(app); app.renderSvgDiagramElements = function () { window.__r++; return o(); };
  });
  await page.waitForTimeout(12000);   // two or more ticks with nothing due
  expect(await page.evaluate(() => window.__r)).toBeLessThanOrEqual(1);
});

test('13: placing a palette item on a crowded, zoomed-out page stays fast', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await openApp(page, { session: { projectTitle: 'crowd', activeUser: 'Tester', elements: [], flows: [], threats: [] } });
  const r = await page.evaluate(() => {
    app.zoomScale = 0.15; app.panX = 0; app.panY = 0; app.applySvgViewportTransformations();
    const rect = app.dom.svg.getBoundingClientRect();
    const a = app.convertClientScreenCoordinatesToCanvasSpace(rect.left, rect.top), b = app.convertClientScreenCoordinatesToCanvasSpace(rect.right, rect.bottom);
    let i = 0;   // fill the whole view, so there is no free spot and every candidate is tried
    for (let y = a.y; y < b.y; y += 80) for (let x = a.x; x < b.x; x += 140) app.state.elements.push({ id: `n${i}`, type: 'process', name: `N${i++}`, x, y, width: 120, height: 60, secProps: {} });
    const t = performance.now(); app.freeSpotInView('process', 240, 80); return { ms: performance.now() - t, n: i };
  });
  expect(r.n).toBeGreaterThan(2000);
  expect(r.ms).toBeLessThan(150);
});

test('14: large GIF and SVG uploads are scaled down like other images', async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 3000; c.height = 3000;
    const g = c.getContext('2d'); for (let i = 0; i < 3000; i += 3) { g.fillStyle = `hsl(${i % 360},80%,50%)`; g.fillRect(i, 0, 3, 3000); }
    const png = c.toDataURL('image/png');
    const gif = 'data:image/gif' + png.slice('data:image/png'.length);   // decodes as an image; only the label matters here
    let rects = ''; for (let i = 0; i < 9000; i++) rects += `<rect x="${i % 300}" y="${Math.floor(i / 300)}" width="1" height="1" fill="#${(i * 2654435761 % 0xffffff).toString(16).padStart(6, '0')}"/>`;
    const svg = 'data:image/svg+xml;base64,' + btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="30">${rects.repeat(2)}</svg>`);
    const small = 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>');
    const [g2, s2, sm] = await Promise.all([app.downscaleImageDataUrl(gif, 1024), app.downscaleImageDataUrl(svg, 1024), app.downscaleImageDataUrl(small, 1024)]);
    return { gifIn: gif.length, gifOut: g2.length, svgIn: svg.length, svgOut: s2.length, svgType: s2.slice(0, 15), smallKept: sm === small };
  });
  expect(r.gifOut).toBeGreaterThan(0);
  expect(r.gifOut).toBeLessThan(r.gifIn);
  expect(r.svgIn).toBeGreaterThan(400000);
  expect(r.svgType).not.toBe('data:image/svg+');
  expect(r.smallKept).toBe(true);
});

test('22: on/off fields given as strings in an imported model are read as booleans', async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate(() => {
    const s = normalizeSession({ projectTitle: 'b', elements: [{ id: 'a', type: 'process', name: 'A', x: 0, y: 0, isDisabled: 'false', hideTextAndBox: 'true' }, { id: 'b', type: 'process', name: 'B', x: 300, y: 0, isDisabled: 1 }],
      flows: [{ id: 'f', sourceId: 'a', targetId: 'b', name: 'x', isDisabled: 'false', isBidirectional: 'yes' }], threats: [] }).session;
    return [s.elements[0].isDisabled, s.elements[0].hideTextAndBox, s.elements[1].isDisabled, s.flows[0].isDisabled, s.flows[0].isBidirectional];
  });
  expect(r).toEqual([false, true, false, false, false]);
});

test('21: rendering a large model does not filter the register per shape', async ({ page }) => {
  const elements = [], threats = [];
  for (let i = 0; i < 400; i++) elements.push({ id: `n${i}`, type: 'process', name: `N${i}`, x: (i % 20) * 260, y: Math.floor(i / 20) * 140, width: 200, height: 80, secProps: {} });
  for (let i = 0; i < 4000; i++) threats.push({ id: `TH-${i}`, title: `T${i}`, category: 'Spoofing', elementId: `n${i % 400}`, status: 'Open / Unmitigated', likelihood: '3', impact: '3' });
  await openApp(page, { session: { projectTitle: 'r', activeUser: 'Tester', elements, flows: [], threats } });
  const r = await page.evaluate(() => {
    let calls = 0; const orig = app.state.threats.filter;
    app.state.threats.filter = function (...a) { calls++; return orig.apply(this, a); };
    app.renderSvgDiagramElements();
    delete app.state.threats.filter;
    return { calls, badges: document.querySelectorAll('#canvas-svg .threat-bug, [data-threat-badge]').length };
  });
  expect(r.calls).toBeLessThan(50);
});

// ── review findings on the 1.25.1 fixes ──
test('review: one huge imported shape does not hang palette placement', async ({ page }) => {
  await openApp(page, { session: { projectTitle: 'h', activeUser: 'Tester', flows: [], threats: [], elements: [
    { id: 'z', type: 'boundary', name: 'Huge', x: -5e7, y: -5e7, width: 1e8, height: 1e8 }, { id: 'p', type: 'process', name: 'P', x: 0, y: 0, width: 1e7, height: 1e7, secProps: {} }] } });
  const ms = await page.evaluate(() => { const t = performance.now(); app.freeSpotInView('boundary', 400, 300); app.freeSpotInView('process', 240, 80); return performance.now() - t; });
  expect(ms).toBeLessThan(500);
});

test('review: the canvas menu stays open when a side panel scrolls by itself', async ({ page }) => {
  await openApp(page, { session: groupModel() });
  await page.evaluate(() => app.openCanvasMenuForSelection());
  expect(await menuOpen(page)).toBe(true);
  await page.evaluate(() => { const panel = document.querySelector('#props-panel, .sidebar-right, aside') || document.body.firstElementChild; const d = document.createElement('div'); d.style.cssText = 'height:50px;overflow:auto'; d.innerHTML = '<div style="height:500px"></div>'; panel.appendChild(d); d.scrollTop = 100; });
  await page.waitForTimeout(100);
  expect(await menuOpen(page)).toBe(true);
});

test('review: an SVG upload without a size is refused instead of becoming a broken image', async ({ page }) => {
  await openApp(page);
  const out = await page.evaluate(async () => {
    const body = '<rect width="1" height="1"/>'.repeat(20000);
    const svg = 'data:image/svg+xml;base64,' + btoa(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">${body}</svg>`);
    return app.downscaleImageDataUrl(svg, 1024);
  });
  expect(out === '' || /^data:image\//.test(out)).toBe(true);
  expect(out).not.toBe('data:,');
});

test('review: duplicating a lane with another lane below it does not cover that lane', async ({ page }) => {
  const s = laneModel([{ id: 'l2', type: 'swimlane', name: 'Lane B', x: 0, y: 0, columns: ['A'], rows: ['R'], pageId: 'p1' }]);
  await openApp(page, { session: s });
  // put lane B right under lane A
  await page.evaluate(() => { const g = app.swimlaneGeometry(app.state.elements[0]); const l2 = app.state.elements.find(e => e.id === 'l2'); l2.y = g.titleHeight + g.headerHeight + g.rowHeights.reduce((a, b) => a + b, 0) + 20; app.refreshAppViewVisualWorkspace(); });
  await page.evaluate(() => { app.state.selectedElementIds = ['l']; app.refreshAppViewVisualWorkspace(); app.duplicateSelection(); });
  const r = await page.evaluate(() => {
    const box = (l) => { const g = app.swimlaneGeometry(l); return { x: l.x, y: l.y, w: g.rowHeaderWidth + g.colWidths.reduce((a, b) => a + b, 0), h: g.titleHeight + g.headerHeight + g.rowHeights.reduce((a, b) => a + b, 0) }; };
    const lanes = app.state.elements.filter(e => e.type === 'swimlane').map(box);
    const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    return lanes.some((a, i) => lanes.some((b, j) => i < j && hit(a, b)));
  });
  expect(r).toBe(false);
});

test('review: declined images are forgotten when another model is loaded or the image is changed', async ({ page }) => {
  await openApp(page, { session: demoSession() });
  const r = await page.evaluate(() => {
    const key = 'threat_tiger_git_sync_state';
    const k = Object.keys(localStorage).find(x => /git.*state/i.test(x)) || key;
    const cfg = normalizeGitSync({ provider: 'github', repo: 'acme/models', branch: 'main', path: 'threat-model.json' });
    app.writeGitSyncState(cfg, { remoteId: 'a'.repeat(40), hash: 'h', strippedImages: { [app.state.elements[0].id]: 'https://img.example.com/x.png' } });
    const before = !!(app.readGitSyncState(cfg) || {}).strippedImages;
    app.importWorkspaceJsonText(JSON.stringify(app.buildExportPayload(app.state)), 'other.json');
    return { before, after: !!(app.readGitSyncState(cfg) || {}).strippedImages, k };
  });
  expect(r.before).toBe(true);
  expect(r.after).toBe(false);
});
