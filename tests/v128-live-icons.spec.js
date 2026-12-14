// 1.28.0 live status for icon shapes and the pulse effect: icon shapes take the rule's colour (or a glow behind them)
// instead of a status dot, the Border colour is disabled for icons, and a rule can make its item pulse.
// The status source is a fake file on the app's own site (no host approval, no network beyond the test server).
const { test } = require('@playwright/test');
const { expect, openApp, trackPageErrors } = require('./helpers');

const SOURCE = { id: 'src-local', name: 'Local', kind: 'csv', url: 'tt-fake/status.csv' };
const GREEN = '#198754', RED = '#dc3545';
const GREEN_RGB = 'rgb(25, 135, 84)';
const RULES = [{ when: 'eq', value: 'up', fill: GREEN, stroke: GREEN, pulse: true, pulseSpeed: 'fast' }, { when: 'eq', value: 'down', fill: RED, stroke: RED, label: 'DOWN' }];
const FLOW_RULES = [{ when: 'eq', value: 'up', stroke: GREEN, pulse: true }, { when: 'eq', value: 'down', stroke: RED }];
const check = (key, extra = {}, rules = RULES) => Object.assign({ enabled: true, check: { kind: 'source', sourceId: SOURCE.id, key }, rules }, extra);
const STENCIL = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#f80"/></svg>').toString('base64')}`;
const ALL_UP = 'name,status\ngw,up\nst,up\napi,up\nfc,up\nbd,up\nf,up\n';

function model(mutate) {
  const m = {
    projectTitle: 'Icons', activeUser: 'Tester', threats: [], statusSources: [SOURCE],
    elements: [
      { id: 'n-gw', type: 'infrastructure', name: 'Gateway', x: 100, y: 100, width: 80, height: 70, icon: 'bi-router', iconColor: 'navy', secProps: {}, liveStatus: check('gw') },
      { id: 'n-st', type: 'infrastructure', name: 'Bucket', x: 300, y: 100, width: 80, height: 70, display: 'icon', stencilIcon: STENCIL, secProps: {}, liveStatus: check('st') },
      { id: 'n-api', type: 'process', name: 'API', x: 100, y: 300, width: 240, height: 80, secProps: {}, liveStatus: check('api') },
      { id: 'n-fc', type: 'fc_process', name: 'Step', x: 500, y: 300, width: 160, height: 80, liveStatus: check('fc') },
      { id: 'n-bd', type: 'process', name: 'Badge', x: 800, y: 300, width: 96, height: 100, display: 'badge', icon: 'bi-person', secProps: {}, liveStatus: check('bd') },
    ],
    flows: [{ id: 'f-1', name: 'Orders', sourceId: 'n-api', targetId: 'n-fc', sourceAnchor: 'right-2', targetAnchor: 'left-2', points: [], secProps: {}, liveStatus: check('f', {}, FLOW_RULES) }],
  };
  if (mutate) mutate(m);
  return m;
}

async function fakeSource(page, body) {
  const status = { body };
  await page.route('**/tt-fake/status.csv', (route) => route.fulfill({ status: 200, contentType: 'text/csv', body: status.body }));
  return status;
}
async function open(page, m, body = ALL_UP) {
  await page.setViewportSize({ width: 1600, height: 1000 });
  const status = await fakeSource(page, body);
  await openApp(page, { session: m });
  return status;
}
async function liveOnAndRefresh(page) {
  await page.evaluate(async () => { app.setLiveStatus(true, { refresh: false }); await app.refreshLiveStatus({ manual: true }); });
}
const node = (page, id) => page.locator(`#canvas-svg g[data-id="${id}"]`);
const ind = (page, id) => node(page, id).locator('.live-status-ind');
const pulse = (page, id) => node(page, id).locator('.live-status-pulse');
const flowPulse = (page, id) => page.locator(`#canvas-svg g[data-flow-id="${id}"] .live-status-pulse`);
const selectEl = (page, id) => page.evaluate((x) => app.handleElementSelectionEvent(x), id);
const selectFlow = (page, id) => page.evaluate((x) => { app.state.selectedElementIds = []; app.handleFlowSelectionEvent(x); }, id);

// ── 1. Icon shapes: no dot, the tooltip on the icon, coloured or glowing ─────────────

test('icon shapes have no status dot: the status text is the icon tooltip; cards, badges and shapes keep the dot; flows have none (1.28.1)', async ({ page }) => {
  const errors = trackPageErrors(page);
  await open(page, model());
  await liveOnAndRefresh(page);
  await expect(ind(page, 'n-gw')).toHaveCount(0);
  await expect(ind(page, 'n-st')).toHaveCount(0);
  const tip = node(page, 'n-gw').locator(':scope > title.live-status-tip');
  await expect(tip).toHaveCount(1);
  expect(await tip.textContent()).toMatch(/^Gateway: up, checked /);
  expect(await node(page, 'n-gw').locator('.canvas-card').getAttribute('title')).toMatch(/^Gateway: up/);
  for (const id of ['n-api', 'n-fc', 'n-bd']) await expect(ind(page, id), id).toHaveCount(1);
  await expect(page.locator('#canvas-svg g[data-flow-id="f-1"] .live-status-ind')).toHaveCount(0);   // 1.28.1: no dot on flows
  await expect(page.locator('#canvas-svg g[data-flow-id="f-1"] > title.live-status-tip')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('colour style: a Bootstrap icon takes the rule colour (fill, else border); a picture icon becomes a one-colour silhouette', async ({ page }) => {
  await open(page, model((m) => { m.elements[0].liveStatus.rules = [{ when: 'eq', value: 'up', stroke: '#0d6efd' }]; }));
  await liveOnAndRefresh(page);
  expect(await node(page, 'n-gw').locator('i.bi').evaluate((i) => getComputedStyle(i).color)).toBe('rgb(13, 110, 253)');   // border colour when there is no fill
  const st = node(page, 'n-st');
  await expect(st.locator('img.stencil-icon')).toHaveCount(0);
  const sil = st.locator('.stencil-silhouette');
  await expect(sil).toHaveCount(1);
  const css = await sil.evaluate((n) => { const s = getComputedStyle(n); return { bg: s.backgroundColor, mask: s.maskImage || s.webkitMaskImage, w: n.getBoundingClientRect().width }; });
  expect(css.bg).toBe(GREEN_RGB);
  expect(css.mask).toContain('data:image/svg+xml;base64,');
  expect(css.w).toBeGreaterThan(10);
});

test('glow style keeps the icon colours and adds a glow in the rule colour', async ({ page }) => {
  await open(page, model((m) => { m.elements[0].liveStatus.iconStyle = 'glow'; m.elements[1].liveStatus.iconStyle = 'glow'; }));
  await liveOnAndRefresh(page);
  const i = await node(page, 'n-gw').locator('i.bi').evaluate((n) => ({ color: getComputedStyle(n).color, filter: getComputedStyle(n).filter }));
  expect(i.color).toBe('rgb(30, 58, 138)');   // navy: its own colour
  expect(i.filter).toContain('drop-shadow');
  expect(i.filter).toContain(GREEN_RGB);
  const img = node(page, 'n-st').locator('img.stencil-icon');
  await expect(img).toHaveCount(1);
  expect(await img.evaluate((n) => getComputedStyle(n).filter)).toContain(GREEN_RGB);
  await expect(node(page, 'n-st').locator('.stencil-silhouette')).toHaveCount(0);
});

test('no match and pending keep the icon colours; stale keeps the grey dashed frame', async ({ page }) => {
  await open(page, model(), 'name,status\ngw,unknown\nst,unknown\n');
  await page.evaluate(() => app.setLiveStatus(true, { refresh: false }));
  // Pending: nothing fetched yet.
  expect(await node(page, 'n-gw').locator('i.bi').evaluate((n) => getComputedStyle(n).color)).toBe('rgb(30, 58, 138)');
  await page.evaluate(() => app.refreshLiveStatus({ manual: true }));
  await expect(node(page, 'n-gw').locator(':scope > title.live-status-tip')).toContainText('unknown');
  const i = await node(page, 'n-gw').locator('i.bi').evaluate((n) => ({ color: getComputedStyle(n).color, filter: getComputedStyle(n).filter }));
  expect(i).toEqual({ color: 'rgb(30, 58, 138)', filter: 'none' });
  await expect(node(page, 'n-st').locator('img.stencil-icon')).toHaveCount(1);
  // Stale: the last result is old.
  await page.evaluate(() => { const d = app.live.sourceData.get('src-local'); d.at -= 60 * 60 * 1000; app.renderSvgDiagramElements(); });
  await expect(node(page, 'n-gw').locator('.live-status-stale')).toHaveCount(1);
  await expect(ind(page, 'n-gw')).toHaveCount(0);
});

// ── 2. Validation ────────────────────────────────────────────────────────────────────

test('the normaliser keeps iconStyle glow, pulse true and pulseSpeed slow/fast only', async ({ page }) => {
  await open(page, model());
  const r = await page.evaluate(() => ({
    glow: normalizeLiveStatus({ enabled: true, iconStyle: 'glow', rules: [] }).iconStyle,
    colour: normalizeLiveStatus({ enabled: true, iconStyle: 'colour', rules: [] }).iconStyle,
    junk: normalizeLiveStatus({ enabled: true, iconStyle: '<b>x</b>', rules: [] }).iconStyle,
    rules: normalizeLiveStatus({ enabled: true, rules: [
      { when: 'else', pulse: true, pulseSpeed: 'slow' }, { when: 'else', pulse: 'true', pulseSpeed: 'fast' },
      { when: 'else', pulse: true, pulseSpeed: 'normal' }, { when: 'else', pulse: true, pulseSpeed: '"><img>' }, { when: 'else', pulse: false }] }).rules,
  }));
  expect(r.glow).toBe('glow');
  expect(r.colour).toBeUndefined();
  expect(r.junk).toBeUndefined();
  expect(r.rules).toEqual([{ when: 'else', pulse: true, pulseSpeed: 'slow' }, { when: 'else', pulseSpeed: 'fast' }, { when: 'else', pulse: true }, { when: 'else', pulse: true }, { when: 'else' }]);
});

// ── 3. Properties: Icon style, Border disabled for icons, Pulse controls ─────────────

test('Icon style is offered for icon shapes only and stores glow', async ({ page }) => {
  await open(page, model());
  const box = page.locator('#box-props-live-icon-style');
  await selectEl(page, 'n-api');
  await expect(box).toBeHidden();
  await selectFlow(page, 'f-1');
  await expect(box).toBeHidden();
  await selectEl(page, 'n-gw');
  await expect(box).toBeVisible();
  await expect(page.getByLabel('Icon style')).toHaveValue('colour');
  await page.getByLabel('Icon style').selectOption('glow');
  expect(await page.evaluate(() => app.state.elements[0].liveStatus.iconStyle)).toBe('glow');
  await page.getByLabel('Icon style').selectOption('colour');
  expect(await page.evaluate(() => 'iconStyle' in app.state.elements[0].liveStatus)).toBe(false);
});

test('the Border colour is disabled for icon shapes, with a note; stored values are kept', async ({ page }) => {
  await open(page, model());
  await selectEl(page, 'n-gw');
  const row = page.locator('#props-live-rules .live-rule-row').first();
  await expect(row.locator('.live-rule-stroke')).toBeDisabled();
  await expect(row.locator('.live-rule-stroke-on')).toBeDisabled();
  await expect(row.locator('.live-rule-stroke-note')).toHaveText('Icons use the fill colour.');
  expect(await page.evaluate(() => app.state.elements[0].liveStatus.rules[0].stroke)).toBe(GREEN);
  await selectEl(page, 'n-api');
  const cardRow = page.locator('#props-live-rules .live-rule-row').first();
  await expect(cardRow.locator('.live-rule-stroke')).toBeEnabled();
  await expect(cardRow.locator('.live-rule-stroke-note')).toHaveCount(0);
});

test('each rule has a Pulse switch and a Pulse speed', async ({ page }) => {
  await open(page, model());
  await selectEl(page, 'n-api');
  const rows = page.locator('#props-live-rules .live-rule-row');
  await expect(rows.nth(0).getByLabel('Rule 1: pulse', { exact: true })).toBeChecked();
  await expect(rows.nth(0).getByLabel('Rule 1: pulse speed')).toHaveValue('fast');
  await expect(rows.nth(1).getByLabel('Rule 2: pulse', { exact: true })).not.toBeChecked();
  await expect(rows.nth(1).getByLabel('Rule 2: pulse speed')).toBeDisabled();
  await rows.nth(1).getByLabel('Rule 2: pulse', { exact: true }).check();
  await page.locator('#props-live-rules .live-rule-row').nth(1).getByLabel('Rule 2: pulse speed').selectOption('slow');
  expect(await page.evaluate(() => app.state.elements.find((e) => e.id === 'n-api').liveStatus.rules[1])).toMatchObject({ pulse: true, pulseSpeed: 'slow' });
  await page.locator('#props-live-rules .live-rule-row').nth(0).getByLabel('Rule 1: pulse', { exact: true }).uncheck();
  expect(await page.evaluate(() => 'pulse' in app.state.elements.find((e) => e.id === 'n-api').liveStatus.rules[0])).toBe(false);
});

test('a rule row with the new controls fits a 375 px screen', async ({ page }) => {
  await open(page, model());
  await page.setViewportSize({ width: 375, height: 740 });
  // A narrow window collapses the side panels (after the resize settles); open Properties the way a phone user does.
  await page.waitForFunction(() => app.isRightCollapsed === true);
  await page.evaluate(() => app.toggleRightPanel());
  await selectEl(page, 'n-gw');
  await page.evaluate(() => document.getElementById('box-props-live-status').scrollIntoView());
  const row = page.locator('#props-live-rules .live-rule-row').first();
  await expect(row).toBeVisible();
  const r = await row.evaluate((n) => ({ sw: n.scrollWidth, cw: n.clientWidth, right: n.getBoundingClientRect().right }));
  expect(r.sw).toBeLessThanOrEqual(r.cw + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

// ── 4. Pulse on the canvas ───────────────────────────────────────────────────────────

test('the matching rule makes every kind of live item pulse in its colour', async ({ page }) => {
  await open(page, model());
  await liveOnAndRefresh(page);
  for (const id of ['n-gw', 'n-st', 'n-api', 'n-fc', 'n-bd']) {
    const p = pulse(page, id);
    await expect(p, id).toHaveCount(1);
    await expect(p, id).toHaveClass(/tt-pulse-fast/);
    expect(await p.evaluate((n) => getComputedStyle(n).animationName), id).toBe('tt-live-pulse');
    expect(await p.evaluate((n) => n.getAttribute('stroke')), id).toBe(GREEN);
  }
  const fp = flowPulse(page, 'f-1');
  await expect(fp).toHaveCount(1);
  await expect(fp).toHaveClass(/tt-pulse-normal/);
  expect(await fp.evaluate((n) => n.getAttribute('stroke'))).toBe(GREEN);
  expect(await fp.evaluate((n) => n.getAttribute('d'))).toBe(await page.locator('#canvas-svg g[data-flow-id="f-1"] path.flow-line').getAttribute('d'));
});

test('the pulse stops when another rule matches and when live status is off', async ({ page }) => {
  const status = await open(page, model());
  await liveOnAndRefresh(page);
  await expect(pulse(page, 'n-api')).toHaveCount(1);
  status.body = 'name,status\napi,down\nf,down\n';
  await page.evaluate(() => app.refreshLiveStatus({ manual: true }));
  await expect(pulse(page, 'n-api')).toHaveCount(0);
  await expect(flowPulse(page, 'f-1')).toHaveCount(0);
  status.body = ALL_UP;
  await page.evaluate(() => app.refreshLiveStatus({ manual: true }));
  await expect(pulse(page, 'n-api')).toHaveCount(1);
  await page.evaluate(() => app.setLiveStatus(false));
  await expect(page.locator('#canvas-svg .live-status-pulse')).toHaveCount(0);
});

test('reduced motion shows a still glow; print hides the pulse; PNG export leaves it out', async ({ page }) => {
  await open(page, model());
  await liveOnAndRefresh(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const still = await pulse(page, 'n-api').evaluate((n) => ({ anim: getComputedStyle(n).animationName, opacity: Number(getComputedStyle(n).opacity) }));
  expect(still.anim).toBe('none');
  expect(still.opacity).toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: 'no-preference', media: 'print' });
  expect(await pulse(page, 'n-api').evaluate((n) => getComputedStyle(n).display)).toBe('none');
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => {
    window.__svgDumps = [];
    const orig = XMLSerializer.prototype.serializeToString;
    XMLSerializer.prototype.serializeToString = function (n) { const s = orig.call(this, n); if (n && n.id === 'canvas-svg') window.__svgDumps.push(s); return s; };
  });
  await Promise.all([page.waitForEvent('download'), page.click('#btn-canvas-save-png')]);
  const dump = await page.evaluate(() => window.__svgDumps.join('\n'));
  expect(dump).toContain('flow-line');
  expect(dump).not.toMatch(/<(rect|path)[^>]*live-status-pulse/);
  await expect(pulse(page, 'n-api')).toHaveCount(1);   // the canvas keeps it
});
