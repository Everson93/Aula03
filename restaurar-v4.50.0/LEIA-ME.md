# Ponto de retorno — V4.50.0

Snapshot tirado em 01/12/2026, **antes** do projeto de paletes por loja e do
importador de CTe de terceiros. Guardado aqui a pedido do usuário, para o caso
de ele querer voltar atrás.

Commit de origem: `cd28fd2` — "V4.50.0: corrigir KM de mês anterior sem reabrir
o mês". Estado nesse ponto: **52 suítes, 2.073 provas, zero falhas**.

## Como voltar

1. Cole `Codigo.gs` e `App.html` daqui no editor do Apps Script, sobrescrevendo.
   (`Lancamento.html` e `Central.html` estão aqui também, mas não mudaram desde
   a V4.48 — só substitua se tiver dúvida de qual versão está no editor.)
2. Salve e **republique** o app da web.
3. Rode **"Instalar / atualizar sistema"** uma vez.

## O que fica para trás na planilha

Se o projeto novo tiver criado aba, coluna ou parâmetro, eles **continuam na
planilha** depois de voltar — o código antigo simplesmente não os lê. Não
quebra nada e não precisa apagar; ficam inertes. Os dados que estiverem lá
continuam lá, para o caso de você voltar para a versão nova depois.

## O que NÃO voltar atrás desfaz

Lançamento gravado, carga de bomba, fechamento e lacre recalculado são **dados**,
não código: voltar a versão antiga não os desfaz. Em particular, um KM corrigido
em mês fechado e o lacre refeito pela V4.50.0 permanecem como estão.

## Não edite os arquivos desta pasta

Ela é fotografia, não cópia de trabalho. O sistema vivo é
`sistema-frota-v486/`. Dois `Codigo.gs` editáveis é exatamente como nasce o
"corrigi e não mudou nada".
