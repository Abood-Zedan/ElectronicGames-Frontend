import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { JSDOM } from 'jsdom';
const directory = new URL('../public/images/brands/', import.meta.url);
const assets = [
  ['PlayStation', 'playstation.png', 'https://blog.playstation.com/tachyon/2019/03/pslogo.png'],
  ['Xbox', 'xbox.png', 'https://uhf.microsoft.com/images/xbox/RW4ESm.png'],
  ['Nintendo', 'nintendo.png', 'https://assets.nintendo.com/image/upload/v1728593681/ncom/global/nintendo-logo-square.png'],
  ['Logitech', 'logitech.svg', 'https://www.logitechg.com/content/dam/logitech/en/nav/brand-logos/logitech.svg'],
  ['Razer', 'razer.svg', 'https://assets2.razerzone.com/images/phoenix/razer-ths-logo.svg'],
  ['Corsair', 'corsair.svg', 'https://cwsmgmt.corsair.com/img/reusable/corsair-logo.svg'],
  ['MSI', 'msi.png', 'https://storage-asset.msi.com/frontend/imgs/logo.png'],
  ['ASUS', 'asus.svg', 'https://www.asus.com/media/img/2017/images/n-logo-asus.svg'],
];
await mkdir(directory, { recursive: true });
const report = [];
for (const [brand, filename, source] of assets) {
  try {
    const path = new URL(filename, directory);
    let bytes;
    let existing = false;
    try { bytes = await readFile(path); existing = true; } catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (!bytes) {
      const response = await fetch(source, { signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      bytes = Buffer.from(await response.arrayBuffer());
    }
    let dimensions;
    if (filename.endsWith('.png')) {
      if (bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error('Not a PNG');
      dimensions = { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
    } else {
      const document = new JSDOM(bytes.toString(), { contentType: 'image/svg+xml' }).window.document;
      if (document.documentElement.localName !== 'svg' || document.querySelector('script, foreignObject')) throw new Error('Invalid or unsafe SVG');
      dimensions = { viewBox: document.documentElement.getAttribute('viewBox'), width: document.documentElement.getAttribute('width'), height: document.documentElement.getAttribute('height') };
    }
    if (!existing) await writeFile(path, bytes, { flag: 'wx' });
    report.push({ brand, filename, source, status: 'valid', existing, bytes: bytes.length, ...dimensions, sha256: createHash('sha256').update(bytes).digest('hex') });
  } catch (error) { report.push({ brand, filename, source, status: 'failed', error: error.message }); }
}
await writeFile(new URL('sources.json', directory), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
