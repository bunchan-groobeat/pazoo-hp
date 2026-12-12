/* Pazoo：本番（https://pazoo.co.jp/・当社エックスサーバー）へ置く一式を prod/ に組み立てる — 2026-09-28 太郎
   社長決定 2026-09-18＝置き場所は当社エックスサーバーに集約／問い合わせフォームは自前（Xserver・PHP）。
   ★制作版（GitHub Pages）はそのまま。本番だけの違いをここで足す（けんぞうの _build_prod.js と同じ考え方）。

   本番だけの違い
     1) 配るのは git が追跡している公開ファイルだけ（demo/・素材/・data/・tools/・*.md は出さない）
     2) 制作版の絶対URL（bunchan-groobeat.github.io/pazoo-hp）→ https://pazoo.co.jp
     3) noindex を外す（★忘れると永遠に検索に出ない）
     4) robots.txt＝_robots_本番用.txt／sitemap.xml＝本番URL・lastmod＝公開日
     5) privacy.html に「制定日：公開日」（社長決定 2026-09-19・手順書 R-5）
     6) send.php＋form-config.php（自前フォーム・templates/form-php）を必ず同梱
        ★フォームの表示は --form を付けたときだけ（社長決定 2026-09-11「受信確認が済むまで出さない」）
          ＝①フォームなしで公開 → ②curl で send.php に1通送り、お店に届くのを確認 → ③ --form で組み直して再配置
     7) .htaccess に足す分（301＋設定ファイルの読み取り禁止）を _htaccess_pazoo.txt に書き出す
        ＝配置のとき、エックスサーバーが作った .htaccess（https転送）に追記する（_deploy_prod.sh）
   ★どの置換も回数を数え、想定と違えば止まる

   使い方: node tools/build-prod.mjs                        … data/prod-build.json の設定で組む（無ければフォームなし・公開日=今日）
           node tools/build-prod.mjs --form --launch=2026-10-01
*/
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const ROOT = "C:/HQ/projects/pazoo-hp";
const OUT = path.join(ROOT, "prod");
const FORMTPL = "C:/HQ/templates/form-php";
const OLD = "https://bunchan-groobeat.github.io/pazoo-hp";
const BASE = "https://pazoo.co.jp";
/* 既定値は data/prod-build.json（夜間の自動配置も同じ設定で組むため・2026-09-29）。引数を付ければそちらが優先
     { "launch": "2026-10-01", "form": false, "live": false }
     launch＝公開日（sitemap の lastmod・制定日）／form＝フォームを出すか／live＝切替済みか（夜間の自動配置はこれが true の時だけ送る） */
let CONF = {};
try { CONF = JSON.parse(fs.readFileSync(path.join(ROOT, "data/prod-build.json"), "utf8")); } catch { CONF = {}; }
const FORM = process.argv.includes("--form") || (!process.argv.includes("--no-form") && CONF.form === true);
const launchArg = (process.argv.find((a) => a.startsWith("--launch=")) || "").split("=")[1];
const LAUNCH = launchArg || CONF.launch || new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
if (!/^\d{4}-\d{2}-\d{2}$/.test(LAUNCH)) throw new Error("中止: --launch は YYYY-MM-DD");

/* ======== 差し込む中身 ======== */
/* フォーム（旧WPフォームと同じ5項目・見た目は pazoo-2609.css の .cform）。
   JSなしで送る→send.php が ?form=sent|error#form で戻す→下の小さなスクリプトが結果を出す */
const FORM_HTML = `    <form class="cform" id="form" action="send.php" method="POST">
      <input type="text" name="_gotcha" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px;width:1px;height:1px;opacity:0">
      <p class="cform-status" role="status" aria-live="polite" hidden></p>
      <dl><dt><label for="f-name">お名前</label><span class="req">必須</span></dt><dd><input id="f-name" type="text" name="name" required autocomplete="name"></dd></dl>
      <dl><dt><label for="f-kana">ふりがな</label><span class="req">必須</span></dt><dd><input id="f-kana" type="text" name="kana" required></dd></dl>
      <dl><dt><label for="f-mail">メールアドレス</label><span class="req">必須</span></dt><dd><input id="f-mail" type="email" name="email" required autocomplete="email"></dd></dl>
      <dl><dt><label for="f-tel">電話番号</label></dt><dd><input id="f-tel" type="tel" name="tel" autocomplete="tel"></dd></dl>
      <dl><dt><label for="f-msg">お問い合わせ内容</label><span class="req">必須</span></dt><dd><textarea id="f-msg" name="message" rows="7" required></textarea></dd></dl>
      <p class="csubmit"><button type="submit">送信する</button></p>
    </form>
    <style>.cform-status{margin:0 0 18px;padding:14px 16px;font-size:15px;border-left:4px solid var(--wine);background:var(--paper)}</style>
    <script>(function(){var q=location.search.match(/[?&]form=(sent|error)/);if(!q)return;var p=document.querySelector('.cform-status');if(!p)return;
      p.textContent=q[1]==='sent'?'お問い合わせを受け付けました。折り返しご連絡します。':'送信できませんでした。お手数ですがお電話（0248-76-2077）かLINEでご連絡ください。';p.hidden=false;})();</script>
`;
const FORM_CONFIG = `<?php
/* Pazoo の自前フォーム設定（tools/build-prod.mjs が書き出す・直すのは build-prod.mjs 側） */
return [
    'to'        => 'pazoo350@hotmail.co.jp',
    'from'      => 'form@pazoo.co.jp',
    'site_name' => 'CarShop Pazoo',
    'site_url'  => 'https://pazoo.co.jp/contact.html',
    'subject'   => '【ホームページ】お問い合わせが届きました',
    'allowed_hosts' => ['pazoo.co.jp', 'www.pazoo.co.jp'],
    'thanks_url' => '',
    'reply_field' => 'email',
    'log_dir'   => dirname(__DIR__) . '/form-log',
    'fields' => [
        'name'    => ['label' => 'お名前',           'required' => true,  'max' => 100],
        'kana'    => ['label' => 'ふりがな',         'required' => true,  'max' => 100],
        'email'   => ['label' => 'メールアドレス',   'required' => true,  'max' => 200],
        'tel'     => ['label' => '電話番号',         'required' => false, 'max' => 40],
        'message' => ['label' => 'お問い合わせ内容', 'required' => true,  'max' => 5000, 'multiline' => true],
    ],
];
`;

const PAGES = ["index.html", "maintenance.html", "repair-paint.html", "coating.html", "order.html",
  "order-insurance.html", "companyoutline.html", "contact.html", "privacy.html"];

function once(s, a, b, label) {
  const n = s.split(a).length - 1;
  if (n !== 1) throw new Error(`中止: 「${label}」が ${n} 回（1回のはず）`);
  return s.replace(a, b);
}

/* ---- 1) 配るファイル＝git が追跡している公開物 ---- */
const tracked = execSync("git ls-files", { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean)
  .map((f) => f.replace(/^"|"$/g, ""));
const ship = tracked.filter((f) =>
  (PAGES.includes(f) || f.startsWith("assets/") || f === "llms.txt") && !/\.(md|bak)$|\.bak_/.test(f));
for (const p of PAGES) if (!ship.includes(p)) throw new Error("中止: ページが追跡されていない " + p);

fs.rmSync(OUT, { recursive: true, force: true });
for (const f of ship) {
  const dst = path.join(OUT, f);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(path.join(ROOT, f), dst);
}

/* ---- 2)3)5)6) ページごとの差し替え ---- */
const NOINDEX = /<meta name="robots" content="noindex,nofollow"><!-- STAGING-NOINDEX[^>]*-->\n?/;
let urlHits = 0;
for (const p of PAGES) {
  const f = path.join(OUT, p);
  let s = fs.readFileSync(f, "utf8");
  if (!NOINDEX.test(s)) throw new Error("中止: noindex の目印が無い " + p);
  s = s.replace(NOINDEX, "");
  urlHits += s.split(OLD).length - 1;
  s = s.split(OLD + "/").join(BASE + "/").split(OLD).join(BASE + "/");
  if (p === "privacy.html") {
    const [y, m, d] = LAUNCH.split("-").map(Number);
    s = once(s, "  <!-- ★2026-09-18 検品：ここにあった確認用の注記を外した",
      `  <p class="enact">制定日：${y}年${m}月${d}日</p>\n  <!-- ★2026-09-18 検品：ここにあった確認用の注記を外した`, "privacy 制定日の位置");
  }
  if (p === "contact.html" && FORM) {
    const a = s.indexOf("    <!-- 2026-09-11 決定：フォームは受信確認が済むまで出さない");
    const b = s.indexOf("-->", a);
    if (a < 0 || b < 0) throw new Error("中止: contact.html のフォーム差し込み位置が無い");
    s = s.slice(0, a) + FORM_HTML + s.slice(b + 3);
  }
  /* HTMLコメント（制作の経緯・「社長」等の社内向けメモ）は本番に出さない。ソースを開けば客にも読めるため */
  s = s.replace(/[ \t]*<!--(?!\[if)[\s\S]*?-->\n?/g, "");
  fs.writeFileSync(f, s);
}
for (const f of ["llms.txt"]) {
  const fp = path.join(OUT, f);
  let s = fs.readFileSync(fp, "utf8"); urlHits += s.split(OLD).length - 1;
  fs.writeFileSync(fp, s.split(OLD + "/").join(BASE + "/").split(OLD).join(BASE + "/"));
}

/* ---- 4) robots・sitemap ---- */
fs.copyFileSync(path.join(ROOT, "_robots_本番用.txt"), path.join(OUT, "robots.txt"));
/* 2026-10-12 IndexNow の鍵（Bing に更新を知らせる・ChatGPT検索の入口）。ファイル名と中身が同じでないと弾かれる */
const INDEXNOW_KEY = "23cd34cda3eedf25488fb16d89e5dfa7";
fs.writeFileSync(path.join(OUT, INDEXNOW_KEY + ".txt"), INDEXNOW_KEY);
const pri = { "index.html": ["weekly", "1.0"], "order-insurance.html": ["monthly", "0.7"], "companyoutline.html": ["yearly", "0.6"],
  "contact.html": ["yearly", "0.6"], "privacy.html": ["yearly", "0.3"] };
fs.writeFileSync(path.join(OUT, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  PAGES.map((p) => { const [cf, pr] = pri[p] || ["monthly", "0.8"];
    return `  <url><loc>${BASE}/${p === "index.html" ? "" : p}</loc><lastmod>${LAUNCH}</lastmod><changefreq>${cf}</changefreq><priority>${pr}</priority></url>`; }).join("\n") +
  `\n</urlset>\n`);

/* ---- 6) 自前フォーム ---- */
fs.copyFileSync(path.join(FORMTPL, "send.php"), path.join(OUT, "send.php"));
fs.writeFileSync(path.join(OUT, "form-config.php"), FORM_CONFIG);

/* ---- 7) .htaccess に足す分 ---- */
fs.writeFileSync(path.join(OUT, "_htaccess_pazoo.txt"),
  "# ==== BEGIN pazoo (build-prod.mjs " + LAUNCH + ") ====\n" +
  fs.readFileSync(path.join(ROOT, "_301_本番用.htaccess.txt"), "utf8") +
  "\n" + fs.readFileSync(path.join(FORMTPL, "htaccess.txt"), "utf8") +
  "# ==== END pazoo ====\n");

/* ---- 8) GA4 計測タグ（2026-10-13 社長「GA4やろう」・プロパティ 558673004）。本番だけに入れる＝制作版の確認アクセスを数えない ---- */
execSync(`"${process.execPath}" C:/HQ/projects/_shared/keisoku/inject-ga4.mjs "${OUT}" G-J9PPTC8903`, { stdio: "inherit" });

/* ---- 点検（1つでも外れたら止める） ---- */
const all = []; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); e.isDirectory() ? walk(p) : all.push(p); } })(OUT);
const text = all.filter((f) => /\.(html|xml|txt|js|css)$/.test(f)).map((f) => [f, fs.readFileSync(f, "utf8")]);
const bad = [];
for (const [f, s] of text) {
  if (s.includes("bunchan-groobeat.github.io")) bad.push("制作版URLの残り " + path.relative(OUT, f));
  if (/noindex/.test(s) && f.endsWith(".html")) bad.push("noindex の残り " + path.relative(OUT, f));
  if (/formspree\.io\/f\//.test(s) && !s.includes("<!--")) bad.push("Formspree の残り " + path.relative(OUT, f));
}
if (all.some((f) => /[\\/](demo|素材|data|tools|_source)[\\/]|\.md$|\.bak/.test(f))) bad.push("社内用ファイルが混入");
const idx = fs.readFileSync(path.join(OUT, "index.html"), "utf8");
if (!idx.includes(`<link rel="canonical" href="${BASE}/">`)) bad.push("トップの canonical が本番URLでない");
if (bad.length) { console.error("🔴 " + bad.join("\n🔴 ")); process.exit(1); }

console.log(`prod/ 完成：${all.length} ファイル／制作版URL→本番 ${urlHits} 箇所／公開日 ${LAUNCH}／フォーム ${FORM ? "表示する" : "出さない（send.php は同梱）"}`);
console.log("点検：制作版URL 0・noindex 0・社内ファイル 0・canonical 本番");
