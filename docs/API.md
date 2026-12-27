# HTTP API

The default base URL is `http://127.0.0.1:3001`. Use the numeric address and configured port. Each request requires an `Authorization: Bearer <token>` header. The server rejects unknown Host values. Browser clients must also match the server's configured origin.

## GET /api/scanners

Returns HTTP 200 and a list from the current driver. An empty list means no unambiguous entries were returned. Keep identifiers opaque. Refresh the list when devices change.

```json
{
  "success": true,
  "scanners": [
    { "id": "demo", "name": "Virtual flatbed", "type": "demo" }
  ]
}
```

## POST /api/scan

Send JSON with a listed device ID. For a physical scanner this starts hardware immediately. Ask the operator to confirm before calling.

```json
{ "scannerId": "demo", "format": "pdf", "dpi": 300 }
```

- `scannerId` is required. The server checks the current device list again before capture.
- `format` defaults to `pdf`. Use `png` for a raster image.
- `dpi` defaults to 300. Accepted integers are 75, 100, 150, 200, 300 and 600. Device support varies.
- Other fields are rejected. The request limit is 4 KiB. The final file limit is 32 MiB.
- Success returns HTTP 200 with a PDF or PNG attachment. A failed scan returns a JSON error. Never save an error response as a document.

## Browser example

Call this function from a deliberate user action on the allowed origin. Provide the token at runtime. Keep it in memory only. For real devices, populate a selector from the list and pass the ID explicitly.

```js
async function capture(token, scannerId) {
  const response = await fetch('http://127.0.0.1:3001/api/scan', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ scannerId, format: 'pdf', dpi: 300 })
  })
  if (!response.ok) throw new Error('Scan failed: ' + response.status)
  return response.blob()
}
```

Browser or enterprise local-network policies can still block access. Test with the local CLI first. Do not disable browser protections. A web server running elsewhere cannot reach a workstation through its own loopback address.

## Errors

| Status | Meaning |
| --- | --- |
| 400 | Invalid JSON, unsupported settings or malformed request |
| 401 | Missing or incorrect token |
| 403 | Disallowed origin or host |
| 404 | Unknown endpoint or scanner |
| 409 | Another operation is active |
| 413 | Declared request size exceeds the limit |
| 415 | Expected JSON |
| 502 | Driver, converter, file or device failure |
| 504 | Driver operation timed out |

A timed-out scan may have moved paper. Check the device before retrying. Driver diagnostics are not returned to clients.
