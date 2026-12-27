#!/bin/zsh
cd "$(dirname "$0")" || exit 1
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null 2>&1; then
  echo '需要 Node.js 22 或更新版本。'
  exit 1
fi
echo 'PaperWatch 仅在自己的电脑和可信私网使用。手机连接默认为未加密的局域网连接。'
read 'reply?允许同一私网的手机连接？输入 y 开启，按回车只在本机运行。 '
if [[ "$reply" = [yY] ]]; then
  node start.mjs --lan
else
  node start.mjs
fi
