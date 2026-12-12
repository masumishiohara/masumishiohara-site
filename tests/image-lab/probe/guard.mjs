import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, lstatSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('./public/', import.meta.url));
const expected = {
  "index.html": "f32ee47e795fa7c98b74fce2f3799f40f94d0f297f626a0fcb89c1363cab9b06"
};
const stage = 'production';
const e = process.env;
function requireSafe(ok) {
  if (!ok) throw Error('Image Lab build refused');
}
requireSafe(e.VERCEL === '1' && e.VERCEL_PROJECT_ID === 'prj_zPVcR2YKAwdKu1TKI8pz0rFVrTdT');
requireSafe(e.VERCEL_ENV === stage && e.VERCEL_TARGET_ENV === stage);
requireSafe(!Object.keys(e).some(k => /(^|_)(BLOB|SANITY)(_|$)/i.test(k)));
requireSafe(!lstatSync(dir.slice(0,-1)).isSymbolicLink());
requireSafe(readdirSync(dir).length === Object.keys(expected).length);
for (const [file, hash] of Object.entries(expected)) {
  requireSafe(lstatSync(dir+file).isFile());
  requireSafe(createHash('sha256').update(readFileSync(dir+file)).digest('hex') === hash);
}
