# OpenScanBridge

Connect a document scanner to a web app through a small HTTP service running on the scanner workstation. List devices, select a scanner and receive a single page as PDF or PNG.

**Node.js 22+ · No npm dependencies · Loopback only · MIT**

[API reference](docs/API.md) · [Hardware checklist](docs/HARDWARE.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md)

## Try it without a scanner

Clone the project and run the offline test suite. No installation or hardware is needed for demo mode.

```sh
git clone https://github.com/Arian-Haddadi/OpenScanBridge.git
cd OpenScanBridge
node --test
```

Use one of the following examples. Each starts a background demo server, passes a fresh token to the client through the environment, lists a virtual flatbed, saves a sample PDF and stops the server. Use a free port and an unused filename. The client refuses to overwrite files.

**Windows PowerShell**

```powershell
$env:SCAN_MODE = 'demo'
$env:SCAN_TOKEN = node -p "require('node:crypto').randomBytes(32).toString('hex')"
$bridge = Start-Process node -ArgumentList 'server.js' -NoNewWindow -PassThru
try {
    Start-Sleep -Seconds 1
    if ($bridge.HasExited) { throw 'Server did not start' }
    node examples/client.js
    node examples/client.js demo sample.pdf
} finally {
    if (!$bridge.HasExited) { Stop-Process -Id $bridge.Id }
    Remove-Item Env:SCAN_TOKEN
}
```

**Linux or macOS**

```sh
(
  export SCAN_MODE=demo
  export SCAN_TOKEN="$(node -p "require('node:crypto').randomBytes(32).toString('hex')")"
  node server.js &
  bridge=$!
  trap 'kill "$bridge" 2>/dev/null || true' EXIT
  sleep 1
  kill -0 "$bridge" || exit 1
  node examples/client.js && node examples/client.js demo sample.pdf
)
```

The sample PDF contains one labeled page. The PNG fixture is one pixel. Neither mode contacts a physical device unless you explicitly select a hardware backend.

## Connect a real device

Install the driver tools on the same workstation as the service. Confirm that you can scan a harmless test page with those tools first. See the [hardware checklist](docs/HARDWARE.md) before switching modes.

| Mode | Platform | Requirements |
| --- | --- | --- |
| `demo` | Any supported Node host | No scanner |
| `naps2` | Windows | NAPS2 console with WIA or TWAIN |
| `naps2` | macOS | NAPS2 with the Apple driver |
| `naps2` | Linux | Native NAPS2 package and SANE |
| `sane` | Linux | scanimage for PNG, plus img2pdf for PDF |

Set the following variables in the server process. Run `node server.js` and keep it running. Give the client the same token and port through a trusted channel.

| Variable | Default | Meaning |
| --- | --- | --- |
| `SCAN_TOKEN` | Required | Random secret, 32–128 letters, digits, hyphens or underscores |
| `SCAN_MODE` | `demo` | Select one backend |
| `SCAN_PORT` | `3001` | TCP port on 127.0.0.1 |
| `SCAN_ORIGIN` | Unset | One allowed browser origin, for example `http://127.0.0.1:5173`. No trailing slash. |
| `SCAN_DRIVER` | Platform default | NAPS2 only. Choose `wia`, `twain`, `apple`, `sane` or `escl` where supported. |
| `NAPS2_BIN` | Platform default | Path to the NAPS2 executable without arguments |

List devices with `node examples/client.js`. Replace DEVICE_ID below with a returned ID. The command will operate the selected scanner.

```sh
node examples/client.js DEVICE_ID page.pdf
```

## Integration

The two endpoints are `GET /api/scanners` and `POST /api/scan`. Both require a bearer token. The latter returns file bytes on success. Never place the token in a URL, shared web bundle or public configuration.

The workstation handles one operation at a time. Another request receives HTTP 409 while the scanner is busy. The bridge has no cloud processing, persistent scan library, automatic upload, background polling or remote listener.

## Verification scope

Tests exercise the HTTP interface, demo output and mocked driver calls. Physical driver behavior depends on the installed scanner, OS and utility versions. Hardware compatibility is unverified until reproduced on a specific device. The first release targets single-page scans. Multi-page feeder workflows, OCR, driver installation and a graphical control panel are outside its scope.

The [MIT license](LICENSE) covers this project's code. Install the external tools separately under their own licenses.
