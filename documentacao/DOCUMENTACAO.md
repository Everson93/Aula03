# Sistema de Frota — documentação do código-fonte

Referência para **analisar o código**, não para operar o sistema. Para operar,
veja o LEIA-ME de cada entrega; para o histórico das decisões, veja
`sistema-frota-v472/LEIA_ME.md`, que tem uma seção por versão com o **porquê**
de cada mudança.

| | |
|---|---|
| Versão | **5.2.0** |
| `Codigo.gs` | 24.108 linhas, **805 funções** (630 privadas, 114 da API web) |
| Interface | 1 casca + 12 partes HTML, **5.207 linhas** depois de montada |
| Provas | **56 suítes, 2.476 provas**, zero falhas |
| Plataforma | Google Apps Script sobre uma planilha Google |

Rodar tudo: `./conferir_tudo.sh`

**Companheiros deste documento:**

| Arquivo | O que tem |
|---|---|
| `INVENTARIO.md` | As 805 funções com linha e tamanho, e a API web com o perfil exigido. Gerado por `node inventario.js` — não edite à mão |
| `../sistema-frota-v472/LEIA_ME.md` | Uma seção por versão, com o **porquê** de cada decisão e o que ficou por resolver |
| `../CLAUDE.md` | As regras do projeto e o que não se altera sem o dono pedir |
| `ANALISE_TECNICA.md` | Auditoria da V4.42.1. **Desatualizada** — os números dela foram remedidos no §13 deste documento |

---

## 1. Como ler este código

Três fatos da plataforma explicam quase todas as decisões estranhas:

**Tudo é um escopo global só.** Os `.gs` são concatenados antes de compilar.
Duas funções com o mesmo nome **não dão erro** — a última sobrescreve a
primeira, em silêncio, inclusive para código que roda antes dela (hoisting).
`conferir_nomes_unicos.js` guarda isso. Separar em arquivos não deixa mais
leve; ganho de desempenho vem de cache e de payload menor.

**Toda leitura de planilha é cara e toda escrita é mais cara ainda.** Daí os
21 caches de execução (§6) e a regra de nunca escrever célula a célula dentro
de laço (`conferir_desempenho.js`).

**O limite é 6 minutos por execução.** Daí os tetos por rodada nos
importadores e a separação entre "analisar" e "gravar".

E um fato do idioma: **`toFixed` mente em pt-BR**. `1234.56` se lê como mil
duzentos e trinta e quatro mil. Use `numBR_()` (103 usos). O separador de
argumento em fórmula é `;` (use `fx_()`), e o código de ano no `TEXT` é `aaaa`.

---

## 2. Arquitetura em uma página

```
  navegador                Apps Script                  planilha
  ─────────                ───────────                  ────────
  App.html         doGet → template + include()
   └ 12 partes     google.script.run
      App_js_*.html    ↓
                   web*(token, …)  ← 114 funções, a única porta de entrada
                       ↓ autorizarContextoWeb_ / exigirPerfilToken_
                   regras de domínio                     abas de dados
                       ↓ donos únicos (§4)          →    (25 abas, §5)
                   caches de execução (§6)
```

A planilha é **o banco de dados**. Não há outro armazenamento, exceto
`PropertiesService` para marcas de migração e `CacheService` para sessões.

### Fronteiras

| Camada | Arquivos | Papel |
|---|---|---|
| Interface | `App.html` + `App_css` + `App_js_*` + `app_js_preventiva` | Monta a tela, chama o servidor |
| Formulários da planilha | `Lancamento.html`, `Central.html` | Diálogos abertos de dentro da planilha |
| API | as 114 `web*` | Autoriza, valida, delega |
| Domínio | o resto do `Codigo.gs` | Regras, cálculo, gravação |
| Provas | `conferir_*.js` (56) | Rodam o `Codigo.gs` dentro de um `vm` do Node |

O `App.html` é **só a casca**: 89 linhas e nenhuma chamada ao servidor. O
conteúdo vem dos `include()`. **Quem for analisar a interface tem de montar o
App efetivo** — `node -e "console.log(require('./app_efetivo')())"` — ou vai ler
uma casca vazia e concluir que não há nada ali. Foi exatamente assim que uma
regra estática aprovou seis funções ausentes.

---

## 3. Onde começar a ler, por pergunta

| Pergunta | Comece em |
|---|---|
| Como um lançamento é gravado? | `salvarLancamento_` → `gravarBlocoLancamentos_` |
| Como o custo chega ao Resumo? | `atualizarResumoPlacaSeguro_`, `calcularLinhasResumo_` |
| Como o depósito é rateado? | `percentuaisDaCompetencia_`, `salvarRateioLote_`, `apurarRateio_` |
| O que define o mês? | `periodoDoMes_`, `mesCompetenciaDaData_` |
| O que trava o fechamento? | `validarFechamentoCompleto_` → `coletarProblemas_` |
| O que é o lacre? | `snapshotIntegridadeBase_`, `auditarIntegridadeHistorico_` |
| Quanto vale o litro do tanque? | `estadoTanque_`, `precoLitroDaCarga_` |
| Quem pode o quê? | `TELAS_POR_PERFIL`, `exigirPerfilToken_` |

---

## 4. Donos únicos — o coração do desenho

O defeito que mais voltou neste projeto foi **uma verificação que olhava um
lado de algo que tem dois ou três**. A resposta foi concentrar cada regra num
dono, e prender isso com regra estática. Ao revisar, **desconfie de qualquer
código que faça por fora o que um destes faz**.

| Dono | Responde por | Chamadores |
|---|---|---|
| `gravarBlocoLancamentos_` | **Toda** escrita de linha em Lançamentos | 6 |
| `linhaLancamento_` | Montar a linha por nome de coluna | 5 |
| `novoIdLancamento_` | O ID de auditoria | 7 |
| `salvarRateioLote_` | Gravar percentual de rateio da competência | 3 |
| `gravarPercentuaisCompetencia_` | A escrita física do bloco | 2 (o dono acima + a semeadura da instalação) |
| `statusInicialPendencia_` | Com que status uma pendência nasce | 3 |
| `precoLitroDaCarga_` | O preço do litro após uma movimentação | 2 |
| `blocoDiaADiaTanque_` | A ficha de estoque (diesel e Arla) | 2 |
| `lerResumoDaCompetencia_` | Resumo vivo **ou** fotografia do mês fechado | 1 |
| `normalizarMesReferencia_` | Interpretar uma competência | 117 |
| `numBR_` | Número que o usuário vai ler | 103 |

**`proximaLinhaLancamento_` é proibido fora do dono.** Houve cinco caminhos que
escreviam lançamento direto; um deles, ao "restaurar" um original, destruía
outro lançamento e dizia que tinha mantido.

---

## 5. Modelo de dados — 25 abas

### Movimento (apagado no "Zerar sistema")

| Aba | Colunas | Observação |
|---|---|---|
| Lançamentos | 15 (`COL_LANC`) | Centro e categoria são **congelados** no lançamento |
| Odômetro | 3 | Data, placa, KM |
| Carga na Bomba | 7 (`COL_CARGA`) | Define o custo de todo abastecimento interno |
| Depreciação Mensal | 7 (`COL_DM`) | Valor por bem e competência |
| Paletes Mensal | 9 (`COL_PM`) | Driver do rateio; próprios / terceiros / viagens / KM |
| CTe Terceiros | 17 (`COL_CTE`) | **Fora** do Resumo e do lacre, de propósito |
| Manutenções Realizadas | 8 | |
| Histórico | 6 | Uma linha por mês fechado, com o **hash** |
| Lançamentos Excluídos | — | Lixeira auditável |

### Cadastro e política (só no apagamento completo)

| Aba | Colunas | Observação |
|---|---|---|
| Veículos | 15 (`COL_VEIC`) | Seguro e depreciação saem daqui, **não** de lançamento |
| Centros de Custo | 5 (`COL_CENTRO`) | `CNPJ` liga o CTe à loja |
| Fornecedores | 5 (`COL_FORN`) | |
| Rateio Mensal | 6 (`COL_RM`) | Percentual por competência |
| Orçamento | 5 (`COL_ORC`) | |
| Plano de Manutenção | 5 | De quantos em quantos km/meses |
| Parâmetros | — | 15 parâmetros (§7) |
| Usuários | — | E-mail, perfil, salt, hash |

### Calculadas / visuais

Resumo, Rateio por Centro, Dashboard, Consulta Veículo, Relatórios,
Pendências de Conferência, Central Operacional, Log de Atividade, e uma aba
`Fechado AAAA-MM` por mês fechado.

> **Uma aba nova precisa ser registrada em dez lugares** (ABAS, CABECALHOS,
> LARGURAS, LINHAS_MINIMAS, criação, proteção, ordem, cor, invalidação no
> `onEdit`, validação de backup e zeramento). Esquecer um não quebra hoje —
> quebra meses depois. `conferir_depreciacao_import.js` guarda isso, **e exige
> que toda aba esteja em exatamente um dos dois escopos de zeramento**.

---

## 6. Caches de execução — e a armadilha que eles criam

21 caches, vivos durante **uma** execução: `LANCAMENTOS_EXEC_CACHE_`,
`VEICULOS_EXEC_CACHE_`, `ODOMETRO_EXEC_CACHE_`, `CENTROS_EXEC_CACHE_`,
`PARAM_EXEC_CACHE_`, `RATEIO_MENSAL_EXEC_CACHE_`, `PALETES_MENSAL_EXEC_CACHE_`,
`CTE_EXEC_CACHE_`, `DEPRECIACAO_MENSAL_EXEC_CACHE_`, `ORCAMENTO_EXEC_CACHE_`,
`FORNECEDORES_EXEC_CACHE_`, índices (`IPVA_INDICE_EXEC_`,
`ODOMETRO_INDICE_EXEC_`, `DEP_MENSAL_INDICE_EXEC_`), memos
(`CLASSIF_MEMO_EXEC_`, `SEM_KM_EXEC_`, `CORTE_COMPETENCIA_EXEC_`,
`CENTROS_COMBUSTIVEL_EXEC_`, `GERACAO_BASE_EXEC_`) e `SS_EXEC_CACHE_` /
`TZ_EXEC_CACHE_`.

**O defeito mais caro da história deste projeto foi um cache defasado.** Um
`estadoTanque_` populava `LANCAMENTOS_EXEC_CACHE_` *antes* da gravação; o
Resumo era recalculado depois, ainda com o cache velho, e saía **sem** o
lançamento recém-gravado. A tela dizia "gravado" e o número não aparecia.

Ao revisar, a pergunta é sempre a mesma: **depois de escrever, o cache do que
foi escrito é invalidado antes de alguém ler de novo?** `invalidarCachesDaAba_`
centraliza isso por aba.

---

## 7. Parâmetros

`MES_REFERENCIA`, `EMPRESA`, `CUSTO_HORA_MOTORISTA`, `DIA_INICIO_PERIODO`,
`DIA_FIM_PERIODO`, `BASE_RATEIO`, `DOMINIOS_LOGIN`, `EMAIL_ALERTAS`,
`HORA_ALERTA`, `ESTOQUE_MINIMO_L`, `KM_DIA_MAXIMO`, `MANUTENCAO_RELEVANTE_RS`,
`GRUPOS_FROTA`, `SEM_KM`, `LOJAS_COM_COMBUSTIVEL`.

Dois cuidados que valem revisão:

- **`DIA_FIM_PERIODO` e `DIA_INICIO_PERIODO` são decorativos.** O período é
  fixo no mês civil desde a V5.0; `diaCortePeriodo_()` devolve uma constante e
  nada lê o parâmetro. O Instalar **força** o valor na célula para a aba não
  mostrar um corte que o sistema não obedece.
- **Parâmetro novo deve ser lido por `paramOuPadrao_`**, para não derrubar
  planilha que ainda não rodou o Instalar.

---

## 8. Segurança e acesso

- **Entrada única:** as 114 `web*`. Sete não têm guarda de token, e os sete são
  legítimos: `webLogin`, `webLoginBootstrap`, `webBootstrap`, `webSessao`,
  `webLogout`, `webTrocarMinhaSenha` (são a própria autenticação) e
  `webCustoBombaPlanilha`, que tem guarda **diferente** —
  `execucaoTemPlanilhaAtiva_()`, só pelo formulário da planilha vinculada.
- **Perfis:** `CONSULTA`, `OPERADOR`, `ADMIN`. `TELAS_POR_PERFIL` decide o
  menu; o servidor recusa de novo em cada chamada. `conferir_telas.js` exige
  que menu, `TELAS_WEB` e perfis concordem.
- **Sessão:** token em `CacheService`, com lastro em `ScriptProperties` para
  sobreviver ao despejo do cache. Revalida perfil e `authVersion` a cada chamada.
- **Senha:** SHA-256 de uma rodada com salt. **É decisão explícita e registrada
  do dono do sistema**, não um descuido — está em `CLAUDE.md` na lista do que
  não se altera sem ele pedir. Se o seu parecer for sobre isso, é com ele.
- **Proteção de abas:** `exigirFolha` por perfil, aplicada no Instalar.

### Caminhos irreversíveis

`zerarSistema_`, `apagarPeriodo_`, `excluirVeiculo_`, `restaurarDadosDeBackup_`,
`executarArquivamento_`, `reabrirMesAnterior`. Todos sob lock e com confirmação
por digitação. `conferir_irreversiveis.js` (60 provas) é a suíte deles.

### Concorrência

**34 funções pegam `LockService.getScriptLock()`** — 31 com `tryLock`
(desistem e avisam) e 3 com `waitLock` (esperam). Ponto de atenção conhecido:
`salvarLancamento_` segura o lock e, lá dentro, `atualizarResumoPlacaSeguro_`
pede **outro**; se não for concedido, cai no recálculo do Resumo inteiro.

---

## 9. Integridade — o lacre

Ao fechar o mês, `snapshotIntegridadeBase_` monta uma lista ordenada de itens
(`L2|data|placa|tipo|litros|valor|doc|obs|centro|categoria|id` para lançamento,
`O|data|placa|km` para odômetro), por competência, e grava o SHA-256 no
Histórico. `auditarIntegridadeHistorico_` recalcula e compara.

O lacre diz **"toda mudança está registrada"**, não "nada mudou". Por isso
corrigir um KM de mês fechado é permitido com confirmação: a correção
**reséla** a competência e anota no Histórico quem, quando e o de-para. O que o
lacre tem de pegar é a edição digitada direto na aba, que não tem registro.

Cuidado ao revisar: `reselarCompetencia_` lê a base **depois** da escrita e do
`flush()`. Reselar antes gravaria o hash do estado anterior — o lacre passaria
a divergir por causa do próprio re-selo.

---

## 10. O que é separado de propósito

**O CTe de terceiros não entra no Resumo, nem no documento da contabilidade,
nem no lacre.** É nota de outra empresa; dentro do Resumo, o R$/km passaria a
somar quilômetro que a frota própria não rodou. Quatro funções estão proibidas
de enxergá-lo por regra estática: `dadosFechamento_`,
`relatorioOperacionalVeiculos_`, `atualizarResumoSemLock_` e
`snapshotIntegridadeBase_`.

**O seguro vem do cadastro, não de lançamento.** Consequência medida: um
veículo tinha R$ 2,00 quando outubro fechou e R$ 1,00 depois — o custo de um mês
fechado mudou porque alguém editou o cadastro. É por isso que o documento de um
mês anterior sai da **fotografia** (`Fechado AAAA-MM`) e não de uma
reconstrução.

---

## 11. Os importadores

Cinco, todos no mesmo molde: **analisar → conferir → gravar**.

| Importador | Entrada | Chave contra duplicata |
|---|---|---|
| Depreciação | colagem | competência + bem |
| Paletes | colagem **ou** planilha do Drive | competência + loja |
| Pedágio (Sem Parar) | colagem da fatura | **número da fatura** |
| CTe de terceiros | pasta do Drive | **chave de acesso** (44 dígitos) |
| MAPA antigo | planilha do Drive | — |

Três armadilhas que eles tratam e que vale conferir se um importador novo
trata:

1. **Separador decimal.** `valorImportadoParaNumero_` decide entre ponto e
   vírgula pelo contexto. `1.234` é mil duzentos e trinta e quatro.
2. **Célula que já é número** não passa pela heurística de texto
   (`quantidadeDeCelula_`) — aplicada a um número de verdade, ela erra.
3. **Detecção de coluna pelo cabeçalho**, não por índice fixo, e com aviso alto
   quando o cabeçalho não é reconhecido.

---

## 12. As provas

56 suítes, 2.476 provas. Rodam o `Codigo.gs` dentro de um `vm` do Node com uma
planilha falsa — **não** há mock de biblioteca: o código sob teste é o mesmo que
roda em produção.

### Como ler um resultado

**Olhe o código de saída, não a contagem de linhas `FALHA`.** Um arquivo que não
compila produz zero `FALHA` e parece aprovação. `conferir_tudo.sh` conta a saída.

### Validação por mutação

Toda suíte nova é validada reintroduzindo o defeito: se a prova não quebra, ela
não prova. Separe **SOBREVIVEU** de **CRASH** — crash não é morte. E confirme
que a mutação foi **aplicada**: âncora ambígua faz o teste rodar sobre o arquivo
intacto e reportar falso sobrevivente.

### Armadilhas conhecidas das próprias provas

- `instanceof Date` não atravessa o `vm`. Use `Object.prototype.toString.call()`.
- `delete globalThis.fn` **não** desfaz uma declaração de função: guarde a
  original e restaure por atribuição.
- Regra estática com janela de N caracteres alcança a **função seguinte**.
  Recorte até a próxima `function` e prove que o recorte não saiu vazio.
- Regra estática casa com **comentário**. Tire comentário antes de procurar
  chamada.
- Dublê mais estrito que o original **esconde** guarda; dublê que responde tudo
  com a mesma aba faz a prova passar pelo motivo errado.
- Relógio real na fixture faz a prova medir coisas diferentes em dias
  diferentes. Fixe o "hoje".

---

## 13. Pontos abertos, para a análise

Levantados em auditoria e **não** resolvidos:

1. **Lock aninhado no Resumo.** `salvarLancamento_` → `atualizarResumoPlacaSeguro_`
   pede um segundo lock; se negado, recalcula o Resumo inteiro a cada
   lançamento. Não dá para decidir lendo: precisa de um `registrarLog_` no ramo
   do fallback para medir.
2. **`onEdit` faz trabalho demais** (192 linhas). Colar 500 linhas pode estourar
   os 30 s do gatilho simples e morrer no meio, deixando o Resumo marcado como
   desatualizado sem recalcular e sem erro visível.
3. **Funções longas.** As seis maiores, medidas agora: `mostrarLinkDoApp` (552),
   `coletarProblemas_` (346), `salvarLancamento_` (295),
   `pendenciaPrecoUnitario_` (261), `specDaPendencia_` (254),
   `relatorioFrotaTransporte_` (211). `salvarLancamento_` mistura validação,
   cálculo do custo do tanque, gravação e efeitos colaterais; extrair
   `validarLancamento_` puro é o corte que mais renderia, porque validação pura
   é a parte mais fácil de testar e a que mais muda.
4. **XSS latente** em `tabela()` (`App_js_util.html:136`): a última coluna é
   injetada crua quando o texto começa com `<button` e a tabela pede
   `permitirHtml`. Hoje quem monta é o servidor, então não há exploração — mas
   uma observação de lançamento que comece com `<button` executaria. Marcar o
   botão por um campo do objeto, e não pelo conteúdo do texto, fecharia isso.
5. **`toFixed` em texto de usuário** ainda existe fora do caminho de gravação
   (carga da bomba, aferição, IPVA, exclusão). A regra estática cobre só
   `salvarLancamento_`.
6. **73 `catch (e) {}` mudos.** A maioria é legítima (cache, `hideColumns`,
   proteção de aba), mas vale separar os que escondem **escrita** — um
   `console.error` ali custa zero e é a diferença entre investigar e adivinhar.
7. **`instanceof Date` em 60 lugares.** Funciona em produção, onde há um realm
   só. O custo é nas provas: um `Date` criado fora do `vm` não passa, então um
   teste pode passar pelo motivo errado.
