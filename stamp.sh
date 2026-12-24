#!/bin/sh
# เติม ?v=<เวอร์ชัน> ให้ทุกไฟล์ที่หน้าเกมโหลด ใช้ตอน deploy: sh stamp.sh <โฟลเดอร์> <เวอร์ชัน>
set -eu
sed -i -E "s#(from '\./[a-z]+\.js)'#\1?v=$2'#" "$1"/src/*.js
sed -i -E "s#(src=\"src/main\.js|href=\"style\.css)\"#\1?v=$2\"#" "$1/index.html"
# หยุด deploy ถ้ายังมีไฟล์ที่ไม่ได้ติดเลข
if grep -nE "from '\./[^']*\.js'" "$1"/src/*.js || [ "$(grep -cE "(main\.js|style\.css)\?v=$2\"" "$1/index.html")" != 2 ]; then echo 'stamp failed' >&2; exit 1; fi
