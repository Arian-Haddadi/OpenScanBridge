import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:' + Number(process.env.SCAN_PORT || 3001);
const headers = { Authorization: 'Bearer ' + process.env.SCAN_TOKEN };
const [id, path] = process.argv.slice(2);
if (!id) {
  const response = await fetch(base + '/api/scanners', { headers });
  if (!response.ok) throw new Error('Listing failed: HTTP ' + response.status);
  console.table((await response.json()).scanners);
} else {
  if (!path || !/\.(pdf|png)$/.test(path)) throw new Error('Supply an output .pdf or .png path');
  const response = await fetch(base + '/api/scan', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ scannerId: id, format: path.split('.').at(-1), dpi: 300 })
  });
  if (!response.ok) throw new Error('Scan failed: HTTP ' + response.status);
  await writeFile(path, new Uint8Array(await response.arrayBuffer()), { flag: 'wx', mode: 0o600 });
  console.log('Saved scan.');
}
