// 1.28.2: a flow whose traffic follows its connected nodes ("Follow status of") ignores its own status check,
// like "Only while up" does: its rules do not colour, dash, label or pulse the line (only the moving traffic shows
// the followed node's status), and the Status check section in Properties folds away to one line.
// With no usable check on the followed node, the flow's own check still applies (as before).
// The status source is a fake file on the app's own site (no host approval, no network beyond the test server).
const { test } = require('@playwright/test');
const { expect, openApp, trackPageErrors } = require('./helpers');

const SOURCE = { id: 'src-local', name: 'Local', kind: 'csv', url: 'tt-fake/status.csv' };
const GREEN = '#198754', RED = '#dc3545', BLUE = '#0d6efd';
const NODE_RULES = [{ when: 'eq', value: 'up', fill: GREEN, stroke: GREEN }, { when: 'eq', value: 'down', fill: RED, stroke: RED }];
const FLOW_RULES = [{ when: 'eq', value: 'up', stroke: BLUE, pulse: true, label: 'FLOW UP' }, { when: 'eq', value: 'down', stroke: RED, label: 'FLOW DOWN' }, { when: 'nodata', stroke: '#6c757d' }];
const check = (key, rules) => ({ enabled: true, check: { kind: 'source', sourceId: SOURCE.id, key }, rules });
const T = (extra) => Object.assign({ on: true, speed: 'normal', style: 'dashes' }, extra);
const BODY = 'name,status\na,up\nb,up\nf,down\n';

function model(traffic, mutate) {
  const m = {
    projectTitle: 'Follow', activeUser: 'Tester', threats: [], statusSources: [SOURCE],
    elements: [
      { id: 'n-a', type: 'process', name: 'A', x: 100, y: 100, width: 240, height: 80, secProps: {}, liveStatus: check('a', NODE_RULES) },
      { id: 'n-b', type: 'datastore', name: 'B', x: 700, y: 100, width: 240, height: 80, secProps: {}, liveStatus: check('b', NODE_RULES) },
    ],
    flows: [{ id: 'f-1', name: 'Orders', sourceId: 'n-a', targetId: 'n-b', sourceAnchor: 'right-2', targetAnchor: 'left-2', points: [], secProps: {}, color: '#334155', traffic, liveStatus: check('f', FLOW_RULES) }],
  };
  if (mutate) mutate(m);
  return m;
}
async function open(page, m, body = BODY) {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.route('**/tt-fake/status.csv', (route) => route.fulfill({ status: 200, contentType: 'text/csv', body }));
  await openApp(page, { session: m });
}
const liveOnAndRefresh = (page) => page.evaluate(async () => { app.setLiveStatus(true, { refresh: false }); await app.refreshLiveStatus({ manual: true }); });
const flowG = (page) => page.locator('#canvas-svg g[data-flow-id="f-1"]');
// Everything that decides how the line itself looks (not the moving traffic drawn on top of it).
const lineLook = (page) => flowG(page).evaluate((g) => {
  const line = g.querySelector('path.flow-line'), cs = getComputedStyle(line);
  return { gClass: g.getAttribute('class'), lineClass: [...line.classList].filter((c) => c !== 'tt-line-followed').join(' '),   // 1.28.3 hides the line under followed traffic
    stroke: cs.stroke, width: cs.strokeWidth, dash: cs.strokeDasharray, filter: cs.filter, opacity: cs.opacity,
    extras: [...g.querySelectorAll('[class*="live-status"]')].map((n) => n.getAttribute('class')) };
});
const selectFlow = (page) => page.evaluate(() => { app.state.selectedElementIds = []; app.handleFlowSelectionEvent('f-1'); });

for (const follow of ['source', 'target', 'both']) {
  test(`follow ${follow}, Always: the flow's own status rules do not touch the line; only the traffic shows the node`, async ({ page }) => {
    const errors = trackPageErrors(page);
    await open(page, model(T({ follow })));
    const before = await lineLook(page);   // live status off
    await liveOnAndRefresh(page);
    expect(await page.evaluate(() => app.liveItems().map((i) => i.id))).not.toContain('f-1');   // never checked
    expect(await lineLook(page)).toEqual(before);   // no colour, dash, label, pulse, tooltip from the flow's rules
    await expect(flowG(page).locator('path.flow-traffic')).toHaveCount(1);
    expect(await flowG(page).locator('path.flow-traffic').evaluate((p) => getComputedStyle(p).stroke)).toBe('rgb(25, 135, 84)');   // the node's green
    expect(errors).toEqual([]);
  });
}

test('follow with no usable check on the followed node: the flow\'s own check still colours the line', async ({ page }) => {
  await open(page, model(T({ follow: 'source' }), (m) => { delete m.elements[0].liveStatus; }));
  await liveOnAndRefresh(page);
  expect(await page.evaluate(() => app.liveItems().map((i) => i.id))).toContain('f-1');
  await expect(flowG(page).locator('.live-status-label-pill, .live-status-label')).not.toHaveCount(0);   // FLOW DOWN label
});

test('Properties: while the nodes decide, the Status check section folds to one line; otherwise it opens', async ({ page }) => {
  await open(page, model(T({ follow: 'source' })));
  await selectFlow(page);
  const box = page.locator('#box-props-live-status');
  await expect(box).toBeVisible();
  await expect(page.locator('#props-live-flow-off')).toBeVisible();
  await expect(page.locator('#props-live-flow-off')).toContainText('follows');
  await expect(page.locator('#props-live-details')).toBeHidden();
  await expect(page.locator('#box-props-live-anim')).toBeHidden();
  const folded = (await box.boundingBox()).height;
  // Follow off with Always: the flow's own check is used again and the section opens.
  await page.selectOption('#props-flow-traffic-follow', 'off');
  await expect(page.locator('#props-live-flow-off')).toBeHidden();
  await expect(page.locator('#props-live-details')).toBeVisible();
  expect((await box.boundingBox()).height).toBeGreaterThan(folded + 60);
  // Only while up with nodes that have a check: folded too.
  await page.evaluate(() => { const f = app.state.flows[0]; f.traffic = { ...f.traffic, when: 'up' }; app.refreshAppViewVisualWorkspace(); app.renderLiveStatusProps(); });
  await expect(page.locator('#props-live-flow-off')).toBeVisible();
  await expect(page.locator('#props-live-details')).toBeHidden();
});

test('a followed node that is disabled, or whose check cannot run, does not switch the flow\'s own check off', async ({ page }) => {
  await open(page, model(T({ follow: 'source' }), (m) => { m.elements[0].isDisabled = true; m.elements[1].liveStatus.check.sourceId = 'src-gone'; }));
  await liveOnAndRefresh(page);
  expect(await page.evaluate(() => app.liveItems().map((i) => i.id))).toContain('f-1');   // disabled start node: the line's own check
  await expect(flowG(page).locator('[class*="live-status-label"]')).not.toHaveCount(0);
  await page.evaluate(() => { const f = app.state.flows[0]; f.traffic = { ...f.traffic, follow: 'target' }; app.refreshAppViewVisualWorkspace(); });
  expect(await page.evaluate(() => app.liveItems().map((i) => i.id))).toContain('f-1');   // end node with a missing source: the line's own check
});

// ── 1.28.3: while followed traffic is drawn, the plain line under it is hidden (on screen only) ──

const lineOpacity = (page) => flowG(page).locator('path.flow-line').evaluate((l) => getComputedStyle(l).strokeOpacity);

test('followed traffic hides the thin line under it; the arrowhead stays; the line comes back when the traffic stops', async ({ page }) => {
  await open(page, model(T({ follow: 'source' })));
  expect(await lineOpacity(page)).toBe('1');   // live status off: no traffic, the plain line
  await liveOnAndRefresh(page);
  await expect(flowG(page).locator('path.flow-traffic')).toHaveCount(1);
  expect(await lineOpacity(page)).toBe('0');
  expect(await flowG(page).locator('path.flow-line').getAttribute('marker-end')).toMatch(/^url\(#/);   // arrowhead kept
  // Selected: the line is the selection highlight, so it shows.
  await selectFlow(page);
  expect(await lineOpacity(page)).toBe('1');
  await page.evaluate(() => { app.state.selectedFlowId = null; app.refreshAppViewVisualWorkspace(); });
  expect(await lineOpacity(page)).toBe('0');
  // The followed rule stops the traffic: the plain line again.
  await page.evaluate(() => { app.state.elements[0].liveStatus.rules[0].trafficSpeed = 'stopped'; app.refreshAppViewVisualWorkspace(); });
  await expect(flowG(page).locator('path.flow-traffic')).toHaveCount(0);
  expect(await lineOpacity(page)).toBe('1');
});

test('a flow with traffic that does not follow a node keeps its line; print shows the line', async ({ page }) => {
  await open(page, model(T({ follow: 'source' }), (m) => { m.flows.push({ ...m.flows[0], id: 'f-2', traffic: T(), liveStatus: undefined, sourceAnchor: 'bottom-2', targetAnchor: 'bottom-2' }); }));
  await liveOnAndRefresh(page);
  expect(await page.locator('#canvas-svg g[data-flow-id="f-2"] path.flow-line').evaluate((l) => getComputedStyle(l).strokeOpacity)).toBe('1');
  expect(await lineOpacity(page)).toBe('0');
  await page.emulateMedia({ media: 'print' });
  expect(await lineOpacity(page)).toBe('1');   // print has no traffic, so the line shows
});

test('PNG export draws the line (the export has no traffic)', async ({ page }) => {
  await open(page, model(T({ follow: 'source' })));
  await liveOnAndRefresh(page);
  expect(await lineOpacity(page)).toBe('0');
  await page.evaluate(() => {
    window.__svgDumps = [];
    const orig = XMLSerializer.prototype.serializeToString;
    XMLSerializer.prototype.serializeToString = function (n) { const s = orig.call(this, n); if (n && n.id === 'canvas-svg') window.__svgDumps.push(s); return s; };
  });
  await Promise.all([page.waitForEvent('download'), page.click('#btn-canvas-save-png')]);
  const dump = await page.evaluate(() => window.__svgDumps.join('\n'));
  expect(dump).toMatch(/<path[^>]*class="flow-line/);
  expect(dump).not.toMatch(/<path[^>]*tt-line-followed/);
  expect(await lineOpacity(page)).toBe('0');   // the canvas keeps it hidden
});

test('a followed line on a highlighted attack path shows the red highlight', async ({ page }) => {
  await open(page, model(T({ follow: 'source' })));
  await liveOnAndRefresh(page);
  expect(await lineOpacity(page)).toBe('0');
  await page.evaluate(() => app.highlightAttackPath({ nodes: ['n-a', 'n-b'], flows: ['f-1'] }));
  await expect(flowG(page)).toHaveClass(/ap-on/);
  expect(await lineOpacity(page)).toBe('1');
  expect(await flowG(page).locator('path.flow-line').evaluate((l) => getComputedStyle(l).stroke)).toBe('rgb(220, 53, 69)');
});
