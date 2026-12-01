# V4.50.1 — correção para a planilha de produção

Só o conserto do defeito do fechamento, sobre a V4.50.0. **Nada de paletes**
nem de CTe entra aqui.

## O defeito

Um lançamento com data de um mês FUTURO virava pendência `PENDENTE` e, com
isso, **travava o fechamento do mês corrente** — novembro travado por causa de
um lançamento de dezembro. O operador não tinha como destravar: não havia nada
errado para corrigir.

## O conserto

"Lançamento em período futuro" e "Leitura de KM em período futuro" passam a
nascer com status `INFORMATIVO`, que o sistema já tratava como ponto de atenção
que não bloqueia o fechamento.

O aviso CONTINUA aparecendo — ele existe para pegar quem digita 2027 no lugar
de 2026 — mas deixa de ser tranca.

As linhas que já estão gravadas como `PENDENTE` na aba de Conferência viram
`INFORMATIVO` na primeira revalidação, sem ninguém mexer. A observação que o
operador escreveu é preservada.

## Como instalar

1. Cole `Codigo.gs` e `App.html` no editor do Apps Script.
   (`App.html` é idêntico ao da V4.50.0 — só está aqui por garantia.)
2. Salve e **republique** o app da web.
3. **Não precisa** rodar "Instalar / atualizar sistema": nenhuma aba, coluna,
   parâmetro ou gatilho mudou.
4. Clique em **Revalidar** na tela de Pendências. O item de período futuro passa
   a aparecer como INFORMATIVO e o fechamento destrava.

## Verificação

52 suítes, 2.090 provas, zero falhas, rodadas contra ESTE arquivo.
6 mutantes do conserto, todos mortos.
