#!/bin/bash
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "没有找到 Node.js。请先安装： https://nodejs.org"
  exit 1
fi
(open "http://127.0.0.1:5178" || xdg-open "http://127.0.0.1:5178") >/dev/null 2>&1 &
node serve.mjs
