#!/bin/sh
# Pazoo：prod/ から「サーバーへ送る形」を作る — 2026-10-03 判定役
#   使い方: sh _tools/stage-prod.sh <prod フォルダ> <出力フォルダ>
#   _deploy_prod.sh（夜間の自動配置も同じ）と _make-honban.sh（点検用の写し）の両方がこれを呼ぶ＝送る物と点検する物を同じにする。
#   やること: ①複製 ②CSS/JS/HTML のコメントを剥がす（社内メモ「社長 2026-09-05」等が約60件、公開ソースに出ていた）
#             ③robots.txt の # 行を落とす（「太郎」「社長判断」「確認用サーバー」が書いてある）④客に見えてはいけない語が0件か確かめる
set -e
SRC="$1"; OUT="$2"
[ -f "$SRC/index.html" ] || { echo "中止: $SRC/index.html が無い"; exit 1; }
[ -n "$OUT" ] || { echo "使い方: sh stage-prod.sh <prod> <出力>"; exit 1; }
HERE=$(cd "$(dirname "$0")" && pwd)
rm -rf "$OUT"; mkdir -p "$OUT"
cp -r "$SRC/." "$OUT/"
node "$HERE/strip-comments.mjs" "$OUT" | sed 's/^/    /'
grep -v "^#" "$SRC/robots.txt" | cat -s | sed '/./,$!d' > "$OUT/robots.txt"
for f in "$OUT"/assets/js/*.js; do node --check "$f" || { echo "中止: $f が JS として壊れた"; exit 1; }; done
BAD=$(grep -rlE "社長|太郎|ジロー|要確認|確認用|【要|未確定" "$OUT" --include="*.html" --include="*.css" --include="*.js" --include="*.txt" --include="*.xml" --exclude="_htaccess_pazoo.txt" 2>/dev/null | sed "s|$OUT/||" | tr '\n' ' ')
# _htaccess_pazoo.txt はサーバーで .htaccess に入る（.htaccess はブラウザから読めない＝J-DRYで403を実測）ので対象外
[ -z "$BAD" ] || { echo "中止: 客に見えてはいけない語が残っている: $BAD"; exit 1; }
echo "    送る形: コメント剥がし済み・robots の # 行なし・禁止語0・JS構文OK"
