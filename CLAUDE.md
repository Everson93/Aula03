# Sistema de Frota — instruções do projeto

Sistema de custo de frota em Google Sheets + Apps Script, publicado como app
da web. Estado completo em `ESTADO_DO_PROJETO.md`; histórico de decisões em
`sistema-frota-v472/LEIA_ME.md` (uma seção por versão, com o raciocínio).

## Onde está o quê

- `sistema-frota-v486/Codigo.gs` — todo o servidor (527 funções)
- `sistema-frota-v486/App.html` — o app da web inteiro, num arquivo
- `sistema-frota-v486/conferir_*.js` — 26 suítes, 611 provas

## Rodar as provas

```bash
cd sistema-frota-v486
for f in conferir_*.js; do
  case "$f" in
    conferir_callbacks.js) node "$f" Codigo.gs App.html Lancamento.html Central.html ;;
    conferir_nomes_unicos.js) node "$f" Codigo.gs ;;
    conferir_sintaxe_html.js) node "$f" App.html Lancamento.html Central.html ;;
    *) node "$f" ;;
  esac
done
```

`conferir_callbacks.js`, `conferir_nomes_unicos.js` e `conferir_sintaxe_html.js`
recebem os arquivos como argumento.

## Regras

**Locale pt-BR, três armadilhas.** Separador de argumento em fórmula é `;`
(use `fx_()`). Código de ano no `TEXT` é `aaaa` (use `dataBR_`/`dataIso_`).
E **nunca `toFixed` em número que o usuário vai ler**: o ponto decimal se lê
como milhar em pt-BR, e isso não dá erro, mente. Use `numBR_()`.

**Separar arquivos não deixa o Apps Script mais leve.** Os `.gs` são
concatenados e compilados juntos; `createHtmlOutputFromFile` inlineia. Ganho
de desempenho vem de cache e de payload menor.

**Toda suíte nova é validada por mutação** — reintroduza o defeito e confirme
que as provas quebram. Ao verificar, **olhe o código de saída**, não a
contagem de linhas `FALHA`: um arquivo que não compila produz zero `FALHA` e
parece aprovação. Separe `SOBREVIVEU` de `CRASH`.

**Ao mexer em verificação, confira todos os lados do contrato.** O defeito que
mais voltou neste projeto foi uma checagem que olhava um lado de algo que tem
dois ou três. Quando der, escreva uma regra estática que leia o código-fonte e
confronte os lados — é o que `conferir_telas.js` e `conferir_funcoes_html.js`
fazem.

**Nome novo no `Codigo.gs` é nome global.** Todos os `.gs` viram um escopo só,
e duas funções com o mesmo nome não dão erro: a última sobrescreve a primeira,
em silêncio, inclusive para código que roda antes dela (hoisting). Antes de
criar uma função, `grep -n "^function nome_" Codigo.gs`. A suíte
`conferir_nomes_unicos.js` guarda isso.

**Ao editar HTML com script Python, cuidado com a barra invertida.** Numa
string Python não-crua, `\n` vira quebra de linha e `\'` vira `'` — e isso
quebra o literal JavaScript sem aviso. Use `r'''...'''`, ou monte a barra com
`chr(92)`. Um `<script>` com erro de sintaxe não define **nenhuma** função, e
o sintoma aparece longe da causa (`entrar is not defined` no primeiro clique).
`conferir_sintaxe_html.js` compila o script de cada HTML e guarda isso.

**`Date` entre realms**: um `Date` criado fora do `vm` não passa no
`instanceof Date` de dentro. Use `Object.prototype.toString.call()`.

**Registre no LEIA-ME** o raciocínio de cada versão, não só o que mudou — e o
que ficou por resolver.

## Não alterar sem o usuário pedir

`hashSenha_` (SHA-256 de uma rodada com salt) fica como está. É decisão
explícita dele, já registrada.

## Entrega

O usuário instala colando os arquivos no editor do Apps Script. Diga sempre
**quais arquivos mudaram** e **se precisa rodar "Instalar / atualizar
sistema"** — só precisa quando a mudança é estrutural (aba, coluna, gatilho,
parâmetro novo). Parâmetro novo deve ser lido por `paramOuPadrao_`, para não
derrubar nada em planilha que ainda não rodou o Instalar.

## Site de fantasias (`site-fantasias/`) — Cantinho da Day

Projeto à parte do sistema de frota, no mesmo repositório (pode ser separado:
ver o README da pasta). Site estático de aluguel de trajes juninos e
fantasias + simulação do sistema do ateliê. Detalhes em
`site-fantasias/README.md`; pesquisa e modelo do sistema em
`site-fantasias/PESQUISA_PAINEL.md`.

- `index.html`, `app.js`, `estilo.css`, `config.js`, `dados.js`, `agenda.js` — o site que vai ao ar
- `logica.js`, `contrato.js` — regras puras (rodam no navegador e no Node), reaproveitáveis no MVP
- `simulacao/` — sistema do ateliê simulado no navegador; **não vai para a hospedagem**
- `simulacao/montar.js <saida.html>` — junta tudo num HTML único (o artefato de simulação)
- `sistema/` — versão de verdade para a Hostinger (PHP 8 + SQLite): `sistema/php/` (servidor),
  `armazem.js` (liga o painel ao servidor), `reserva.js` (fila de reservas do site).
  `node sistema/montar.js <pasta>` gera o zip e o `LEIA-ANTES-DE-INSTALAR.txt` com a chave.
  O painel do sistema é o mesmo `simulacao/painel.js` + `estado.js`; o modo sistema é `LOJA.sistema`

```bash
cd site-fantasias
node conferir_landing.js                  # regras, dados, contrato, estado da simulação
node testes_navegador/navegador.js        # fluxos no Chromium (precisa do playwright)
node simulacao/gerar_agenda.js            # depois de mudar dados.js (a suíte confere que está em dia)
node sistema/testes/ponta_a_ponta.js      # zip montado + php -S + Chromium (precisa de php com pdo_sqlite)
```

Regras do site, além das gerais acima (pt-BR, mutação, todos os lados do contrato):
- Dinheiro em centavos inteiros e exibido com `formatarPreco`; data por `dataBR`/`dataComDia`, nunca por `Date` local.
- Regra de negócio nova vai em `logica.js` com prova; a tela só chama.
- Permissão conferida no estado (`exigir`), não só escondendo botão.
- Parâmetro novo em `config.js` com comentário; a suíte confere a coerência (dias fechados × horários, sinal 30–50...).
- O CI (`.github/workflows/site-fantasias.yml`) roda as suítes a cada envio que mexe na pasta.
- Sistema: o que vem do site público (`reserva.php`) é pedido, não verdade — o painel recalcula.
  Equipe, cópia e restauração são conferidas no servidor (`api.php`); as demais permissões, no estado.
  O `sistema/testes/roteador.php` imita o `.htaccess` (php -S não lê): mudou um, muda o outro (há regra).
  Arquivo interno do pacote começa com `_` (o `.htaccess` bloqueia).
