# V5.2.0 — extrato do Arla, máquina sem KM, Loja 05

**16 arquivos.** Cole cada um no arquivo de mesmo nome no editor do Apps Script
e republique o app. Lembre que `app_js_preventiva` está em **minúsculo**.

Depois: menu da planilha → **⚙️ Instalar / atualizar sistema**. Ele é necessário
aqui — é o Instalar que cria os dois parâmetros novos e que libera a Loja 05 no
cadastro.

## 1. O extrato do Arla ficou igual ao do diesel

O Arla ganhou a **ficha de estoque** que só o diesel tinha: uma linha por dia,
com o saldo ao fim de cada dia.

Ela aparece nos dois lugares — em *Extrato do tanque* (agora com uma ficha por
produto) e em *Extrato do Arla 32*. O movimento a movimento do Arla continua
logo abaixo dela: a ficha diz **como ficou o saldo**, o movimento diz **o que
aconteceu**.

## 2. Máquina não pede mais KM

Empilhadeira e trator medem horímetro, não quilometragem. Elas saíram das
pendências de KM, junto com as carretas.

Isso é um **parâmetro**, não código: `SEM_KM`, agora `Carreta, Maquina`. Se
aparecer outra categoria sem odômetro, é só acrescentar ali — vale quando a
categoria CONTÉM o termo.

## 3. Loja 05 pode abastecer

Parâmetro novo: **`LOJAS_COM_COMBUSTIVEL`**, hoje `Loja 01, Loja 05`.

Antes a exceção da Loja 01 estava cravada no código. Agora, quando outra loja
ganhar bomba, basta acrescentá-la ao parâmetro e rodar o Instalar de novo — o
sistema libera o cadastro dela sozinho, e **não** desfaz o que você tiver
mudado à mão em outras lojas.

## Conferir

Aba **Parâmetros**, célula **A2**: `Código V5.2.0`.
Na mesma aba devem aparecer `SEM_KM` e `LOJAS_COM_COMBUSTIVEL`.
Em **Centros de Custo**, a Loja 05 deve estar com Combustível = SIM.
