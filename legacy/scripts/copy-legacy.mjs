// Copies the v0 prototype (root index.html, the reference implementation) into the web app as
// /legacy/index.html, without the Google Fonts links, so the site makes no third-party requests.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const src = new URL('../index.html', import.meta.url);
const dir = new URL('../apps/web/public/legacy/', import.meta.url);
const html = readFileSync(src, 'utf8')
  .split('\n')
  .filter((l) => !l.includes('fonts.googleapis.com') && !l.includes('fonts.gstatic.com'))
  .join('\n');
mkdirSync(dir, { recursive: true });
writeFileSync(new URL('index.html', dir), html);
console.log('legacy prototype copied (web fonts removed)');
