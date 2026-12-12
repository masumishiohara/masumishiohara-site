import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, lstatSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('./public/', import.meta.url));
const expected = {
  "index.html": "63420e51c8c6eeeca39d42f731184f00886c781946dca2804f8edbaf6dd69b01",
  "layout.css": "90f4f43c64e4fd13f16b67a3e09a6f82019caf4bf2d6692938aafe670f8b96d1"
};
const stage = 'preview';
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
