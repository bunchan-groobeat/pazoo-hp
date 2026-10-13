/* Pazoo：毎晩の在庫を本番（https://pazoo.co.jp/）まで届ける — 2026-09-29 太郎
   社長決定 2026-09-29「PAZOO在庫①」＝夜間の自動処理に本番配置まで任せる。
   新しく入った車も即日載せ、名前は自動で「メーカー 車種 グレード」に整える（オーナー様「グーの更新そのまま載せていい。最新の情報の方が大事」2026-09-29）。
   ★トップの在庫欄は「48時間更新が無ければ隠す」安全弁つき（pazoo-2609.js）。毎晩ここが回れば止まらない。

   流れ（kenshiro の nightly.ps1 §5.5 で goo-stock.mjs の取得のあとに呼ぶ）
     0) data/prod-build.json の live が true でなければ＝まだ切替前 → 従来どおり apply-stock --notify だけ（何も書かない）
     1) apply-stock.mjs --write --auto-name  … 在庫と更新日を書く。新しい車は自動の名前で載せる
     2) build-prod.mjs                        … prod/ を組み直す（公開日・フォームは prod-build.json のまま）
     3) 点検：static-check published の🔴が0／prod に【要確認】が無い／在庫の更新日が今日
     4) _deploy_prod.sh --commit             … エックスサーバーへ（直前の版は public_html_old に1世代）
     5) 本番の pazoo-2609.js を取りにいき、更新日が今日になっているかを実測
   知らせる（data/stock_line.txt に1行＝社長のLINEに出る）のは次の時だけ：新しい車を自動の名前で載せた（直すなら stock_names.json）／どこかで止まった
   ★どこで失敗しても exit 0（夜間処理全体は止めない）。止まった時は本番を触らないので、前日の在庫のまま＝安全弁で最長48時間後に隠れる
   手で流すとき: node C:/HQ/projects/pazoo-hp/tools/nightly-publish.mjs
   試すとき    : --dry ＝ 1)〜3) まで（在庫は書く・組み立てと点検もする）で止め、配置と本番実測はしない。live でなくても流せる */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = "C:/HQ/projects/pazoo-hp";
const node = process.execPath;
const LINEOUT = path.join(ROOT, "data/stock_line.txt");
const jst = new Date(Date.now() + 9 * 3600e3);
const TODAY = `${jst.getUTCFullYear()}.${String(jst.getUTCMonth() + 1).padStart(2, "0")}.${String(jst.getUTCDate()).padStart(2, "0")}`;

const log = (m) => console.log(m);
function addLine(line) {
  let prev = ""; try { prev = fs.readFileSync(LINEOUT, "utf8").trim(); } catch {}
  fs.writeFileSync(LINEOUT, prev ? prev + "\n" + line : line, "utf8");
}
// ★2026-10-14 太郎：夜間タスク（スケジューラ）の PATH には Git の sh が無く、10/5の公開日から9晩「spawnSync sh ENOENT」で
//   本番への配置が毎晩止まっていた（本番の在庫が 2026.10.05 のまま＝48時間の安全弁で在庫欄が隠れていた）。Git 付属の sh.exe を絶対パスで呼ぶ。
const SH = ["C:/Program Files/Git/bin/sh.exe", "C:/Program Files/Git/usr/bin/sh.exe"].find((p) => fs.existsSync(p)) || "sh";
function run(cmd, args, label) {
  if (cmd === "sh") cmd = SH;
  try { return execFileSync(cmd, args, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 10 * 60e3 }); }
  catch (e) { throw new Error(`${label} で失敗: ${(e.stdout || "") + (e.stderr || "") || e.message}`.slice(0, 400)); }
}

let CONF = {};
try { CONF = JSON.parse(fs.readFileSync(path.join(ROOT, "data/prod-build.json"), "utf8")); } catch {}

const DRY = process.argv.includes("--dry");
if (CONF.live !== true && !DRY) {
  log("切替前（prod-build.json の live が true でない）＝本番には書かない。従来の確認だけ");
  try { log(run(node, ["tools/apply-stock.mjs", "--notify"], "apply-stock --notify").trim()); } catch (e) { log(String(e.message)); }
  process.exit(0);
}

try {
  // 1) 在庫を書く
  const a = run(node, ["tools/apply-stock.mjs", "--write", "--auto-name"], "在庫の反映");
  log(a.trim());
  const added = [...a.matchAll(/^\s+\+ (\d{21})\s+(.+?)\s+←/gm)].map((m) => m[2]);

  // 2) 組み直す
  log(run(node, ["tools/build-prod.mjs"], "本番の組み立て").trim());

  // 3) 点検
  const sc = run(node, ["C:/HQ/kenpin/tools/static-check.mjs", path.join(ROOT, "prod"), "published"], "検品");
  const red = Number((sc.match(/合計:\s*🔴(\d+)/) || [])[1] ?? NaN);
  if (!(red === 0)) throw new Error(`検品で🔴${isNaN(red) ? "（結果が読めない）" : red + "件"}＝配置しなかった`);
  const js = fs.readFileSync(path.join(ROOT, "prod/assets/js/pazoo-2609.js"), "utf8");
  if (js.includes("要確認")) throw new Error("本番用の在庫に【要確認】が混ざった＝配置しなかった");
  const upd = (js.match(/updated:\s*"([\d.]+)"/) || [])[1];
  if (upd !== TODAY) throw new Error(`在庫の更新日が ${upd}（今日 ${TODAY} のはず）＝配置しなかった`);
  log(`点検OK：🔴0／要確認なし／更新日 ${upd}`);

  if (DRY) { log(`--dry のため配置しない（新しく載せた車 ${added.length}台${added.length ? "：" + added.join("／") : ""}）`); process.exit(0); }

  // 4) 配置
  log(run("sh", ["_deploy_prod.sh", "--commit"], "本番への配置").trim());

  // 5) 本番を実測
  const res = await fetch(`https://pazoo.co.jp/assets/js/pazoo-2609.js?t=${Date.now()}`, { cache: "no-store" });
  const live = await res.text();
  const liveUpd = (live.match(/updated:\s*"([\d.]+)"/) || [])[1];
  if (res.status !== 200 || liveUpd !== TODAY) throw new Error(`配置後の本番が更新されていない（HTTP ${res.status}・更新日 ${liveUpd}）`);
  log(`本番実測OK：pazoo-2609.js 更新日 ${liveUpd}`);

  if (added.length) addLine(`■ Pazoo在庫 新しい車${added.length}台を載せた（自動の名前：${added.join("／")}）。名前を直すなら太郎に`);
} catch (e) {
  const msg = String(e.message).replace(/\s+/g, " ").slice(0, 160);
  log("🔴 " + msg);
  addLine(`■ Pazoo在庫 本番反映が止まった：${msg}（前日の在庫のまま・48時間で在庫欄が隠れる）`);
}
// ★2026-10-14：fetch の後すぐ process.exit(0) すると Windows の node が終了時に
//   「Assertion failed: !(handle->flags & UV_HANDLE_CLOSING)」で落ち、exit が負の数になる（配置は済んでいる）。
//   少し待ってから抜ける。自然に終われる時は unref で先に終わる。
setTimeout(() => process.exit(0), 1500).unref();
