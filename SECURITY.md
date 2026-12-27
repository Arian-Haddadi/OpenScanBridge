# Security boundaries

OpenScanBridge is intended for a single trusted workstation. Bindings are fixed to IPv4 loopback. Never expose the service through a public proxy, port forward or tunnel.

- Treat the bearer token as permission to operate the scanner and read documents. There is no separate consent dialog or per-user authorization. Stop the service when idle. Replace the token and restart if it is exposed.
- Use a fresh random token per workstation. Keep it out of source control, browser storage, URLs, screenshots and logs. Local processes with access to your environment may read it.
- Browser origins are denied by default. Allow only an application you control. Origin checks do not authenticate non-browser clients.
- Use trusted driver installations and an operator-controlled PATH. Device discovery may contact network scanners according to driver settings. Do not rely on loopback binding to restrict the driver's outbound network activity.
- Real scans use a new temporary directory for each job. Cleanup runs on return or error. Crashes, forced shutdowns and external tools can leave temporary files. Protect the OS temporary directory and review storage after an interruption.
- The bridge checks output size and file signatures. This is not full document validation. Treat files from untrusted devices with care.

Report sensitive findings privately to the maintainer. Include a minimal reproduction using demo mode when possible. Never post scans, tokens or identifiable device lists.
