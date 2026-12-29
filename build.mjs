// 把 src 下的脚本内联进单文件 index.html，方便双击打开/发给队友
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const read = (p) => fs.readFileSync(path.join(dir, p), 'utf8');

const tpl = read('src/template.html');
const parts = {
  '/*__PITCH__*/': read('src/pitch.js'),
  '/*__MELODY__*/': read('src/melody.js'),
  '/*__ALIGN__*/': read('src/align.js'),
  '/*__CHAR_ASSETS__*/': read('src/char_assets.js'),
  '/*__SCORE_ASSETS__*/': read('src/score_assets.js'),
  '/*__SCORE_XML__*/': read('src/score_xml.js'),
  '/*__RHYTHM__*/': read('src/rhythm.js'),
  '/*__RHYTHMGAME__*/': read('src/rhythmgame.js'),
  '/*__STORE__*/': read('src/store.js'),
  '/*__APP__*/': read('src/app.js')
};

let out = tpl;
for (const [marker, code] of Object.entries(parts)) {
  if (!out.includes(marker)) throw new Error('模板缺少占位符: ' + marker);
  out = out.replace(marker, () => code);
}

const target = path.join(dir, 'index.html');
fs.writeFileSync(target, out, 'utf8');
console.log('built', path.relative(process.cwd(), target), (out.length / 1024).toFixed(1) + ' KB');
