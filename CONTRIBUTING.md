# Contributing

Use English and synthetic fixtures. Keep device-specific code in the scanner adapter and HTTP policy in the bridge. Avoid introducing runtime packages for behavior available in Node.js.

Run `node --test` on Node.js 22 or newer. Include a regression test for behavior changes. For a new driver, demonstrate discovery, device selection, failure cleanup and timeout handling with a fake adapter first.

If you test real hardware, follow the [hardware checklist](docs/HARDWARE.md). Distinguish mocked results from physical results. Exclude personal data, local paths, real scans and credentials from contributions.
