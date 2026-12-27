import { createServer } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { resolutions } from './scanner.js';

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function fail(res, status, error) {
  json(res, status, { success: false, error });
}

async function scanRequest(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 4096) return null;
    chunks.push(chunk);
  }
  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return null;
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const { scannerId, format = 'pdf', dpi = 300 } = body;
  if (Object.keys(body).some(key => !['scannerId', 'format', 'dpi'].includes(key))
      || typeof scannerId !== 'string' || !scannerId || !['pdf', 'png'].includes(format)
      || !resolutions.includes(dpi)) return null;
  return { scannerId, format, dpi };
}

export function bridge({ scanner, token, origin }) {
  if (typeof token !== 'string' || !/^[a-zA-Z0-9_-]{32,128}$/.test(token)) {
    throw new Error('Set SCAN_TOKEN to 32–128 random letters, digits, underscores or hyphens.');
  }
  if (origin && (!/^https?:\/\//.test(origin) || new URL(origin).origin !== origin)) {
    throw new Error('SCAN_ORIGIN must be one exact HTTP(S) origin without a trailing slash.');
  }
  const expected = Buffer.from('Bearer ' + token);
  let busy = false;
  const server = createServer({ requestTimeout: 15000, headersTimeout: 10000 }, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Vary', 'Origin');
    if (req.headers.host !== '127.0.0.1:' + server.address()?.port) return fail(res, 403, 'Invalid host');
    if (req.headers.origin !== undefined) {
      if (!origin || req.headers.origin !== origin) return fail(res, 403, 'Origin not allowed');
      res.setHeader('Access-Control-Allow-Origin', origin);
      if (req.method === 'OPTIONS') {
        res.writeHead(204, {
          'Access-Control-Allow-Methods': 'GET, POST',
          'Access-Control-Allow-Headers': 'Authorization, Content-Type'
        });
        return res.end();
      }
    }
    const auth = Buffer.from(req.headers.authorization ?? '');
    if (auth.length !== expected.length || !timingSafeEqual(auth, expected)) {
      return fail(res, 401, 'Authentication required');
    }
    const list = req.method === 'GET' && req.url === '/api/scanners';
    if (!list && !(req.method === 'POST' && req.url === '/api/scan')) {
      return fail(res, 404, 'Unknown endpoint');
    }
    let input;
    if (!list) {
      if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? '')) {
        return fail(res, 415, 'Expected application/json');
      }
      if (Number(req.headers['content-length']) > 4096) return fail(res, 413, 'Request too large');
      try {
        input = await scanRequest(req);
      } catch {
        return res.destroy();
      }
      if (!input) return fail(res, 400, 'Invalid scan parameters');
    }
    if (busy) return fail(res, 409, 'Scanner busy');
    busy = true;
    try {
      const scanners = await scanner.list();
      if (list) return json(res, 200, { success: true, scanners });
      const device = scanners.find(item => item.id === input.scannerId);
      if (!device) return fail(res, 404, 'Scanner unavailable. Refresh the list.');
      if (res.destroyed) return;
      const data = await scanner.scan(device, input.format, input.dpi);
      res.writeHead(200, {
        'Content-Type': input.format === 'pdf' ? 'application/pdf' : 'image/png',
        'Content-Disposition': 'attachment; filename="scan.' + input.format + '"',
        'Content-Length': data.length
      });
      res.end(data);
    } catch (error) {
      if (res.headersSent) return res.destroy();
      if (error.killed) return fail(res, 504, 'Scanner operation timed out');
      return fail(res, 502, 'Scanner operation failed. Check the local driver and device.');
    } finally {
      busy = false;
    }
  });
  return server;
}
