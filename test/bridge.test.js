import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { request } from 'node:http';
import { access, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { bridge } from '../lib/http.js';
import { demo } from '../lib/demo.js';
import { devices, naps2, platformDefaults, sane } from '../lib/scanner.js';

const token = randomBytes(32).toString('hex');
const origin = 'https://app.example';
const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };

async function setup(t, scanner = demo) {
  const server = bridge({ scanner, token, origin });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  return {
    base,
    list: (extra = {}) => fetch(base + '/api/scanners', { headers: { ...headers, ...extra } }),
    scan: (data, extra = {}) => fetch(base + '/api/scan', {
      method: 'POST', headers: { ...headers, ...extra }, body: JSON.stringify(data)
    })
  };
}

test('fails closed for weak credentials and wildcard origins', () => {
  assert.throws(() => bridge({ scanner: demo, token: 'short' }));
  assert.throws(() => bridge({ scanner: demo, token, origin: '*' }));
});

test('requires a token and an exact allowed browser origin', async t => {
  const { list, base } = await setup(t);
  assert.equal((await list({ Authorization: '' })).status, 401);
  assert.equal((await list({ Origin: 'https://other.example' })).status, 403);
  const preflight = await fetch(base + '/api/scan', { method: 'OPTIONS', headers: { Origin: origin } });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), origin);
  const response = await list({ Origin: origin });
  assert.deepEqual((await response.json()).scanners, await demo.list());
});

test('rejects unexpected host names', async t => {
  const { base } = await setup(t);
  const req = request(base + '/api/scanners', { headers: { ...headers, Host: 'other.example' } });
  req.end();
  const [res] = await once(req, 'response');
  res.resume();
  assert.equal(res.statusCode, 403);
});

test('returns a PDF by default and a binary PNG on request', async t => {
  const { scan } = await setup(t);
  const pdf = await scan({ scannerId: 'demo' });
  assert.equal(pdf.headers.get('content-type'), 'application/pdf');
  assert.equal(pdf.headers.get('cache-control'), 'no-store');
  assert.match(await pdf.text(), /^%PDF-/);
  const png = await scan({ scannerId: 'demo', format: 'png', dpi: 150 });
  assert.equal(png.headers.get('content-type'), 'image/png');
  assert.equal(Buffer.from(await png.arrayBuffer()).subarray(1,4).toString(), 'PNG');
});

test('rejects arbitrary device names, settings and file paths', async t => {
  const { scan } = await setup(t);
  for (const extra of [{ dpi: '300' }, { dpi: 900 }, { format: 'txt' }, { path: 'test' }]) {
    assert.equal((await scan({ scannerId: 'demo', ...extra })).status, 400);
  }
  assert.equal((await scan({ scannerId: 'missing' })).status, 404);
  assert.equal((await scan({ scannerId: 'a'.repeat(4097) })).status, 413);
  assert.equal((await scan({}, { 'Content-Type': 'text/plain' })).status, 415);
});

test('refuses overlapping jobs and releases lock after failure', async t => {
  const started = Promise.withResolvers();
  const pending = Promise.withResolvers();
  const { scan, list } = await setup(t, {
    list: demo.list, scan: () => { started.resolve(); return pending.promise; }
  });
  const first = scan({ scannerId: 'demo' });
  await started.promise;
  assert.equal((await scan({ scannerId: 'demo' })).status, 409);
  pending.reject(new Error('private driver detail'));
  const response = await first;
  assert.equal(response.status, 502);
  assert.doesNotMatch(await response.text(), /private driver detail/);
  assert.equal((await list()).status, 200);
});

test('maps timeouts without leaking local diagnostics', async t => {
  const { list } = await setup(t, { list: async () => { throw Object.assign(new Error(), { killed: true }); } });
  assert.equal((await list()).status, 504);
});

test('uses one OS driver and stable IDs without ambiguous names', () => {
  assert.equal(platformDefaults('linux').driver, 'sane');
  assert.equal(platformDefaults('win32').driver, 'wia');
  assert.equal(platformDefaults('darwin').driver, 'apple');
  const results = devices('Office\nOffice Pro\nDesk\nDesk\n', 'wia');
  assert.deepEqual(results.map(d => d.name), ['Office Pro']);
  assert.equal(results[0].id, devices('Office Pro', 'wia')[0].id);
  assert.throws(() => naps2({ driver: 'unknown' }));
});

test('passes selected device as a single argument and removes temporary output', async t => {
  let output;
  const name = 'Desk & Lab (USB)';
  const driver = naps2({ driver: 'twain', prefix: [] }, async (_, args, opts) => {
    assert.equal(opts.shell, false);
    assert.equal(opts.env.SCAN_TOKEN, undefined);
    if (args.includes('--listdevices')) return { stdout: name };
    assert.equal(args[args.indexOf('--device') + 1], name);
    assert.equal(args[args.indexOf('--dpi') + 1], '200');
    output = args.at(-1);
    await writeFile(output, await demo.scan(null, 'pdf'));
  });
  const { scan, list } = await setup(t, driver);
  const [device] = (await (await list()).json()).scanners;
  assert.equal((await scan({ scannerId: device.id, dpi: 200 })).status, 200);
  await assert.rejects(access(dirname(output)), { code: 'ENOENT' });
});

test('native SANE converts only PDF requests and uses the listed device', async () => {
  const calls = [];
  const driver = sane(async (binary, args, opts) => {
    assert.equal(opts.shell, false);
    calls.push(binary);
    if (args[0] === '-f') return { stdout: 'usb:example' };
    if (binary === 'scanimage') {
      assert.equal(args[0], '--device-name=usb:example');
      await writeFile(args.at(-1).slice('--output-file='.length), await demo.scan(null, 'png'));
    } else {
      await access(args[0]);
      await writeFile(args.at(-1), await demo.scan(null, 'pdf'));
    }
  });
  const [device] = await driver.list();
  await driver.scan(device, 'png', 150);
  await driver.scan(device, 'pdf', 300);
  assert.deepEqual(calls, ['scanimage','scanimage','scanimage','img2pdf']);
});

test('invalid driver output is discarded even when the process reports success', async () => {
  let output;
  const driver = naps2({}, async (_, args) => {
    output = args.at(-1);
    await writeFile(output, 'unexpected data');
  });
  await assert.rejects(driver.scan({ name: 'Office' }, 'pdf', 300), /Invalid output/);
  await assert.rejects(access(dirname(output)), { code: 'ENOENT' });
});
