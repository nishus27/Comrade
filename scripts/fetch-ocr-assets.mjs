import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';

const root = process.cwd();
const outputDir = path.join(root, 'public', 'ocr');

/**
 * Download origins are used only by this script.
 * OCRService never requests these hosts.
 */
const assets = [
  {
    file: 'worker.min.js',
    bytes: 123724,
    sha256: 'aca1229639fc9907d86f96e825955a2b7c5716d17f3bc3acd71f9c7ab66181fc',
    version: 'tesseract.js 5.1.1',
    origin: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js',
    notes: 'Browser worker script. The app loads it from /ocr/worker.min.js.',
  },
  {
    file: 'tesseract-core-simd-lstm.wasm.js',
    bytes: 3938657,
    sha256: 'ce20eda9533cbed1e6c2b4276fbae1e0adc61b6754b5513084be601787b457cf',
    version: 'tesseract.js-core 5.1.1',
    origin: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1/tesseract-core-simd-lstm.wasm.js',
    notes: 'LSTM-only WASM core with SIMD. The WebAssembly binary is embedded in this JavaScript file. Non-SIMD browsers are not supported in this step.',
  },
  {
    file: 'eng.traineddata.gz',
    bytes: 2952873,
    sha256: '45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91',
    version: '@tesseract.js-data/eng 4.0.0_best_int',
    origin: 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
    notes: 'English integer LSTM trained data. Hindi and Marathi data are not included.',
  },
];

await mkdir(outputDir, { recursive: true });

for (const asset of assets) {
  const destination = path.join(outputDir, asset.file);
  if (await matches(destination, asset)) {
    console.log(`Already verified: ${asset.file}`);
    continue;
  }
  await download(asset.origin, destination);
  const actual = await sha256(destination);
  const size = (await stat(destination)).size;
  if (actual !== asset.sha256 || size !== asset.bytes) {
    throw new Error(`${asset.file} hash ${actual} size ${size} did not match the pinned asset`);
  }
  console.log(`Verified ${asset.file} (${size} bytes)`);
}

await writeFile(path.join(outputDir, 'OCR.md'), notice(assets), 'utf8');
console.log('Wrote public/ocr/OCR.md');

function notice(list) {
  const rows = list
    .map(
      (asset) =>
        `| \`${asset.file}\` | ${asset.bytes} | ${asset.version} | \`${asset.sha256}\` | ${asset.origin} | ${asset.notes} |`,
    )
    .join('\n');
  return `# English OCR assets

These files are fetched by \`npm run fetch-ocr-assets\` and served from this origin at \`/ocr/\`.
The running app does not use a CDN fallback. The worker does not upload images or extracted text.

| File | Bytes | Version | SHA-256 | Origin | Notes |
| --- | ---: | --- | --- | --- | --- |
${rows}

The service worker may keep these three files in the explicit cache \`comrade-ocr-v1\` after they have been fetched once.
That cache is separate from the app-shell precache, which ignores \`public/ocr\`.
Offline OCR is ready only after \`verifyOcrAssetsCached()\` reports every file present.
A normal browser HTTP cache is not treated as that proof.
`;
}

async function matches(file, asset) {
  try {
    const size = (await stat(file)).size;
    if (size !== asset.bytes) return false;
    return (await sha256(file)) === asset.sha256;
  } catch {
    return false;
  }
}

async function download(url, destination) {
  console.log(`Downloading ${url}`);
  const response = await fetch(url, { redirect: 'follow' });
  if (!response.ok || !response.body) throw new Error(`${url} returned HTTP ${response.status}`);
  await pipeline(response.body, createWriteStream(destination));
}

function sha256(file) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    createReadStream(file)
      .on('error', reject)
      .on('data', (chunk) => hash.update(chunk))
      .on('end', () => resolve(hash.digest('hex')));
  });
}

await readFile(path.join(outputDir, 'OCR.md'), 'utf8');
