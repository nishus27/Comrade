import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const root = process.cwd();
const downloadDir = path.join(root, 'tmp', 'vosk-models');
const outputDir = path.join(root, 'public', 'models');

const models = [
  {
    name: 'vosk-model-small-en-in-0.4',
    sha256: '20663dcac4d5cb783a579c54d98339344a688e4ec6e1b4a4b059fd1235454cc7',
    urls: [
      'https://alphacephei.com/vosk/models/vosk-model-small-en-in-0.4.zip',
      'https://huggingface.co/localstack/vosk-models/resolve/main/vosk-model-small-en-in-0.4.zip?download=true',
    ],
  },
  {
    name: 'vosk-model-small-hi-0.22',
    sha256: '7c50a10866889f0ac21d912c20537a055a597ed09fc1d3e5bcd798f9f0017e48',
    urls: [
      'https://alphacephei.com/vosk/models/vosk-model-small-hi-0.22.zip',
      'https://huggingface.co/localstack/vosk-models/resolve/main/vosk-model-small-hi-0.22.zip?download=true',
    ],
  },
];

await mkdir(downloadDir, { recursive: true });
await mkdir(outputDir, { recursive: true });

for (const model of models) {
  const archive = path.join(outputDir, `${model.name}.tar.gz`);
  if (await exists(archive)) {
    console.log(`Already present: ${archive}`);
    continue;
  }

  const zipPath = path.join(downloadDir, `${model.name}.zip`);
  await downloadFirst(model.urls, zipPath);
  const actual = await sha256(zipPath);
  if (actual !== model.sha256) {
    throw new Error(`${model.name} hash ${actual} did not match ${model.sha256}`);
  }

  const extractDir = path.join(downloadDir, model.name);
  await rm(extractDir, { recursive: true, force: true });
  await mkdir(extractDir, { recursive: true });
  await execFileAsync('tar', ['-xf', zipPath, '-C', extractDir]);
  await execFileAsync('tar', ['-czf', archive, '-C', extractDir, model.name]);
  console.log(`Packed ${archive}`);
}

async function downloadFirst(urls, destination) {
  let lastError;
  for (const url of urls) {
    try {
      console.log(`Downloading ${url}`);
      const response = await fetch(url, { redirect: 'follow' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      await pipeline(response.body, createWriteStream(destination));
      return;
    } catch (error) {
      lastError = error;
      console.warn(`Download failed for ${url}: ${error.message}`);
    }
  }
  throw lastError ?? new Error(`Could not download ${destination}`);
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

async function exists(file) {
  try {
    const info = await stat(file);
    return info.size > 1_000_000;
  } catch {
    return false;
  }
}
