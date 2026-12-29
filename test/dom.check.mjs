// 静态自检：app.js 里引用的 DOM id 都必须存在于 template.html
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const files = ['app.js', 'rhythmgame.js'];
const app = files.map((f) => fs.readFileSync(path.join(dir, '..', 'src', f), 'utf8')).join('\n');
const tpl = fs.readFileSync(path.join(dir, '..', 'src/template.html'), 'utf8');

const ids = [...app.matchAll(/\$\('([A-Za-z0-9_]+)'\)/g)].map((m) => m[1]);
const uniq = [...new Set(ids)];
const missing = uniq.filter((id) => !new RegExp(`id="${id}"`).test(tpl));

console.log(`引用的 id：${uniq.length} 个`);
if (missing.length) {
  console.error('缺失的 id：', missing.join(', '));
  process.exit(1);
}
console.log('OK：所有 DOM id 都能在模板中找到');
