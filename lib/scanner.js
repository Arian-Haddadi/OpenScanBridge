import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const execute = promisify(execFile);
export const drivers = ['wia', 'twain', 'sane', 'apple', 'escl'];
export const resolutions = [75, 100, 150, 200, 300, 600];

export function platformDefaults(platform = process.platform) {
  if (platform === 'win32') {
    return { binary: 'C:/Program Files/NAPS2/NAPS2.Console.exe', prefix: [], driver: 'wia' };
  }
  if (platform === 'darwin') {
    return { binary: '/Applications/NAPS2.app/Contents/MacOS/NAPS2', prefix: ['console'], driver: 'apple' };
  }
  return { binary: 'naps2', prefix: ['console'], driver: 'sane' };
}

export function devices(text, driver) {
  const names = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  // NAPS2 accepts partial names. Exclude ambiguous matches instead of guessing.
  return names.filter(name => !/^[-/]/.test(name) && !/[\x00-\x1f]/.test(name)
    && names.filter(other => other.toLowerCase().includes(name.toLowerCase())).length === 1
  ).map(name => ({
    id: createHash('sha256').update(JSON.stringify([driver, name])).digest('hex').slice(0, 32),
    name,
    type: driver
  }));
}

function command(run, binary, args, timeout) {
  const env = { ...process.env };
  delete env.SCAN_TOKEN;
  return run(binary, args, {
    env,
    shell: false, windowsHide: true, timeout, killSignal: 'SIGKILL',
    maxBuffer: 256 * 1024, encoding: 'utf8'
  });
}

export function naps2(config = {}, run = execute) {
  const { binary, prefix, driver } = { ...platformDefaults(), ...config };
  if (!drivers.includes(driver)) throw new Error('Unsupported driver');
  const invoke = (args, timeout) => command(run, binary, [...prefix, ...args], timeout);
  return {
    async list() {
      const { stdout } = await invoke(['--listdevices', '--driver', driver], 20000);
      return devices(stdout, driver);
    },
    async scan(device, format, dpi) {
      return capture(format, async output => {
        await invoke(['--noprofile', '--driver', driver, '--device', device.name,
          '--source', 'glass', '--dpi', String(dpi), '-o', output], 120000);
      });
    }
  };
}

export function sane(run = execute) {
  return {
    async list() {
      const { stdout } = await command(run, 'scanimage', ['-f', '%d%n'], 20000);
      return devices(stdout, 'sane');
    },
    async scan(device, format, dpi) {
      return capture(format, async (output, dir) => {
        const png = join(dir, 'page.png');
        await command(run, 'scanimage', ['--device-name=' + device.name, '--resolution',
          String(dpi), '--format=png', '--output-file=' + png], 120000);
        if (format === 'pdf') {
          await command(run, 'img2pdf', [png, '-o', output], 30000);
        }
      });
    }
  };
}

async function capture(format, produce) {
  const dir = await mkdtemp(join(tmpdir(), 'openscanbridge-'));
  try {
    const output = join(dir, 'page.' + format);
    await produce(output, dir);
    const info = await stat(output);
    if (!info.isFile() || info.size > 32 * 1024 * 1024) throw new Error('Invalid size');
    const data = await readFile(output);
    const signature = format === 'pdf' ? Buffer.from('%PDF-') : Buffer.from('89504e470d0a1a0a', 'hex');
    if (!data.subarray(0, signature.length).equals(signature)) throw new Error('Invalid output');
    return data;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
