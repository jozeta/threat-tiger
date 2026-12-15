// 1.28.1 flow traffic "Only while up" and the flow's own status check:
// - "Only while up" (traffic.when 'up') means the connected nodes are up: the ones named by "Follow status of", or both
//   ends when it is off; the flow's own status check no longer decides it.
// - While a flow animates only while up, its own status check is off (kept in the model, shown disabled in Properties).
// - Flows never get a status dot; the status text is the line's tooltip.
// - Never a double animation: one traffic overlay per leg, no pulse on a flow whose own check is off.
// The status source is a fake file on the app's own site (no host approval, no network beyond the test server).
const { test } = require('@playwright/test');
const { expect, openApp, downloadText, trackPageErrors } = require('./helpers');

const SOURCE = { id: 'src-local', name: 'Local', kind: 'csv', url: 'tt-fake/status.csv' };
const GREEN = '#198754', AMBER = '#ffc107', RED = '#dc3545', BLUE = '#0d6efd';
const RULES = [
  { when: 'eq', value: 'up', fill: GREEN, stroke: GREEN, trafficSpeed: 'fast' },
  { when: 'eq', value: 'slow', stroke: AMBER, trafficSpeed: 'slow' },
  { when: 'eq', value: 'down', fill: RED, stroke: RED },
  { when: 'eq', value: 'plain', fill: '#6f42c1' },
];
const FLOW_RULES = [{ when: 'eq', value: 'up', stroke: BLUE, pulse: true, label: 'FLOW UP' }, { when: 'eq', value: 'down', stroke: RED, label: 'FLOW DOWN' }];
const check = (key, rules = RULES) => ({ enabled: true, check: { kind: 'source', sourceId: SOURCE.id, key }, rules });
const T = (extra) => Object.assign({ on: true, speed: 'normal', style: 'dashes', when: 'up' }, extra);

function model(traffic, mutate) {
  const m = {
    projectTitle: 'Flow live', activeUser: 'Tester', threats: [], statusSources: [SOURCE],
    elements: [
      { id: 'n-a', type: 'process', name: 'A', x: 100, y: 100, width: 240, height: 80, secProps: {}, liveStatus: check('a') },
      { id: 'n-b', type: 'datastore', name: 'B', x: 700, y: 100, width: 240, height: 80, secProps: {}, liveStatus: check('b') },
    ],
    flows: [
      { id: 'f-1', name: 'Orders', sourceId: 'n-a', targetId: 'n-b', sourceAnchor: 'right-2', targetAnchor: 'left-2', points: [], secProps: {}, color: '#334155', traffic, liveStatus: check('f', FLOW_RULES) },
    ],
  };
  if (mutate) mutate(m);
  return m;
}

async function open(page, m, body) {
  await page.setViewportSize({ width: 1600, height: 1000 });
  const status = { body };
  await page.route('**/tt-fake/status.csv', (route) => route.fulfill({ status: 200, contentType: 'text/csv', body: status.body }));
  await openApp(page, { session: m });
  return status;
}
const liveOnAndRefresh = (page) => page.evaluate(async () => { app.setLiveStatus(true, { refresh: false }); await app.refreshLiveStatus({ manual: true }); });
const refresh = (page) => page.evaluate(() => app.refreshLiveStatus({ manual: true }));
const flowG = (page, id) => page.locator(`#canvas-svg g[data-flow-id="${id}"]`);
const traffic = (page, id) => flowG(page, id).locator('path.flow-traffic');
const look = (page, id) => traffic(page, id).first().evaluate((p) => ({ stroke: p.getAttribute('stroke'), speed: (p.getAttribute('class').match(/tt-traffic-(slow|normal|fast)/) || [])[1] }));
const selectFlow = (page, id) => page.evaluate((x) => { app.state.selectedElementIds = []; app.handleFlowSelectionEvent(x); }, id);

// ── 1. "Only while up" follows the connected nodes ─────────────────────────────────

test('"Only while up" with follow off: both ends must be up; the flow\'s own status does not count', async ({ page }) => {
  const errors = trackPageErrors(page);
  const status = await open(page, model(T()), 'name,status\na,up\nb,up\nf,down\n');
  await expect(traffic(page, 'f-1')).toHaveCount(0);   // live status off: still
  await liveOnAndRefresh(page);
  await expect(traffic(page, 'f-1')).toHaveCount(1);   // both nodes up, the flow's own check says down
  expect((await look(page, 'f-1')).speed).toBe('normal');   // follow off: the flow's own speed
  status.body = 'name,status\na,up\nb,down\nf,up\n';
  await refresh(page);
  await expect(traffic(page, 'f-1')).toHaveCount(0);   // the end node is down
  status.body = 'name,status\na,up\nb,plain\nf,up\n';
  await refresh(page);
  await expect(traffic(page, 'f-1')).toHaveCount(0);   // matched, but "plain" is not an up value
  status.body = 'name,status\na,up\nf,up\n';
  await refresh(page);
  await expect(traffic(page, 'f-1')).toHaveCount(0);   // no data for B
  status.body = 'name,status\na,up\nb,up\n';
  await refresh(page);
  await expect(traffic(page, 'f-1')).toHaveCount(1);
  await page.evaluate(() => { const d = app.live.sourceData.get('src-local'); d.at -= 60 * 60 * 1000; app.renderSvgDiagramElements(); });
  await expect(traffic(page, 'f-1')).toHaveCount(0);   // stale
  await refresh(page);
  await expect(traffic(page, 'f-1')).toHaveCount(1);
  await page.evaluate(() => app.setLiveStatus(false));
  await expect(traffic(page, 'f-1')).toHaveCount(0);   // live status off
  expect(errors).toEqual([]);
});

test('"Only while up" with one checked node and one end without a check: only the checked node counts', async ({ page }) => {
  const status = await open(page, model(T(), (m) => { delete m.elements[1].liveStatus; }), 'name,status\na,up\nf,down\n');
  await liveOnAndRefresh(page);
  await expect(traffic(page, 'f-1')).toHaveCount(1);   // B has no check: ignored, not blocking; the flow's own "down" does not count
  status.body = 'name,status\na,down\nf,up\n';
  await refresh(page);
  await expect(traffic(page, 'f-1')).toHaveCount(0);
  expect(await page.evaluate(() => app.liveItems().map((it) => it.id))).not.toContain('f-1');   // the nodes decide: own check off
});

test('an older model: ends that cannot carry a check (Threat Modelling palette) leave "Only while up" to the flow\'s own check', async ({ page }) => {
  const status = await open(page, model(T(), (m) => { m.elements.forEach((e) => { e.placedFrom = 'threat'; }); }), 'name,status\na,up\nb,up\nf,up\n');
  await liveOnAndRefresh(page);
  await expect(traffic(page, 'f-1')).toHaveCount(1);
  expect(await flowG(page, 'f-1').locator('path.flow-line').getAttribute('stroke')).toBe(BLUE);   // coloured by its own rule
  await expect(flowG(page, 'f-1').locator('.live-status-label')).toHaveText('FLOW UP');
  await expect(flowG(page, 'f-1').locator('.live-status-pulse')).toHaveCount(1);
  await expect(flowG(page, 'f-1').locator('.live-status-ind')).toHaveCount(0);   // still no dot
  await expect(flowG(page, 'f-1').locator(':scope > title.live-status-tip')).toHaveCount(1);
  status.body = 'name,status\na,up\nb,up\nf,down\n';
  await refresh(page);
  await expect(traffic(page, 'f-1')).toHaveCount(0);   // its own status is down
  await selectFlow(page, 'f-1');
  await expect(page.locator('#props-live-enabled')).toBeEnabled();
  await expect(page.locator('#props-live-flow-off')).toBeHidden();
  await expect(page.locator('#props-flow-traffic-nocheck')).toBeHidden();
});

test('"Only while up" with no check on the nodes or the line is still, and the traffic section says what to add', async ({ page }) => {
  await open(page, model(T(), (m) => { delete m.elements[0].liveStatus; delete m.elements[1].liveStatus; delete m.flows[0].liveStatus; }), 'name,status\na,up\nb,up\n');
  await liveOnAndRefresh(page);
  await expect(traffic(page, 'f-1')).toHaveCount(0);
  await selectFlow(page, 'f-1');
  const hint = page.locator('#props-flow-traffic-nocheck');
  await expect(hint).toBeVisible();
  await expect(hint).toContainText('Add a status check to a connected node (or to this line) to animate it.');
  await page.locator('#props-flow-traffic-when').selectOption('always');
  await expect(hint).toBeHidden();
});

test('"Only while up" uses the followed node(s) only; speed and colour still come from their rules', async ({ page }) => {
  const status = await open(page, model(T({ follow: 'source' })), 'name,status\na,up\nb,down\nf,down\n');
  await liveOnAndRefresh(page);
  await expect(traffic(page, 'f-1')).toHaveCount(1);   // only the start node counts
  expect(await look(page, 'f-1')).toEqual({ stroke: GREEN, speed: 'fast' });
  status.body = 'name,status\na,slow\nb,up\nf,up\n';
  await refresh(page);
  await expect(traffic(page, 'f-1')).toHaveCount(0);   // "slow" is not up
  await page.evaluate(() => { app.state.flows[0].traffic.follow = 'target'; app.renderSvgDiagramElements(); });
  await expect(traffic(page, 'f-1')).toHaveCount(1);   // the end node is up
  expect(await look(page, 'f-1')).toEqual({ stroke: GREEN, speed: 'fast' });
  await page.evaluate(() => { app.state.flows[0].traffic.follow = 'both'; app.renderSvgDiagramElements(); });
  await expect(traffic(page, 'f-1')).toHaveCount(0);   // both: A is not up
  status.body = 'name,status\na,up\nb,up\n';
  await refresh(page);
  await expect(traffic(page, 'f-1')).toHaveCount(1);
  // A stopped rule still stops it, even when the node's value counts as up.
  await page.evaluate(() => { app.state.elements[0].liveStatus.rules[0].trafficSpeed = 'stopped'; app.renderSvgDiagramElements(); });
  await expect(traffic(page, 'f-1')).toHaveCount(0);
});

// ── 2. The flow's own status check is off while it animates only while up ──────────

test('with "Only while up" the flow\'s own check is not evaluated, coloured, pulsed or labelled, but stays in the model', async ({ page }) => {
  await open(page, model(T()), 'name,status\na,up\nb,up\nf,up\n');
  await liveOnAndRefresh(page);
  const r = await page.evaluate(() => ({ items: app.liveItems().map((it) => it.id), look: app.liveLookFor(app.state.flows[0]) }));
  expect(r.items).not.toContain('f-1');
  expect(r.look).toBeNull();
  expect(await flowG(page, 'f-1').locator('path.flow-line').getAttribute('stroke')).not.toBe(BLUE);
  await expect(flowG(page, 'f-1').locator('.live-status-pulse')).toHaveCount(0);
  await expect(flowG(page, 'f-1').locator('.live-status-label-pill')).toHaveCount(0);
  await expect(flowG(page, 'f-1').locator('.live-status-ind')).toHaveCount(0);
  await expect(flowG(page, 'f-1').locator('title.live-status-tip')).toHaveCount(0);
  const json = JSON.parse(await downloadText(page, '#btn-export'));
  expect(json.flows[0].liveStatus.enabled).toBe(true);
  expect(json.flows[0].liveStatus.rules).toHaveLength(2);
  // Back to "Always": the flow's own check works again.
  await page.evaluate(() => { delete app.state.flows[0].traffic.when; app.renderSvgDiagramElements(); });
  await refresh(page);
  expect(await flowG(page, 'f-1').locator('path.flow-line').getAttribute('stroke')).toBe(BLUE);
  await expect(flowG(page, 'f-1').locator('.live-status-pulse')).toHaveCount(1);
});

test('Properties: the flow\'s Status check folds to a note while "Only while up"; the animation choice stays usable above', async ({ page }) => {
  await open(page, model(T()), 'name,status\na,up\nb,up\nf,up\n');
  await selectFlow(page, 'f-1');
  const note = page.locator('#props-live-flow-off');
  await expect(note).toBeVisible();
  await expect(note).toContainText('Off while the traffic animates only while the connected nodes are up');
  await expect(page.locator('#props-live-enabled')).toBeDisabled();
  await expect(page.locator('#props-live-enabled')).toBeChecked();   // the stored setting is kept
  await expect(page.locator('#btn-live-test-check')).toBeDisabled();
  await expect(page.locator('#props-live-rules .live-rule-when').first()).toBeDisabled();
  // 1.28.2: the section folds away (details and the repeated animation controls hidden); Traffic animation above is usable.
  await expect(page.locator('#props-live-details')).toBeHidden();
  await expect(page.locator('#box-props-live-anim')).toBeHidden();
  await expect(page.locator('#props-flow-traffic-when')).toBeEnabled();
  await page.locator('#props-flow-traffic-when').selectOption('always');
  await expect(page.locator('#props-live-anim')).toBeVisible();
  await expect(note).toBeHidden();
  await expect(page.locator('#props-live-enabled')).toBeEnabled();
  await expect(page.locator('#btn-live-test-check')).toBeEnabled();
  await page.locator('#props-flow-traffic-when').selectOption('up');
  await expect(note).toBeVisible();
  await expect(page.locator('#props-live-enabled')).toBeDisabled();
  // A shape's check is never disabled.
  await page.evaluate(() => app.handleElementSelectionEvent('n-a'));
  await expect(note).toBeHidden();
  await expect(page.locator('#props-live-enabled')).toBeEnabled();
});

// ── 3. No status dot on flows ──────────────────────────────────────────────────────

test('flows have no status dot in any mode: the status text is the line\'s tooltip; the rule label stays', async ({ page }) => {
  await open(page, model({ on: true, speed: 'normal', style: 'dashes' }), 'name,status\na,up\nb,up\nf,up\n');
  await liveOnAndRefresh(page);
  await expect(page.locator('#canvas-svg g[data-flow-id] .live-status-ind')).toHaveCount(0);
  const tip = flowG(page, 'f-1').locator(':scope > title.live-status-tip');
  await expect(tip).toHaveCount(1);
  expect(await tip.textContent()).toMatch(/^Orders: up, checked .*FLOW UP/);
  await expect(flowG(page, 'f-1').locator('.live-status-label')).toHaveText('FLOW UP');
  await page.evaluate(() => { app.state.flows[0].traffic = { on: false, speed: 'normal', style: 'dashes' }; app.renderSvgDiagramElements(); });
  await expect(page.locator('#canvas-svg g[data-flow-id] .live-status-ind')).toHaveCount(0);
  await expect(flowG(page, 'f-1').locator(':scope > title.live-status-tip')).toHaveCount(1);
  await page.evaluate(() => app.setLiveStatus(false));
  await expect(flowG(page, 'f-1').locator('title.live-status-tip')).toHaveCount(0);
});

// ── 4. Never a double animation ────────────────────────────────────────────────────

test('never a double animation: one traffic overlay per leg and no pulse on a flow whose own check is off', async ({ page }) => {
  await open(page, model(T({ follow: 'both' }), (m) => { m.flows[0].isBidirectional = true; }), 'name,status\na,up\nb,up\nf,up\n');
  await liveOnAndRefresh(page);
  for (let i = 0; i < 3; i++) {   // repeated checks and redraws do not stack overlays
    await refresh(page);
    await page.evaluate(() => app.renderSvgDiagramElements());
  }
  await expect(traffic(page, 'f-1')).toHaveCount(2);
  await expect(flowG(page, 'f-1').locator('path.flow-traffic.tt-traffic-back')).toHaveCount(1);
  await expect(flowG(page, 'f-1').locator('.live-status-pulse')).toHaveCount(0);
  await expect(flowG(page, 'f-1').locator('[class*="pulse"]')).toHaveCount(0);
  await page.evaluate(() => { app.state.flows[0].isBidirectional = false; app.renderSvgDiagramElements(); });
  await expect(traffic(page, 'f-1')).toHaveCount(1);
  await expect(flowG(page, 'f-1').locator('.live-status-pulse')).toHaveCount(0);
});
