// Neue Versionsnummer in js/version.js und sw.js setzen (vor jedem Commit ausführen):
//   node tools/bump-version.mjs
import fs from 'node:fs';

const d = new Date();
const day = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
const cur = (fs.readFileSync('js/version.js', 'utf8').match(/'([^']+)'/) || [])[1] || '';
const n = cur.startsWith(day + '-') ? Number(cur.split('-')[1]) + 1 : 1;
const v = `${day}-${n}`;

fs.writeFileSync('js/version.js', `export const VERSION = '${v}';\n`);
const sw = fs.readFileSync('sw.js', 'utf8').replace(/const VERSION = '[^']*';/, `const VERSION = '${v}';`);
fs.writeFileSync('sw.js', sw);
console.log('Version', v);
