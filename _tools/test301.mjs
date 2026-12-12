// Pazoo：301表（.htaccess の RewriteRule）に旧URLを当てて、未カバーを洗う（読み取りのみ）— 2026-10-03 判定役
//   J-DRY の _tools/test301.mjs の型。加えて ①行き先に # がある行に NE があるか ②行き先のファイルが本番セットに実在するか も見る
//   使い方: node _tools/test301.mjs _301_本番用.htaccess.txt _tools/old-urls_2026-10-03.txt [本番セットのフォルダ]
import fs from 'node:fs';
import path from 'node:path';
const [, , htPath, urlPath, setDir] = process.argv;
const ht = fs.readFileSync(htPath, 'utf8').split(/\r?\n/);
const rules = [];
let cond = false, bad = 0;
for (const l of ht) {
  if (/^\s*RewriteCond/.test(l)) { cond = true; continue; } // 条件つき（正規化）の行は対象外＝旧パスの行き先だけを見る
  const m = l.match(/^\s*RewriteRule\s+(\S+)\s+(\S+)\s+\[([^\]]*)\]/);
  if (m) {
    if (!cond) {
      rules.push({ re: new RegExp(m[1]), to: m[2], flags: m[3] });
      if (m[2].includes('#') && !/(^|,)NE(,|$)/.test(m[3])) { console.log(`🔴 # があるのに NE が無い: ${m[1]} -> ${m[2]}`); bad++; }
      if (setDir && m[2].startsWith('/')) {
        const f = m[2].replace(/#.*$/, '').replace(/^\//, '') || 'index.html';
        if (!fs.existsSync(path.join(setDir, f))) { console.log(`🔴 行き先が本番セットに無い: ${m[2]}`); bad++; }
        if (m[2].includes('#') && f === 'index.html') {
          const id = m[2].split('#')[1];
          if (!fs.readFileSync(path.join(setDir, 'index.html'), 'utf8').includes(`id="${id}"`)) { console.log(`🔴 アンカー #${id} が index.html に無い`); bad++; }
        }
      }
    }
    cond = false;
  }
}
const urls = fs.readFileSync(urlPath, 'utf8').split(/\r?\n/).filter(Boolean);
// 新サイトに実在するファイル（build-prod.mjs の PAGES＋robots/sitemap/llms）
const newFiles = new Set(['', 'index.html', 'maintenance.html', 'repair-paint.html', 'coating.html', 'order.html',
  'order-insurance.html', 'companyoutline.html', 'contact.html', 'privacy.html', 'sitemap.xml', 'robots.txt', 'llms.txt']);
let miss = 0;
for (const u of urls) {
  const p = u.replace(/^https?:\/\/[^/]+\//, '').replace(/\?.*$/, '');
  const hit = rules.find(r => r.re.test(p));
  if (hit) console.log(`301  /${p}  ->  ${hit.to}`);
  else if (newFiles.has(p)) console.log(`200  /${p}  (新サイトに実在)`);
  else { console.log(`🔴未カバー  /${p}`); miss++; }
}
console.log(`\nルール ${rules.length} 本 ／ URL ${urls.length} 件 ／ 未カバー ${miss} 件 ／ 表の不備 ${bad} 件`);
process.exit(miss || bad ? 1 : 0);
