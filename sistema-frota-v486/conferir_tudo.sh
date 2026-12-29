#!/bin/bash
# Roda a bateria inteira. Monta o App EFETIVO antes: com o HTML dividido em
# partes, uma regra que lesse a casca passaria sem conferir nada.
cd "$(dirname "$0")"
EF=$(mktemp /tmp/App_efetivo_XXXX.html)
node -e "require('fs').writeFileSync(process.argv[1], require('./app_efetivo')())" "$EF" || exit 1
s=0; e=0; p=0
for f in conferir_*.js; do
  case "$f" in
    conferir_callbacks.js)    r=$(node "$f" Codigo.gs "$EF" Lancamento.html Central.html 2>&1);;
    conferir_nomes_unicos.js) r=$(node "$f" Codigo.gs 2>&1);;
    conferir_sintaxe_html.js) r=$(node "$f" "$EF" Lancamento.html Central.html App_js_*.html app_js_*.html 2>&1);;
    *)                        r=$(node "$f" 2>&1);;
  esac
  c=$?; s=$((s+1))
  n=$(echo "$r" | grep -oE 'TUDO OK: [0-9]+' | grep -oE '[0-9]+'); p=$((p+${n:-0}))
  if [ $c -ne 0 ]; then
    e=$((e+1)); echo "=== $f (saída $c)"; echo "$r" | grep -E 'FALHA|Error:' | head -5
  fi
done
rm -f "$EF"
echo "=============================================="
echo "suítes: $s | com erro: $e | provas: $p"
[ $e -eq 0 ] || exit 1
