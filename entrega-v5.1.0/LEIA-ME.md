# V5.1.0 — CTe de terceiros

**16 arquivos.** Cole cada um no arquivo de mesmo nome no editor do Apps
Script. O novo é `App_js_cte`.

Lembre que `app_js_preventiva` está em **minúsculo** — o `include()` diferencia
maiúsculas, e um nome trocado derruba a página inteira.

## Instalar

1. Cole os 16 arquivos e salve.
2. Menu da planilha → **⚙️ Instalar / atualizar sistema**.
3. **Implantar → Gerenciar implantações → editar → Nova versão.**

O Instalar cria a aba **CTe Terceiros**, a pasta **CTe Terceiros** no Drive
(ao lado da planilha) e acrescenta a coluna **CNPJ** no cadastro de Centros.

## Antes de usar: preencha o CNPJ das lojas

Aba **Centros de Custo**, coluna **CNPJ**. É por ele — e só por ele — que o
sistema sabe de qual loja é cada conhecimento.

Não é preguiça: a Loja 08 e a 14 são as duas de Joinville, a 02 e a 03 as duas
de Araranguá, e a razão social é a mesma em todas. Casar por nome ou cidade
poria o frete de uma na conta da outra, e ninguém acharia depois.

CTe sem CNPJ cadastrado **entra na base** e aparece numa linha própria do
relatório — ele não some, só fica fora da comparação por loja até você ligar.

## Usar

1. Jogue os `.xml` na pasta **CTe Terceiros** do Drive.
2. Menu → **🚛 CTe de terceiros** → **Conferir a pasta**.
3. Compare o total com a fatura da transportadora. Só então **Importar**.

Importar duas vezes não duplica: a chave de acesso do documento fiscal impede.
Cancelado e denegado não entram.

Acima de 300 arquivos por rodada ele avisa — importe e rode de novo, que
continua de onde parou.

## O relatório

**Relatórios → Frota própria x terceiro.** Por loja, lado a lado: R$/palete da
frota própria e R$/palete do terceiro, com a diferença.

Ele precisa dos **paletes** informados na competência (tela 📦 Paletes por loja)
para ter o denominador dos dois lados.

## O que NÃO mudou, de propósito

O **documento do fechamento para a contabilidade** continua exatamente como
estava. O frete de terceiro não entra no Resumo, não entra nesse documento e não
entra no lacre de integridade — é nota de outra empresa, e misturá-la faria o
R$/km somar quilômetro que a frota própria não rodou.

Há regra automática impedindo que isso mude sem querer.

## Conferir

Aba **Parâmetros**, célula **A2**: `Código V5.1.0`.
