import { bridge } from './lib/http.js';
import { demo } from './lib/demo.js';
import { naps2, platformDefaults, sane } from './lib/scanner.js';

const env = process.env;
const port = Number(env.SCAN_PORT || 3001);
const mode = env.SCAN_MODE || 'demo';
const defaults = platformDefaults();
if (!Number.isInteger(port) || port < 1 || port > 65535 || !['demo', 'naps2', 'sane'].includes(mode)) {
  console.error('Check SCAN_PORT and SCAN_MODE.');
  process.exit(1);
}
try {
  const scanner = mode === 'demo' ? demo : mode === 'sane' ? sane() : naps2({
    driver: env.SCAN_DRIVER || defaults.driver,
    binary: env.NAPS2_BIN || defaults.binary
  });
  const server = bridge({ scanner, token: env.SCAN_TOKEN, origin: env.SCAN_ORIGIN });
  server.on('error', () => {
    console.error('Unable to start the local server. Check SCAN_PORT.');
    process.exitCode = 1;
  });
  server.listen(port, '127.0.0.1', () => {
    console.log('OpenScanBridge (' + mode + ') listening at http://127.0.0.1:' + port);
  });
} catch {
  console.error('Invalid configuration. Check SCAN_TOKEN, SCAN_DRIVER and SCAN_ORIGIN in README.md.');
  process.exitCode = 1;
}
