// Diagram import fixes (1.26.1): slow-regex floods, the dialog's stale state and double import, arrow direction,
// draw.io groups and tables, plain-text labels, caps that say what they left out, more Threat Dragon fields and
// curved boundaries, unreadable pages and malformed PNG text chunks.
const zlib = require('node:zlib');
const { test } = require('@playwright/test');
const { openApp, demoSession, clickControl, expect } = require('./helpers');

// ── fixtures ──
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function pngWithChunks(chunks) {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(1, 0); ihdr.writeUInt32BE(1, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), ...chunks,
    chunk('IDAT', zlib.deflateSync(Buffer.from([0, 255, 255, 255]))), chunk('IEND', Buffer.alloc(0))]);
}
const graph = (cells) => `<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>${cells}</root></mxGraphModel>`;
const vertex = (id, value, style, x, y, parent = '1', w = 100, h = 60) =>
  `<mxCell id="${id}" value="${value}" style="${style}" vertex="1" parent="${parent}"><mxGeometry x="${x}" y="${y}" width="${w}" height="${h}" as="geometry"/></mxCell>`;
const edge = (id, value, style, source, target) =>
  `<mxCell id="${id}" value="${value}" style="${style}" edge="1" parent="1" source="${source}" target="${target}"><mxGeometry relative="1" as="geometry"/></mxCell>`;
const packed = (model) => zlib.deflateRawSync(Buffer.from(encodeURIComponent(model))).toString('base64');

/** Runs the app's converter on a file; returns the raw result, the normalized session and any thrown error. */
async function run(page, name, buf) {
  return page.evaluate(async ([name, b64]) => {
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    const t0 = performance.now();
    let r;
    try { r = await diagramFileToModel(name, bytes); } catch (e) { return { error: String(e && e.message || e), ms: performance.now() - t0 }; }
    const ms = performance.now() - t0;
    if (!r.model) return { format: r.format, reason: r.reason, ms };
    const { session } = normalizeSession(r.model);
    const nameOf = (id) => (session.elements.find(e => e.id === id) || {}).name;
    return { ms, format: r.format, counts: r.counts, warnings: r.warnings, els: session.elements,
      flows: session.flows.map(f => ({ ...f, from: nameOf(f.sourceId), to: nameOf(f.targetId) })), threats: session.threats };
  }, [name, Buffer.from(buf).toString('base64')]);
}
const el = (r, name) => r.els.find(e => e.name === name);

test('bug 3: DOCTYPE and payload floods are handled in well under a second', async ({ page }) => {
  test.setTimeout(60000);
  await openApp(page);
  const n = 150000;   // ~1.5 MB each
  const svgFlood = '<svg xmlns="http://www.w3.org/2000/svg">' + '<!DOCTYPE['.repeat(n) + '</svg>';
  const dioFlood = '<mxfile>' + '<!DOCTYPE['.repeat(n) + '</mxfile>';
  for (const [name, text] of [['flood.svg', svgFlood], ['flood.drawio', dioFlood]]) {
    expect(text.length).toBeGreaterThan(1400000);
    const r = await run(page, name, Buffer.from(text));
    expect(r.ms).toBeLessThan(1000);
    expect(r.error || r.reason).toMatch(/entit/i);
  }
  const payloadFlood = '<svg xmlns="http://www.w3.org/2000/svg"><metadata><!-- payload-start -->' + ' \n'.repeat(750000) + '</metadata></svg>';
  const r = await run(page, 'payload.svg', Buffer.from(payloadFlood));
  expect(r.ms).toBeLessThan(1000);
  expect(r.format).toBeNull();
  // An internal subset is refused straight away; a plain DOCTYPE is still fine, and an Excalidraw payload with
  // line breaks around it still reads.
  const subset = await run(page, 'x.drawio', Buffer.from(`<!DOCTYPE mxfile [ <!ELEMENT mxfile ANY> ]><mxfile><diagram name="P">${graph(vertex('a', 'A', '', 0, 0))}</diagram></mxfile>`));
  expect(subset.error).toMatch(/entit/i);
  const plain = await run(page, 'x.drawio', Buffer.from(`<!DOCTYPE mxfile><mxfile><diagram name="P">${graph(vertex('a', 'A', '', 0, 0))}</diagram></mxfile>`));
  expect(plain.format).toBe('draw.io');
  const scene = { type: 'excalidraw', elements: [{ id: 'r', type: 'rectangle', x: 0, y: 0, width: 10, height: 10 }] };
  const b64 = Buffer.from(JSON.stringify(scene)).toString('base64').replace(/(.{40})/g, '$1\n');
  const svg = await run(page, 's.svg', Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg"><metadata><!-- payload-start -->\n${b64}\n<!-- payload-end --></metadata></svg>`));
  expect(svg.format).toBe('Excalidraw');
});

test('bug 5: closing the Import diagram dialog mid-read and reopening it shows a clean dialog', async ({ page }) => {
  await openApp(page, { session: demoSession() });
  await page.evaluate(() => {
    const real = window.diagramFileToModel;
    window.diagramFileToModel = async (name, bytes) => { await new Promise(r => setTimeout(r, 2500)); return real(name, bytes); };
  });
  await clickControl(page, '#btn-import-diagram');
  await expect(page.locator('#modal-diagram-import')).toBeVisible();
  const scene = JSON.stringify({ type: 'excalidraw', elements: [{ id: 'r1', type: 'rectangle', x: 0, y: 0, width: 100, height: 50 }] });
  await page.setInputFiles('#diagram-import-file', { name: 'old.excalidraw', mimeType: 'application/json', buffer: Buffer.from(scene) });
  await page.click('#modal-diagram-import .btn-close');   // while the read is still running
  await expect(page.locator('#modal-diagram-import')).toBeHidden();
  await clickControl(page, '#btn-import-diagram');
  await expect(page.locator('#modal-diagram-import')).toBeVisible();
  expect(await page.locator('#diagram-import-filename').textContent()).toBe('');   // reopened before the read finished
  await page.waitForTimeout(3000);
  await expect(page.locator('#diagram-import-found')).toBeHidden();
  await expect(page.locator('#btn-diagram-import-go')).toBeDisabled();
  await expect(page.locator('#diagram-import-filename')).toHaveText('');
});

test('bug 15: double-clicking Import imports once', async ({ page }) => {
  await openApp(page, { session: demoSession() });
  await clickControl(page, '#btn-import-diagram');
  const scene = JSON.stringify({ type: 'excalidraw', elements: [{ id: 'r1', type: 'rectangle', x: 0, y: 0, width: 100, height: 50 }] });
  await page.setInputFiles('#diagram-import-file', { name: 'a.excalidraw', mimeType: 'application/json', buffer: Buffer.from(scene) });
  await expect(page.locator('#diagram-import-found')).toBeVisible();
  const calls = await page.evaluate(async () => {
    let n = 0; const real = app.importWorkspaceJsonText.bind(app);
    app.importWorkspaceJsonText = (...a) => { n++; return real(...a); };
    const go = document.getElementById('btn-diagram-import-go');
    go.click(); go.click();
    await new Promise(r => setTimeout(r, 300));
    return { n, disabled: go.disabled };
  });
  expect(calls.n).toBe(1);
  expect(calls.disabled).toBe(true);
});

test('bug 6: arrow heads set the flow direction in draw.io and Excalidraw', async ({ page }) => {
  await openApp(page);
  const dio = `<mxfile><diagram name="P">${graph(
    vertex('a', 'Web', 'rounded=1;', 0, 0) + vertex('b', 'API', 'rounded=1;', 200, 0) + vertex('c', 'Svc', 'rounded=1;', 400, 0) + vertex('d', 'Log', 'rounded=1;', 600, 0)
    + edge('e1', 'both', 'startArrow=classic;endArrow=classic;', 'b', 'c')
    + edge('e2', 'rev', 'startArrow=classic;endArrow=none;', 'a', 'b')
    + edge('e3', 'startonly', 'startArrow=block;', 'c', 'd')
    + edge('e4', 'plain', 'endArrow=none;', 'a', 'd')
    + edge('e5', 'default', 'edgeStyle=orthogonal;', 'b', 'd'))}</diagram></mxfile>`;
  const r = await run(page, 'a.drawio', Buffer.from(dio));
  const f = (n) => r.flows.find(x => x.name === n);
  expect([f('both').from, f('both').to, f('both').isBidirectional]).toEqual(['API', 'Svc', true]);
  expect([f('rev').from, f('rev').to, f('rev').isBidirectional]).toEqual(['API', 'Web', false]);
  expect(f('startonly').isBidirectional).toBe(true);   // the end arrow is there by default
  expect([f('plain').from, f('plain').to, f('plain').isBidirectional]).toEqual(['Web', 'Log', false]);
  expect([f('default').from, f('default').to, f('default').isBidirectional]).toEqual(['API', 'Log', false]);

  const box = (id, x, text) => [{ id, type: 'rectangle', x, y: 0, width: 100, height: 50 }, { id: `${id}t`, type: 'text', text, containerId: id }];
  const arrow = (id, s, t, extra, label) => [{ id, type: 'arrow', x: 0, y: 0, startBinding: { elementId: s }, endBinding: { elementId: t }, ...extra }, { id: `${id}t`, type: 'text', text: label, containerId: id }];
  const ex = { type: 'excalidraw', elements: [...box('r1', 0, 'One'), ...box('r2', 300, 'Two'),
    ...arrow('a1', 'r1', 'r2', { startArrowhead: 'arrow', endArrowhead: null }, 'rev'),
    ...arrow('a2', 'r1', 'r2', { startArrowhead: 'arrow', endArrowhead: 'triangle' }, 'both'),
    ...arrow('a3', 'r1', 'r2', {}, 'old'),
    ...arrow('a4', 'r1', 'r2', { startArrowhead: null, endArrowhead: 'arrow' }, 'fwd')] };
  const e = await run(page, 'a.excalidraw', Buffer.from(JSON.stringify(ex)));
  const g = (n) => e.flows.find(x => x.name === n);
  expect([g('rev').from, g('rev').to, g('rev').isBidirectional]).toEqual(['Two', 'One', false]);
  expect([g('both').from, g('both').to, g('both').isBidirectional]).toEqual(['One', 'Two', true]);
  expect([g('old').from, g('old').to, g('old').isBidirectional]).toEqual(['One', 'Two', false]);
  expect([g('fwd').from, g('fwd').to, g('fwd').isBidirectional]).toEqual(['One', 'Two', false]);
});

test('bug 7: draw.io groups are transparent, only real containers become zones, tables are one shape', async ({ page }) => {
  await openApp(page);
  const table = vertex('t', '', 'shape=table;startSize=0;container=1;collapsible=0;childLayout=tableLayout;', 0, 400, '1', 180, 60)
    + vertex('t-r1', '', 'shape=tableRow;horizontal=0;startSize=0;', 0, 0, 't', 180, 30)
    + vertex('t-c1', 'Port', 'shape=partialRectangle;html=1;', 0, 0, 't-r1', 90, 30)
    + vertex('t-c2', '443', 'shape=partialRectangle;html=1;', 90, 0, 't-r1', 90, 30)
    + vertex('t-r2', '', 'shape=tableRow;horizontal=0;startSize=0;', 0, 30, 't', 180, 30)
    + vertex('t-c3', 'Proto', 'shape=partialRectangle;html=1;', 0, 0, 't-r2', 90, 30)
    + vertex('t-c4', 'TLS', 'shape=partialRectangle;html=1;', 90, 0, 't-r2', 90, 30);
  const dio = `<mxfile><diagram name="P">${graph(
    vertex('g', '', 'group', 100, 100, '1', 300, 100)
    + vertex('a', 'Web', 'rounded=1;', 0, 0, 'g') + vertex('b', 'API', 'rounded=1;', 200, 0, 'g')
    + vertex('v', 'VPC', 'container=1;rounded=0;', 0, 200, '1', 400, 150) + vertex('w', 'Worker', 'rounded=1;', 20, 20, 'v')
    + vertex('h', '', 'container=1;strokeColor=none;fillColor=#eeeeee;', 600, 0, '1', 200, 200) + vertex('k', 'Cache svc', 'rounded=1;', 10, 10, 'h')
    + vertex('s', 'Lane', 'swimlane;', 900, 0, '1', 200, 200) + vertex('m', 'Mailer', 'rounded=1;', 10, 40, 's')
    + table
    + edge('e1', 'calls', '', 'a', 'b'))}</diagram></mxfile>`;
  const r = await run(page, 'g.drawio', Buffer.from(dio));
  expect(r.els.filter(e => e.type === 'boundary').map(e => e.name).sort()).toEqual(['Lane', 'VPC']);
  expect(r.els.some(e => e.name === 'Trust zone')).toBe(false);
  expect([el(r, 'Web').x, el(r, 'Web').y]).toEqual([100, 100]);
  expect([el(r, 'API').x, el(r, 'API').y]).toEqual([300, 100]);
  expect([el(r, 'Cache svc').x, el(r, 'Cache svc').y]).toEqual([610, 10]);
  const tables = r.els.filter(e => e.type === 'table');
  expect(tables.length).toBe(1);
  expect(tables[0].cells).toEqual([['Port', '443'], ['Proto', 'TLS']]);
  expect([tables[0].x, tables[0].y]).toEqual([0, 400]);
  expect(r.els.some(e => ['Port', '443', 'Proto', 'TLS'].includes(e.name))).toBe(false);
  expect(r.counts.components).toBe(5);   // Web, API, Worker, Cache svc, Mailer
  expect(r.flows.map(f => `${f.from}->${f.to}`)).toEqual(['Web->API']);
});

test('bug 10: only draw.io html=1 labels are read as HTML; other labels keep < and &', async ({ page }) => {
  await openApp(page);
  const dio = `<mxfile><diagram name="P">${graph(vertex('c', 'List&lt;Order&gt; svc', 'rounded=1;', 0, 0)
    + vertex('h', '&lt;b&gt;Web&lt;/b&gt;&lt;br&gt;app &amp;amp; more', 'rounded=1;html=1;', 200, 0))}</diagram></mxfile>`;
  const r = await run(page, 'l.drawio', Buffer.from(dio));
  expect(r.els.map(e => e.name).sort()).toEqual(['List<Order> svc', 'Web app & more']);
  const ex = { type: 'excalidraw', elements: [{ id: 'r1', type: 'rectangle', x: 0, y: 0, width: 100, height: 50 }, { id: 't1', type: 'text', text: 'Queue<Order> & a &lt; b\nnext', containerId: 'r1' }] };
  const e = await run(page, 'l.excalidraw', Buffer.from(JSON.stringify(ex)));
  expect(e.els[0].name).toBe('Queue<Order> & a &lt; b next');
  const td = { summary: { title: 'Map<K,V>' }, detail: { diagrams: [{ title: 'D', cells: [{ id: 'p', shape: 'process', position: { x: 0, y: 0 }, size: { width: 100, height: 100 }, data: { name: 'Cache<Map>', type: 'tm.Process' } }] }] } };
  const t = await run(page, 'td.json', Buffer.from(JSON.stringify(td)));
  expect(t.els[0].name).toBe('Cache<Map>');
});

test('bug 12: caps say what they left out, and edges to left-out shapes are not called unattached', async ({ page }) => {
  await openApp(page);
  let cells = '';
  for (let i = 0; i < 2100; i++) cells += vertex(`v${i}`, `S${i}`, 'rounded=1;', i * 10, 0, '1', 50, 50);
  cells += edge('e', '', '', 'v0', 'v2050');
  const r = await run(page, 'big.drawio', Buffer.from(graph(cells)));
  expect(r.counts.components).toBe(2000);
  expect(r.warnings.join(' ')).toContain('Imported the first 2000 shapes; 100 left out.');
  expect(r.warnings.join(' ')).not.toMatch(/not attached/);
  expect(r.warnings.join(' ')).toMatch(/1 connection\(s\) to shapes that were left out/);

  const pages = Array.from({ length: 22 }, (_, i) => `<diagram name="P${i}">${graph(vertex('a', `A${i}`, '', 0, 0))}</diagram>`).join('');
  const p = await run(page, 'pages.drawio', Buffer.from(`<mxfile>${pages}</mxfile>`));
  expect(p.counts.pages).toBe(20);
  expect(p.warnings.join(' ')).toContain('Imported the first 20 pages; 2 left out.');

  const exEls = Array.from({ length: 2005 }, (_, i) => ({ id: `r${i}`, type: 'rectangle', x: i, y: 0, width: 10, height: 10 }));
  const e = await run(page, 'big.excalidraw', Buffer.from(JSON.stringify({ type: 'excalidraw', elements: exEls })));
  expect(e.warnings.join(' ')).toContain('Imported the first 2000 shapes; 5 left out.');

  const threats = Array.from({ length: 510 }, (_, i) => ({ title: `T${i}`, type: 'Spoofing', status: 'Open', severity: 'High' }));
  const td = { summary: { title: 'x' }, detail: { diagrams: [{ title: 'D', cells: [{ id: 'p', shape: 'process', position: { x: 0, y: 0 }, size: { width: 100, height: 100 }, data: { name: 'API', type: 'tm.Process', threats } }] }] } };
  const t = await run(page, 'td.json', Buffer.from(JSON.stringify(td)));
  expect(t.threats.length).toBe(500);
  expect(t.warnings.join(' ')).toContain('Imported the first 500 threats of "API"; 10 left out.');
});

test('bug 13: Threat Dragon encryption, credentials, protocol, out of scope and v1 descriptions are kept', async ({ page }) => {
  await openApp(page);
  const td2 = { version: '2.2.0', summary: { title: 'v2' }, detail: { diagrams: [{ title: 'D', cells: [
    { id: 'a', shape: 'actor', position: { x: 0, y: 0 }, size: { width: 100, height: 50 }, data: { type: 'tm.Actor', name: 'User', description: 'A person', outOfScope: true, reasonOutOfScope: 'Not ours' } },
    { id: 'p', shape: 'process', position: { x: 300, y: 0 }, size: { width: 100, height: 100 }, data: { type: 'tm.Process', name: 'API' } },
    { id: 's', shape: 'store', position: { x: 600, y: 0 }, size: { width: 100, height: 100 }, data: { type: 'tm.Store', name: 'Vault', storesCredentials: true, isEncrypted: true } },
    { id: 'f', shape: 'flow', source: { cell: 'a' }, target: { cell: 'p' }, data: { type: 'tm.Flow', name: 'login', protocol: 'HTTPS', isEncrypted: true, outOfScope: true, reasonOutOfScope: 'Handled by IdP' } },
  ] }] } };
  const r = await run(page, 'td2.json', Buffer.from(JSON.stringify(td2)));
  const user = el(r, 'User'), vault = el(r, 'Vault'), login = r.flows.find(f => f.name === 'login');
  expect(user.isDisabled).toBe(true);
  expect(user.notes).toContain('A person');
  expect(user.notes).toContain('Not ours');
  expect(el(r, 'API').isDisabled).toBeFalsy();
  expect(vault.secProps.storesCredentials).toBe('true');
  expect(vault.secProps.encryptedAtRest).toBe('true');
  expect(login.secProps.encrypted).toBe('true');
  expect(login.notes).toContain('HTTPS');
  expect(login.isDisabled).toBe(true);
  expect(login.notes).toContain('Handled by IdP');

  const td1 = { summary: { title: 'v1' }, detail: { diagrams: [{ title: 'D1', diagramJson: { cells: [
    { type: 'tm.Actor', size: { width: 160, height: 80 }, position: { x: 10, y: 10 }, id: 'a', attrs: { text: { text: 'User' } } },
    { type: 'tm.Process', size: { width: 100, height: 100 }, position: { x: 300, y: 10 }, id: 'p', attrs: { text: { text: 'Web' } }, description: 'v1 desc', outOfScope: true, reasonOutOfScope: 'Legacy' },
    { type: 'tm.Store', size: { width: 100, height: 100 }, position: { x: 600, y: 10 }, id: 's', attrs: { text: { text: 'Creds' } }, storesCredentials: true },
    { type: 'tm.Flow', id: 'f', source: { id: 'a' }, target: { id: 'p' }, labels: [{ attrs: { text: { text: 'req' } } }], protocol: 'HTTPS', isEncrypted: true, description: 'flow desc' },
  ] } }] } };
  const o = await run(page, 'td1.json', Buffer.from(JSON.stringify(td1)));
  const web = el(o, 'Web'), req = o.flows.find(f => f.name === 'req');
  expect(web.notes).toContain('v1 desc');
  expect(web.notes).toContain('Legacy');
  expect(web.isDisabled).toBe(true);
  expect(el(o, 'Creds').secProps.storesCredentials).toBe('true');
  expect(req.secProps.encrypted).toBe('true');
  expect(req.notes).toContain('HTTPS');
  expect(req.notes).toContain('flow desc');
});

test('bug 14: curved Threat Dragon boundaries keep their bend', async ({ page }) => {
  await openApp(page);
  const proc = { id: 'p', shape: 'process', position: { x: 0, y: 0 }, size: { width: 100, height: 100 }, data: { name: 'API', type: 'tm.Process' } };
  const td2 = { summary: { title: 'x' }, detail: { diagrams: [{ title: 'D', cells: [proc,
    { id: 'b', shape: 'trust-boundary-curve', source: { x: 200, y: 0 }, target: { x: 200, y: 300 }, vertices: [{ x: 250, y: 150 }], data: { type: 'tm.Boundary', name: 'Net' } }] }] } };
  const r = await run(page, 'td.json', Buffer.from(JSON.stringify(td2)));
  expect([el(r, 'Net').bendX, el(r, 'Net').bendY]).toEqual([100, 0]);   // the curve passes through the vertex
  const td1 = { summary: { title: 'x' }, detail: { diagrams: [{ title: 'D', diagramJson: { cells: [
    { type: 'tm.Process', id: 'p', position: { x: 0, y: 0 }, size: { width: 100, height: 100 }, attrs: { text: { text: 'W' } } },
    { type: 'tm.Boundary', id: 'b', source: { x: 0, y: 0 }, target: { x: 400, y: 0 }, vertices: [{ x: 100, y: 10 }, { x: 200, y: -50 }, { x: 300, y: 10 }] }] } }] } };
  const o = await run(page, 'td1.json', Buffer.from(JSON.stringify(td1)));
  const line = o.els.find(e => e.type === 'boundary_line');
  expect([line.bendX, line.bendY]).toEqual([0, -100]);
});

test('bug 21: an unreadable draw.io page is left out with a warning; "an Excalidraw"; malformed iTXt is skipped', async ({ page }) => {
  await openApp(page, { session: demoSession() });
  const good = `<diagram name="Good">${packed(graph(vertex('a', 'Web', '', 0, 0)))}</diagram>`;
  const bad = '<diagram name="Broken">!!!notbase64***</diagram>';
  const r = await run(page, 'x.drawio', Buffer.from(`<mxfile>${good}${bad}</mxfile>`));
  expect(r.format).toBe('draw.io');
  expect(r.counts.pages).toBe(1);
  expect(r.warnings.join(' ')).toMatch(/Page 2 \("Broken"\) could not be read and was left out\./);
  const none = await run(page, 'x.drawio', Buffer.from(`<mxfile>${bad}</mxfile>`));
  expect(none.error || none.reason).not.toMatch(/atob|InvalidCharacterError/);
  expect(none.error || none.reason).toMatch(/could not be read/);

  // iTXt: keyword, NUL, compression flag, method, language tag NUL, translated keyword NUL, text.
  const xml = `<mxfile><diagram name="P">${graph(vertex('a', 'Web', '', 0, 0))}</diagram></mxfile>`;
  const itxt = (body) => chunk('iTXt', Buffer.concat([Buffer.from('mxfile', 'latin1'), Buffer.from([0, 0, 0]), body]));
  const ok = pngWithChunks([itxt(Buffer.concat([Buffer.from([0, 0]), Buffer.from(xml)]))]);
  const broken = pngWithChunks([itxt(Buffer.from(xml))]);   // no NULs for language tag / translated keyword
  const chunks = await page.evaluate(async ([a, b]) => {
    const dec = (s) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
    const one = await pngTextChunks(dec(a), diagramBudget()), two = await pngTextChunks(dec(b), diagramBudget());
    return { ok: one.get('mxfile') || null, broken: two.has('mxfile') };
  }, [ok.toString('base64'), broken.toString('base64')]);
  expect(chunks.ok).toBe(xml);
  expect(chunks.broken).toBe(false);

  await clickControl(page, '#btn-import-diagram');
  const scene = JSON.stringify({ type: 'excalidraw', elements: [{ id: 'r1', type: 'rectangle', x: 0, y: 0, width: 100, height: 50 }] });
  await page.setInputFiles('#diagram-import-file', { name: 'a.excalidraw', mimeType: 'application/json', buffer: Buffer.from(scene) });
  await expect(page.locator('#diagram-import-found')).toContainText('Found an Excalidraw diagram');
});
