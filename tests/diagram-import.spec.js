// Import a diagram from Threat Dragon, draw.io or Excalidraw files, including PNG/SVG with the diagram embedded (1.26.0).
const zlib = require('node:zlib');
const { test } = require('@playwright/test');
const { openApp, demoSession, clickControl, expect } = require('./helpers');

// ── fixtures ──
const DRAWIO_MODEL = `<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>
<mxCell id="z" value="DMZ" style="rounded=0;dashed=1;fillColor=none;container=1;" vertex="1" parent="1"><mxGeometry x="0" y="0" width="400" height="300" as="geometry"/></mxCell>
<mxCell id="a" value="&lt;b&gt;Web&lt;/b&gt; app" style="rounded=1;html=1;" vertex="1" parent="z"><mxGeometry x="40" y="40" width="120" height="60" as="geometry"/></mxCell>
<mxCell id="b" value="Orders DB" style="shape=cylinder3;" vertex="1" parent="1"><mxGeometry x="600" y="40" width="80" height="100" as="geometry"/></mxCell>
<mxCell id="u" value="Customer" style="shape=umlActor;" vertex="1" parent="1"><mxGeometry x="-200" y="40" width="30" height="60" as="geometry"/></mxCell>
<mxCell id="c" value="Payments queue" style="rounded=1;" vertex="1" parent="1"><mxGeometry x="600" y="300" width="120" height="60" as="geometry"/></mxCell>
<mxCell id="e1" value="SQL" style="edgeStyle=orthogonal;" edge="1" parent="1" source="a" target="b"><mxGeometry relative="1" as="geometry"/></mxCell>
<mxCell id="e2" value="" edge="1" parent="1" source="u" target="a"><mxGeometry relative="1" as="geometry"/></mxCell>
<mxCell id="l" value="HTTPS" style="edgeLabel;" vertex="1" connectable="0" parent="e2"><mxGeometry x="0" y="0" relative="1" as="geometry"/></mxCell>
<mxCell id="e3" value="dangling" edge="1" parent="1" source="a"><mxGeometry relative="1" as="geometry"/></mxCell>
</root></mxGraphModel>`;
const DRAWIO = `<mxfile host="app.diagrams.net"><diagram name="Page-1" id="d1">${DRAWIO_MODEL}</diagram></mxfile>`;
const DRAWIO_COMPRESSED = `<mxfile><diagram name="Page-1">${zlib.deflateRawSync(Buffer.from(encodeURIComponent(DRAWIO_MODEL))).toString('base64')}</diagram></mxfile>`;

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function pngWith(textChunks) {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(1, 0); ihdr.writeUInt32BE(1, 4); ihdr[8] = 8; ihdr[9] = 2;
  const idat = zlib.deflateSync(Buffer.from([0, 255, 255, 255]));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr),
    ...textChunks.map(([k, v]) => chunk('tEXt', Buffer.concat([Buffer.from(k, 'latin1'), Buffer.from([0]), Buffer.from(v, 'latin1')]))),
    chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}
const htmlAttr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const EXCALIDRAW = {
  type: 'excalidraw', version: 2, source: 'https://excalidraw.com',
  elements: [
    { id: 'f1', type: 'frame', x: -50, y: -50, width: 700, height: 400, name: 'Cloud' },
    { id: 'r1', type: 'rectangle', x: 0, y: 0, width: 160, height: 80, boundElements: [{ id: 't1', type: 'text' }] },
    { id: 't1', type: 'text', x: 10, y: 10, width: 100, height: 20, text: 'API', containerId: 'r1' },
    { id: 'r2', type: 'ellipse', x: 400, y: 0, width: 160, height: 80 },
    { id: 't2', type: 'text', x: 410, y: 10, width: 100, height: 20, text: 'Users database', containerId: 'r2' },
    { id: 'a1', type: 'arrow', x: 160, y: 40, width: 240, height: 0, startBinding: { elementId: 'r1' }, endBinding: { elementId: 'r2' } },
    { id: 't3', type: 'text', x: 250, y: 30, width: 50, height: 20, text: 'reads', containerId: 'a1' },
    { id: 'gone', type: 'rectangle', x: 0, y: 500, width: 10, height: 10, isDeleted: true },
  ],
};
const excalidrawPayload = (scene) => JSON.stringify({ version: '1', encoding: 'bstring', compressed: true, encoded: zlib.deflateSync(Buffer.from(JSON.stringify(scene))).toString('latin1') });

const TD2 = {
  version: '2.2.0', summary: { title: 'TD model', owner: 'Ann' },
  detail: { diagrams: [
    { title: 'Main', cells: [
      { id: 'p', shape: 'process', position: { x: 100, y: 100 }, size: { width: 100, height: 100 }, data: { name: 'API', type: 'tm.Process', threats: [
        { title: 'Spoof the API', type: 'Spoofing', status: 'Open', severity: 'High', description: 'Someone pretends', mitigation: 'Use mTLS' },
        { title: 'Done one', type: 'Tampering', status: 'Mitigated', severity: 'Low', description: '', mitigation: 'Signed' }] } },
      { id: 's', shape: 'store', position: { x: 400, y: 100 }, size: { width: 160, height: 80 }, data: { name: 'DB', type: 'tm.Store', threats: [] } },
      { id: 'f', shape: 'flow', source: { cell: 'p' }, target: { cell: 's' }, data: { name: 'query', type: 'tm.Flow', threats: [{ title: 'Sniff', type: 'Information disclosure', status: 'Open', severity: 'Medium' }] } },
      { id: 'tb', shape: 'trust-boundary-box', position: { x: 50, y: 50 }, size: { width: 300, height: 250 }, data: { name: 'Internal', type: 'tm.BoundaryBox' } },
      { id: 'tc', shape: 'trust-boundary-curve', source: { x: 300, y: 0 }, target: { x: 300, y: 400 }, data: { name: 'Network', type: 'tm.Boundary' } },
    ] },
    { title: 'Second', cells: [{ id: 'act', shape: 'actor', position: { x: 0, y: 0 }, size: { width: 160, height: 80 }, data: { name: 'Admin', type: 'tm.Actor' } }] },
  ] },
};
const TD1 = {
  summary: { title: 'Old TD' },
  detail: { diagrams: [{ title: 'D', diagramJson: { cells: [
    { type: 'tm.Process', id: 'p1', position: { x: 10, y: 10 }, size: { width: 100, height: 100 }, attrs: { text: { text: 'Worker' } }, threats: [{ title: 'Crash it', type: 'Denial of service', status: 'Open', severity: 'High' }] },
    { type: 'tm.Actor', id: 'a1', position: { x: 300, y: 10 }, size: { width: 160, height: 80 }, attrs: { text: { text: 'User' } } },
    { type: 'tm.Flow', id: 'f1', source: { id: 'a1' }, target: { id: 'p1' }, labels: [{ attrs: { text: { text: 'job' } } }] },
    { type: 'tm.Boundary', id: 'b1', source: { x: 200, y: 0 }, target: { x: 200, y: 300 } },
  ] } }] },
};

/** Runs the app's converter on a file (name + bytes) and returns a compact summary. */
async function convert(page, name, buf) {
  return page.evaluate(async ([name, b64]) => {
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    const r = await diagramFileToModel(name, bytes);
    if (!r.model) return { format: r.format, reason: r.reason };
    const { session, warnings } = normalizeSession(r.model);
    const byName = (n) => session.elements.find(e => e.name === n);
    return { format: r.format, counts: r.counts, warnings,
      els: session.elements.map(e => ({ name: e.name, type: e.type, x: e.x, y: e.y, page: e.pageId })),
      flows: session.flows.map(f => ({ from: (session.elements.find(e => e.id === f.sourceId) || {}).name, to: (session.elements.find(e => e.id === f.targetId) || {}).name, name: f.name })),
      threats: session.threats.map(t => ({ title: t.title, category: t.category, status: t.status, on: (session.elements.find(e => e.id === t.elementId) || session.flows.find(f => f.id === t.elementId) || {}).name, likelihood: t.likelihood, mit: t.mitigationExplanation })),
      pages: (session.pages || []).map(p => p.name), title: session.projectTitle, web: byName('Web app') || null };
  }, [name, Buffer.from(buf).toString('base64')]);
}
const flowSet = (r) => r.flows.map(f => `${f.from}->${f.to}:${f.name}`).sort();
const typeOf = (r, n) => (r.els.find(e => e.name === n) || {}).type;

test('draw.io file: shapes, containers as zones, edges and edge labels; positions are absolute', async ({ page }) => {
  await openApp(page);
  for (const xml of [DRAWIO, DRAWIO_COMPRESSED]) {
    const r = await convert(page, 'arch.drawio', Buffer.from(xml));
    expect(r.format).toBe('draw.io');
    expect(typeOf(r, 'DMZ')).toBe('boundary');
    expect(typeOf(r, 'Web app')).toBe('process');
    expect(typeOf(r, 'Orders DB')).toBe('datastore');
    expect(typeOf(r, 'Customer')).toBe('interactor');
    expect(typeOf(r, 'Payments queue')).toBe('datastore');   // the label decides when the shape does not
    expect([r.web.x, r.web.y]).toEqual([40, 40]);
    expect(flowSet(r)).toEqual(['Customer->Web app:HTTPS', 'Web app->Orders DB:SQL']);
  }
});

test('draw.io PNG and SVG exports with the diagram embedded', async ({ page }) => {
  await openApp(page);
  const png = pngWith([['mxfile', encodeURIComponent(DRAWIO)]]);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" content="${htmlAttr(DRAWIO)}" width="10" height="10"><rect width="10" height="10"/></svg>`;
  for (const [name, buf] of [['arch.drawio.png', png], ['arch.drawio.svg', Buffer.from(svg)]]) {
    const r = await convert(page, name, buf);
    expect(r.format).toBe('draw.io');
    expect(r.counts).toEqual({ components: 4, zones: 1, flows: 2, threats: 0, pages: 1 });
  }
});

test('Excalidraw file, PNG and SVG: shapes with their text, arrows bound to shapes, frames as zones', async ({ page }) => {
  await openApp(page);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg"><!-- svg-source:excalidraw --><metadata><!-- payload-type:application/vnd.excalidraw+json --><!-- payload-version:2 --><!-- payload-start -->${Buffer.from(excalidrawPayload(EXCALIDRAW), 'latin1').toString('base64')}<!-- payload-end --></metadata><rect/></svg>`;
  const files = [['scene.excalidraw', Buffer.from(JSON.stringify(EXCALIDRAW))], ['scene.png', pngWith([['application/vnd.excalidraw+json', excalidrawPayload(EXCALIDRAW)]])], ['scene.svg', Buffer.from(svg)]];
  for (const [name, buf] of files) {
    const r = await convert(page, name, buf);
    expect(r.format).toBe('Excalidraw');
    expect(typeOf(r, 'Cloud')).toBe('boundary');
    expect(typeOf(r, 'API')).toBe('process');
    expect(typeOf(r, 'Users database')).toBe('datastore');
    expect(flowSet(r)).toEqual(['API->Users database:reads']);
    expect(r.els.length).toBe(3);   // the deleted shape and the labels are not shapes of their own
  }
});

test('Threat Dragon v2: components, zones, boundary lines, flows, threats and one page per diagram', async ({ page }) => {
  await openApp(page);
  const r = await convert(page, 'model.json', Buffer.from(JSON.stringify(TD2)));
  expect(r.format).toBe('Threat Dragon');
  expect(r.title).toBe('TD model');
  expect(r.pages).toEqual(['Main', 'Second']);
  expect(typeOf(r, 'API')).toBe('process'); expect(typeOf(r, 'DB')).toBe('datastore'); expect(typeOf(r, 'Admin')).toBe('interactor');
  expect(typeOf(r, 'Internal')).toBe('boundary'); expect(typeOf(r, 'Network')).toBe('boundary_line');
  expect(r.els.find(e => e.name === 'Admin').page).not.toBe(r.els.find(e => e.name === 'API').page);
  expect(flowSet(r)).toEqual(['API->DB:query']);
  const spoof = r.threats.find(t => t.title === 'Spoof the API');
  expect(spoof).toMatchObject({ category: 'Spoofing', status: 'Open / Unmitigated', on: 'API', likelihood: '4' });
  expect(spoof.mit).toContain('Use mTLS');
  expect(r.threats.find(t => t.title === 'Done one').status).toBe('Mitigated / Resolved');
  expect(r.threats.find(t => t.title === 'Sniff')).toMatchObject({ category: 'Information Disclosure', on: 'query' });
});

test('Threat Dragon v1 files work too', async ({ page }) => {
  await openApp(page);
  const r = await convert(page, 'old.json', Buffer.from(JSON.stringify(TD1)));
  expect(r.format).toBe('Threat Dragon');
  expect(typeOf(r, 'Worker')).toBe('process'); expect(typeOf(r, 'User')).toBe('interactor');
  expect(r.els.some(e => e.type === 'boundary_line')).toBe(true);
  expect(flowSet(r)).toEqual(['User->Worker:job']);
  expect(r.threats[0]).toMatchObject({ title: 'Crash it', category: 'Denial of Service' });
});

test('a plain picture has no diagram data; hostile files are refused or reduced to text', async ({ page }) => {
  await openApp(page);
  expect((await convert(page, 'photo.png', pngWith([]))).format).toBeNull();
  expect((await convert(page, 'photo.jpg', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]))).format).toBeNull();
  const evil = DRAWIO.replace('Orders DB', '&lt;img src=x onerror=window.__pwned=1&gt;DB');
  // A DOCTYPE with an internal subset (entity declarations) is refused outright (1.26.1).
  const entity = await page.evaluate(async (t) => { try { await diagramFileToModel('evil.drawio', new TextEncoder().encode(t)); return null; } catch (e) { return e.message; } },
    evil.replace('<mxfile', '<!DOCTYPE x [<!ENTITY e "boom">]><mxfile'));
  expect(entity).toMatch(/entities/);
  const r = await convert(page, 'evil.drawio', Buffer.from(evil));
  expect(r.els.some(e => /<|onerror/.test(e.name) && !/^<img/.test(e.name))).toBe(false);
  expect(await page.evaluate(() => window.__pwned)).toBeUndefined();
});

test('the Import diagram dialog imports an embedded diagram and offers the prompt for a plain picture', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openApp(page, { session: demoSession() });
  await clickControl(page, '#btn-import-diagram');
  await expect(page.locator('#modal-diagram-import')).toBeVisible();
  await page.setInputFiles('#diagram-import-file', { name: 'photo.png', mimeType: 'image/png', buffer: pngWith([]) });
  await expect(page.locator('#diagram-import-none')).toBeVisible();
  await page.click('#btn-diagram-copy-prompt');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('flowchart');
  await page.fill('#diagram-import-answer', 'flowchart LR\n  A[Client] --> B[(Store)]');
  await page.click('#btn-diagram-open-mermaid');
  await expect(page.locator('#modal-mermaid-import')).toBeVisible();
  await expect(page.locator('#mermaid-import-text')).toHaveValue(/A\[Client\]/);
  // Bootstrap ignores Escape while the dialog is still fading in (slow CI runners): wait until it has finished opening.
  await page.waitForFunction(() => { const m = bootstrap.Modal.getInstance(document.getElementById('modal-mermaid-import')); return m && !m._isTransitioning; });
  await page.keyboard.press('Escape');
  await expect(page.locator('#modal-mermaid-import')).toBeHidden();

  await clickControl(page, '#btn-import-diagram');
  await page.setInputFiles('#diagram-import-file', { name: 'model.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(TD2)) });
  await expect(page.locator('#diagram-import-found')).toContainText('Threat Dragon');
  await expect(page.locator('#diagram-import-found')).toContainText('3 threats');
  await page.click('#btn-diagram-import-go');
  await expect(page.locator('#modal-diagram-import')).toBeHidden();
  await expect.poll(() => page.evaluate(() => app.state.projectTitle)).toBe('TD model');
  expect(await page.evaluate(() => app.state.threats.length)).toBe(3);
});

test('many compressed chunks share one unpacking budget (no zip bomb)', async ({ page }) => {
  await openApp(page);
  const bomb = zlib.deflateSync(Buffer.alloc(6 * 1024 * 1024));   // 6 MB of zeros, a few KB packed
  const z = (k) => { const data = Buffer.concat([Buffer.from(k, 'latin1'), Buffer.from([0, 0]), bomb]); return chunk('zTXt', data); };
  const head = pngWith([]);
  const iend = head.length - 12;
  const png = Buffer.concat([head.subarray(0, iend), ...Array.from({ length: 12 }, () => z('mxfile')), head.subarray(iend)]);
  const r = await page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    const t = performance.now(); let res; try { res = await diagramFileToModel('bomb.png', bytes); } catch (e) { res = { error: e.message }; }
    return { ms: performance.now() - t, format: res.format || null, error: res.error || null };
  }, png.toString('base64'));
  expect(r.ms).toBeLessThan(5000);
  expect(r.format).toBeNull();
});

test('payloads in imported diagram names never run or inject markup', async ({ page }) => {
  await openApp(page, { session: demoSession() });
  const p = '<img src=x onerror="window.__pwned=1"><svg onload="window.__pwned=2">';
  const td = JSON.parse(JSON.stringify(TD2));
  td.summary.title = p;
  td.detail.diagrams[0].title = p;
  td.detail.diagrams[0].cells.forEach(c => { c.data.name = p; (c.data.threats || []).forEach(t => { t.title = p; t.description = p; t.mitigation = p; }); });
  await clickControl(page, '#btn-import-diagram');
  await page.setInputFiles('#diagram-import-file', { name: `${p}.json`, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(td)) });
  await expect(page.locator('#diagram-import-found')).toBeVisible();
  await page.click('#btn-diagram-import-go');
  await expect(page.locator('#modal-diagram-import')).toBeHidden();
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.__pwned)).toBeUndefined();
  expect(await page.locator('img[onerror], svg[onload]').count()).toBe(0);
});

test('review: a large draw.io PNG chunk, Threat Dragon notes and long scope, and files that are not pictures', async ({ page }) => {
  await openApp(page);
  // ~300 KB tEXt chunk
  let cells = '';
  for (let i = 0; i < 1500; i++) cells += `<mxCell id="v${i}" value="Service number ${i} with a fairly long label" style="rounded=1;" vertex="1" parent="1"><mxGeometry x="${(i % 40) * 200}" y="${Math.floor(i / 40) * 120}" width="160" height="80" as="geometry"/></mxCell>`;
  const big = `<mxfile><diagram name="Big"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>${cells}</root></mxGraphModel></diagram></mxfile>`;
  const png = pngWith([['mxfile', encodeURIComponent(big)]]);
  expect(png.length).toBeGreaterThan(250000);
  const r = await convert(page, 'big.drawio.png', png);
  expect(r.format).toBe('draw.io');
  expect(r.counts.components).toBe(1500);
  // Threat Dragon: descriptions go to notes, the scope keeps its paragraphs
  const td = JSON.parse(JSON.stringify(TD2));
  td.summary.description = 'Para one.\n\n' + 'x'.repeat(1500);
  td.detail.diagrams[0].cells[0].data.description = 'Handles card payments, PCI scope';
  td.detail.diagrams[0].cells[2].data.description = 'TLS 1.3';
  const n = await page.evaluate(async (t) => {
    const out = await diagramFileToModel('td.json', new TextEncoder().encode(t));
    const s = normalizeSession(out.model).session;
    return { scope: s.scopeDefinition, notes: s.elements.find(e => e.name === 'API').notes, flowNotes: s.flows[0].notes };
  }, JSON.stringify(td));
  expect(n.scope.length).toBeGreaterThan(1500);
  expect(n.scope).toContain('\n\n');
  expect(n.notes).toBe('Handles card payments, PCI scope');
  expect(n.flowNotes).toBe('TLS 1.3');
  // A Threat Tiger model is pointed to Import JSON; an unknown text file says why, neither offers the AI prompt
  const own = await convert(page, 'mine.json', Buffer.from(JSON.stringify({ appVersion: '1.25.0', projectTitle: 'x', elements: [], flows: [], threats: [] })));
  expect(own.format).toBeNull();
  expect(own.reason).toContain('Import JSON');
  await page.evaluate(() => app.state.elements.length);
  await clickControl(page, '#btn-import-diagram');
  await page.setInputFiles('#diagram-import-file', { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await expect(page.locator('#diagram-import-error')).toBeVisible();
  await expect(page.locator('#diagram-import-none')).toBeHidden();
});

test('review: only the latest chosen file counts in the Import diagram dialog', async ({ page }) => {
  await openApp(page, { session: demoSession() });
  await page.evaluate(() => {
    const real = window.diagramFileToModel;
    window.diagramFileToModel = async (name, bytes) => { if (name === 'slow.json') await new Promise(r => setTimeout(r, 800)); return real(name, bytes); };
  });
  await clickControl(page, '#btn-import-diagram');
  await page.setInputFiles('#diagram-import-file', { name: 'slow.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(TD1)) });
  await page.setInputFiles('#diagram-import-file', { name: 'fast.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(TD2)) });
  await page.waitForTimeout(1200);
  await expect(page.locator('#diagram-import-filename')).toHaveText('fast.json');
  await expect(page.locator('#diagram-import-found')).toContainText('3 threats');
});
