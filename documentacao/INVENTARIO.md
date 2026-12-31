# Inventário do código-fonte

Gerado por `node inventario.js`. Não edite à mão: rode de novo.

| | |
|---|---|
| Linhas em `Codigo.gs` | 24108 |
| Funções | 805 |
| API web | 114 |
| Privadas (sufixo `_`) | 630 |

## API web — a única porta de entrada

| Função | Perfil exigido | Argumentos | Linha |
|---|---|---|---|
| `webPeriodo` | PERFIS_ACESSO | `token` | 1119 |
| `webCustoBombaPlanilha` | só pela planilha | `dataIso` | 4295 |
| `webLogin` | — | `email, senha` | 7446 |
| `webSessao` | — | `token` | 7507 |
| `webLogout` | — | `token` | 7515 |
| `webTrocarMinhaSenha` | — | `token, senhaAtual, novaSenha` | 7525 |
| `webUsuarios` | 'ADMIN' | `token` | 7567 |
| `webSalvarUsuario` | 'ADMIN' | `token, dados` | 7578 |
| `webGerarSenhaTemporaria` | 'ADMIN' | `token` | 7669 |
| `webExcluirUsuario` | 'ADMIN' | `token, email, confirmacao` | 7675 |
| `webDadosApp` | PERFIS_ACESSO | `token` | 7793 |
| `webBootstrap` | — | `token, paginaInicial` | 7885 |
| `webLoginBootstrap` | — | `email, senha, paginaInicial` | 7901 |
| `webContextoLancamento` | PERFIS_ACESSO | `token, placa` | 7932 |
| `webCentroCombustivel` | 'ADMIN' | `token, nome, permite` | 7967 |
| `webUltimoOdometro` | PERFIS_ACESSO | `token, placa` | 8003 |
| `webHistoricoAbastecimentos` | PERFIS_ACESSO | `token, placa, limite, periodo` | 8225 |
| `webEstornarAbastecimento` | ['OPERADOR', 'ADMIN'] | `token, id, justificativa, placa, periodo` | 8238 |
| `webUltimosLancamentos` | PERFIS_ACESSO | `token, quantidade` | 8249 |
| `webSalvarLancamento` | ['OPERADOR', 'ADMIN'] | `token, dados` | 8254 |
| `webDiagnosticoGravacao` | ['OPERADOR', 'ADMIN'] | `token, idProcurado` | 8266 |
| `webSobrasLancamentos` | ['ADMIN'] | `token` | 8274 |
| `webRelatorioXlsx` | PERFIS_ACESSO | `token, tipo, filtros, emails` | 10935 |
| `webRelatorioPdf` | PERFIS_ACESSO | `token, tipo, filtros, emails` | 11050 |
| `webCompetenciasFechamento` | PERFIS_ACESSO | `token` | 11084 |
| `webFechamentoPdf` | PERFIS_ACESSO | `token, mesRef` | 11092 |
| `webFechamentoXlsx` | PERFIS_ACESSO | `token, mesRef, emails` | 11104 |
| `webRateioPdf` | PERFIS_ACESSO | `token, mesRef` | 11140 |
| `webInicio` | PERFIS_ACESSO | `token, forcarAtualizacao` | 12061 |
| `webListaRelatorios` | PERFIS_ACESSO | `token` | 12129 |
| `webFiltros` | PERFIS_ACESSO | `token` | 12142 |
| `webRelatorio` | PERFIS_ACESSO | `token, tipo, filtros` | 12149 |
| `webAjustarOdometro` | ['OPERADOR', 'ADMIN'] | `token, ref, novoKm, confirmarAlto, confirmarFechado` | 14599 |
| `webExcluirOdometro` | ['OPERADOR', 'ADMIN'] | `token, ref, confirmarFechado` | 14604 |
| `webResumo` | PERFIS_ACESSO | `token, filtros` | 14796 |
| `webPaletesAnalisarPlanilha` | 'ADMIN' | `token, link, nomeAba` | 15446 |
| `webPaletesImportarPlanilha` | 'ADMIN' | `token, link, nomeAba, mesRef` | 15468 |
| `webPaletes` | PERFIS_ACESSO | `token, mesRef` | 15496 |
| `webPaletesImportar` | 'ADMIN' | `token, texto, mesRef` | 15584 |
| `webPaletesSalvarLote` | 'ADMIN' | `token, dados` | 15608 |
| `webPaletesAplicarNoRateio` | 'ADMIN' | `token, mesRef` | 15646 |
| `webCteAnalisar` | 'ADMIN' | `token` | 15982 |
| `webCteImportar` | 'ADMIN' | `token` | 16008 |
| `webRateio` | PERFIS_ACESSO | `token, mesRef` | 16296 |
| `webCentros` | PERFIS_ACESSO | `token, mesRef` | 16377 |
| `webCriarCentro` | 'ADMIN' | `token, nome` | 16691 |
| `webRenomearCentro` | 'ADMIN' | `token, de, para` | 16696 |
| `webExcluirCentro` | 'ADMIN' | `token, nome` | 16701 |
| `webSalvarRateioLote` | 'ADMIN' | `token, dados` | 16781 |
| `webOrcamento` | PERFIS_ACESSO | `token, mesRef` | 16909 |
| `webSalvarOrcamento` | 'ADMIN' | `token, dados` | 16990 |
| `webConsultaVeiculo` | PERFIS_ACESSO | `token, placaOuPatrimonio` | 17059 |
| `webVeiculos` | PERFIS_ACESSO | `token, busca` | 17112 |
| `webClassificarVeiculos` | 'ADMIN' | `token, categoria, texto` | 17243 |
| `webSalvarVeiculo` | 'ADMIN' | `token, dados` | 17248 |
| `webVeiculo` | PERFIS_ACESSO | `token, placaOuPatrimonio` | 17423 |
| `webLancarIpva` | 'ADMIN' | `token, dados` | 17736 |
| `webSituacaoIpva` | PERFIS_ACESSO | `token` | 17742 |
| `webDepreciacao` | 'ADMIN' | `token, mesRef` | 18548 |
| `webDepreciacaoDivergencias` | 'ADMIN' | `token` | 18660 |
| `webDepreciacaoAjustarDivergencias` | 'ADMIN' | `token, placas` | 18675 |
| `webDepreciacaoConferirVinculo` | 'ADMIN' | `token` | 18726 |
| `webDepreciacaoAnalisar` | 'ADMIN' | `token, texto` | 18731 |
| `webDepreciacaoImportar` | 'ADMIN' | `token, texto, mesRef` | 18757 |
| `webDepreciacaoSalvarBem` | 'ADMIN' | `token, mesRef, bem, valor` | 18814 |
| `webDepreciacaoExcluirBem` | 'ADMIN' | `token, mesRef, bem` | 18839 |
| `webGerarDepreciacao` | 'ADMIN' | `token` | 18873 |
| `webDepreciacaoConfirmarData` | 'ADMIN' | `token, placas` | 18883 |
| `webPendencias` | ['OPERADOR', 'ADMIN'] | `token` | 18893 |
| `webAcaoPendencia` | 'ADMIN' | `token, linhaPendencia` | 19288 |
| `webCorrigirPendencia` | ['OPERADOR', 'ADMIN'] | `token, linhaPendencia, valorNovo` | 19516 |
| `webAtualizarPendencia` | ['OPERADOR', 'ADMIN'] | `token, linha, status, observacao, esperado` | 19739 |
| `webRevalidarPendencias` | 'ADMIN' | `token` | 19770 |
| `webValidar` | 'ADMIN' | `token` | 19783 |
| `webAtualizarRelatorios` | 'ADMIN' | `token` | 19797 |
| `webPreviaFechamento` | 'ADMIN' | `token` | 19806 |
| `webFecharPeriodo` | 'ADMIN' | `token, confirmacao` | 19840 |
| `webParametros` | 'ADMIN' | `token` | 19864 |
| `webSalvarParametro` | 'ADMIN' | `token, nome, valor` | 19881 |
| `webFornecedores` | PERFIS_ACESSO | `token, busca` | 19965 |
| `webSalvarFornecedor` | 'ADMIN' | `token, dados` | 19984 |
| `webTanques` | PERFIS_ACESSO | `token` | 20027 |
| `webCargasBomba` | PERFIS_ACESSO | `token, limite` | 20041 |
| `webSalvarCargaBomba` | ['OPERADOR', 'ADMIN'] | `token, dados` | 20071 |
| `webCustoBomba` | PERFIS_ACESSO | `token, dataIso` | 20141 |
| `webLog` | 'ADMIN' | `token, limite` | 20158 |
| `webExportarPeriodo` | 'ADMIN' | `token, mesRef` | 20180 |
| `webExportarPdf` | 'ADMIN' | `token, nomeAba` | 20186 |
| `webEnviarEmail` | 'ADMIN' | `token, destinatarios, nomeAba` | 20193 |
| `webPreviaAlertas` | PERFIS_ACESSO | `token` | 21064 |
| `webSaudeSistema` | 'ADMIN' | `token, forcar` | 21594 |
| `webAuditoriaProfunda` | 'ADMIN' | `token` | 21599 |
| `webListarBackupsSistema` | 'ADMIN' | `token, limite` | 21604 |
| `webCriarBackupSistema` | 'ADMIN' | `token` | 21609 |
| `webAtivarBackupAutomatico` | 'ADMIN' | `token` | 21615 |
| `webRepararSistema` | 'ADMIN' | `token` | 21630 |
| `webRestaurarBackup` | 'ADMIN' | `token, backupId, confirmacao` | 21635 |
| `webCorrigirLancamento` | ['OPERADOR', 'ADMIN'] | `token, id, ref, dados, justificativa` | 21917 |
| `webLancamentosCorrecao` | ['OPERADOR', 'ADMIN'] | `token, filtros` | 22004 |
| `webExcluirLancamento` | ['OPERADOR', 'ADMIN'] | `token, id, justificativa, ref` | 22009 |
| `webLancamentosExcluidos` | ['OPERADOR', 'ADMIN'] | `token, limite` | 22015 |
| `webExcluirVeiculo` | 'ADMIN' | `token, placa, justificativa, apagarLancamentos` | 22145 |
| `webZerarSistema` | 'ADMIN' | `token, escopo, confirmacao, limparLog` | 22311 |
| `webEditarCargaBomba` | ['OPERADOR', 'ADMIN'] | `token, linha, original, dados, justificativa` | 22513 |
| `webExcluirCargaBomba` | ['OPERADOR', 'ADMIN'] | `token, linha, original, justificativa` | 22555 |
| `webAjustarEstoqueBomba` | ['OPERADOR', 'ADMIN'] | `token, produto, saldoReal, dataIso, justificativa` | 22589 |
| `webPedagioAnalisar` | 'ADMIN' | `token, texto` | 22767 |
| `webPedagioImportar` | 'ADMIN' | `token, texto, fatura, dataIso` | 22786 |
| `webArquivoPrevia` | 'ADMIN' | `token, anoAte` | 23464 |
| `webArquivoExecutar` | 'ADMIN' | `token, anoAte, confirmacao` | 23487 |
| `webPreventiva` | PERFIS_ACESSO | `token` | 23769 |
| `webPreventivaRegistrar` | ['OPERADOR', 'ADMIN'] | `token, dados` | 23812 |
| `webPreventivaExcluirRegistro` | ['OPERADOR', 'ADMIN'] | `token, id` | 23852 |
| `webPreventivaSalvarPlano` | 'ADMIN' | `token, linhas` | 23870 |

## As 40 maiores funções

Tamanho não é defeito por si — mas é onde o defeito se esconde melhor.

| Função | Linhas | Em | O que diz o comentário |
|---|---|---|---|
| `mostrarLinkDoApp` | 552 | 8302 | — |
| `coletarProblemas_` | 346 | 5510 | — |
| `salvarLancamento_` | 295 | 4486 | Grava um lancamento (e, se informado, a leitura de odometro). Devolve uma mensagem de confirmacao para a sidebar. |
| `pendenciaPrecoUnitario_` | 261 | 276 | Decide se o preço unitário de um lançamento é absurdo. Devolve a linha de pendência, ou null. Função pura, separada do coletor de propósito: o coletor |
| `specDaPendencia_` | 254 | 19019 | — |
| `relatorioFrotaTransporte_` | 211 | 13269 | — |
| `relatorioDieselPeriodo_` | 205 | 13480 | — |
| `onEdit` | 192 | 9641 | Gatilho simples: trocar o relatório ou um filtro já redesenha a aba. É o que dá a sensação de sistema em vez de planilha. |
| `executarArquivamento_` | 180 | 23268 | — |
| `totalColunas_` | 177 | 596 | — |
| `construirDadosInicio_` | 163 | 11878 | — |
| `historicoAbastecimentos_` | 157 | 8068 | Historico de abastecimentos de UM veiculo, no formato da tela antiga. Uma linha por abastecimento, com o odometro daquele dia, o percurso desde o ante |
| `migrarCentroAcParaAdmCentral_` | 147 | 1985 | Migração idempotente do centro legado AC para ADM Central. - garante ADM Central na aba Centros de Custo; - troca AC por ADM Central no cadastro de Ve |
| `montarDashboard_` | 138 | 3953 | — |
| `statusDepreciacaoMensal_` | 138 | 18241 | — |
| `relatorioSemLancamento_` | 137 | 13132 | Veiculos ATIVOS sem nenhum lancamento no periodo. Nasceu de uma queixa do usuario sobre a pendencia "Sem nenhum custo no periodo": ela aparecia como e |
| `zerarSistema_` | 134 | 22177 | Apaga as informações da planilha para recomeçar do zero. escopo 'movimento': lançamentos, odômetro, cargas da bomba, histórico, abas "Fechado ...", pe |
| `escreverRelatorioNaAba_` | 133 | 10690 | Escreve um relatorio {colunas, linhas, totais} numa aba da planilha. Numero vai como NUMERO, com formato de exibicao — nunca como texto ja formatado.  |
| `montarCentralOperacional_` | 131 | 9348 | — |
| `montarParametros_` | 129 | 2495 | — |
| `webSalvarVeiculo` | 129 | 17248 | — |
| `importarMapaAntigo` | 126 | 4856 | — |
| `webCorrigirPendencia` | 125 | 19516 | Grava a correcao na base e refaz a conferencia. Revalida no fim de proposito: a pendencia tem de sumir porque o problema acabou, nao porque alguem a m |
| `excluirLancamento_` | 120 | 21730 | Exclui UMA despesa, com justificativa obrigatória. Uso interno: quem chama já validou o perfil (OPERADOR ou ADMIN). |
| `restaurarDadosDeBackupSemLock_` | 118 | 21462 | Restaura somente a BASE OPERACIONAL no arquivo atual, preservando o URL do Web App. Antes da restauração é criado automaticamente um backup de emergên |
| `relatorioRenovacaoFrota_` | 117 | 23012 | — |
| `montarResumo_` | 106 | 3755 | — |
| `lerPlanilhaPaletes_` | 103 | 15343 | Le os paletes de OUTRA planilha do Drive. Nao grava nada. Mesmo caminho do "Importar MAPA antigo": o arquivo vai para o Drive convertido em Planilha G |
| `analisarRenovacao_` | 103 | 22909 | Núcleo PURO da análise: recebe os dados já lidos e devolve um item por veículo. Separado da leitura da planilha para ser testável fora do Apps Script. |
| `aplicarValidacoes_` | 100 | 3243 | — |
| `montarConsulta_` | 100 | 4120 | — |
| `analisarImportacaoDepreciacao_` | 100 | 17867 | Le a colagem do arquivo de bens e devolve o que seria gravado, SEM gravar. Devolve tambem o que nao entrou e por que: linha ignorada em silencio e o j |
| `webPedagioImportar` | 99 | 22786 | — |
| `auditarProtecoesPerfil_` | 98 | 6222 | — |
| `renomearCentro_` | 95 | 16522 | Renomeia a loja em TODOS os lugares onde o nome e chave. Sao quatro: a aba Centros, o cadastro de Veiculos, o snapshot de centro dos lancamentos do pe |
| `relatorioExtratoArla_` | 95 | 23977 | — |
| `protegerAbasCalculadas_` | 94 | 11483 | — |
| `relatorioHistoricoKm_` | 94 | 14266 | Historico de KM por veiculo (V4.8.7). A aba Odometro sempre teve os dados e nunca teve relatorio: so dava para ver a ultima leitura, nunca a serie. Aq |
| `montarRateio_` | 92 | 3861 | — |
| `instalar` | 92 | 6462 | Instala (ou reinstala) o sistema: cria as abas que faltam, padroniza formato, validacoes e reconstroi todos os relatorios. Pode rodar quantas vezes qu |

## Todas as funções, na ordem do arquivo

| Linha | Função | Tam. |
|---|---|---|
| 137 | `paramOuPadrao_` | 10 |
| 147 | `gruposFrota_` | 24 |
| 171 | `chaveCategoria_` | 23 |
| 194 | `categoriaCasa_` | 11 |
| 205 | `rotuloFiltroCategoria_` | 16 |
| 221 | `ehCategoriaCarreta_` | 4 |
| 225 | `ehCategoriaCavalo_` | 4 |
| 229 | `grupoDaCategoria_` | 34 |
| 263 | `unidadeQuantidade_` | 13 |
| 276 | `pendenciaPrecoUnitario_` | 261 |
| 537 | `migrarSchemaV472_` | 36 |
| 573 | `letraColuna_` | 17 |
| 590 | `vlookupResumo_` | 6 |
| 596 | `totalColunas_` | 177 |
| 773 | `ss_` | 17 |
| 790 | `timezone_` | 6 |
| 796 | `registrarPlanilha_` | 8 |
| 804 | `aba_` | 13 |
| 817 | `garantirAbaPendencias_` | 14 |
| 831 | `ref_` | 18 |
| 849 | `detectarSeparador_` | 19 |
| 868 | `separadorFormula_` | 15 |
| 883 | `adaptarSeparadores_` | 29 |
| 912 | `fx_` | 11 |
| 923 | `doisDigitos_` | 5 |
| 928 | `dataBR_` | 6 |
| 934 | `dataIso_` | 7 |
| 941 | `mesIso_` | 5 |
| 946 | `dataHoraBR_` | 5 |
| 951 | `toast_` | 4 |
| 955 | `alerta_` | 5 |
| 960 | `parametrosExecucao_` | 14 |
| 974 | `param_` | 7 |
| 981 | `gravarParam_` | 27 |
| 1008 | `mesReferenciaSugeridoHoje_` | 8 |
| 1016 | `normalizarMesReferencia_` | 62 |
| 1078 | `diaCortePeriodo_` | 4 |
| 1082 | `ehMesCivil_` | 5 |
| 1087 | `diaInicioPeriodo_` | 5 |
| 1092 | `periodoDoMes_` | 23 |
| 1115 | `periodoAtual_` | 4 |
| 1119 | `webPeriodo` | 10 |
| 1129 | `nomeDoMes_` | 8 |
| 1137 | `formatarData_` | 7 |
| 1144 | `parseDataIsoEstrita_` | 13 |
| 1157 | `normalizaPlaca_` | 23 |
| 1180 | `ultimaLinhaComDado_` | 14 |
| 1194 | `ultimaLinhaLancamentoReal_` | 5 |
| 1199 | `quantidadeLancamentosReais_` | 4 |
| 1203 | `proximaLinhaLancamento_` | 35 |
| 1238 | `linhasLivresParaLancamentos_` | 28 |
| 1266 | `linhaLivreParaLancamento_` | 5 |
| 1271 | `textoRecusaGravacao_` | 35 |
| 1306 | `gravarBlocoLancamentos_` | 75 |
| 1381 | `linhaLancamento_` | 32 |
| 1413 | `diagnosticoGravacao_` | 75 |
| 1488 | `montarDiagnosticoGravacao_` | 31 |
| 1519 | `nomeColunaLancamento_` | 15 |
| 1534 | `sobrasAbaixoDosLancamentos_` | 29 |
| 1563 | `textoDiagnosticoGravacao_` | 52 |
| 1615 | `dadosVeiculosExecucao_` | 16 |
| 1631 | `listaPlacas_` | 13 |
| 1644 | `chavePatrimonio_` | 5 |
| 1649 | `opcoesVeiculos_` | 29 |
| 1678 | `resolverVeiculo_` | 53 |
| 1731 | `estilizarCabecalho_` | 12 |
| 1743 | `limparGraficos_` | 5 |
| 1748 | `removerFiltro_` | 10 |
| 1758 | `garantirLinhas_` | 9 |
| 1767 | `garantirColunas_` | 12 |
| 1779 | `reduzirCapacidadeLancamentos_` | 30 |
| 1809 | `limiteLancamentosAtual_` | 23 |
| 1832 | `fimLancamentosFormula_` | 26 |
| 1858 | `alturaResumo_` | 18 |
| 1876 | `assinaturaVarredura_` | 9 |
| 1885 | `sincronizarVarreduraResumo_` | 12 |
| 1897 | `garantirCapacidadeLancamentos_` | 8 |
| 1905 | `garantirCapacidadeLancamentosBase_` | 65 |
| 1970 | `normalizarCentroCusto_` | 15 |
| 1985 | `migrarCentroAcParaAdmCentral_` | 147 |
| 2132 | `montarAbasDeDados_` | 52 |
| 2184 | `formatarFornecedores_` | 8 |
| 2192 | `formatarCargaBomba_` | 25 |
| 2217 | `dadosFornecedoresExecucao_` | 13 |
| 2230 | `listaFornecedores_` | 17 |
| 2247 | `lerCargasBomba_` | 17 |
| 2264 | `produtoDoTipo_` | 30 |
| 2294 | `precoLitroCarga_` | 20 |
| 2314 | `precoLitroDaCarga_` | 6 |
| 2320 | `estadoTanque_` | 91 |
| 2411 | `diagnosticarFuso` | 15 |
| 2426 | `diagnosticarSemLastro` | 48 |
| 2474 | `tipoAbastecimentoDe_` | 16 |
| 2490 | `invalidarCacheFornecedores_` | 5 |
| 2495 | `montarParametros_` | 129 |
| 2624 | `formulasPeriodoParametros_` | 30 |
| 2654 | `normalizarFormatosParametros_` | 23 |
| 2677 | `aplicarPeriodoNaPlanilha_` | 27 |
| 2704 | `criarIntervalosNomeados_` | 25 |
| 2729 | `novoIdLancamento_` | 6 |
| 2735 | `garantirIdsLancamentos_` | 33 |
| 2768 | `assinaturaLancamento_` | 11 |
| 2779 | `textoDuplicidadeLancamento_` | 13 |
| 2792 | `localizarDuplicidadeLancamento_` | 71 |
| 2863 | `classificacaoVeiculoAtual_` | 15 |
| 2878 | `classificacaoVeiculoAtualSemMemo_` | 13 |
| 2891 | `garantirSnapshotsClassificacaoLancamentos_` | 28 |
| 2919 | `preencherClassificacaoLinhaLancamento_` | 11 |
| 2930 | `garantirBaselineDetalhesOficina_` | 38 |
| 2968 | `repararLancamentosDeslocados_` | 46 |
| 3014 | `migrarNomesV48_` | 36 |
| 3050 | `formatarLancamentos_` | 65 |
| 3115 | `formatarOdometro_` | 13 |
| 3128 | `corrigirCelulasComErroVeiculos_` | 21 |
| 3149 | `formatarVeiculos_` | 21 |
| 3170 | `formatarCentros_` | 16 |
| 3186 | `preencherCombustivelDosCentros_` | 26 |
| 3212 | `formatarHistorico_` | 31 |
| 3243 | `aplicarValidacoes_` | 100 |
| 3343 | `arr_` | 54 |
| 3397 | `textoSemErro_` | 6 |
| 3403 | `mapaTipoColunaResumo_` | 42 |
| 3445 | `kmRodadoPorPlaca_` | 27 |
| 3472 | `chaveTipoDespesa_` | 14 |
| 3486 | `calcularLinhasResumo_` | 84 |
| 3570 | `diagnosticarGasNoResumo` | 41 |
| 3611 | `atualizarResumo_` | 10 |
| 3621 | `atualizarResumoSemLock_` | 30 |
| 3651 | `garantirValidacaoTiposLancamento_` | 29 |
| 3680 | `atualizarResumoPlacaSeguro_` | 31 |
| 3711 | `atualizarResumoSeguro_` | 17 |
| 3728 | `totalGeralResumo_` | 6 |
| 3734 | `marcarResumoDesatualizado_` | 6 |
| 3740 | `aguardarResumoLivre_` | 6 |
| 3746 | `garantirResumoAtualizado_` | 9 |
| 3755 | `montarResumo_` | 106 |
| 3861 | `montarRateio_` | 92 |
| 3953 | `montarDashboard_` | 138 |
| 4091 | `criarGraficosDashboard_` | 29 |
| 4120 | `montarConsulta_` | 100 |
| 4220 | `reconstruirRelatorios_` | 20 |
| 4240 | `abrirFormularioLancamento` | 11 |
| 4251 | `dadosFormulario` | 44 |
| 4295 | `webCustoBombaPlanilha` | 25 |
| 4320 | `ultimaLeituraOdometro_` | 17 |
| 4337 | `ultimoOdometro` | 31 |
| 4368 | `ritmoDoVeiculo_` | 32 |
| 4400 | `avaliarPercursoAlto_` | 41 |
| 4441 | `leituraAnteriorSuspeita_` | 6 |
| 4447 | `textoPercursoAlto_` | 10 |
| 4457 | `vizinhosOdometro_` | 29 |
| 4486 | `salvarLancamento_` | 295 |
| 4781 | `mostrarDiagnosticoGravacao` | 21 |
| 4802 | `salvarLancamentoPlanilha` | 54 |
| 4856 | `importarMapaAntigo` | 126 |
| 4982 | `extrairIdPlanilha_` | 6 |
| 4988 | `lerMapaAntigo_` | 84 |
| 5072 | `calendarioDoPeriodo_` | 15 |
| 5087 | `numero_` | 8 |
| 5095 | `cadastrarVeiculosNovos_` | 29 |
| 5124 | `contarLancamentosCompetencia_` | 14 |
| 5138 | `contarLancamentosNoPeriodo_` | 13 |
| 5151 | `apagarPeriodo_` | 31 |
| 5182 | `validarFechamentoCompleto_` | 16 |
| 5198 | `executarFechamentoCritico_` | 35 |
| 5233 | `fecharPeriodo` | 28 |
| 5261 | `congelarResumo_` | 23 |
| 5284 | `hashIntegridade_` | 13 |
| 5297 | `mesCompetenciaDaData_` | 15 |
| 5312 | `snapshotIntegridadeBase_` | 50 |
| 5362 | `garantirMetadadosHistorico_` | 23 |
| 5385 | `auditarIntegridadeHistorico_` | 29 |
| 5414 | `gravarHistorico_` | 33 |
| 5447 | `proximoMes_` | 9 |
| 5456 | `reabrirMesAnterior` | 40 |
| 5496 | `validarDados` | 14 |
| 5510 | `coletarProblemas_` | 346 |
| 5856 | `carimbarIds_` | 27 |
| 5883 | `idAlvoPendencia_` | 5 |
| 5888 | `ehPendenciaDepreciacao_` | 4 |
| 5892 | `depreciacaoPodeContarComoPendencia_` | 17 |
| 5909 | `estadoConferencia_` | 31 |
| 5940 | `contarPendenciasConferencia_` | 5 |
| 5945 | `resumirExcecoes_` | 21 |
| 5966 | `chavePendencia_` | 14 |
| 5980 | `chaveEstavelPendencia_` | 8 |
| 5988 | `casarAnteriores_` | 83 |
| 6071 | `resolvidoSobrevive_` | 13 |
| 6084 | `escreverConferencia_` | 85 |
| 6169 | `verificarFormulas_` | 39 |
| 6208 | `agruparErrosFormula_` | 14 |
| 6222 | `auditarProtecoesPerfil_` | 98 |
| 6320 | `verificarFormulasComRelatorio` | 41 |
| 6361 | `planilhaAtiva_` | 13 |
| 6374 | `onOpen` | 88 |
| 6462 | `instalar` | 92 |
| 6554 | `organizarAbas_` | 47 |
| 6601 | `atualizarRelatorios` | 9 |
| 6610 | `protegerAbasCalculadasComAviso` | 14 |
| 6624 | `irPara_` | 5 |
| 6629 | `irParaCentralOperacional` | 1 |
| 6630 | `irParaDashboard` | 1 |
| 6631 | `irParaResumo` | 1 |
| 6632 | `irParaRateio` | 1 |
| 6633 | `irParaConsulta` | 1 |
| 6634 | `irParaLancamentos` | 1 |
| 6635 | `irParaOdometro` | 1 |
| 6636 | `irParaVeiculos` | 1 |
| 6637 | `irParaCentros` | 1 |
| 6638 | `irParaParametros` | 1 |
| 6639 | `irParaHistorico` | 1 |
| 6640 | `irParaPendencias` | 2 |
| 6642 | `gerarDepreciacaoMensalComAviso` | 8 |
| 6650 | `alternarColunasTecnicasLancamentos` | 13 |
| 6663 | `sobre` | 44 |
| 6707 | `execucaoTemPlanilhaAtiva_` | 13 |
| 6720 | `emailAtivoSeguro_` | 4 |
| 6724 | `emailEfetivoSomenteBootstrap_` | 5 |
| 6729 | `emailContextoAtual_` | 7 |
| 6736 | `emailUsuarioPlanilha_` | 11 |
| 6747 | `autorizarContextoPlanilha_` | 15 |
| 6762 | `exigirExecucaoOperacional_` | 21 |
| 6783 | `exigirExecucaoLeitura_` | 15 |
| 6798 | `autorizarContextoWeb_` | 7 |
| 6805 | `exigirExecucaoMutacao_` | 26 |
| 6831 | `montarUsuarios_` | 58 |
| 6889 | `redefinirSenhaAdministrador` | 28 |
| 6917 | `gerarSenhaTemporaria_` | 5 |
| 6922 | `validarSenhaTemporariaAdmin_` | 14 |
| 6936 | `hashSenha_` | 7 |
| 6943 | `bytesParaHex_` | 26 |
| 6969 | `derivarHashSenha_` | 11 |
| 6980 | `fortalecerHashLegado_` | 5 |
| 6985 | `gerarHashSenha_` | 4 |
| 6989 | `hashSenhaEhLegado_` | 5 |
| 6994 | `textosIguaisTempoConstante_` | 9 |
| 7003 | `conferirSenha_` | 11 |
| 7014 | `chaveCredencial_` | 6 |
| 7020 | `lerCredencial_` | 17 |
| 7037 | `gravarCredencial_` | 10 |
| 7047 | `removerCredencial_` | 10 |
| 7057 | `migrarCredenciaisUsuarios_` | 24 |
| 7081 | `buscarUsuarioPorEmail_` | 26 |
| 7107 | `estadoUsuarioAcesso_` | 24 |
| 7131 | `invalidarCacheUsuario_` | 11 |
| 7142 | `chaveVersaoSessaoUsuario_` | 8 |
| 7150 | `versaoSessaoUsuario_` | 7 |
| 7157 | `incrementarVersaoSessaoUsuario_` | 14 |
| 7171 | `registrarLoginPendente_` | 12 |
| 7183 | `descarregarLoginsPendentes_` | 37 |
| 7220 | `usuarioLoginComCache_` | 19 |
| 7239 | `aquecerCacheAcessoUsuario_` | 13 |
| 7252 | `chaveFalhaLogin_` | 4 |
| 7256 | `estadoFalhaLogin_` | 7 |
| 7263 | `registrarFalhaLogin_` | 23 |
| 7286 | `limparFalhasLogin_` | 4 |
| 7290 | `normalizarDominiosLogin_` | 9 |
| 7299 | `dominiosLoginPermitidos_` | 9 |
| 7308 | `emailDominioPermitido_` | 7 |
| 7315 | `autenticarUsuario_` | 47 |
| 7362 | `chaveLastroSessao_` | 9 |
| 7371 | `gravarLastroSessao_` | 8 |
| 7379 | `removerLastroSessao_` | 6 |
| 7385 | `sessaoDoLastro_` | 28 |
| 7413 | `limparLastrosVencidos_` | 14 |
| 7427 | `criarSessaoWeb_` | 19 |
| 7446 | `webLogin` | 7 |
| 7453 | `sessaoPorToken_` | 40 |
| 7493 | `exigirPerfilToken_` | 14 |
| 7507 | `webSessao` | 8 |
| 7515 | `webLogout` | 10 |
| 7525 | `webTrocarMinhaSenha` | 42 |
| 7567 | `webUsuarios` | 11 |
| 7578 | `webSalvarUsuario` | 91 |
| 7669 | `webGerarSenhaTemporaria` | 6 |
| 7675 | `webExcluirUsuario` | 75 |
| 7750 | `doGet` | 11 |
| 7761 | `include` | 5 |
| 7766 | `sistemaInstalado_` | 11 |
| 7777 | `dadosApp_` | 16 |
| 7793 | `webDadosApp` | 12 |
| 7805 | `bootstrapMetaComCache_` | 26 |
| 7831 | `invalidarCacheBootstrap_` | 8 |
| 7839 | `montarBootstrapParaSessao_` | 46 |
| 7885 | `webBootstrap` | 16 |
| 7901 | `webLoginBootstrap` | 31 |
| 7932 | `webContextoLancamento` | 35 |
| 7967 | `webCentroCombustivel` | 5 |
| 7972 | `definirCombustivelDoCentro_` | 31 |
| 8003 | `webUltimoOdometro` | 17 |
| 8020 | `lerLancamentosRecentes_` | 48 |
| 8068 | `historicoAbastecimentos_` | 157 |
| 8225 | `webHistoricoAbastecimentos` | 13 |
| 8238 | `webEstornarAbastecimento` | 11 |
| 8249 | `webUltimosLancamentos` | 5 |
| 8254 | `webSalvarLancamento` | 12 |
| 8266 | `webDiagnosticoGravacao` | 8 |
| 8274 | `webSobrasLancamentos` | 6 |
| 8280 | `ultimosLancamentos_` | 22 |
| 8302 | `mostrarLinkDoApp` | 552 |
| 8854 | `montarCentralRelatorios_` | 82 |
| 8936 | `aplicarRelatorio_` | 90 |
| 9026 | `escreverCabecalhoRelatorio_` | 29 |
| 9055 | `campoDaSelecao_` | 5 |
| 9060 | `dadosCentrosExecucao_` | 31 |
| 9091 | `textoPermite_` | 15 |
| 9106 | `centroSemCombustivelPorPadrao_` | 23 |
| 9129 | `numeroDaLoja_` | 15 |
| 9144 | `lojasComCombustivel_` | 11 |
| 9155 | `lojaLiberadaParaCombustivel_` | 12 |
| 9167 | `liberarCombustivelDasLojas_` | 38 |
| 9205 | `mapaCombustivelPorCentro_` | 16 |
| 9221 | `centroPermiteCombustivel_` | 8 |
| 9229 | `veiculoPermiteCombustivel_` | 12 |
| 9241 | `migrarGrupoTransporteParaEntregas_` | 20 |
| 9261 | `garantirCategoriaNoGrupoDeTransporte_` | 27 |
| 9288 | `listaCentros_` | 12 |
| 9300 | `listaCategorias_` | 28 |
| 9328 | `dataSugeridaCentral_` | 7 |
| 9335 | `centralStatus_` | 13 |
| 9348 | `montarCentralOperacional_` | 131 |
| 9479 | `limparFormularioCentralOperacional_` | 11 |
| 9490 | `dadosLancamentoCentral_` | 24 |
| 9514 | `salvarLancamentoCentralOperacional` | 21 |
| 9535 | `executarAcaoCentral_` | 54 |
| 9589 | `diagnosticarSistemaPlanilha` | 10 |
| 9599 | `auditoriaProfundaPlanilha` | 21 |
| 9620 | `criarBackupSistemaComAviso` | 6 |
| 9626 | `repararSistemaComAviso` | 15 |
| 9641 | `onEdit` | 192 |
| 9833 | `irParaRelatorios` | 6 |
| 9839 | `abrirRelatorio_` | 21 |
| 9860 | `abrirCentral` | 10 |
| 9870 | `dadosCentral` | 45 |
| 9915 | `acaoAtualizar` | 5 |
| 9920 | `acaoValidar` | 5 |
| 9925 | `acaoAtualizar_` | 7 |
| 9932 | `acaoValidar_` | 11 |
| 9943 | `acaoAbrirRelatorio` | 6 |
| 9949 | `acaoIrPara` | 8 |
| 9957 | `acaoExportarPdf` | 7 |
| 9964 | `acaoEnviarEmail` | 24 |
| 9988 | `pastaExportacoesPeriodo_` | 18 |
| 10006 | `valoresAbaSnapshot_` | 5 |
| 10011 | `prepararAbaExportacao_` | 20 |
| 10031 | `linhasLancamentosPeriodo_` | 10 |
| 10041 | `linhasOdometroPeriodo_` | 6 |
| 10047 | `historicoAtePeriodo_` | 21 |
| 10068 | `resumoComGasNoCombustivel_` | 18 |
| 10086 | `resumoExportacaoPeriodo_` | 8 |
| 10094 | `rateioExportacaoPeriodo_` | 21 |
| 10115 | `exportarPeriodoPlanilha_` | 87 |
| 10202 | `exportarPeriodoComAviso` | 16 |
| 10218 | `exportarAbaComoPdf_` | 42 |
| 10260 | `nomeDoArquivo_` | 7 |
| 10267 | `pastaDeRelatorios_` | 23 |
| 10290 | `escHtml_` | 7 |
| 10297 | `brlPdf_` | 13 |
| 10310 | `compararCentroNatural_` | 20 |
| 10330 | `estiloPdf_` | 50 |
| 10380 | `cabecalhoPdf_` | 10 |
| 10390 | `rodapePdf_` | 8 |
| 10398 | `notasPdf_` | 8 |
| 10406 | `notasRateio_` | 30 |
| 10436 | `secaoRateioPdf_` | 53 |
| 10489 | `htmlRateioPdf_` | 47 |
| 10536 | `tipoEhNumerico_` | 4 |
| 10540 | `tabelaRelatorioPdf_` | 62 |
| 10602 | `dadosFechamento_` | 37 |
| 10639 | `htmlFechamentoPdf_` | 29 |
| 10668 | `formatoPlanilha_` | 22 |
| 10690 | `escreverRelatorioNaAba_` | 133 |
| 10823 | `largurasDoCatalogo_` | 10 |
| 10833 | `contextoDoFechamento_` | 16 |
| 10849 | `gerarXlsxFechamento_` | 41 |
| 10890 | `gerarXlsxRelatorio_` | 45 |
| 10935 | `webRelatorioXlsx` | 43 |
| 10978 | `blocosDoRelatorio_` | 18 |
| 10996 | `htmlRelatorioPdf_` | 26 |
| 11022 | `gerarPdfRelatorio_` | 28 |
| 11050 | `webRelatorioPdf` | 23 |
| 11073 | `gerarPdfFechamento_` | 11 |
| 11084 | `webCompetenciasFechamento` | 8 |
| 11092 | `webFechamentoPdf` | 12 |
| 11104 | `webFechamentoXlsx` | 25 |
| 11129 | `gerarPdfRateio_` | 11 |
| 11140 | `webRateioPdf` | 21 |
| 11161 | `listaDeEmails_` | 27 |
| 11188 | `exigirCotaDeEmail_` | 14 |
| 11202 | `enviarArquivoPorEmail_` | 15 |
| 11217 | `enviarRelatorioPorEmail_` | 28 |
| 11245 | `exportarAbaAtualPdf` | 10 |
| 11255 | `enviarResumoPorEmail` | 26 |
| 11281 | `prepararLogArquivo_` | 20 |
| 11301 | `arquivarExcedenteLog_` | 21 |
| 11322 | `registrarLogComUsuario_` | 15 |
| 11337 | `registrarLog_` | 11 |
| 11348 | `montarLog_` | 29 |
| 11377 | `emailsUsuariosAtivosPorPerfil_` | 17 |
| 11394 | `emailsTecnicosProtecao_` | 15 |
| 11409 | `normalizarEmailsProtecao_` | 10 |
| 11419 | `configurarEditoresProtecao_` | 23 |
| 11442 | `removerProtecoesSistema_` | 15 |
| 11457 | `protegerFolhaPerfil_` | 12 |
| 11469 | `protegerFaixaPerfil_` | 7 |
| 11476 | `protegerFaixaPerfilRange_` | 7 |
| 11483 | `protegerAbasCalculadas_` | 94 |
| 11577 | `irParaLog` | 48 |
| 11625 | `col_` | 17 |
| 11642 | `conferirSchemaResumo_` | 34 |
| 11676 | `nomeAbaFechada_` | 14 |
| 11690 | `conferirSchemaFechado_` | 31 |
| 11721 | `lerResumoDaCompetencia_` | 21 |
| 11742 | `lerResumo_` | 68 |
| 11810 | `lerOdometro_` | 9 |
| 11819 | `invalidarCacheOdometro_` | 6 |
| 11825 | `invalidarCacheLancamentos_` | 4 |
| 11829 | `lerLancamentos_` | 30 |
| 11859 | `invalidarCacheSaude_` | 4 |
| 11863 | `invalidarCacheInicio_` | 15 |
| 11878 | `construirDadosInicio_` | 163 |
| 12041 | `dadosInicioComCache_` | 20 |
| 12061 | `webInicio` | 8 |
| 12069 | `somaCombustivel_` | 6 |
| 12075 | `lerHistoricoWeb_` | 38 |
| 12113 | `textoDosFiltros_` | 11 |
| 12124 | `relatorioAceitaPeriodo_` | 5 |
| 12129 | `webListaRelatorios` | 13 |
| 12142 | `webFiltros` | 7 |
| 12149 | `webRelatorio` | 46 |
| 12195 | `intervaloDeDatas_` | 31 |
| 12226 | `relatorioPorTipo_` | 36 |
| 12262 | `filtrarResumo_` | 9 |
| 12271 | `somarColunas_` | 10 |
| 12281 | `relatorioGerencial_` | 26 |
| 12307 | `lojaDaLinhaResumo_` | 14 |
| 12321 | `compararLojaResumo_` | 18 |
| 12339 | `relatorioDepreciacaoPorBem_` | 20 |
| 12359 | `relatorioManutencaoPorVeiculo_` | 54 |
| 12413 | `rubricasDeOutros_` | 15 |
| 12428 | `litrosLubrificantePorPlaca_` | 15 |
| 12443 | `letraCombustivelVeiculo_` | 31 |
| 12474 | `relatorioOperacionalVeiculos_` | 77 |
| 12551 | `relatorioDespesasPorVeiculo_` | 61 |
| 12612 | `relatorioFreteTerceiros_` | 87 |
| 12699 | `relatorioCustoPorPalete_` | 58 |
| 12757 | `relatorioDepreciacaoPorLoja_` | 32 |
| 12789 | `relatorioManutencaoPorLoja_` | 40 |
| 12829 | `relatorioManutencao_` | 40 |
| 12869 | `consolidadoOficina_` | 56 |
| 12925 | `periodoEstaInteiro_` | 14 |
| 12939 | `ehDataReal_` | 5 |
| 12944 | `inicioDaSemana_` | 26 |
| 12970 | `ehDieselDoVeiculo_` | 25 |
| 12995 | `ehCategoriaTransporte_` | 18 |
| 13013 | `conjuntosDaFrota_` | 74 |
| 13087 | `classeDeCustoDoTipo_` | 45 |
| 13132 | `relatorioSemLancamento_` | 137 |
| 13269 | `relatorioFrotaTransporte_` | 211 |
| 13480 | `relatorioDieselPeriodo_` | 205 |
| 13685 | `movimentosDoTanque_` | 49 |
| 13734 | `saldoAntesDe_` | 24 |
| 13758 | `blocoDiaADiaTanque_` | 35 |
| 13793 | `relatorioExtratoTanque_` | 75 |
| 13868 | `linhasDeAfericao_` | 17 |
| 13885 | `relatorioAfericoes_` | 20 |
| 13905 | `relatorioCombustivelLancado_` | 76 |
| 13981 | `relatorioAbastecimento_` | 50 |
| 14031 | `relatorioManutencaoVeiculo_` | 84 |
| 14115 | `mapaVeiculosPorPlaca_` | 30 |
| 14145 | `relatorioGarantia_` | 69 |
| 14214 | `relatorioIpva_` | 52 |
| 14266 | `relatorioHistoricoKm_` | 94 |
| 14360 | `isoDoDia_` | 19 |
| 14379 | `localizarLeituraOdometro_` | 40 |
| 14419 | `situacaoLeituraPeriodoAnterior_` | 11 |
| 14430 | `textoLeituraMesFechado_` | 28 |
| 14458 | `reselarCompetencia_` | 33 |
| 14491 | `ajustarLeituraOdometro_` | 57 |
| 14548 | `textoSeloRecalculado_` | 14 |
| 14562 | `excluirLeituraOdometro_` | 37 |
| 14599 | `webAjustarOdometro` | 5 |
| 14604 | `webExcluirOdometro` | 5 |
| 14609 | `relatorioRanking_` | 18 |
| 14627 | `relatorioEvolucao_` | 43 |
| 14670 | `relatorioDetalhamentoOficina_` | 55 |
| 14725 | `relatorioExtrato_` | 34 |
| 14759 | `relatorioAtivos_` | 37 |
| 14796 | `webResumo` | 57 |
| 14853 | `garantirCabecalhoAba_` | 13 |
| 14866 | `lerRateioMensal_` | 10 |
| 14876 | `invalidarCacheRateioMensal_` | 3 |
| 14879 | `percentuaisDosCentros_` | 21 |
| 14900 | `percentuaisDaCompetencia_` | 24 |
| 14924 | `competenciasComRateio_` | 34 |
| 14958 | `lerPaletesMensal_` | 10 |
| 14968 | `invalidarCachePaletesMensal_` | 11 |
| 14979 | `paletesDaCompetencia_` | 45 |
| 15024 | `competenciaTemPaletes_` | 5 |
| 15029 | `centrosBaseDoRateio_` | 23 |
| 15052 | `percentuaisDePaletes_` | 41 |
| 15093 | `gravarPaletesCompetencia_` | 56 |
| 15149 | `analisarImportacaoPaletes_` | 50 |
| 15199 | `colunasDePaletes_` | 29 |
| 15228 | `quantidadeDeCelula_` | 6 |
| 15234 | `ehLinhaDeTotal_` | 5 |
| 15239 | `chaveTextoSimples_` | 16 |
| 15255 | `centroDoCodigoDeLoja_` | 32 |
| 15287 | `lerLayoutViagensPorLoja_` | 36 |
| 15323 | `escolherAbaPaletes_` | 20 |
| 15343 | `lerPlanilhaPaletes_` | 103 |
| 15446 | `webPaletesAnalisarPlanilha` | 22 |
| 15468 | `webPaletesImportarPlanilha` | 28 |
| 15496 | `webPaletes` | 62 |
| 15558 | `aplicarPaletesNaCompetencia_` | 14 |
| 15572 | `textoMudancaRateio_` | 12 |
| 15584 | `webPaletesImportar` | 24 |
| 15608 | `webPaletesSalvarLote` | 38 |
| 15646 | `webPaletesAplicarNoRateio` | 51 |
| 15697 | `invalidarCacheCte_` | 2 |
| 15699 | `lerCtes_` | 19 |
| 15718 | `xmlFilho_` | 10 |
| 15728 | `xmlEm_` | 8 |
| 15736 | `xmlTexto_` | 6 |
| 15742 | `xmlProcurar_` | 12 |
| 15754 | `soDigitos_` | 10 |
| 15764 | `lerXmlCte_` | 67 |
| 15831 | `centroPorCnpj_` | 19 |
| 15850 | `centroDoCte_` | 5 |
| 15855 | `pastaCte_` | 25 |
| 15880 | `lerPastaCte_` | 56 |
| 15936 | `gravarCtes_` | 46 |
| 15982 | `webCteAnalisar` | 26 |
| 16008 | `webCteImportar` | 41 |
| 16049 | `gravarPercentuaisCompetencia_` | 43 |
| 16092 | `espelharPercentuaisNosCentros_` | 44 |
| 16136 | `geracaoBase_` | 19 |
| 16155 | `avancarGeracaoBase_` | 24 |
| 16179 | `guardarNoCache_` | 25 |
| 16204 | `custoDiretoPorCentro_` | 45 |
| 16249 | `apurarRateio_` | 47 |
| 16296 | `webRateio` | 50 |
| 16346 | `competenciasComDocumentoFechamento_` | 10 |
| 16356 | `competenciasDisponiveis_` | 21 |
| 16377 | `webCentros` | 48 |
| 16425 | `validarNomeCentro_` | 15 |
| 16440 | `centroJaCadastrado_` | 5 |
| 16445 | `chaveCentro_` | 6 |
| 16451 | `lancamentosDoCentro_` | 14 |
| 16465 | `veiculosDoCentro_` | 9 |
| 16474 | `centroEstaNaBaseDeRateio_` | 8 |
| 16482 | `criarCentro_` | 40 |
| 16522 | `renomearCentro_` | 95 |
| 16617 | `trocarNaColuna_` | 25 |
| 16642 | `excluirCentro_` | 49 |
| 16691 | `webCriarCentro` | 5 |
| 16696 | `webRenomearCentro` | 5 |
| 16701 | `webExcluirCentro` | 29 |
| 16730 | `salvarRateioLote_` | 51 |
| 16781 | `webSalvarRateioLote` | 45 |
| 16826 | `lerOrcamento_` | 10 |
| 16836 | `invalidarCacheOrcamento_` | 3 |
| 16839 | `orcamentoDaCompetencia_` | 18 |
| 16857 | `gravarOrcamentoCompetencia_` | 42 |
| 16899 | `fracaoPeriodoDecorrida_` | 10 |
| 16909 | `webOrcamento` | 81 |
| 16990 | `webSalvarOrcamento` | 56 |
| 17046 | `avisoPercentual_` | 13 |
| 17059 | `webConsultaVeiculo` | 53 |
| 17112 | `webVeiculos` | 40 |
| 17152 | `itensColados_` | 18 |
| 17170 | `classificarVeiculosEmLote_` | 73 |
| 17243 | `webClassificarVeiculos` | 5 |
| 17248 | `webSalvarVeiculo` | 129 |
| 17377 | `garantirColunasVeiculos_` | 16 |
| 17393 | `resolverCavaloDaCarreta_` | 30 |
| 17423 | `webVeiculo` | 24 |
| 17447 | `hojeNoFuso_` | 6 |
| 17453 | `dataUltimoDiaPeriodo_` | 4 |
| 17457 | `mesmaData_` | 14 |
| 17471 | `competenciaTemValorImportado_` | 26 |
| 17497 | `depreciacaoLiberada_` | 6 |
| 17503 | `textoDepreciacaoAguardando_` | 7 |
| 17510 | `totalDepreciacaoLancadaPlacaPeriodo_` | 30 |
| 17540 | `dividirEmParcelas_` | 14 |
| 17554 | `somarMesesCompetencia_` | 27 |
| 17581 | `lancamentoAgendado_` | 21 |
| 17602 | `indiceIpvaPorPlaca_` | 19 |
| 17621 | `gruposIpvaDaPlaca_` | 24 |
| 17645 | `lancarIpvaAnual_` | 91 |
| 17736 | `webLancarIpva` | 6 |
| 17742 | `webSituacaoIpva` | 47 |
| 17789 | `lerDepreciacaoMensal_` | 10 |
| 17799 | `invalidarCacheDepreciacaoMensal_` | 18 |
| 17817 | `valorImportadoParaNumero_` | 31 |
| 17848 | `linhaNaoEhBem_` | 19 |
| 17867 | `analisarImportacaoDepreciacao_` | 100 |
| 17967 | `patrimonioFrouxo_` | 14 |
| 17981 | `conferirVinculoBemPlaca_` | 47 |
| 18028 | `valoresDepreciacaoDaCompetencia_` | 35 |
| 18063 | `valorDepreciacaoDoBem_` | 13 |
| 18076 | `gravarDepreciacaoCompetencia_` | 44 |
| 18120 | `bensDaCompetencia_` | 34 |
| 18154 | `lancamentosDepreciacaoDoPeriodo_` | 29 |
| 18183 | `divergenciasDepreciacao_` | 58 |
| 18241 | `statusDepreciacaoMensal_` | 138 |
| 18379 | `observacaoConfirmaData_` | 8 |
| 18387 | `confirmarDataDepreciacao_` | 91 |
| 18478 | `confirmarDataDepreciacaoComAviso` | 23 |
| 18501 | `gerarDepreciacaoMensal_` | 47 |
| 18548 | `webDepreciacao` | 18 |
| 18566 | `competenciasComDepreciacao_` | 32 |
| 18598 | `ajustarValoresDepreciacao_` | 62 |
| 18660 | `webDepreciacaoDivergencias` | 15 |
| 18675 | `webDepreciacaoAjustarDivergencias` | 51 |
| 18726 | `webDepreciacaoConferirVinculo` | 5 |
| 18731 | `webDepreciacaoAnalisar` | 26 |
| 18757 | `webDepreciacaoImportar` | 57 |
| 18814 | `webDepreciacaoSalvarBem` | 25 |
| 18839 | `webDepreciacaoExcluirBem` | 23 |
| 18862 | `exigirCompetenciaAberta_` | 11 |
| 18873 | `webGerarDepreciacao` | 10 |
| 18883 | `webDepreciacaoConfirmarData` | 10 |
| 18893 | `webPendencias` | 64 |
| 18957 | `registrarCorrecaoPendencia_` | 2 |
| 18959 | `registrarCorrecaoPendenciaPorPrefixo_` | 16 |
| 18975 | `opcoesDaLista_` | 11 |
| 18986 | `listasDeCorrecao_` | 24 |
| 19010 | `camposDaSpec_` | 9 |
| 19019 | `specDaPendencia_` | 254 |
| 19273 | `statusInicialPendencia_` | 6 |
| 19279 | `ehProblemaInformativo_` | 4 |
| 19283 | `acaoDaPendencia_` | 5 |
| 19288 | `webAcaoPendencia` | 34 |
| 19322 | `colunaPlacaDaAba_` | 14 |
| 19336 | `linhaAlvoPendencia_` | 14 |
| 19350 | `correcaoDaPendencia_` | 27 |
| 19377 | `alvoCorrecaoPendencia_` | 48 |
| 19425 | `competenciasFechadas_` | 21 |
| 19446 | `travaCompetenciaFechada_` | 20 |
| 19466 | `valorCorrecaoPendencia_` | 50 |
| 19516 | `webCorrigirPendencia` | 125 |
| 19641 | `invalidarCachesDaAba_` | 29 |
| 19670 | `revalidarPendenciasSeguro_` | 28 |
| 19698 | `pendenciaAindaPresente_` | 41 |
| 19739 | `webAtualizarPendencia` | 31 |
| 19770 | `webRevalidarPendencias` | 13 |
| 19783 | `webValidar` | 14 |
| 19797 | `webAtualizarRelatorios` | 9 |
| 19806 | `webPreviaFechamento` | 34 |
| 19840 | `webFecharPeriodo` | 24 |
| 19864 | `webParametros` | 17 |
| 19881 | `webSalvarParametro` | 84 |
| 19965 | `webFornecedores` | 19 |
| 19984 | `webSalvarFornecedor` | 43 |
| 20027 | `webTanques` | 14 |
| 20041 | `webCargasBomba` | 30 |
| 20071 | `webSalvarCargaBomba` | 70 |
| 20141 | `webCustoBomba` | 17 |
| 20158 | `webLog` | 22 |
| 20180 | `webExportarPeriodo` | 6 |
| 20186 | `webExportarPdf` | 7 |
| 20193 | `webEnviarEmail` | 22 |
| 20215 | `listarAdminsAtivos_` | 12 |
| 20227 | `pastaBackupsSistema_` | 29 |
| 20256 | `listarBackupsSistema_` | 20 |
| 20276 | `limparBackupsAntigos_` | 31 |
| 20307 | `ultimaLinhaRealPorColuna_` | 4 |
| 20311 | `criarBackupPreMigracao_` | 14 |
| 20325 | `validarBackupSistema_` | 27 |
| 20352 | `criarBackupSistema_` | 45 |
| 20397 | `garantirBackupInicial_` | 8 |
| 20405 | `triggerBackupAtivo_` | 6 |
| 20411 | `garantirTriggerBackupDiario_` | 14 |
| 20425 | `triggerAuditoriaEdicaoAtivo_` | 6 |
| 20431 | `garantirTriggerAuditoriaEdicao_` | 7 |
| 20438 | `triggerFlushLoginsAtivo_` | 6 |
| 20444 | `garantirTriggerFlushLogins_` | 24 |
| 20468 | `aquecerCachesAgendado_` | 16 |
| 20484 | `triggerAquecerCachesAtivo_` | 6 |
| 20490 | `garantirTriggerAquecerCaches_` | 7 |
| 20497 | `removerTriggersLegados_` | 41 |
| 20538 | `numBR_` | 49 |
| 20587 | `somarColunasDoResumo_` | 6 |
| 20593 | `custoRodagemResumo_` | 1 |
| 20594 | `custoManutencaoResumo_` | 2 |
| 20596 | `custoVariavelResumo_` | 22 |
| 20618 | `rubricaDominante_` | 28 |
| 20646 | `mediana_` | 41 |
| 20687 | `alertasManutencao_` | 50 |
| 20737 | `referenciaPorCategoria_` | 53 |
| 20790 | `referenciaDaLinha_` | 15 |
| 20805 | `preencherReferenciaRodagem_` | 13 |
| 20818 | `alertasConsumo_` | 56 |
| 20874 | `alertasTanqueEPendencias_` | 22 |
| 20896 | `alertasOdometroEIpva_` | 45 |
| 20941 | `montarAlertasDiarios_` | 39 |
| 20980 | `destinatariosAlerta_` | 12 |
| 20992 | `corpoAlertaHtml_` | 26 |
| 21018 | `enviarAlertasDiariosAgendado_` | 33 |
| 21051 | `garantirTriggerAlertaDiario_` | 13 |
| 21064 | `webPreviaAlertas` | 22 |
| 21086 | `triggerAlertaDiarioAtivo_` | 17 |
| 21103 | `semearRateioCompetenciaAtual_` | 20 |
| 21123 | `garantirAutomacoesSistema_` | 20 |
| 21143 | `registrarAlertaIntegridadeHistorica_` | 42 |
| 21185 | `auditoriaEdicaoInstalavel_` | 55 |
| 21240 | `processarLoginsPendentesAgendado_` | 13 |
| 21253 | `backupAutomaticoDiario_` | 16 |
| 21269 | `diasDesde_` | 5 |
| 21274 | `diagnosticoSaudeRapida_` | 89 |
| 21363 | `diagnosticoAuditoriaProfunda_` | 32 |
| 21395 | `diagnosticoSaudeSistema_` | 2 |
| 21397 | `abasDadosAusentes_` | 11 |
| 21408 | `repararSistemaSeguro_` | 41 |
| 21449 | `limparEGravarValoresRestauracao_` | 13 |
| 21462 | `restaurarDadosDeBackupSemLock_` | 118 |
| 21580 | `restaurarDadosDeBackup_` | 14 |
| 21594 | `webSaudeSistema` | 5 |
| 21599 | `webAuditoriaProfunda` | 5 |
| 21604 | `webListarBackupsSistema` | 5 |
| 21609 | `webCriarBackupSistema` | 6 |
| 21615 | `webAtivarBackupAutomatico` | 15 |
| 21630 | `webRepararSistema` | 5 |
| 21635 | `webRestaurarBackup` | 26 |
| 21661 | `cabecalhoExcluidos_` | 4 |
| 21665 | `garantirAbaExcluidos_` | 19 |
| 21684 | `localizarLancamentoPorId_` | 22 |
| 21706 | `removerLinhaLancamento_` | 15 |
| 21721 | `mesmoDia_` | 9 |
| 21730 | `excluirLancamento_` | 120 |
| 21850 | `corrigirLancamento_` | 67 |
| 21917 | `webCorrigirLancamento` | 18 |
| 21935 | `indiceOdometroPorPlacaDia_` | 17 |
| 21952 | `kmDoDia_` | 10 |
| 21962 | `lancamentosParaCorrecao_` | 42 |
| 22004 | `webLancamentosCorrecao` | 5 |
| 22009 | `webExcluirLancamento` | 6 |
| 22015 | `webLancamentosExcluidos` | 21 |
| 22036 | `excluirLancamentoPlanilha` | 29 |
| 22065 | `excluirVeiculo_` | 80 |
| 22145 | `webExcluirVeiculo` | 5 |
| 22150 | `excluirVeiculoPlanilha` | 27 |
| 22177 | `zerarSistema_` | 134 |
| 22311 | `webZerarSistema` | 5 |
| 22316 | `escopoZerar_` | 5 |
| 22321 | `zerarSistemaPlanilha` | 21 |
| 22342 | `acaoZerarSistema` | 11 |
| 22353 | `alterarPeriodoPlanilha` | 37 |
| 22390 | `ehAjusteEstoque_` | 5 |
| 22395 | `cargaPorLinha_` | 19 |
| 22414 | `recalcularAbastecimentosInternos_` | 71 |
| 22485 | `finalizarCorrecaoBomba_` | 22 |
| 22507 | `validarJustificativa_` | 6 |
| 22513 | `webEditarCargaBomba` | 42 |
| 22555 | `webExcluirCargaBomba` | 34 |
| 22589 | `webAjustarEstoqueBomba` | 48 |
| 22637 | `chavePlacaImportacao_` | 4 |
| 22641 | `ehPlacaBrasileira_` | 4 |
| 22645 | `textoSemAcento_` | 9 |
| 22654 | `linhasTsv_` | 20 |
| 22674 | `analisarImportacaoPedagio_` | 85 |
| 22759 | `lancamentosDaFaturaPedagio_` | 8 |
| 22767 | `webPedagioAnalisar` | 19 |
| 22786 | `webPedagioImportar` | 99 |
| 22885 | `medianaDe_` | 8 |
| 22893 | `recuarMeses_` | 16 |
| 22909 | `analisarRenovacao_` | 103 |
| 23012 | `relatorioRenovacaoFrota_` | 117 |
| 23129 | `ehSaldoAbertura_` | 5 |
| 23134 | `precoAberturaTanque_` | 12 |
| 23146 | `arquivosRegistrados_` | 10 |
| 23156 | `mesesArquivados_` | 14 |
| 23170 | `anoLimiteArquivo_` | 9 |
| 23179 | `separarLinhasArquivo_` | 11 |
| 23190 | `somaColuna_` | 5 |
| 23195 | `previaArquivamento_` | 73 |
| 23268 | `executarArquivamento_` | 180 |
| 23448 | `reescreverFaixa_` | 16 |
| 23464 | `webArquivoPrevia` | 23 |
| 23487 | `webArquivoExecutar` | 48 |
| 23535 | `chaveServico_` | 4 |
| 23539 | `garantirAbasPreventiva_` | 12 |
| 23551 | `lerPlanoManutencao_` | 16 |
| 23567 | `lerManutencoesRealizadas_` | 15 |
| 23582 | `planoDaCategoria_` | 12 |
| 23594 | `somarMeses_` | 15 |
| 23609 | `calcularPreventiva_` | 67 |
| 23676 | `veiculosAtivosPreventiva_` | 17 |
| 23693 | `kmAtualPorPlaca_` | 15 |
| 23708 | `situacaoPreventivaAtual_` | 11 |
| 23719 | `preventivaDoVeiculo_` | 25 |
| 23744 | `preventivaDoVeiculoSeguro_` | 9 |
| 23753 | `alertasPreventiva_` | 16 |
| 23769 | `webPreventiva` | 43 |
| 23812 | `webPreventivaRegistrar` | 40 |
| 23852 | `webPreventivaExcluirRegistro` | 18 |
| 23870 | `webPreventivaSalvarPlano` | 45 |
| 23915 | `termosSemKm_` | 8 |
| 23923 | `ehSemKm_` | 10 |
| 23933 | `mapaSemKm_` | 16 |
| 23949 | `veiculoSemKm_` | 28 |
| 23977 | `relatorioExtratoArla_` | 95 |
| 24072 | `avaliacaoArla_` | 8 |
| 24080 | `blocoTanqueArla_` | 28 |
