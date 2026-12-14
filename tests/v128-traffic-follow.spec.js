// 1.28.0 flow traffic follows a connected node's live status: traffic.follow ('source' | 'target' | 'both') takes the
// colour of the followed node's matching rule and the rule's trafficSpeed ('stopped' | 'slow' | 'normal' | 'fast').
// The status source is a fake file on the app's own site (no host approval, no network beyond the test server).
const { test } = require('@playwright/test');
const { expect, openApp, downloadText } = require('./helpers');

const SOURCE = { id: 'src-local', name: 'Local', kind: 'csv', url: 'tt-fake/status.csv' };
const GREEN = '#198754', AMBER = '#ffc107', RED = '#dc3545';
const RULES = [
  { when: 'eq', value: 'up', fill: GREEN, stroke: GREEN, trafficSpeed: 'fast' },
  { when: 'eq', value: 'slow', stroke: AMBER, trafficSpeed: 'slow' },
  { when: 'eq', value: 'down', fill: RED, stroke: RED, trafficSpeed: 'stopped' },
  { when: 'eq', value: 'plain', fill: '#6f42c1' },
];
const check = (key) => ({ enabled: true, check: { kind: 'source', sourceId: SOURCE.id, key }, rules: RULES });

function model(traffic, mutate) {
  const m = {
    projectTitle: 'Follow', activeUser: 'Tester', threats: [], statusSources: [SOURCE],
    elements: [
      { id: 'n-a', type: 'process', name: 'A', x: 100, y: 100, width: 240, height: 80, secProps: {}, liveStatus: check('a') },
      { id: 'n-b', type: 'datastore', name: 'B', x: 700, y: 100, width: 240, height: 80, secProps: {}, liveStatus: check('b') },
      { id: 'n-c', type: 'process', name: 'C', x: 100, y: 400, width: 240, height: 80, secProps: {} },
    ],
    flows: [
      { id: 'f-1', name: 'Orders', sourceId: 'n-a', targetId: 'n-b', sourceAnchor: 'right-2', targetAnchor: 'left-2', points: [], secProps: {}, color: '#334155', traffic },
      { id: 'f-2', name: 'Plain', sourceId: 'n-c', targetId: 'n-b', sourceAnchor: 'right-2', targetAnchor: 'left-2', points: [], secProps: {}, traffic: { on: true, speed: 'normal', style: 'dashes', follow: 'source' } },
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
const traffic = (page, id) => page.locator(`#canvas-svg g[data-flow-id="${id}"] path.flow-traffic`);
const look = (page, id) => traffic(page, id).first().evaluate((p) => ({ stroke: p.getAttribute('stroke'), speed: (p.getAttribute('class').match(/tt-traffic-(slow|normal|fast)/) || [])[1] }));
const lineStroke = (page, id) => page.locator(`#canvas-svg g[data-flow-id="${id}"] path.flow-line`).getAttribute('stroke');
const T = (extra) => Object.assign({ on: true, speed: 'normal', style: 'dashes' }, extra);

test('the normaliser keeps follow source/target/both and rule trafficSpeed stopped/slow/normal/fast only', async ({ page }) => {
  await open(page, model(T()), '');
  const r = await page.evaluate(() => ({
    follow: ['source', 'target', 'both', 'off', '<x>', 1].map((v) => normalizeTraffic({ on: true, follow: v }).follow),
    speeds: ['stopped', 'slow', 'normal', 'fast', 'warp', ''].map((v) => normalizeLiveRule({ when: 'else', trafficSpeed: v }).trafficSpeed),
  }));
  expect(r.follow).toEqual(['source', 'target', 'both', undefined, undefined, undefined]);
  expect(r.speeds).toEqual(['stopped', 'slow', 'normal', 'fast', undefined, undefined]);
});

test('following the start node: the traffic takes its rule colour (fill, else border) and speed', async ({ page }) => {
  const status = await open(page, model(T({ follow: 'source' })), 'name,status\na,up\nb,down\n');
  await liveOnAndRefresh(page);
  expect(await look(page, 'f-1')).toEqual({ stroke: GREEN, speed: 'fast' });
  // What is drawn, not only the attribute: the light canvas paints dashes white by CSS.
  expect(await traffic(page, 'f-1').first().evaluate((p) => getComputedStyle(p).stroke)).toBe('rgb(25, 135, 84)');
  expect(await lineStroke(page, 'f-1')).not.toBe(GREEN);   // the line itself keeps its colour
  status.body = 'name,status\na,slow\nb,up\n';
  await refresh(page);
  expect(await look(page, 'f-1')).toEqual({ stroke: AMBER, speed: 'slow' });   // no fill: the border colour
  status.body = 'name,status\na,plain\nb,up\n';
  await refresh(page);
  expect(await look(page, 'f-1')).toEqual({ stroke: '#6f42c1', speed: 'normal' });   // no traffic speed on the rule: the flow's own
});

test('a stopped rule on the followed node draws no moving traffic', async ({ page }) => {
  await open(page, model(T({ follow: 'target', speed: 'slow' })), 'name,status\na,up\nb,down\n');
  await liveOnAndRefresh(page);
  await expect(traffic(page, 'f-1')).toHaveCount(0);
});

test('following both ends: the later matching rule wins, a tie goes to the start node', async ({ page }) => {
  const status = await open(page, model(T({ follow: 'both' })), 'name,status\na,up\nb,slow\n');
  await liveOnAndRefresh(page);
  expect(await look(page, 'f-1')).toEqual({ stroke: AMBER, speed: 'slow' });   // B's rule 2 beats A's rule 1
  status.body = 'name,status\na,down\nb,slow\n';
  await refresh(page);
  await expect(traffic(page, 'f-1')).toHaveCount(0);   // A's rule 3 (stopped) beats B's rule 2
  status.body = 'name,status\na,up\nb,unknown\n';
  await refresh(page);
  expect(await look(page, 'f-1')).toEqual({ stroke: GREEN, speed: 'fast' });   // only A matches
  await page.evaluate(() => { app.state.elements[1].liveStatus.rules = app.state.elements[1].liveStatus.rules.map((r) => Object.assign({}, r, { fill: '#0dcaf0', stroke: '#0dcaf0', trafficSpeed: 'slow' })); });
  status.body = 'name,status\na,up\nb,up\n';
  await refresh(page);
  expect(await look(page, 'f-1')).toEqual({ stroke: GREEN, speed: 'fast' });   // same index: the start node
});

test('fallback to the flow\'s own colour and speed: no status check, no match, pending, stale, live status off', async ({ page }) => {
  await open(page, model(T({ follow: 'source', speed: 'slow' })), 'name,status\na,unknown\nb,up\n');
  const own = async (id) => { const l = await look(page, id); expect(l.speed).toBe(id === 'f-1' ? 'slow' : 'normal'); expect(l.stroke).toBe(await lineStroke(page, id)); };
  await own('f-1');   // live status off
  await page.evaluate(() => app.setLiveStatus(true, { refresh: false }));
  await own('f-1');   // pending
  await refresh(page);
  await own('f-1');   // no match
  await own('f-2');   // C has no status check
  await page.evaluate(() => { const d = app.live.sourceData.get('src-local'); d.at -= 60 * 60 * 1000; app.renderSvgDiagramElements(); });
  await own('f-1');   // stale
});

test('a node look that changes without a new check (it goes stale) still redraws the following flow', async ({ page }) => {
  await open(page, model(T({ follow: 'source' })), 'name,status\na,up\nb,up\n');
  await liveOnAndRefresh(page);
  expect(await look(page, 'f-1')).toEqual({ stroke: GREEN, speed: 'fast' });
  await page.evaluate(() => { const d = app.live.sourceData.get('src-local'); d.at -= 60 * 60 * 1000; app.afterLiveResults({ checked: false }); });
  expect((await look(page, 'f-1')).speed).toBe('normal');
});

test('with "Only while up" the flow animates only while the followed node is up and its speed is not stopped (1.28.1: not the flow\'s own status)', async ({ page }) => {
  const status = await open(page, model(T({ follow: 'source', when: 'up' }), (m) => {
    m.flows[0].liveStatus = { enabled: true, check: { kind: 'source', sourceId: SOURCE.id, key: 'f' }, rules: [{ when: 'eq', value: 'up', stroke: '#0d6efd' }] };
  }), 'name,status\na,up\nb,up\nf,up\n');
  await liveOnAndRefresh(page);
  expect(await look(page, 'f-1')).toEqual({ stroke: GREEN, speed: 'fast' });   // the followed colour; the flow's own check is off
  status.body = 'name,status\na,down\nb,up\nf,up\n';
  await refresh(page);
  await expect(traffic(page, 'f-1')).toHaveCount(0);   // followed node down (and stopped)
  status.body = 'name,status\na,up\nb,up\nf,down\n';
  await refresh(page);
  await expect(traffic(page, 'f-1')).toHaveCount(1);   // the flow's own status no longer counts
});

test('Follow status of in Properties stores traffic.follow; each node rule has a labelled traffic speed', async ({ page }) => {
  await open(page, model(T()), '');
  await page.evaluate(() => { app.state.selectedElementIds = []; app.handleFlowSelectionEvent('f-1'); });
  const follow = page.getByLabel('Follow status of');
  await expect(follow).toHaveValue('off');
  await follow.selectOption('both');
  expect(await page.evaluate(() => app.state.flows[0].traffic.follow)).toBe('both');
  await follow.selectOption('off');
  expect(await page.evaluate(() => 'follow' in app.state.flows[0].traffic)).toBe(false);
  await expect(page.locator('#props-live-rules .live-rule-traffic-speed')).toHaveCount(0);   // flows have no such setting
  await page.evaluate(() => app.handleElementSelectionEvent('n-a'));
  const sel = page.getByLabel('Rule 4: flows following this: speed');
  await expect(sel).toHaveValue('');
  await expect(page.getByLabel('Rule 3: flows following this: speed')).toHaveValue('stopped');
  await sel.selectOption('slow');
  expect(await page.evaluate(() => app.state.elements[0].liveStatus.rules[3].trafficSpeed)).toBe('slow');
  await page.getByLabel('Rule 4: flows following this: speed').selectOption('');
  expect(await page.evaluate(() => 'trafficSpeed' in app.state.elements[0].liveStatus.rules[3])).toBe(false);
  await page.setViewportSize({ width: 375, height: 740 });
  const row = page.locator('#props-live-rules .live-rule-row').first();
  const r = await row.evaluate((n) => ({ sw: n.scrollWidth, cw: n.clientWidth }));
  expect(r.sw).toBeLessThanOrEqual(r.cw + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('JSON export keeps traffic.follow; PNG export and print leave the coloured traffic out', async ({ page }) => {
  await open(page, model(T({ follow: 'source' })), 'name,status\na,up\nb,up\n');
  await liveOnAndRefresh(page);
  const json = JSON.parse(await downloadText(page, '#btn-export'));
  expect(json.flows.find((f) => f.id === 'f-1').traffic).toEqual({ on: true, speed: 'normal', style: 'dashes', follow: 'source' });
  await page.emulateMedia({ media: 'print' });
  expect(await traffic(page, 'f-1').first().evaluate((p) => getComputedStyle(p).display)).toBe('none');
  await page.emulateMedia({ media: 'screen', reducedMotion: 'reduce' });
  expect(await traffic(page, 'f-1').first().evaluate((p) => getComputedStyle(p).animationName)).toBe('none');
});
