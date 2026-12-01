import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { copyFile, mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';

const root = process.cwd();
const modelPath = path.join(root, 'public', 'models', 'efficientdet_lite0.tflite');
const wasmSource = path.join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const wasmOutput = path.join(root, 'public', 'mediapipe', 'wasm');
const modelUrl =
  'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite';
const expectedSha256 = '4b59100025bea1235a84c1038879a6cccc9f6c49f5e41144e91e74d99e780993';
const wasmFiles = [
  'vision_wasm_internal.js',
  'vision_wasm_internal.wasm',
  'vision_wasm_nosimd_internal.js',
  'vision_wasm_nosimd_internal.wasm',
];

await mkdir(path.dirname(modelPath), { recursive: true });
await mkdir(wasmOutput, { recursive: true });

if (await matches(modelPath, expectedSha256)) {
  console.log(`Already present: ${modelPath}`);
} else {
  console.log(`Downloading ${modelUrl}`);
  const response = await fetch(modelUrl, { redirect: 'follow' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  await pipeline(response.body, createWriteStream(modelPath));
  if (!(await matches(modelPath, expectedSha256))) {
    throw new Error(`${modelPath} did not match ${expectedSha256}`);
  }
  console.log(`Saved ${modelPath}`);
}

for (const file of wasmFiles) {
  await copyFile(path.join(wasmSource, file), path.join(wasmOutput, file));
}
console.log(`Copied MediaPipe wasm files to ${wasmOutput}`);

async function matches(file, expected) {
  try {
    await stat(file);
  } catch {
    return false;
  }
  const actual = await sha256(file);
  return actual === expected;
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
