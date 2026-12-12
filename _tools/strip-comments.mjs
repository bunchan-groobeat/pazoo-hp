// 本番セットからコメントを剥がす — 2026-09-28 検品役（Fable）／2026-10-03 Pazoo 用に複製（判定役）
//   使い方:  node C:/HQ/projects/pazoo-hp/_tools/strip-comments.mjs <本番セットのフォルダ>
//   対象:    .html / .svg の <!-- --> と .css / .js の /* */ だけ。JS の // 行コメントは触らない（'http://' を壊すため）
//   なぜ:    2026-09-28 の公開前検品で、structure.css に社内メモ 78件（社長の環境・参考サイト名・旧人格名・
//            「〜の型を借りた」）が公開ソースに残っていた。9/5 の検品で HTML コメント100件は消したが CSS/JS/SVG が漏れていた。
//   ★public/（確認用）や laneA の元ファイルには触らない。make-honban.sh が複製した DST にだけ掛ける。
//   ★事前確認済み（2026-09-28）: site.js の文字列・正規表現に /* */ は無い／CSS の url()・content: に /* は無い／
//     HTML の <script> 内に <!-- は無い。これが崩れたら安全ではないので、増やしたときは同じ確認をしてから使う。
import fs from 'fs';
import path from 'path';

const root = process.argv[2];
if (!root || !fs.existsSync(root)) { console.error('使い方: node strip-comments.mjs <フォルダ>'); process.exit(1); }

function walk(d) {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
}
const count = { html: 0, svg: 0, css: 0, js: 0 };
let saved = 0, removed = 0;
for (const f of walk(root)) {
  const ext = path.extname(f).toLowerCase().slice(1);
  if (!(ext in count)) continue;
  const s = fs.readFileSync(f, 'utf8');
  let t = s, n = 0;
  if (ext === 'html' || ext === 'svg') {
    t = s.replace(/[ \t]*<!--[\s\S]*?-->[ \t]*\n?/g, () => { n++; return ''; });
  } else {
    t = s.replace(/\/\*[\s\S]*?\*\//g, () => { n++; return ''; }).replace(/\n{3,}/g, '\n\n');
  }
  if (t !== s) { fs.writeFileSync(f, t); count[ext]++; saved += s.length - t.length; removed += n; }
}
console.log(`コメント剥がし: ${removed}件 / html ${count.html} svg ${count.svg} css ${count.css} js ${count.js} ファイル / ${(saved / 1024).toFixed(1)}KB 減`);
// 書込後検証（残りが0でなければ異常終了＝make-honban.sh が set -e で止まる）
let left = 0;
for (const f of walk(root)) {
  const ext = path.extname(f).toLowerCase().slice(1);
  if (!(ext in count)) continue;
  const s = fs.readFileSync(f, 'utf8');
  left += (ext === 'html' || ext === 'svg') ? (s.match(/<!--/g) || []).length : (s.match(/\/\*/g) || []).length;
}
console.log(`書込後検証: 残り ${left} 件`);
if (left > 0) process.exit(1);
// ★Pazoo 用の事前確認（2026-10-03 判定役）: pazoo-2609.js・site.js の文字列・正規表現に /* */ は無い（/* は全部コメント）／
//   CSS の url()・content: に /* は無い／build-prod.mjs が HTML コメントを先に消している（残り0）。
//   ★水野谷の元ファイルに依存させないために複製した（夜間の自動配置が他案件のフォルダの変更で止まらないように）。
