import fs from 'node:fs';
import path from 'node:path';
// The trimmed product data behind each reading. Uploaded to GitHub as a zip, never put in /public.
export const RUN_DIR = process.env.RUN_DIR || '.run';
export function saveProof(store, name, data) {
  const dir = path.join(RUN_DIR, 'proof', store);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${name.replace(/[^\w.-]+/g, '_')}.json`), JSON.stringify(data));
}
