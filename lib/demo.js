// A single-page PDF assembled from fixed ASCII strings. No device access.
function samplePdf() {
  const line = 'BT /F1 22 Tf 60 710 Td (OpenScanBridge - Demo page) Tj ET\n';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + line.length + ' >>\nstream\n' + line + 'endstream'
  ];
  let text = '%PDF-1.4\n';
  let index = 'xref\n0 6\n0000000000 65535 f \n';
  for (const [i, object] of objects.entries()) {
    index += String(text.length).padStart(10, '0') + ' 00000 n \n';
    text += (i + 1) + ' 0 obj\n' + object + '\nendobj\n';
  }
  return Buffer.from(text + index + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + text.length + '\n%%EOF\n');
}

export const demo = {
  async list() {
    return [{ id: 'demo', name: 'Virtual flatbed', type: 'demo' }];
  },
  async scan(device, format) {
    if (format === 'pdf') return samplePdf();
    // A one-pixel PNG fixture for testing binary transfers.
    return Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
  }
};
