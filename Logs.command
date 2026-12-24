#!/bin/zsh
set -eu
cli=$(command -v bb || true)
if [[ -z "$cli" ]]; then
  cli="/Applications/bb.app/Contents/Resources/app.asar.unpacked/node_modules/bb-app/host-daemon/dist/bb"
fi
if [[ ! -x "$cli" ]]; then
  print 'Не найден BB CLI'
  exit 1
fi
ids=("${(@f)$("$cli" plugin list --json | python3 -c 'import json,sys; print("\n".join(p["id"] for p in json.load(sys.stdin)["plugins"]))')}")
print 'Логи BB · Enter открывает Task Deck. Ctrl+C останавливает просмотр.'
print -C 3 -- "${ids[@]}"
read -r 'plugin?ID плагина [task-deck] > '
plugin=${plugin:-task-deck}
if [[ "$plugin" == -* ]] || ! printf '%s\n' "${ids[@]}" | grep -Fxq -- "$plugin"; then
  print 'Плагин не найден'
  exit 1
fi
exec "$cli" plugin logs "$plugin" -n 60 -f
