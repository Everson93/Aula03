/**
 * SISTEMA DE CONTROLE DE CUSTOS DE FROTA
 * =======================================
 * ARQUIVO GERADO - nao edite aqui.
 * Fonte: apps-script/*.gs  |  Regerar: python3 scripts/gerar_script_unico.py
 *
 * Cole este arquivo como "Codigo.gs" e o Lancamento.html como arquivo HTML.
 * Depois recarregue a planilha e use o menu "Sistema de Frota".
 */


// ==========================================================================
// 00_Config.gs
// ==========================================================================

/**
 * Sistema de Controle de Custos de Frota
 * ---------------------------------------
 * Configuracao central: nomes de abas, tipos de despesa e paleta.
 * Todo o resto do codigo referencia estas constantes - mudou aqui, mudou tudo.
 */

const ABAS = {
  PARAMETROS: 'Parâmetros',
  CENTROS: 'Centros de Custo',
  VEICULOS: 'Veículos',
  LANCAMENTOS: 'Lançamentos',
  ODOMETRO: 'Odômetro',
  HISTORICO: 'Histórico',
  RESUMO: 'Resumo',
  RATEIO: 'Rateio por Centro',
  DASHBOARD: 'Dashboard',
  CONSULTA: 'Consulta Veículo',
  CONFERENCIA: 'Pendências de Conferência',
  RELATORIOS: 'Relatórios',
  LOG: 'Log de Atividade',
  USUARIOS: 'Usuários',
  CENTRAL_OPERACIONAL: 'Central Operacional',
  FORNECEDORES: 'Fornecedores',
  CARGA_BOMBA: 'Carga na Bomba',
  // V4.8: trilha de auditoria das despesas excluídas (com justificativa).
  EXCLUIDOS: 'Lançamentos Excluídos',
  // V4.9: o % de rateio passou a ser gravado POR COMPETÊNCIA. Ver
  // percentuaisDaCompetencia_ para o porquê.
  RATEIO_MENSAL: 'Rateio Mensal',
  ORCAMENTO: 'Orçamento',
  // V4.18: a depreciacao passou a ter modulo proprio. O valor de cada bem vem
  // do arquivo mensal do contabil, por competencia, e nao mais so do campo
  // fixo do cadastro. Ver COL_DM e analisarImportacaoDepreciacao_.
  DEPRECIACAO_MENSAL: 'Depreciação Mensal',
  // V4.51: paletes enviados a cada loja na competencia. E o DRIVER do rateio
  // do deposito: antes o percentual era digitado a mao e herdado do mes
  // anterior para sempre. Ver percentuaisDePaletes_.
  PALETES_MENSAL: 'Paletes Mensal',
};

/** Tipos de despesa aceitos no lancamento (ordem = ordem do dropdown). */
const TIPOS_DESPESA = [
  'Combustivel Proprio',
  'Combustivel Terceiros',
  'Lubrificante',
  'Lavacao/Graxa',
  'Oficina Despesa',
  'Oficina Ativo',
  'Oficina Deb Loja',
  'Pneus',
  'Multa',
  'Diaria/Pedagio',
  'Depreciação',
  'Emplacamento/IPVA/Seguro',
  // V4.8.7: IPVA deixou de sair do cadastro e virou despesa LANCADA. Quem lanca
  // informa o valor ANUAL uma vez; o sistema grava as 12 parcelas, uma por
  // competencia. Ver lancarIpvaAnual_.
  'IPVA',
  'Arla 32',
  // V4.8: plotagem/adesivagem do veículo. É ATIVO (imobilizado), como a Oficina Ativo:
  // aparece no Resumo, mas não soma no custo operacional do período.
  'Plotagem',
  // V4.8: gás (GLP/GNV), medido em QUILOS (usa o campo de quantidade do lançamento).
  'Gás',
  // V4.8: gastos com carro novo (aquisição/preparação). É ATIVO, como a Plotagem.
  'Carro Novo',
];

/**
 * Tipos que o SISTEMA gera e ninguem digita.
 *
 * TIPOS_DESPESA continua inteiro: ele valida o que ja esta gravado, e ha
 * milhares de lancamentos de Depreciacao na base. Tirar 'Depreciacao' de la
 * invalidaria todos eles de uma vez. O que muda e so o que o FORMULARIO
 * oferece — duas pontas do mesmo contrato, e e por confundi-las que este
 * projeto ja quebrou seis vezes. Ver conferir_tipos_despesa.js.
 */
const TIPOS_GERADOS_PELO_SISTEMA_ = ['Depreciação'];

const TIPOS_DESPESA_MANUAL = TIPOS_DESPESA.filter(function (t) {
  return TIPOS_GERADOS_PELO_SISTEMA_.indexOf(t) === -1;
});

/** Tipos que aceitam litros (o formulario libera o campo). */
const TIPOS_COM_LITROS = [
  'Combustivel Proprio',
  'Combustivel Terceiros',
  'Lubrificante',
  'Arla 32',
  'Gás',
];

/**
 * Grupos de frota, lidos do parametro GRUPOS_FROTA.
 *
 * Existe porque custo por km e km/l da FROTA INTEIRA nao significam nada quando
 * a frota vai de moto a carreta frigorifica: a media fica entre dois mundos e
 * nao descreve nenhum dos dois. "R$/km da frota de transporte" e um numero de
 * gestao; "R$/km da frota" nao e.
 *
 * O agrupamento sai da CATEGORIA, que o cadastro ja mantem, e nao de uma coluna
 * nova: categoria certa implica grupo certo, sem nada a preencher por veiculo.
 *
 * Formato: "Transporte: Truck Normal, Carreta Normal | Apoio: Carro, Moto"
 */
const GRUPO_FROTA_OUTROS_ = 'Outros';

/**
 * Parametro que pode nao existir ainda.
 *
 * `param_` lanca quando o nome falta na aba, e esta certo: um parametro
 * esquecido tem de aparecer. Mas um parametro NOVO falta em toda instalacao
 * que ainda nao rodou o Instalar — e derrubar o alerta inteiro por causa
 * disso trocaria um aviso util por silencio. Aqui o padrao vale ate a
 * planilha ser atualizada.
 */
function paramOuPadrao_(nome, padrao) {
  try {
    const v = param_(nome);
    if (v === '' || v === null || v === undefined) return padrao;
    return v;
  } catch (e) {
    return padrao;
  }
}

function gruposFrota_() {
  const bruto = String(param_('GRUPOS_FROTA') || '');
  const ordem = [];
  const porCategoria = {};
  bruto.split('|').forEach(function (parte) {
    const pos = parte.indexOf(':');
    if (pos === -1) return;
    const nome = parte.slice(0, pos).trim();
    if (!nome) return;
    const categorias = parte.slice(pos + 1).split(',')
      .map(function (c) { return c.trim(); })
      .filter(function (c) { return c; });
    if (!categorias.length) return;
    if (ordem.indexOf(nome) === -1) ordem.push(nome);
    categorias.forEach(function (c) {
      // Primeira ocorrencia vence: uma categoria listada em dois grupos somaria
      // o mesmo custo duas vezes, e os grupos deixariam de fechar com o total.
      if (porCategoria[chaveCategoria_(c)] === undefined) porCategoria[chaveCategoria_(c)] = nome;
    });
  });
  return { ordem: ordem, porCategoria: porCategoria };
}

/** Chave de comparacao de categoria: sem acento, sem caixa, sem espaco sobrando. */
function chaveCategoria_(valor) {
  return String(valor == null ? '' : valor).trim().toUpperCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/**
 * Prefixo que distingue um GRUPO de frota de uma categoria no mesmo filtro.
 *
 * Um campo so na tela, em vez de dois: "categoria OU grupo" sao a mesma
 * pergunta ("que parte da frota?"), e dois campos abririam a combinacao
 * impossivel (categoria de um grupo + outro grupo) so para alguem descobrir
 * depois que ela devolve vazio.
 */
const PREFIXO_FILTRO_GRUPO_ = 'GRUPO:';

/**
 * Dono UNICO da comparacao de categoria nos relatorios.
 *
 * Antes isto era `String(linha) !== categoria` repetido em oito lugares. Com o
 * filtro por grupo, oito lugares seriam oito chances de um relatorio ignorar o
 * grupo em silencio e devolver a frota inteira — sem erro nenhum, so um
 * numero maior do que devia.
 */
function categoriaCasa_(valorDaLinha, filtro) {
  const f = String(filtro || '').trim();
  if (!f) return true;
  if (f.indexOf(PREFIXO_FILTRO_GRUPO_) === 0) {
    const grupo = f.slice(PREFIXO_FILTRO_GRUPO_.length).trim();
    return grupoDaCategoria_(valorDaLinha) === grupo;
  }
  return String(valorDaLinha == null ? '' : valorDaLinha) === f;
}

/** Rotulo legivel do filtro, para a mensagem de "nada encontrado". */
function rotuloFiltroCategoria_(filtro) {
  const f = String(filtro || '').trim();
  return f.indexOf(PREFIXO_FILTRO_GRUPO_) === 0
    ? 'no grupo ' + f.slice(PREFIXO_FILTRO_GRUPO_.length).trim()
    : 'na categoria ' + f;
}

/**
 * Carreta e cavalo RECONHECIDOS PELO NOME da categoria, nao por uma lista.
 *
 * A categoria e campo livre: o usuario pode criar "Carreta Graneleira" ou
 * "Cavalo Mecanico Toco" amanha. Uma lista fixa aqui faria a carreta nova
 * ficar fora do conjunto em silencio — e silencio num sistema de custo e o
 * defeito que ninguem acha. A regra e o prefixo/termo do nome, e esta escrita
 * num lugar so.
 */
function ehCategoriaCarreta_(categoria) {
  return chaveCategoria_(categoria).indexOf('CARRETA') === 0;
}

function ehCategoriaCavalo_(categoria) {
  return chaveCategoria_(categoria).indexOf('CAVALO') !== -1;
}

function grupoDaCategoria_(categoria, mapa) {
  const m = mapa || gruposFrota_();
  return m.porCategoria[chaveCategoria_(categoria)] || GRUPO_FROTA_OUTROS_;
}

/** Tipos cuja quantidade é em quilos, não litros (o formulário troca o rótulo). */
const TIPOS_QUANTIDADE_KG = ['Gás'];

/**
 * Teto de sanidade do preço unitário, por tipo de despesa.
 *
 * Existia UM teto de R$ 30 para tudo que tem quantidade, e ele errava de dois
 * jeitos:
 *
 *  - **Gás** é medido em QUILOS, não litros (TIPOS_QUANTIDADE_KG). A conferência
 *    dividia valor por quilos e anunciava o resultado como "R$/L". Uma
 *    empilhadeira a GLP aparecia com "R$ 213,00/L", unidade que ela não usa.
 *  - **Lubrificante** passa fácil de R$ 30/L — óleo sintético custa mais que
 *    isso. O teto do diesel acusava compra normal como fora da curva, e alarme
 *    que toca sempre é alarme que ninguém lê.
 *
 * Os valores são tetos de ABSURDO, não de mercado: servem para pegar erro grosso
 * de digitação, não para discutir preço.
 */
const TETO_PRECO_UNITARIO_ = {
  'Combustivel Proprio': 30,
  'Combustivel Terceiros': 30,
  'Arla 32': 30,
  'Lubrificante': 200,
  'Gás': 30,          // por QUILO; GLP de botijão gira em torno de R$ 8/kg
};
const TETO_PRECO_UNITARIO_PADRAO_ = 30;

/** Unidade da quantidade de um tipo de despesa: 'kg' para gás, 'L' para o resto. */
function unidadeQuantidade_(tipo) {
  return TIPOS_QUANTIDADE_KG.indexOf(String(tipo || '').trim()) !== -1 ? 'kg' : 'L';
}

/**
 * Decide se o preço unitário de um lançamento é absurdo. Devolve a linha de
 * pendência, ou null.
 *
 * Função pura, separada do coletor de propósito: o coletor lê a planilha
 * inteira e não dá para exercitá-lo num teste. Com a decisão aqui, o teste
 * chama exatamente o que roda em produção — em vez de reescrever a regra e
 * passar enquanto o sistema faz outra coisa.
 */
function pendenciaPrecoUnitario_(tipo, valor, quantidade, numeroLinha, placa) {
  const q = Number(quantidade) || 0;
  const v = Number(valor) || 0;
  if (q <= 0 || v <= 0) return null;
  const nome = String(tipo || '').trim();
  const teto = TETO_PRECO_UNITARIO_[nome] === undefined
    ? TETO_PRECO_UNITARIO_PADRAO_ : TETO_PRECO_UNITARIO_[nome];
  const unitario = v / q;
  if (unitario <= teto) return null;

  const unidade = unidadeQuantidade_(nome);
  // Gás quase sempre cai aqui pelo mesmo motivo: o operador registra UM botijão
  // em vez dos quilos dele. A dica diz isso, em vez de deixar o número solto.
  // A CONTA INTEIRA, nao so o resultado.
  //
  // Mostrando apenas "R$ 63,90/kg", o operador nao tem como saber se o errado e
  // o valor ou a quantidade — e o sistema oferece corrigir a quantidade, o que
  // o leva a digitar a mesma que ja estava la e concluir que nada funciona.
  // Com os dois numeros a vista, "R$ 1.278,00 / 20 kg" denuncia sozinho qual
  // dos dois esta fora: botijao de 20 kg nao custa mil e duzentos reais.
  const conta = 'R$ ' + v.toFixed(2).replace('.', ',') + ' / ' +
    Number(q.toFixed(3)) + ' ' + unidade + ' = R$ ' +
    unitario.toFixed(2).replace('.', ',') + '/' + unidade;
  const dica = unidade === 'kg'
    ? ' • confira qual dos dois está errado: botijão P13 = 13 kg, P20 = 20 kg, ' +
      'P45 = 45 kg'
    : ' • confira qual dos dois está errado';
  return [ABAS.LANCAMENTOS, placa,
    unidade === 'kg' ? 'Preço por quilo fora da curva' : 'Preço por litro fora da curva',
    'linha ' + numeroLinha + ' • ' + conta + ' em ' + nome + dica];
}

/**
 * Tipo de abastecimento (V4.7.2).
 *
 * Interno = saiu do tanque proprio, entao o custo vem do preco medio da bomba e
 * nao existe NF do abastecimento (a NF e a da carga do tanque).
 * Externo = posto de terceiros, com NF e valor digitados.
 *
 * Repare que isto CONVERSA com o tipo de despesa, que ja separava
 * "Combustivel Proprio" de "Combustivel Terceiros". Por isso o campo e derivado
 * do tipo quando vem vazio: manter dois campos que podem se contradizer e receita
 * de relatorio errado.
 */
const ABASTECIMENTO_INTERNO = 'Interno';
const ABASTECIMENTO_EXTERNO = 'Externo';
const TIPOS_ABASTECIMENTO = [ABASTECIMENTO_INTERNO, ABASTECIMENTO_EXTERNO];

/**
 * Combustivel move o odometro; ARLA nao.
 *
 * Sao dois conceitos que antes moravam na mesma lista: TIPOS_COMBUSTIVEL decide
 * quem libera o campo KM, e TIPOS_DO_TANQUE decide quem pode sair do tanque
 * interno e por isso escolhe Interno/Externo. ARLA entra no segundo e nao no
 * primeiro — juntar os dois faria o ARLA pedir leitura de odometro e sujar a
 * serie que alimenta KM/litro.
 */
const TIPOS_COMBUSTIVEL = ['Combustivel Proprio', 'Combustivel Terceiros'];
const TIPOS_DO_TANQUE = TIPOS_COMBUSTIVEL.concat(['Arla 32']);

/** Produtos guardados no tanque interno. */
const PRODUTO_DIESEL = 'DIESEL S10';
const PRODUTO_ARLA = 'ARLA 32';
const PRODUTOS_BOMBA = [PRODUTO_DIESEL, PRODUTO_ARLA];

/** Ramos de fornecedor, para o dropdown do cadastro. */
const TIPOS_FORNECEDOR = [
  'Oficina mecanica',
  'Auto eletrica',
  'Funilaria / pintura',
  'Pecas e acessorios',
  'Pneus',
  'Lavacao / lubrificacao',
  'Posto de combustivel',
  'Distribuidora de combustivel',
  'Seguradora',
  'Outro',
];

/** Colunas da aba Fornecedores (1-indexado). */
const COL_FORN = {
  NOME: 1,
  CNPJ: 2,
  TIPO: 3,
  ATIVO: 4,
  OBSERVACAO: 5,
};

/**
 * Colunas da aba Carga na Bomba (1-indexado).
 *
 * PRECO_LITRO e formula, nao digitacao: valor / quantidade. Deixar o usuario
 * digitar os tres abriria espaco para os tres nao fecharem entre si.
 */
const COL_CARGA = {
  DATA: 1,
  DOCUMENTO: 2,
  PRODUTO: 3,
  QUANTIDADE: 4,
  VALOR: 5,
  PRECO_LITRO: 6,
  OBSERVACAO: 7,
};

const LIMITE_CARGA_BOMBA = 5000;

/** Tipos que NAO entram no custo operacional do veiculo. */
const TIPOS_FORA_DO_CUSTO = ['Oficina Ativo', 'Oficina Deb Loja', 'Plotagem', 'Carro Novo'];

/** Tipos classificados como ATIVO (imobilizado). Somam juntos na coluna K do Resumo. */
const TIPOS_ATIVO = ['Oficina Ativo', 'Plotagem', 'Carro Novo'];

/** Tipos que exigem NF/documento além dos de oficina. */
const TIPOS_EXIGEM_DOCUMENTO = ['Plotagem', 'Carro Novo'];

/**
 * Categorias de veículo oferecidas no cadastro (V4.8).
 * A lista final é esta + as categorias que já existem na aba Veículos, então nenhuma
 * categoria antiga some do formulário.
 */
const CATEGORIAS_VEICULO_PADRAO = [
  'Leve',
  'Carro',
  'Moto',
  'Truck Normal',
  'Truck Frigorifico',
  // V4.42: o cavalo mecanico nao tinha categoria propria e ia como Truck. Sem
  // distinguir trator de caminhao, "R$/km da frota de transporte" soma dois
  // veiculos que nao fazem a mesma coisa — e o conjunto cavalo+carreta nao tem
  // como ser montado.
  'Cavalo Mecanico',
  'Carreta Normal',
  'Carreta Frigorifica',
  'Empilhadeira/Paleteira',
  'Maquina',
];

/** Tipos de lançamento que exigem detalhamento de oficina/manutenção. */
const TIPOS_OFICINA = ['Oficina Despesa', 'Oficina Ativo', 'Oficina Deb Loja'];

/** Classificação gerencial do gasto de oficina. */
const NATUREZA_OFICINA_LEGADO_ = 'Legado — não detalhado';
const PROP_BASELINE_OFICINA_V47_ = 'BASELINE_OFICINA_V47_CONCLUIDO';

const NATUREZAS_OFICINA = [
  'Peça de reposição',
  'Mão de obra / serviço mecânico',
  'Serviço',
  'Elétrica / eletrônica',
  'Funilaria / pintura',
  'Ar-condicionado / refrigeração',
  'Freios / suspensão',
  'Motor / transmissão',
  'Guincho / socorro',
  'Tacógrafo / rastreamento',
  'Outros',
];

const CORES = {
  // Tema institucional Grupo Giassi.
  // Manual oficial: Laranja Pantone 158C + Preto Pantone Black C.
  LARANJA: '#F47820',
  LARANJA_CLARO: '#FDE9D9',
  PRETO: '#231F20',
  GRAFITE: '#4A4546',
  CINZA: '#F3F1F0',
  VERDE: '#E2EFDA',
  VERMELHO: '#FCE4E4',
  AMARELO: '#FFF2CC',
  BRANCO: '#FFFFFF',
  TEXTO_CLARO: '#231F20', // texto sobre o laranja institucional: contraste superior ao branco
};

/** Perfis de acesso do App da Web. */
const PERFIS_ACESSO = ['CONSULTA', 'OPERADOR', 'ADMIN'];

/** Telas que cada perfil poderá visualizar no App. */
/**
 * Telas visiveis em cada perfil.
 *
 * ATENCAO: esta lista e o que o menu do app realmente mostra. Uma tela pode
 * existir no App.html, estar em TELAS_WEB e mesmo assim NAO APARECER para
 * ninguem se o id faltar aqui — foi o que aconteceu com 'orcamento' (V4.9) e
 * 'comprovantes' (V4.11, ja removida), entregues e invisiveis ate alguem
 * perguntar onde estavam. Ha regra estatica cobrando as tres listas:
 * conferir_telas.js.
 */
const TELAS_POR_PERFIL = {
  // Carga na bomba e operacao do dia a dia; cadastro de fornecedor e administrativo,
  // porque criar fornecedor solto derrubaria a consistencia do relatorio por fornecedor.
  // Orcamento entra como LEITURA: a gravacao e barrada no servidor (ADMIN).
  CONSULTA: ['inicio', 'consulta', 'relatorios', 'resumo', 'rateio', 'orcamento',
    'veiculos', 'centros', 'fornecedores'],
  OPERADOR: ['inicio', 'lancar', 'lancamentos', 'bomba', 'consulta',
    'relatorios', 'resumo', 'rateio', 'orcamento',
    'veiculos', 'centros', 'fornecedores', 'pendencias'],
  ADMIN: ['inicio', 'lancar', 'lancamentos', 'bomba', 'consulta',
    'relatorios', 'resumo', 'rateio', 'orcamento',
    'veiculos', 'fornecedores', 'centros', 'pendencias', 'depreciacao', 'paletes', 'ipva', 'fechamento',
    'saude', 'config', 'usuarios', 'log'],
};

/** Colunas da aba Lançamentos (1-indexado). */
/**
 * Colunas da aba Lançamentos (1-indexado).
 *
 * V4.7.2 removeu SETOR: era digitado à mão no formulário e duplicava CENTRO, que
 * já vem do cadastro do veículo a cada gravação. Um dado, uma fonte. As colunas à
 * direita andaram uma casa para a esquerda — quem tem base antiga passa pela
 * migração em migrarSchemaV472_().
 *
 * FORNECEDOR e TIPO_ABASTECIMENTO entraram no fim, onde acrescentar não desloca nada.
 */
const COL_LANC = {
  DATA: 1,
  PLACA: 2,
  TIPO: 3,
  LITROS: 4,
  VALOR: 5,
  DOCUMENTO: 6,
  OBSERVACAO: 7,
  CENTRO: 8,
  CATEGORIA: 9,
  PERIODO: 10,
  ID: 11,
  NATUREZA_OFICINA: 12,
  DETALHE_OFICINA: 13,
  FORNECEDOR: 14,
  TIPO_ABASTECIMENTO: 15,
};

const PROP_SCHEMA_V472_ = 'SCHEMA_V472_CONCLUIDO';

/**
 * Migração única do schema V4.7 -> V4.7.2.
 *
 * Três movimentos, nesta ordem:
 *   1. Lançamentos: apaga a coluna Setor (era a 6), o que puxa tudo à direita
 *      uma casa para a esquerda — o Sheets move os DADOS junto, não só o rótulo.
 *   2. Lançamentos: garante as colunas Fornecedor e Tipo de Abastecimento no fim.
 *   3. Veículos: garante a coluna IPVA Anual no fim.
 *
 * É idempotente e reconhece o estado pelo CONTEÚDO do cabeçalho, não por um
 * contador de versão: uma base restaurada de backup antigo, ou já migrada à mão,
 * cai no ramo certo. A flag em Properties é só atalho para não reler o cabeçalho
 * a cada abertura.
 *
 * NÃO roda sozinha em fluxo de leitura: quem chama é o instalador, que já faz
 * backup antes. Apagar coluna é destrutivo e não deve acontecer por acidente.
 */
function migrarSchemaV472_() {
  exigirExecucaoMutacao_();
  const props = PropertiesService.getDocumentProperties();
  const planilha = ss_();
  const passos = [];

  const lancamentos = planilha.getSheetByName(ABAS.LANCAMENTOS);
  if (lancamentos && lancamentos.getMaxColumns() >= 6) {
    const rotulo = String(lancamentos.getRange(1, 6).getDisplayValue() || '').trim();
    // Só apaga se a coluna 6 for mesmo o Setor. Se alguém já migrou, aqui está
    // 'NF / Documento / OS' e não se toca em nada.
    if (rotulo.toUpperCase() === 'SETOR') {
      lancamentos.deleteColumn(6);
      passos.push('coluna Setor removida de ' + ABAS.LANCAMENTOS);
    }
  }
  if (lancamentos) {
    garantirColunas_(lancamentos, TOTAL_COL_LANC);
    lancamentos.getRange(1, 1, 1, TOTAL_COL_LANC)
      .setValues([CABECALHOS[ABAS.LANCAMENTOS]]);
    passos.push('cabeçalho de ' + ABAS.LANCAMENTOS + ' com ' + TOTAL_COL_LANC + ' colunas');
  }

  const veiculos = planilha.getSheetByName(ABAS.VEICULOS);
  if (veiculos) {
    garantirColunas_(veiculos, TOTAL_COL_VEIC);
    veiculos.getRange(1, 1, 1, TOTAL_COL_VEIC).setValues([CABECALHOS[ABAS.VEICULOS]]);
    passos.push('cabeçalho de ' + ABAS.VEICULOS + ' com ' + TOTAL_COL_VEIC + ' colunas');
  }

  props.setProperty(PROP_SCHEMA_V472_, 'SIM');
  if (passos.length) registrarLog_('Migração schema V4.7.2', passos.join(' • '));
  return { migrado: true, passos: passos };
}

/** Numero da coluna -> letra ("A", "Z", "AA"). Usado para montar faixas de QUERY. */
function letraColuna_(numero) {
  let n = Math.max(1, Math.floor(numero));
  let letra = '';
  while (n > 0) {
    const resto = (n - 1) % 26;
    letra = String.fromCharCode(65 + resto) + letra;
    n = Math.floor((n - 1) / 26);
  }
  return letra;
}

/**
 * VLOOKUP na aba Resumo por INDICE NOMEADO (R_), nao por numero solto.
 *
 * Os indices literais aqui eram 20, 17, 19, 18... e cada coluna nova no Resumo
 * exigia lembrar de corrigir todos. Com R_ o deslocamento acontece sozinho.
 */
function vlookupResumo_(refResumo, indiceR, padrao) {
  return '=IFERROR(VLOOKUP($H$3,' + refResumo + '!$A:$' + letraColuna_(TOTAL_COL_RESUMO) +
    ',' + (indiceR + 1) + ',FALSE),' + (padrao === undefined ? '0' : padrao) + ')';
}

/** Maior índice de um mapa de colunas — a largura real da aba. */
function totalColunas_(mapa) {
  return Object.keys(mapa).reduce(function (maior, chave) {
    return Math.max(maior, mapa[chave]);
  }, 0);
}

// Contagens derivadas. Antes eram literais espalhados (getRange(..., 8), (..., 12)),
// e cada coluna nova exigia caçar todos eles.
const TOTAL_COL_LANC = totalColunas_(COL_LANC);
/** Bloco contíguo que o formulário grava de uma vez: DATA..OBSERVAÇÃO. */
const BLOCO_ENTRADA_LANC = COL_LANC.OBSERVACAO;

/** Colunas da aba Veículos (1-indexado). */
const COL_VEIC = {
  PLACA: 1,
  DESCRICAO: 2,
  CATEGORIA: 3,
  CENTRO: 4,
  CODIGO: 5,
  DEPRECIACAO: 6,
  EMPLACAMENTO: 7,
  SEGURO: 8,
  BONUS: 9,
  PRECO_COMBUSTIVEL: 10,
  ATIVO: 11,
  ABA_ORIGEM: 12,
  // V4.7.2: IPVA anual. O 1/12 é gerado todo mês pela mesma máquina da depreciação.
  // Acrescentado no fim de propósito: assim nenhuma coluna existente se desloca.
  IPVA: 13,
  // V4.29: combustivel do veiculo, para a coluna "Tipo Com." do relatorio
  // operacional. No fim pelo mesmo motivo de sempre: nenhuma coluna existente
  // muda de letra, e formula de aba antiga continua valendo.
  COMBUSTIVEL: 14,
  // V4.42: a carreta aponta o cavalo mecanico que a puxa. Vinculo FIXO (uma
  // carreta, um cavalo), escolha explicita do usuario: engate por viagem
  // precisaria de controle de viagem, que o sistema nao tem. No fim pelo mesmo
  // motivo de sempre: nenhuma coluna existente muda de letra.
  CAVALO: 15,
};

/** Combustiveis do cadastro. A letra e o que sai no relatorio operacional. */
const COMBUSTIVEIS_VEICULO = ['Gasolina', 'Diesel', 'Flex', 'Etanol', 'GNV', 'Elétrico'];
const LETRA_COMBUSTIVEL_ = { 'Gasolina': 'G', 'Diesel': 'D', 'Flex': 'F', 'Etanol': 'E',
  'GNV': 'GNV', 'Elétrico': 'EL' };

const TOTAL_COL_VEIC = totalColunas_(COL_VEIC);

/** Parametros gravados na aba Parâmetros, na ordem em que sao escritos. */
const PARAMETROS_PADRAO = [
  ['MES_REFERENCIA', '2026-07', 'Período aberto, no formato AAAA-MM'],
  ['EMPRESA', 'GIASSI & CIA. LTDA.', 'Nome exibido no cabeçalho dos relatórios'],
  ['CUSTO_HORA_MOTORISTA', 12.65, 'R$/hora usado no custo por motorista'],
  ['DIA_INICIO_PERIODO', 26, 'Dia de abertura do período (mês anterior)'],
  ['DIA_FIM_PERIODO', 25, 'Dia de fechamento do período (mês de referência)'],
  ['BASE_RATEIO', 'DEPÓSITO,EMPILHADEIRAS', 'Centros cujo custo é rateado para as filiais'],
  ['DOMINIOS_LOGIN', 'giassi.com.br', 'Domínios corporativos permitidos no login, separados por vírgula'],
  ['EMAIL_ALERTAS', '', 'E-mails que recebem o alerta diário, separados por vírgula (vazio desliga)'],
  ['HORA_ALERTA', 7, 'Hora do dia (0-23) em que o alerta diário é enviado'],
  ['ESTOQUE_MINIMO_L', 500, 'Litros abaixo dos quais o tanque interno entra no alerta diário'],
  ['KM_DIA_MAXIMO', 1500,
    'Teto de km por dia entre duas leituras. Acima disso o lançamento pede confirmação'],
  ['MANUTENCAO_RELEVANTE_RS', 1500,
    'Valor de oficina+pneus no mês a partir do qual o veículo entra no bloco de manutenção'],
  ['GRUPOS_FROTA',
    // V4.36: o grupo que o usuario chama de "Frota Entregas" e exatamente este
    // — as quatro categorias da planilha dele (Carga Seca / Frigorifico,
    // Caminhao / Carreta). O nome mudou; o conteudo e o mesmo de antes.
    // V4.42: o cavalo mecanico entra no MESMO grupo. Ele e a frota de
    // transporte tanto quanto o truck e a carreta; fora do grupo, cairia em
    // "Outros" e o indicador da frota nasceria errado.
    'Frota Entregas: Truck Normal, Truck Frigorifico, Cavalo Mecanico, Carreta Normal, ' +
    'Carreta Frigorifica | ' +
    'Apoio: Carro, Moto, Leve | Operação interna: Empilhadeira/Paleteira, Maquina',
    'Grupos de frota para os indicadores. Formato: Nome: categoria, categoria | Nome: ...'],
];

/**
 * Intervalo em que um numero e aceito como data serial do Sheets: 01/01/2000 a
 * 31/12/2100. Fora dele um numero NAO vira competencia — assim um HORA_ALERTA
 * igual a 7 nunca e lido como janeiro de 1900.
 */
const SERIE_DATA_MINIMA_ = 36526;
const SERIE_DATA_MAXIMA_ = 73415;

/** Linha da aba Parâmetros onde cada valor fica (a instalacao reescreve tudo). */
const LINHA_PARAM_INICIAL = 4;

/**
 * Limites usados nas formulas de matriz. Referencia de coluna inteira faria o
 * Sheets varrer 1 milhao de linhas por veiculo - com 167 veiculos o recalculo
 * trava. A V4.5 amplia a capacidade de Lançamentos automaticamente antes
 * de atingir o limite, mantendo as fórmulas em faixas controladas.
 */
// V4.8: 5.000 (era 20.000). A grade menor deixa cada edição mais leve; a expansão
// automática (garantirCapacidadeLancamentos_) dobra a capacidade ao atingir 80%.
const LIMITE_LANCAMENTOS = 5000;
const LIMITE_VEICULOS = 1000;
const FATOR_EXPANSAO_LANCAMENTOS_ = 2;
const LIMIAR_EXPANSAO_LANCAMENTOS_ = 0.80;
const PROP_CAPACIDADE_LANCAMENTOS_ = 'CAPACIDADE_LANCAMENTOS_V46';
const PROP_VERSAO_INSTALADA_ = 'VERSAO_SISTEMA_INSTALADA_V46';
const CACHE_SAUDE_RAPIDA_ = 'SAUDE_RAPIDA_V47';
const CACHE_SAUDE_RAPIDA_SEGUNDOS_ = 300;
const MAX_TENTATIVAS_LOGIN_ = 5;
const BLOQUEIO_LOGIN_SEGUNDOS_ = 600;
const PREFIXO_FALHA_LOGIN_ = 'LOGIN_FAIL_V46_';

/** Blindagem operacional V4: saúde, autorreparo e backups sem abrir o editor. */
const VERSAO_SISTEMA = '4.53.0';
const PASTA_BACKUPS_SISTEMA_ = 'Backups Sistema Frota';
const PREFIXO_BACKUP_SISTEMA_ = 'Sistema_Frota_BACKUP_';
const MAX_BACKUPS_SISTEMA_ = 30;
const HORA_BACKUP_AUTOMATICO_ = 3; // gatilho roda dentro da janela das 03h
const FUNCAO_BACKUP_AUTOMATICO_ = 'backupAutomaticoDiario_';
const FUNCAO_AUDITORIA_EDICAO_ = 'auditoriaEdicaoInstalavel_';
const FUNCAO_FLUSH_LOGINS_ = 'processarLoginsPendentesAgendado_';
const FUNCAO_AQUECER_CACHES_ = 'aquecerCachesAgendado_';

// ==========================================================================
// 01_Utils.gs
// ==========================================================================

/**
 * Funcoes de apoio usadas por todos os modulos.
 */

/**
 * A planilha do sistema.
 * Dentro da planilha, é a ativa. No app da web não existe planilha "ativa"
 * em alguns cenários de implantação, então caímos no ID gravado na instalação.
 */
let SS_EXEC_CACHE_ = null;
let TZ_EXEC_CACHE_ = null;
let PARAM_EXEC_CACHE_ = null;
let VEICULOS_EXEC_CACHE_ = null;
let CENTROS_EXEC_CACHE_ = null;

// Caches entre execuções do Web App. Evitam abrir a planilha em todo refresh.
const CACHE_BOOTSTRAP_META_ = 'BOOTSTRAP_META_V47';
// TTLs alongados na V4.8.7 junto com o gatilho de aquecimento: sem quem reaqueca,
// TTL longo so adia o erro de cache; COM o gatilho de 5 min, ele garante que a
// entrada nunca vence entre uma passagem e outra.
const CACHE_BOOTSTRAP_META_SEGUNDOS_ = 900; // 15 min (gatilho reaquece a cada 5)
const CACHE_USUARIO_ACESSO_PREFIXO_ = 'USER_ACL_V46_';
const CACHE_USUARIO_ACESSO_SEGUNDOS_ = 60;  // alteração de acesso propaga em até 1 min
const CACHE_USUARIO_LOGIN_PREFIXO_ = 'USER_AUTH_V46_';
const CACHE_USUARIO_LOGIN_SEGUNDOS_ = 180; // evita reler Usuários durante logins próximos
const PREFIXO_LOG_LOGIN_PENDENTE_ = 'LOGIN_PEND_V46_';
let ULTIMO_USUARIO_CACHE_HIT_ = false;
let ULTIMO_LOGIN_CACHE_HIT_ = false;
let ULTIMO_META_CACHE_HIT_ = false;

function ss_() {
  if (SS_EXEC_CACHE_) return SS_EXEC_CACHE_;
  const ativa = SpreadsheetApp.getActiveSpreadsheet();
  if (ativa) {
    SS_EXEC_CACHE_ = ativa;
    return SS_EXEC_CACHE_;
  }
  const id = PropertiesService.getScriptProperties().getProperty('PLANILHA_ID');
  if (!id) {
    throw new Error(
      'Planilha não identificada. Abra a planilha e rode ' +
      '"Instalar / atualizar sistema" uma vez antes de publicar o app da web.');
  }
  SS_EXEC_CACHE_ = SpreadsheetApp.openById(id);
  return SS_EXEC_CACHE_;
}

function timezone_() {
  if (!TZ_EXEC_CACHE_) TZ_EXEC_CACHE_ = ss_().getSpreadsheetTimeZone();
  return TZ_EXEC_CACHE_;
}

/** Guarda o ID da planilha para o app da web conseguir achá-la. */
function registrarPlanilha_() {
  const ativa = SpreadsheetApp.getActiveSpreadsheet();
  if (ativa) {
    PropertiesService.getScriptProperties().setProperty('PLANILHA_ID', ativa.getId());
  }
}

/** Devolve a aba pelo nome, criando se necessario. */
function aba_(nome, criarSeFaltar) {
  const planilha = ss_();
  let sheet = planilha.getSheetByName(nome);
  if (!sheet && criarSeFaltar) {
    sheet = planilha.insertSheet(nome);
  }
  if (!sheet) {
    throw new Error('Aba "' + nome + '" não encontrada. Rode "Instalar / atualizar sistema".');
  }
  return sheet;
}

/** Migra o nome antigo da conferência sem perder conteúdo. */
function garantirAbaPendencias_(criarSeFaltar) {
  const planilha = ss_();
  let atual = planilha.getSheetByName(ABAS.CONFERENCIA);
  if (atual) return atual;
  const antiga = planilha.getSheetByName('Conferência Migração');
  if (antiga) {
    antiga.setName(ABAS.CONFERENCIA);
    return antiga;
  }
  if (criarSeFaltar) return planilha.insertSheet(ABAS.CONFERENCIA);
  return null;
}

/** Referencia de aba pronta para uso em fórmula (com aspas por causa dos acentos). */
function ref_(nome) {
  return "'" + nome + "'";
}

// ------------------------------------------------- separador das fórmulas
//
// Numa planilha em português o separador de argumentos é ";", não ",". Escrever
// "=SUM(A1,B1)" numa planilha pt-BR não dá erro de cálculo: dá erro de LEITURA,
// e a célula inteira vira #ERROR!. Como o Apps Script grava a fórmula como texto,
// sem traduzir, todo o sistema escreve com vírgula e converte na hora de gravar.

let SEPARADOR_CACHE = null;

/**
 * Descobre o separador desta planilha na prática: grava "=SUM(1,1)" numa aba
 * temporária e vê se o resultado é 2. Mais confiável do que manter uma lista de
 * locales — quem manda é o comportamento real do arquivo.
 */
function detectarSeparador_() {
  const planilha = ss_();
  let separador = ';';
  let temp = null;
  try {
    temp = planilha.insertSheet('__teste_separador__');
    temp.getRange('A1').setFormula('=SUM(1,1)');  // separador-ok: é a sonda
    SpreadsheetApp.flush();
    if (Number(temp.getRange('A1').getValue()) === 2) separador = ',';
  } catch (erro) {
    separador = ';';
  } finally {
    if (temp) planilha.deleteSheet(temp);
  }
  PropertiesService.getDocumentProperties().setProperty('SEPARADOR_FORMULA', separador);
  SEPARADOR_CACHE = separador;
  return separador;
}

function separadorFormula_() {
  if (SEPARADOR_CACHE) return SEPARADOR_CACHE;
  const salvo = PropertiesService.getDocumentProperties().getProperty('SEPARADOR_FORMULA');
  if (salvo) {
    SEPARADOR_CACHE = salvo;
    return salvo;
  }
  return detectarSeparador_();
}

/**
 * Troca as vírgulas que separam argumentos por ponto e vírgula, deixando
 * intactas as que estão dentro de texto — o "select A, B" de uma QUERY e o
 * "DEPÓSITO,EMPILHADEIRAS" de um parâmetro precisam continuar com vírgula.
 */
function adaptarSeparadores_(formula) {
  let saida = '';
  let emAspasDuplas = false;
  let emAspasSimples = false;

  for (let i = 0; i < formula.length; i++) {
    const c = formula[i];

    if (emAspasDuplas) {
      // "" é a forma de escapar aspas dentro de texto no Sheets
      if (c === '"' && formula[i + 1] === '"') { saida += '""'; i++; continue; }
      if (c === '"') emAspasDuplas = false;
      saida += c;
      continue;
    }
    if (emAspasSimples) {
      if (c === "'") emAspasSimples = false;
      saida += c;
      continue;
    }
    if (c === '"') { emAspasDuplas = true; saida += c; continue; }
    if (c === "'") { emAspasSimples = true; saida += c; continue; }

    saida += c === ',' ? ';' : c;
  }
  return saida;
}

/** Prepara uma fórmula para gravação nesta planilha. */
function fx_(formula) {
  return separadorFormula_() === ',' ? formula : adaptarSeparadores_(formula);
}

// ------------------------------------------------- datas dentro de fórmula
//
// TEXT(data;"yyyy-mm-dd") depende do idioma: em português o código do ano é
// "aaaa", não "yyyy". O sintoma é pior que o do separador, porque não dá erro —
// devolve texto errado em silêncio, e a coluna Período (que é DADO, não enfeite)
// sai furada. Montar a data juntando YEAR/MONTH/DAY não depende de idioma nenhum.

function doisDigitos_(expressao) {
  return 'RIGHT("0"&' + expressao + ',2)';
}

/** dd/mm/aaaa — para títulos e mensagens. */
function dataBR_(referencia) {
  return doisDigitos_('DAY(' + referencia + ')') + '&"/"&' +
    doisDigitos_('MONTH(' + referencia + ')') + '&"/"&YEAR(' + referencia + ')';
}

/** aaaa-mm-dd — formato que o literal `date` da QUERY exige. */
function dataIso_(referencia) {
  return 'YEAR(' + referencia + ')&"-"&' +
    doisDigitos_('MONTH(' + referencia + ')') + '&"-"&' +
    doisDigitos_('DAY(' + referencia + ')');
}

/** aaaa-mm — chave de competência. */
function mesIso_(referencia) {
  return 'YEAR(' + referencia + ')&"-"&' + doisDigitos_('MONTH(' + referencia + ')');
}

/** dd/mm/aaaa hh:mm — carimbo de quando o relatório foi gerado. */
function dataHoraBR_(referencia) {
  return dataBR_(referencia) + '&" "&' + doisDigitos_('HOUR(' + referencia + ')') +
    '&":"&' + doisDigitos_('MINUTE(' + referencia + ')');
}

function toast_(mensagem, titulo) {
  ss_().toast(mensagem, titulo || 'Sistema de Frota', 6);
}

function alerta_(titulo, mensagem) {
  SpreadsheetApp.getUi().alert(titulo, mensagem, SpreadsheetApp.getUi().ButtonSet.OK);
}

/** Lê um parâmetro da aba Parâmetros pelo nome. */
function parametrosExecucao_() {
  if (PARAM_EXEC_CACHE_) return PARAM_EXEC_CACHE_;
  const sheet = aba_(ABAS.PARAMETROS);
  const linhas = Math.max(sheet.getLastRow() - LINHA_PARAM_INICIAL + 1, 1);
  const dados = sheet.getRange(LINHA_PARAM_INICIAL, 1, linhas, 2).getValues();
  const mapa = {};
  dados.forEach(function (linha) {
    const chave = String(linha[0] == null ? '' : linha[0]).trim();
    if (chave) mapa[chave] = linha[1];
  });
  PARAM_EXEC_CACHE_ = mapa;
  return PARAM_EXEC_CACHE_;
}

function param_(nome) {
  exigirExecucaoLeitura_();
  const mapa = parametrosExecucao_();
  if (Object.prototype.hasOwnProperty.call(mapa, nome)) return mapa[nome];
  throw new Error('Parâmetro "' + nome + '" não encontrado na aba ' + ABAS.PARAMETROS + '.');
}

function gravarParam_(nome, valor) {
  exigirExecucaoMutacao_();
  const sheet = aba_(ABAS.PARAMETROS);
  const total = Math.max(sheet.getLastRow() - LINHA_PARAM_INICIAL + 1, 1);
  const intervalo = sheet.getRange(LINHA_PARAM_INICIAL, 1, total, 2);
  const dados = intervalo.getValues();
  for (let i = 0; i < dados.length; i++) {
    if (String(dados[i][0]).trim() === nome) {
      const celula = sheet.getRange(LINHA_PARAM_INICIAL + i, 2);
      // A competência é texto: sem o formato '@' o Sheets converte "2026-08" em data.
      if (nome === 'MES_REFERENCIA') celula.setNumberFormat('@');
      celula.setValue(valor);
      PARAM_EXEC_CACHE_ = null;
      CORTE_COMPETENCIA_EXEC_ = null;
      if (nome === 'MES_REFERENCIA') aplicarPeriodoNaPlanilha_();
      invalidarCacheInicio_();
      return;
    }
  }
  throw new Error('Parâmetro "' + nome + '" não existe.');
}

/**
 * Normaliza a competência para AAAA-MM.
 * Aceita texto ("2026-07") e também uma Date devolvida pelo Google Sheets.
 */
/** Competência que contém a data atual segundo a regra operacional 26→25. */
function mesReferenciaSugeridoHoje_() {
  const agora = new Date();
  const partes = Utilities.formatDate(agora, timezone_(), 'yyyy-MM-dd').split('-').map(Number);
  let ano = partes[0], mes = partes[1];
  if (partes[2] >= 26) { mes++; if (mes > 12) { mes = 1; ano++; } }
  return ano + '-' + ('0' + mes).slice(-2);
}

function normalizarMesReferencia_(mesRef) {
  if (Object.prototype.toString.call(mesRef) === '[object Date]' && !isNaN(mesRef.getTime())) {
    return Utilities.formatDate(mesRef, ss_().getSpreadsheetTimeZone(), 'yyyy-MM');
  }

  const texto = String(mesRef == null ? '' : mesRef).trim();

  // V4.48.1: com formato de TEXTO sobre um valor que o Sheets ja havia convertido
  // em data, a celula nao devolve Date — devolve o NUMERO DE SERIE (46357 =
  // 01/12/2026), e era isso que aparecia no erro "MES_REFERENCIA invalido".
  // Converter de volta e o que deixa a planilha se recuperar sozinha, sem o
  // usuario ter que adivinhar o que digitar.
  const serie = /^\d+([.,]\d+)?$/.test(texto) ? Number(texto.replace(',', '.')) : NaN;
  if (isFinite(serie) && serie >= SERIE_DATA_MINIMA_ && serie <= SERIE_DATA_MAXIMA_) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(serie) * 86400000);
    return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2);
  }
  const m = /^(\d{4})-(\d{1,2})$/.exec(texto);
  if (m) {
    const ano = Number(m[1]);
    const mes = Number(m[2]);
    if (mes >= 1 && mes <= 12) return ano + '-' + ('0' + mes).slice(-2);
  }

  // Também aceita dd/mm/aaaa caso a célula tenha sido convertida para texto de data.
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(texto);
  if (br) {
    const mes = Number(br[2]);
    const ano = Number(br[3]);
    if (mes >= 1 && mes <= 12) return ano + '-' + ('0' + mes).slice(-2);
  }

  // V4.8: uma competência gravada numa célula SEM formato texto vira data, e ao ser
  // lida como texto chega assim: "Wed Jul 01 2026 04:00:00 GMT-0300 (...)". Foi o que
  // produziu a linha e a aba "Fechado Wed Jul 01 2026..." no Histórico.
  if (/^[A-Za-z]{3} [A-Za-z]{3} \d{1,2} \d{4}/.test(texto)) {
    const d = new Date(texto);
    if (!isNaN(d.getTime())) return Utilities.formatDate(d, timezone_(), 'yyyy-MM');
  }

  throw new Error('MES_REFERENCIA inválido: "' + texto + '". Use o formato AAAA-MM, por exemplo 2026-07.');
}

/**
 * Regra fixa do sistema: a competência termina no dia 25.
 * Ex.: 2026-07 = 26/06/2026 até 25/07/2026.
 */
/**
 * Dia de corte do período (V4.7.2 — antes era 25, fixo no código).
 *
 * DIA_FIM_PERIODO é a ÚNICA fonte da verdade. DIA_INICIO_PERIODO passa a ser
 * derivado (corte + 1) e só existe para leitura: dois parâmetros independentes
 * permitiriam gravar início 10 com fim 25, e aí o período teria buraco ou
 * sobreposição sem ninguém perceber.
 *
 * corte >= 28 significa MÊS CIVIL (dia 1 ao último dia do mês de referência).
 * Sem isso, um corte de 29 ou 30 pediria um dia que fevereiro não tem.
 */
const DIA_CORTE_PADRAO_ = 25;
const DIA_CORTE_MES_CIVIL_ = 28;

function diaCortePeriodo_() {
  let corte;
  try {
    corte = Number(param_('DIA_FIM_PERIODO'));
  } catch (e) {
    // Durante a instalação a aba Parâmetros pode ainda não existir.
    corte = DIA_CORTE_PADRAO_;
  }
  if (!isFinite(corte)) corte = DIA_CORTE_PADRAO_;
  corte = Math.floor(corte);
  if (corte < 1) corte = 1;
  if (corte > 31) corte = 31;
  return corte;
}

function ehMesCivil_(corte) {
  return (corte === undefined ? diaCortePeriodo_() : corte) >= DIA_CORTE_MES_CIVIL_;
}

/** Primeiro dia do período, para exibição. Derivado, nunca gravado. */
function diaInicioPeriodo_() {
  const corte = diaCortePeriodo_();
  return ehMesCivil_(corte) ? 1 : corte + 1;
}

/**
 * Quais competencias JA FECHADAS mudam de composicao se o dia de corte mudar.
 *
 * Mudar o corte reescreve a competencia de toda a base — inclusive a de meses
 * que ja foram fechados, com hash de integridade gravado. Nao e proibido, e as
 * vezes e exatamente o que se quer (o usuario trocou para mes civil, dia 1 ao
 * ultimo dia). O que nao pode e acontecer em silencio: a Auditoria vai apontar
 * divergencia de hash depois, e tres meses adiante ninguem lembra por que.
 *
 * Mede antes de mexer: quantos lancamentos trocam de mes, e quais dos meses
 * fechados deixam de bater.
 */
function impactoDoCorteNosFechados_(corteNovo) {
  const fechados = {};
  try {
    const hist = ss_().getSheetByName(ABAS.HISTORICO);
    if (hist && hist.getLastRow() >= 2) {
      hist.getRange(2, 1, hist.getLastRow() - 1, 1).getValues().forEach(function (l) {
        try { fechados[normalizarMesReferencia_(l[0])] = true; } catch (e) {}
      });
    }
  } catch (e) { return { movidos: 0, fechadosAfetados: [] }; }
  if (!Object.keys(fechados).length) return { movidos: 0, fechadosAfetados: [] };

  const corteNovoSan = Math.max(1, Math.min(31, Math.floor(Number(corteNovo) || 0)));
  const civilNovo = corteNovoSan >= DIA_CORTE_MES_CIVIL_;
  function competenciaCom(data, corte, civil) {
    let ano = data.getFullYear(), mes = data.getMonth() + 1;
    if (!civil && data.getDate() > corte) { mes++; if (mes > 12) { mes = 1; ano++; } }
    return ano + '-' + ('0' + mes).slice(-2);
  }
  const mexidos = {};
  let movidos = 0;
  lerLancamentos_().forEach(function (l) {
    const data = l[L_.DATA];
    if (!ehDataReal_(data)) return;
    const antes = mesCompetenciaDaData_(data);
    const depois = competenciaCom(data, corteNovoSan, civilNovo);
    if (antes === depois) return;
    movidos++;
    if (fechados[antes]) mexidos[antes] = (mexidos[antes] || 0) + 1;
    if (fechados[depois]) mexidos[depois] = (mexidos[depois] || 0) + 1;
  });
  return {
    movidos: movidos,
    fechadosAfetados: Object.keys(mexidos).sort().map(function (m) {
      return { mes: m, lancamentos: mexidos[m] };
    }),
  };
}

function periodoDoMes_(mesRef) {
  const normalizado = normalizarMesReferencia_(mesRef);
  const livre = periodoLivreAtivo_(normalizado);
  if (livre) return { inicio: livre.inicio, fim: livre.fim, mesRef: normalizado, corte: diaCortePeriodo_(), livre: true };
  const partes = normalizado.split('-');
  const ano = Number(partes[0]);
  const mes = Number(partes[1]);
  const corte = diaCortePeriodo_();

  if (ehMesCivil_(corte)) {
    // dia 0 do mês seguinte = último dia do mês, sem tabela de 28/30/31.
    const inicioCivil = new Date(ano, mes - 1, 1, 0, 0, 0, 0);
    const fimCivil = new Date(ano, mes, 0, 23, 59, 59, 999);
    return { inicio: inicioCivil, fim: fimCivil, mesRef: normalizado, corte: corte };
  }

  const inicio = new Date(ano, mes - 2, corte + 1, 0, 0, 0, 0);
  const fim = new Date(ano, mes - 1, corte, 23, 59, 59, 999);
  return { inicio: inicio, fim: fim, mesRef: normalizado, corte: corte };
}

function periodoAtual_() {
  return periodoDoMes_(param_('MES_REFERENCIA'));
}

// ----------------------------------------------------- período com datas livres (V4.8)
/**
 * O ADMIN pode definir a data inicial e a final do período aberto livremente, sem
 * seguir o dia de corte. Fica guardado junto com a competência a que se refere: se a
 * competência mudar (fechamento, reabertura, troca manual), as datas livres deixam de
 * valer sozinhas e o período volta a seguir o dia de corte.
 */
const PROP_PERIODO_LIVRE_ = 'PERIODO_LIVRE_V48';
let PERIODO_LIVRE_EXEC_ = undefined;

function lerPeriodoLivre_() {
  if (PERIODO_LIVRE_EXEC_ !== undefined) return PERIODO_LIVRE_EXEC_;
  PERIODO_LIVRE_EXEC_ = null;
  try {
    const bruto = PropertiesService.getDocumentProperties().getProperty(PROP_PERIODO_LIVRE_);
    if (bruto) {
      const o = JSON.parse(bruto);
      const ini = parseDataIsoEstrita_(o.inicio), fim = parseDataIsoEstrita_(o.fim);
      if (o.mes && ini && fim) {
        PERIODO_LIVRE_EXEC_ = {
          mes: o.mes,
          inicio: new Date(ini.getFullYear(), ini.getMonth(), ini.getDate(), 0, 0, 0, 0),
          fim: new Date(fim.getFullYear(), fim.getMonth(), fim.getDate(), 23, 59, 59, 999),
        };
      }
    }
  } catch (e) { PERIODO_LIVRE_EXEC_ = null; }
  return PERIODO_LIVRE_EXEC_;
}

/** Período livre em vigor para a competência informada (ou null). */
function periodoLivreAtivo_(mesRef) {
  const livre = lerPeriodoLivre_();
  return livre && mesRef && livre.mes === mesRef ? livre : null;
}

function gravarPeriodoLivre_(mes, inicio, fim) {
  const iso = function (d) { return Utilities.formatDate(d, timezone_(), 'yyyy-MM-dd'); };
  PropertiesService.getDocumentProperties().setProperty(PROP_PERIODO_LIVRE_,
    JSON.stringify({ mes: mes, inicio: iso(inicio), fim: iso(fim) }));
  PERIODO_LIVRE_EXEC_ = undefined;
  CORTE_COMPETENCIA_EXEC_ = null;
}

function limparPeriodoLivre_() {
  PropertiesService.getDocumentProperties().deleteProperty(PROP_PERIODO_LIVRE_);
  PERIODO_LIVRE_EXEC_ = undefined;
  CORTE_COMPETENCIA_EXEC_ = null;
}

/**
 * Define o período aberto com datas livres. A competência (nome do mês nos relatórios)
 * é o mês da data final. Uso interno: quem chama já validou o perfil ADMIN.
 */
function definirPeriodoLivre_(inicioIso, fimIso) {
  const ini = parseDataIsoEstrita_(inicioIso);
  const fim = parseDataIsoEstrita_(fimIso);
  if (!ini || !fim) return { ok: false, mensagem: 'Informe a data inicial e a data final do período.' };
  if (ini > fim) return { ok: false, mensagem: 'A data inicial precisa ser anterior (ou igual) à data final.' };
  const dias = Math.round((fim - ini) / 86400000) + 1;
  if (dias > 92) return { ok: false, mensagem: 'O período pode ter no máximo 92 dias (3 meses). Foram informados ' + dias + '.' };
  const mes = Utilities.formatDate(fim, timezone_(), 'yyyy-MM');
  const anterior = normalizarMesReferencia_(param_('MES_REFERENCIA'));
  gravarPeriodoLivre_(mes, ini, fim);
  const contexto = CONTEXTO_SISTEMA_INTERNO_;
  CONTEXTO_SISTEMA_INTERNO_ = true;
  try {
    gravarParam_('MES_REFERENCIA', mes);   // também sincroniza as células do período
    reconstruirRelatorios_();
    montarCentralOperacional_();
  } finally { CONTEXTO_SISTEMA_INTERNO_ = contexto; }
  invalidarCacheInicio_();
  const p = periodoAtual_();
  registrarLog_('Período com datas livres', anterior + ' -> ' + mes + ' • ' + formatarData_(p.inicio) + ' a ' + formatarData_(p.fim));
  return {
    ok: true, recarregar: true,
    mensagem: 'Período aberto: ' + formatarData_(p.inicio) + ' a ' + formatarData_(p.fim) +
      ' (competência ' + nomeDoMes_(mes) + '). Lançamentos agora aceitam datas nesse intervalo e os relatórios foram recalculados.' +
      (ss_().getSheetByName('Fechado ' + mes) ? ' Atenção: ' + nomeDoMes_(mes) + ' já tinha sido fechado.' : ''),
  };
}

/** Volta o período aberto a seguir o dia de corte (26 a 25, ou o configurado). */
function voltarPeriodoPadrao_() {
  limparPeriodoLivre_();
  const contexto = CONTEXTO_SISTEMA_INTERNO_;
  CONTEXTO_SISTEMA_INTERNO_ = true;
  try {
    aplicarPeriodoNaPlanilha_();
    reconstruirRelatorios_();
    montarCentralOperacional_();
  } finally { CONTEXTO_SISTEMA_INTERNO_ = contexto; }
  invalidarCacheInicio_();
  const p = periodoAtual_();
  registrarLog_('Período padrão restaurado', formatarData_(p.inicio) + ' a ' + formatarData_(p.fim));
  return { ok: true, recarregar: true, mensagem: 'Período voltou ao padrão: ' + formatarData_(p.inicio) + ' a ' + formatarData_(p.fim) + '.' };
}

function webPeriodo(token) {
  exigirPerfilToken_(token, PERFIS_ACESSO);
  const mes = normalizarMesReferencia_(param_('MES_REFERENCIA'));
  const p = periodoAtual_();
  const iso = function (d) { return Utilities.formatDate(d, timezone_(), 'yyyy-MM-dd'); };
  return { mes: mes, mesExtenso: nomeDoMes_(mes), inicio: iso(p.inicio), fim: iso(p.fim),
    livre: !!periodoLivreAtivo_(mes), corte: diaCortePeriodo_() };
}

function webDefinirPeriodoLivre(token, inicioIso, fimIso) {
  autorizarContextoWeb_(token, 'ADMIN');
  return definirPeriodoLivre_(inicioIso, fimIso);
}

function webVoltarPeriodoPadrao(token) {
  autorizarContextoWeb_(token, 'ADMIN');
  return voltarPeriodoPadrao_();
}

/** "2026-07" -> "JULHO/2026" */
function nomeDoMes_(mesRef) {
  const meses = ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO',
    'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];
  const normalizado = normalizarMesReferencia_(mesRef);
  const partes = normalizado.split('-');
  return meses[Number(partes[1]) - 1] + '/' + partes[0];
}

function formatarData_(data) {
  if (!(data instanceof Date) || isNaN(data.getTime())) return '';
  return Utilities.formatDate(data, timezone_(), 'dd/MM/yyyy');
}


/** Converte AAAA-MM-DD sem aceitar normalização silenciosa (ex.: 31/02 -> março). */
function parseDataIsoEstrita_(valor) {
  if (valor instanceof Date && !isNaN(valor.getTime())) {
    return new Date(valor.getFullYear(), valor.getMonth(), valor.getDate(), 12, 0, 0, 0);
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(valor || '').trim());
  if (!m) return null;
  const ano=Number(m[1]), mes=Number(m[2]), dia=Number(m[3]);
  const d=new Date(ano,mes-1,dia,12,0,0,0);
  if (d.getFullYear()!==ano || d.getMonth()!==mes-1 || d.getDate()!==dia) return null;
  return d;
}

/** Normaliza placa/ID: maiúsculas, um espaço só, sem hífen. */
function normalizaPlaca_(valor) {
  return String(valor == null ? '' : valor)
    .toUpperCase()
    .replace(/\s*-\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Última linha realmente ocupada por um lançamento, usando a coluna Placa e ignorando spills de ARRAYFORMULA. */
/**
 * Ultima linha com dado numa coluna — com a guarda que o Ctrl+Seta exige.
 *
 * `getNextDataCell(UP)` a partir de uma celula CHEIA sobe para o TOPO do
 * bloco contiguo, nao para a ultima linha com dado. Quando a aba enche ate a
 * ultima linha, isso devolvia uma linha la em cima, e o lancamento seguinte
 * era gravado POR CIMA de um existente — com o sistema dizendo "gravado".
 * Sumiam DOIS de uma vez: o novo, que nunca aparecia, e o antigo, que foi
 * sobrescrito.
 *
 * A guarda ja existia em `garantirCapacidadeLancamentosBase_` e faltava nos
 * outros dois lugares que fazem a mesma pergunta. E o defeito que mais voltou
 * neste projeto: um lado do contrato certo e os outros nao. Agora ha um dono.
 */
function ultimaLinhaComDado_(sheet, coluna) {
  if (!sheet) return 1;
  const max = sheet.getMaxRows();
  if (max < 2) return 1;
  const celula = sheet.getRange(max, coluna);
  const valor = celula.getValue();
  if (String(valor === null || valor === undefined ? '' : valor).trim() !== '') return max;
  try {
    return Math.max(1, celula.getNextDataCell(SpreadsheetApp.Direction.UP).getRow());
  } catch (e) {
    return sheet.getLastRow();
  }
}

function ultimaLinhaLancamentoReal_() {
  const linha = ultimaLinhaComDado_(ss_().getSheetByName(ABAS.LANCAMENTOS), COL_LANC.PLACA);
  return linha >= 2 ? linha : 1;
}

function quantidadeLancamentosReais_() {
  return Math.max(ultimaLinhaLancamentoReal_() - 1, 0);
}

function proximaLinhaLancamento_() {
  return Math.max(2, ultimaLinhaLancamentoReal_() + 1);
}

/**
 * A linha onde gravar — exigindo que ela esteja VAZIA.
 *
 * `proximaLinhaLancamento_` calcula a partir da ultima linha com placa. Esse
 * calculo ja errou uma vez (V4.40.2, a armadilha do Ctrl+Seta) e o resultado
 * foi gravar POR CIMA de um lancamento existente, com mensagem de "gravado":
 * sumiam dois, o novo e o antigo.
 *
 * Reler a linha depois de escrever NAO pega esse caso — ela contem o que
 * acabamos de escrever. A unica pergunta que pega e feita ANTES: a linha de
 * destino esta livre? Se nao estiver, qualquer que seja o motivo (calculo
 * errado, linha oculta por filtro, dado colado a mao), procuramos a primeira
 * livre adiante em vez de apagar o que esta la.
 *
 * Custa UMA leitura de uma coluna, e e a diferenca entre perder um
 * lancamento em silencio e nao perder.
 */
const JANELA_LINHA_LIVRE_ = 500;

/**
 * Onde cabe um BLOCO de `quantas` linhas livres seguidas.
 *
 * Generaliza a guarda de uma linha so (V4.40.3). O calculo da linha ja errou
 * duas vezes neste projeto, e nos caminhos que gravam em BLOCO — depreciacao
 * do mes, 12 parcelas de IPVA, importacao — um erro nao apaga um lancamento:
 * apaga N de uma vez, em silencio.
 *
 * Quando falta grade, CRESCE em vez de estourar: recusar um lancamento porque
 * a aba chegou ao fim e transformar um problema de capacidade em perda de
 * trabalho de quem esta lancando.
 */
function linhasLivresParaLancamentos_(sheet, quantas) {
  const n = Math.max(1, Math.floor(Number(quantas) || 1));
  const candidata = Math.max(2, proximaLinhaLancamento_());
  let max = sheet.getMaxRows();
  if (candidata + n - 1 > max) {
    // A capacidade tem dono proprio (formulas, formatos, propriedade). Se ele
    // falhar, cai no erro 'cheia' — nunca em gravar fora da grade.
    try { garantirCapacidadeLancamentos_(candidata + n); } catch (e) {
      registrarLog_('Capacidade de lançamentos', 'não consegui ampliar: ' + e.message);
    }
    max = sheet.getMaxRows();
  }
  if (candidata + n - 1 > max) return { erro: 'cheia', candidata: candidata, max: max, quantas: n };
  const janela = Math.min(JANELA_LINHA_LIVRE_ + n, max - candidata + 1);
  const placas = sheet.getRange(candidata, COL_LANC.PLACA, janela, 1).getValues();
  let seguidas = 0;
  for (let i = 0; i < janela; i++) {
    const vazia = String(placas[i][0] == null ? '' : placas[i][0]).trim() === '';
    seguidas = vazia ? seguidas + 1 : 0;
    if (seguidas === n) {
      const inicio = candidata + i - n + 1;
      return { linha: inicio, pulou: inicio - candidata, candidata: candidata, quantas: n };
    }
  }
  return { erro: 'ocupada', candidata: candidata, max: max, quantas: n, janela: janela };
}

/** A guarda de uma linha so, que e o caso do formulario. */
function linhaLivreParaLancamento_(sheet) {
  return linhasLivresParaLancamentos_(sheet, 1);
}

/** A recusa em texto, igual para quem grava uma linha e para quem grava mil. */
function textoRecusaGravacao_(destino) {
  return destino.erro === 'cheia'
    ? 'A aba "' + ABAS.LANCAMENTOS + '" chegou ao fim da grade (precisava da linha ' +
      (destino.candidata + destino.quantas - 1) + ' de ' + destino.max + ') e não consegui ' +
      'ampliá-la. Rode "Instalar / atualizar sistema" e tente de novo. NADA foi gravado.'
    : 'Não achei ' + (destino.quantas > 1 ? destino.quantas + ' linhas livres seguidas' : 'linha livre') +
      ' na aba "' + ABAS.LANCAMENTOS + '" a partir da linha ' + destino.candidata +
      '. NADA foi gravado — gravar ali apagaria lançamento existente. Rode ' +
      '"Instalar / atualizar sistema" e me mostre esta mensagem.';
}

/**
 * O ÚNICO lugar do sistema que escreve linha de lançamento.
 *
 * Antes eram cinco: o formulario, a depreciacao do mes, as 12 parcelas de
 * IPVA, o importador e o desfazer da correcao. So o primeiro tinha a guarda de
 * linha livre e a releitura — justamente o que erra mais BARATO, uma linha por
 * vez. Os outros quatro gravavam em bloco, sem guarda e sem conferencia.
 *
 * Tres coisas que so existem porque este dono e unico:
 *
 *  - a linha vai COMPLETA (A..I e K..O). Os blocos antigos escreviam ate a
 *    coluna I e o ID: as colunas L..O — natureza, detalhe, fornecedor e TIPO
 *    DE ABASTECIMENTO — ficavam com o conteudo do lancamento anterior se a
 *    linha estivesse ocupada. Linha meio nova, meio velha, com o campo que
 *    decide se o litro saiu do tanque herdado de outro lancamento;
 *  - a releitura vale para todas as linhas do bloco, nao so para a primeira;
 *  - o CACHE de lancamentos da execucao cai aqui. Quem le os lancamentos antes
 *    de gravar (`estadoTanque_`, no abastecimento interno) deixava o cache
 *    velho na memoria, e o `atualizarResumoPlacaSeguro_` logo adiante
 *    recalculava a linha do veiculo SEM o lancamento recem-gravado — e
 *    gravava isso no Resumo. A aba Lancamentos ficava certa e o Resumo, o
 *    Dashboard e o rateio ficavam sem o valor. Era o "diz gravado e nao
 *    aparece" que sobrou depois da V4.41.
 */
function gravarBlocoLancamentos_(sheet, linhas, opcoes) {
  const op = opcoes || {};
  if (!linhas || !linhas.length) return { ok: true, linha: 0, gravadas: 0, pulou: 0 };
  const completas = linhas.map(function (l) {
    const nova = new Array(TOTAL_COL_LANC).fill('');
    for (let c = 0; c < TOTAL_COL_LANC; c++) {
      if (c === L_.PERIODO) continue;   // coluna J e formula: nao se escreve nela
      const v = l[c];
      nova[c] = (v === undefined || v === null) ? '' : v;
    }
    return nova;
  });
  const destino = linhasLivresParaLancamentos_(sheet, completas.length);
  if (destino.erro) return { ok: false, gravadas: 0, mensagem: textoRecusaGravacao_(destino) };
  const linha = destino.linha;
  const faixaEntrada = function () {
    return sheet.getRange(linha, 1, completas.length, COL_LANC.PERIODO - 1);
  };
  const faixaFinal = function () {
    return sheet.getRange(linha, COL_LANC.ID, completas.length, TOTAL_COL_LANC - COL_LANC.ID + 1);
  };
  try {
    faixaEntrada().setValues(completas.map(function (l) {
      return l.slice(0, COL_LANC.PERIODO - 1);
    }));
    faixaFinal().setValues(completas.map(function (l) {
      return l.slice(COL_LANC.ID - 1, TOTAL_COL_LANC);
    }));
    if (op.formatar === true) {
      sheet.getRange(linha, COL_LANC.ID, completas.length, 1).setNumberFormat('@');
      sheet.getRange(linha, COL_LANC.DATA, completas.length, 1).setNumberFormat('dd/mm/yyyy');
      sheet.getRange(linha, COL_LANC.VALOR, completas.length, 1).setNumberFormat('R$ #,##0.00');
    }
  } catch (erroGravacao) {
    // Nunca deixa linha pela metade na base.
    try { faixaEntrada().clearContent(); faixaFinal().clearContent(); } catch (e) {}
    invalidarCacheLancamentos_();
    return { ok: false, gravadas: 0, mensagem: 'Não foi possível gravar: ' + erroGravacao.message +
      ' NADA foi gravado. Rode "Instalar / atualizar sistema" na planilha e tente de novo.' };
  }

  // O cache cai ANTES da conferencia: quem ler os lancamentos daqui para a
  // frente nesta execucao tem de ver o que acabou de entrar.
  invalidarCacheLancamentos_();
  SpreadsheetApp.flush();
  const conferido = sheet.getRange(linha, 1, completas.length, TOTAL_COL_LANC).getValues();
  for (let i = 0; i < completas.length; i++) {
    const esperado = String(completas[i][L_.ID] || '').trim();
    const achado = String(conferido[i][L_.ID] || '').trim();
    if (achado !== esperado ||
        normalizaPlaca_(conferido[i][L_.PLACA]) !== normalizaPlaca_(completas[i][L_.PLACA])) {
      return {
        ok: false,
        linha: linha,
        gravadas: 0,
        mensagem: 'O sistema gravou na linha ' + (linha + i) + ' da aba "' + ABAS.LANCAMENTOS +
          '" e, ao reler, encontrou outra coisa (' +
          (String(conferido[i][L_.PLACA] || '').trim() || 'vazio') + ' / ' +
          (achado || 'sem ID') + '). O lançamento NÃO foi registrado. Rode ' +
          '"Instalar / atualizar sistema" e, se repetir, me mostre esta mensagem.',
      };
    }
  }
  if (destino.pulou > 0) {
    // Acontecer isto e sinal de que o calculo da ultima linha errou. Fica no
    // Log: sem registro, o defeito volta a ser invisivel.
    registrarLog_('Linha de gravação corrigida',
      'o cálculo apontou a linha ' + destino.candidata + ', que estava ocupada; gravei ' +
      completas.length + ' linha(s) a partir da ' + linha +
      ' (' + destino.pulou + ' linha(s) adiante)');
  }
  return { ok: true, linha: linha, gravadas: completas.length, pulou: destino.pulou };
}

/** Monta uma linha de lançamento completa a partir de um objeto por nome. */
function linhaLancamento_(campos) {
  const l = new Array(TOTAL_COL_LANC).fill('');
  Object.keys(campos || {}).forEach(function (nome) {
    if (L_[nome] === undefined) throw new Error('Campo de lançamento desconhecido: ' + nome);
    l[L_[nome]] = campos[nome];
  });
  return l;
}

// ------------------------------------------------- onde foi gravado? (V4.41)
/**
 * O diagnostico que fecha a duvida "o sistema diz gravado e nao aparece".
 *
 * Depois da V4.40.3 o servidor escreve, rele a linha e so entao diz "gravado".
 * Quando ele diz isso, o lancamento ESTA em alguma aba Lancamentos — mas ele
 * nao dizia em QUAL planilha nem em QUE linha, e sem essas duas informacoes a
 * pessoa nao tem como procurar. As tres causas que sobram sao todas visiveis
 * aqui:
 *
 * 1. Planilha diferente. O app da web abre a planilha por `PLANILHA_ID`
 *    (Propriedades do script). Quem faz uma COPIA da planilha leva o script e
 *    as propriedades junto: a copia continua escrevendo na ORIGINAL. O nome, o
 *    ID e o link ficam abaixo — se nao for a planilha que esta aberta, e isso.
 * 2. Linha longe. A gravacao vai depois da ultima linha com placa. Um dado
 *    solto na linha 9.000 (importacao antiga, teste, colagem) empurra todo
 *    lancamento novo para a linha 9.001 — ele esta la, abaixo de milhares de
 *    linhas vazias, e quem olha o fim dos dados nao ve nada.
 * 3. Filtro/classificacao na aba escondendo a linha nova.
 *
 * So LE. Nao conserta nada: limpar dado solto e decisao do usuario, com a
 * lista na frente (`sobrasAbaixoDosLancamentos_`).
 */
function diagnosticoGravacao_(idProcurado) {
  exigirExecucaoLeitura_();
  const planilha = ss_();
  let ativaId = '';
  try {
    const ativa = SpreadsheetApp.getActiveSpreadsheet();
    ativaId = ativa ? ativa.getId() : '';
  } catch (e) { ativaId = ''; }
  const guardado = String(
    PropertiesService.getScriptProperties().getProperty('PLANILHA_ID') || '');
  const sheet = aba_(ABAS.LANCAMENTOS);
  const maxLinhas = sheet.getMaxRows();
  const ultimaPlaca = ultimaLinhaLancamentoReal_();
  const quantasLinhas = ultimaPlaca >= 2 ? ultimaPlaca - 1 : 0;

  // Ultima linha com dado em QUALQUER coluna digitada (a J e formula). Se for
  // mais embaixo que a ultima com placa, existe dado solto — a causa 2.
  let ultimaQualquer = 1;
  let colunaDaUltima = 0;
  for (let c = 1; c <= TOTAL_COL_LANC; c++) {
    if (c === COL_LANC.PERIODO) continue;
    const l = ultimaLinhaRealPorColuna_(sheet, c);
    if (l > ultimaQualquer) { ultimaQualquer = l; colunaDaUltima = c; }
  }

  // Uma leitura so da faixa inteira: conta placas de verdade, acha buracos e
  // monta os ultimos lancamentos sem voltar na planilha.
  let comPlaca = 0;
  const ultimos = [];
  if (quantasLinhas > 0) {
    const faixa = sheet.getRange(2, 1, quantasLinhas, TOTAL_COL_LANC).getValues();
    for (let i = 0; i < faixa.length; i++) {
      if (String(faixa[i][L_.PLACA] == null ? '' : faixa[i][L_.PLACA]).trim() !== '') comPlaca++;
    }
    for (let i = faixa.length - 1; i >= 0 && ultimos.length < 8; i--) {
      const l = faixa[i];
      if (String(l[L_.PLACA] == null ? '' : l[L_.PLACA]).trim() === '') continue;
      ultimos.push({
        linha: i + 2,
        data: ehDataReal_(l[L_.DATA]) ? formatarData_(l[L_.DATA]) : String(l[L_.DATA] || ''),
        placa: String(l[L_.PLACA] || ''),
        tipo: String(l[L_.TIPO] || ''),
        litros: Number(l[L_.LITROS]) || 0,
        valor: Number(l[L_.VALOR]) || 0,
        id: String(l[L_.ID] || ''),
      });
    }
    if (idProcurado) {
      const alvo = String(idProcurado).trim().toUpperCase();
      for (let i = 0; i < faixa.length; i++) {
        if (String(faixa[i][L_.ID] || '').trim().toUpperCase() === alvo) {
          const l = faixa[i];
          return montarDiagnosticoGravacao_({
            planilha: planilha, ativaId: ativaId, guardado: guardado,
            maxLinhas: maxLinhas, ultimaPlaca: ultimaPlaca, ultimaQualquer: ultimaQualquer,
            colunaDaUltima: colunaDaUltima, comPlaca: comPlaca, ultimos: ultimos,
            procurado: {
              id: String(idProcurado).trim(), achado: true, linha: i + 2,
              placa: String(l[L_.PLACA] || ''), tipo: String(l[L_.TIPO] || ''),
              valor: Number(l[L_.VALOR]) || 0,
            },
          });
        }
      }
    }
  }
  return montarDiagnosticoGravacao_({
    planilha: planilha, ativaId: ativaId, guardado: guardado,
    maxLinhas: maxLinhas, ultimaPlaca: ultimaPlaca, ultimaQualquer: ultimaQualquer,
    colunaDaUltima: colunaDaUltima, comPlaca: comPlaca, ultimos: ultimos,
    procurado: idProcurado
      ? { id: String(idProcurado).trim(), achado: false, linha: 0 } : null,
  });
}

function montarDiagnosticoGravacao_(b) {
  const planilha = b.planilha;
  const copiaSuspeita = !!(b.ativaId && b.guardado && b.ativaId !== b.guardado);
  return {
    versao: VERSAO_SISTEMA,
    planilha: {
      nome: planilha.getName(),
      id: planilha.getId(),
      url: planilha.getUrl(),
      origem: b.ativaId ? 'planilha aberta' : 'PLANILHA_ID das propriedades do script',
      idGuardado: b.guardado,
      copiaSuspeita: copiaSuspeita,
    },
    aba: {
      nome: ABAS.LANCAMENTOS,
      grade: b.maxLinhas,
      ultimaLinhaComPlaca: b.ultimaPlaca,
      ultimaLinhaComQualquerDado: b.ultimaQualquer,
      colunaDoUltimoDado: b.colunaDaUltima ? nomeColunaLancamento_(b.colunaDaUltima) : '',
      lancamentos: b.comPlaca,
      linhasNoBloco: b.ultimaPlaca >= 2 ? b.ultimaPlaca - 1 : 0,
      proximaLinha: proximaLinhaLancamento_(),
      dadoSolto: b.ultimaQualquer > b.ultimaPlaca,
      buracos: Math.max((b.ultimaPlaca >= 2 ? b.ultimaPlaca - 1 : 0) - b.comPlaca, 0),
    },
    ultimos: b.ultimos,
    procurado: b.procurado,
  };
}

/** Rotulo da coluna de Lançamentos, para o diagnóstico falar em português. */
function nomeColunaLancamento_(coluna) {
  const nomes = Object.keys(COL_LANC);
  for (let i = 0; i < nomes.length; i++) {
    if (COL_LANC[nomes[i]] === coluna) {
      return nomes[i].toLowerCase().replace(/_/g, ' ') + ' (coluna ' + coluna + ')';
    }
  }
  return 'coluna ' + coluna;
}

/**
 * Dado solto ABAIXO do ultimo lancamento: linha com algo em alguma coluna e
 * sem placa. E o que empurra a gravacao para a linha 9.001 e faz o lancamento
 * novo "desaparecer". So lista — apagar e decisao de quem olha.
 */
function sobrasAbaixoDosLancamentos_() {
  exigirExecucaoLeitura_();
  const sheet = aba_(ABAS.LANCAMENTOS);
  const ultimaPlaca = ultimaLinhaLancamentoReal_();
  const inicio = Math.max(2, ultimaPlaca + 1);
  let fim = 1;
  for (let c = 1; c <= TOTAL_COL_LANC; c++) {
    if (c === COL_LANC.PERIODO) continue;
    const l = ultimaLinhaRealPorColuna_(sheet, c);
    if (l > fim) fim = l;
  }
  if (fim < inicio) return { linhas: [], inicio: inicio, fim: fim };
  const faixa = sheet.getRange(inicio, 1, fim - inicio + 1, TOTAL_COL_LANC).getValues();
  const linhas = [];
  faixa.forEach(function (l, i) {
    const conteudo = [];
    for (let c = 1; c <= TOTAL_COL_LANC; c++) {
      if (c === COL_LANC.PERIODO) continue;
      const v = l[c - 1];
      if (String(v == null ? '' : v).trim() !== '') {
        conteudo.push(nomeColunaLancamento_(c) + ' = ' + String(v).slice(0, 40));
      }
    }
    if (conteudo.length) linhas.push({ linha: inicio + i, conteudo: conteudo.join(' • ') });
  });
  return { linhas: linhas, inicio: inicio, fim: fim };
}

/** O diagnóstico em texto corrido, para o menu da planilha e para a tela. */
function textoDiagnosticoGravacao_(d) {
  const p = [];
  p.push('PLANILHA EM QUE O SISTEMA GRAVA');
  p.push('  ' + d.planilha.nome);
  p.push('  ' + d.planilha.url);
  p.push('  (identificada pela ' + d.planilha.origem + ')');
  if (d.planilha.copiaSuspeita) {
    p.push('  ⚠ A planilha ABERTA não é esta. O script guarda o ID ' +
      d.planilha.idGuardado + ', que é de outro arquivo — é o que acontece ' +
      'quando se faz uma CÓPIA da planilha: a cópia continua gravando na ' +
      'original. Rode "Instalar / atualizar sistema" nesta planilha para ' +
      'apontar o sistema para ela.');
  }
  p.push('');
  p.push('ABA "' + d.aba.nome + '"');
  p.push('  ' + numBR_(d.aba.lancamentos, 0) + ' lançamento(s)');
  p.push('  último na linha ' + d.aba.ultimaLinhaComPlaca +
    ' • próximo vai para a linha ' + d.aba.proximaLinha +
    ' • grade de ' + numBR_(d.aba.grade, 0) + ' linhas');
  if (d.aba.dadoSolto) {
    p.push('  ⚠ Existe dado solto até a linha ' + d.aba.ultimaLinhaComQualquerDado +
      ' (' + d.aba.colunaDoUltimoDado + '), abaixo do último lançamento. ' +
      'Não é o que faz o lançamento sumir, mas confunde a conferência.');
  }
  if (d.aba.buracos > 0) {
    p.push('  ⚠ ' + numBR_(d.aba.buracos, 0) + ' linha(s) sem placa no meio do bloco.');
  }
  p.push('');
  p.push('ÚLTIMOS LANÇAMENTOS GRAVADOS');
  if (!d.ultimos.length) {
    p.push('  nenhum');
  } else {
    d.ultimos.forEach(function (l) {
      p.push('  linha ' + l.linha + ' • ' + l.data + ' • ' + l.placa + ' • ' + l.tipo +
        (l.litros ? ' • ' + numBR_(l.litros, 3) + ' L' : '') +
        ' • R$ ' + numBR_(l.valor) + ' • ' + l.id);
    });
  }
  if (d.procurado) {
    p.push('');
    p.push(d.procurado.achado
      ? 'ID ' + d.procurado.id + ': está na LINHA ' + d.procurado.linha +
        ' (' + d.procurado.placa + ' • ' + d.procurado.tipo +
        ' • R$ ' + numBR_(d.procurado.valor) + ').'
      : 'ID ' + d.procurado.id + ': NÃO está nesta aba. Se o sistema disse ' +
        '"gravado", ele gravou em outra planilha — confira o link acima.');
  }
  return p.join('\n');
}


/** Lista de placas cadastradas (coluna A da aba Veículos). */
function dadosVeiculosExecucao_() {
  if (VEICULOS_EXEC_CACHE_) return VEICULOS_EXEC_CACHE_;
  const sheet = aba_(ABAS.VEICULOS);
  if (sheet.getLastRow() < 2) {
    VEICULOS_EXEC_CACHE_ = [];
    return VEICULOS_EXEC_CACHE_;
  }
  // `Math.min` com getMaxColumns, pela mesma razao de dadosCentrosExecucao_: em
  // planilha que ainda nao rodou o Instalar a coluna do cavalo (V4.42) nao
  // existe, e pedi-la LANCA — o cadastro inteiro pararia de abrir. Sem ela, o
  // vinculo fica vazio e nada muda de comportamento.
  const colunasVeic = Math.min(TOTAL_COL_VEIC, sheet.getMaxColumns());
  VEICULOS_EXEC_CACHE_ = sheet.getRange(2, 1, sheet.getLastRow() - 1, colunasVeic).getValues();
  return VEICULOS_EXEC_CACHE_;
}

function listaPlacas_(somenteAtivos) {
  exigirExecucaoLeitura_();
  return dadosVeiculosExecucao_()
    .filter(function (linha) {
      if (!linha[COL_VEIC.PLACA - 1]) return false;
      if (!somenteAtivos) return true;
      return String(linha[COL_VEIC.ATIVO - 1]).toUpperCase() !== 'NAO';
    })
    .map(function (linha) { return String(linha[COL_VEIC.PLACA - 1]).trim(); });
}


/** Chave textual usada para localizar número de patrimônio sem alterar a placa oficial. */
function chavePatrimonio_(valor) {
  return String(valor == null ? '' : valor).trim().toUpperCase().replace(/\s+/g, ' ');
}

/** Lista rica de veículos para busca por placa ou patrimônio nas interfaces. */
function opcoesVeiculos_(somenteAtivos) {
  exigirExecucaoLeitura_();
  return dadosVeiculosExecucao_()
    .filter(function(linha) {
      if (!linha[COL_VEIC.PLACA - 1]) return false;
      return !somenteAtivos || String(linha[COL_VEIC.ATIVO - 1] || '').trim().toUpperCase() !== 'NAO';
    })
    .map(function(linha) {
      const placa = String(linha[COL_VEIC.PLACA - 1] || '').trim();
      const patrimonio = String(linha[COL_VEIC.CODIGO - 1] || '').trim();
      const descricao = String(linha[COL_VEIC.DESCRICAO - 1] || '').trim();
      return {
        placa: placa,
        patrimonio: patrimonio,
        descricao: descricao,
        ativo: String(linha[COL_VEIC.ATIVO - 1] || '').trim().toUpperCase() !== 'NAO',
        // V4.8.7: valor SUGERIDO ao lancar o IPVA anual. Nao e o que entra no mapa
        // — o mapa soma as parcelas lancadas.
        ipva: Number(linha[COL_VEIC.IPVA - 1]) || 0,
        rotulo: placa + (patrimonio ? ' • Patrimônio ' + patrimonio : '') + (descricao ? ' • ' + descricao : '')
      };
    });
}

/**
 * Resolve uma entrada de usuário para a identidade oficial do veículo.
 * Aceita placa/ID, Código Patrimônio e, quando houver somente um resultado,
 * uma descrição parcial. Nunca grava patrimônio na base: o retorno sempre usa a placa oficial.
 */
function resolverVeiculo_(entrada, somenteAtivos) {
  const bruto = String(entrada == null ? '' : entrada).trim();
  if (!bruto) return { ok:false, mensagem:'Informe a placa/ID ou o patrimônio.' };
  const termo = bruto.toUpperCase();
  const termoPlaca = normalizaPlaca_(bruto.split(/[•|—]/)[0]);
  const termoPatrimonio = chavePatrimonio_(bruto);
  const dados = dadosVeiculosExecucao_().filter(function(linha) {
    if (!linha[COL_VEIC.PLACA - 1]) return false;
    return !somenteAtivos || String(linha[COL_VEIC.ATIVO - 1] || '').trim().toUpperCase() !== 'NAO';
  });

  function objeto(linha) {
    return {
      placa: String(linha[COL_VEIC.PLACA - 1] || '').trim(),
      patrimonio: String(linha[COL_VEIC.CODIGO - 1] || '').trim(),
      descricao: String(linha[COL_VEIC.DESCRICAO - 1] || '').trim(),
      categoria: String(linha[COL_VEIC.CATEGORIA - 1] || '').trim(),
      centro: normalizarCentroCusto_(linha[COL_VEIC.CENTRO - 1]),
      ativo: String(linha[COL_VEIC.ATIVO - 1] || '').trim().toUpperCase() !== 'NAO'
    };
  }

  let achados = dados.filter(function(linha) {
    return normalizaPlaca_(linha[COL_VEIC.PLACA - 1]) === termoPlaca ||
      (termoPatrimonio && chavePatrimonio_(linha[COL_VEIC.CODIGO - 1]) === termoPatrimonio);
  });
  if (achados.length === 1) return { ok:true, veiculo:objeto(achados[0]) };
  if (achados.length > 1) {
    return { ok:false, ambiguo:true, mensagem:'A busca "' + bruto + '" corresponde a mais de um veículo. Use a placa/ID.',
      candidatos:achados.slice(0,8).map(function(l){return objeto(l);}) };
  }

  // Se o navegador enviou o rótulo completo do datalist, recupera a placa do início.
  achados = dados.filter(function(linha) {
    const placa = String(linha[COL_VEIC.PLACA - 1] || '').trim().toUpperCase();
    return termo.indexOf(placa + ' •') === 0 || termo.indexOf(placa + ' —') === 0;
  });
  if (achados.length === 1) return { ok:true, veiculo:objeto(achados[0]) };

  // Descrição parcial é apenas conveniência e só é aceita quando identifica um único bem.
  achados = dados.filter(function(linha) {
    const descricao = String(linha[COL_VEIC.DESCRICAO - 1] || '').trim().toUpperCase();
    return descricao && descricao.indexOf(termo) !== -1;
  });
  if (achados.length === 1) return { ok:true, veiculo:objeto(achados[0]) };
  if (achados.length > 1) {
    return { ok:false, ambiguo:true, mensagem:'A descrição "' + bruto + '" encontrou vários veículos. Informe placa/ID ou patrimônio.',
      candidatos:achados.slice(0,8).map(function(l){return objeto(l);}) };
  }
  return { ok:false, mensagem:'Veículo não encontrado para "' + bruto + '". Informe placa/ID ou Código Patrimônio cadastrado.' };
}

/** Aplica o visual padrão de cabeçalho a um intervalo. */
function estilizarCabecalho_(intervalo) {
  intervalo
    .setBackground(CORES.LARANJA)
    .setFontColor(CORES.TEXTO_CLARO)
    .setFontWeight('bold')
    .setFontSize(10)
    .setVerticalAlignment('middle')
    .setHorizontalAlignment('center')
    .setWrap(true);
}

/** Remove todos os gráficos de uma aba_(para poder recriá-los). */
function limparGraficos_(sheet) {
  sheet.getCharts().forEach(function (grafico) { sheet.removeChart(grafico); });
}

/** Remove o filtro da aba, se houver (clear() não remove). */
function removerFiltro_(sheet) {
  const filtro = sheet.getFilter();
  if (filtro) filtro.remove();
}

/**
 * Garante que a aba tenha pelo menos `linhas` linhas.
 * Fórmula que aponta para além da última linha da grade devolve #REF!,
 * então os intervalos limitados só funcionam com a grade dimensionada.
 */
function garantirLinhas_(sheet, linhas) {
  const faltam = linhas - sheet.getMaxRows();
  if (faltam > 0) sheet.insertRowsAfter(sheet.getMaxRows(), faltam);
}

/**
 * Mesma ideia para colunas. Os relatórios em pivot geram uma coluna por centro
 * de custo — hoje 34 — e estourariam as 26 colunas padrão de uma aba nova.
 */
function garantirColunas_(sheet, colunas) {
  const faltam = colunas - sheet.getMaxColumns();
  if (faltam > 0) sheet.insertColumnsAfter(sheet.getMaxColumns(), faltam);
}

/** Capacidade atual das fórmulas de Lançamentos. Cresce sem editar o código. */
/**
 * V4.8: encolhe as abas Lançamentos e Odômetro para o tamanho necessário. Bases antigas
 * nasceram com 20.000 linhas; a coluna Período, as validações e as formatações rodavam
 * em todas elas. Mantém folga de 50% sobre o volume real (mínimo LIMITE_LANCAMENTOS) e
 * nunca apaga linha com conteúdo.
 */
function reduzirCapacidadeLancamentos_() {
  const props = PropertiesService.getDocumentProperties();
  const lanc = ss_().getSheetByName(ABAS.LANCAMENTOS);
  const odo = ss_().getSheetByName(ABAS.ODOMETRO);
  if (!lanc) return null;
  const atual = Number(props.getProperty(PROP_CAPACIDADE_LANCAMENTOS_) || 0) || lanc.getMaxRows();
  // Última linha com QUALQUER dado digitado (A:I e K:O; J é fórmula).
  function ultimaComDado(sheet, colunas) {
    let ultima = 1;
    colunas.forEach(function (c) {
      const v = ultimaLinhaComDado_(sheet, c);
      if (v > ultima) ultima = v;
    });
    return ultima;
  }
  const colsLanc = [];
  for (let c = 1; c <= TOTAL_COL_LANC; c++) if (c !== COL_LANC.PERIODO) colsLanc.push(c);
  const usadas = Math.max(ultimaComDado(lanc, colsLanc), odo ? ultimaComDado(odo, [1, 2, 3]) : 1);
  let alvo = Math.max(LIMITE_LANCAMENTOS, Math.ceil(usadas * 1.5 / 1000) * 1000);
  if (alvo >= lanc.getMaxRows() && alvo >= atual) return { reduziu: false, capacidade: atual };
  [lanc, odo].forEach(function (sheet) {
    if (!sheet) return;
    const max = sheet.getMaxRows();
    if (max > alvo) sheet.deleteRows(alvo + 1, max - alvo);
  });
  props.setProperty(PROP_CAPACIDADE_LANCAMENTOS_, String(alvo));
  registrarLog_('Reduzir capacidade', atual + ' -> ' + alvo + ' linhas (usadas: ' + usadas + ')');
  return { reduziu: true, capacidade: alvo };
}

function limiteLancamentosAtual_() {
  let atual = Number(PropertiesService.getDocumentProperties().getProperty(PROP_CAPACIDADE_LANCAMENTOS_) || LIMITE_LANCAMENTOS);
  if (!isFinite(atual) || atual < LIMITE_LANCAMENTOS) atual = LIMITE_LANCAMENTOS;
  return Math.floor(atual);
}

// ----------------------------------------------- teto de varredura (V4.7.1)
/**
 * As formulas do Resumo varriam a CAPACIDADE alocada (20.000 linhas), nao o
 * volume real de lancamentos. Com 3.000 lancamentos isso percorria 17.000 linhas
 * vazias, 18 vezes (15 SUMIFS + COUNTIFS/MAXIFS/MINIFS) por linha de veiculo.
 *
 * Aqui a varredura acompanha o uso, em degraus de mil, para a formula nao
 * precisar ser reescrita a cada gravacao.
 *
 * REGRA DE SEGURANCA: em qualquer duvida o teto volta a ser a capacidade cheia.
 * Errar para o lado lento e so lentidao; errar para o lado curto some com
 * lancamento do relatorio em silencio, que e o unico defeito inaceitavel aqui.
 * O teto tambem nunca passa da capacidade - apontar alem da grade daria #REF!.
 */
const DEGRAU_VARREDURA_LANCAMENTOS_ = 1000;
const MARGEM_VARREDURA_LANCAMENTOS_ = 500;

function fimLancamentosFormula_() {
  const capacidade = limiteLancamentosAtual_();
  let usados;
  try {
    usados = quantidadeLancamentosReais_();
  } catch (e) {
    return capacidade;
  }
  if (!isFinite(usados) || usados < 0) return capacidade;
  const alvo = Math.ceil((usados + MARGEM_VARREDURA_LANCAMENTOS_) / DEGRAU_VARREDURA_LANCAMENTOS_) *
    DEGRAU_VARREDURA_LANCAMENTOS_;
  return Math.min(Math.max(alvo, DEGRAU_VARREDURA_LANCAMENTOS_), capacidade);
}

/**
 * Altura fechada das formulas matriciais do Resumo.
 *
 * $A4:$A aberto fazia o ARRAYFORMULA calcular ~1.100 linhas (a aba e dimensionada
 * em LIMITE_VEICULOS + 100) para uma frota de ~170 veiculos. E IF() dentro de
 * ARRAYFORMULA nao faz curto-circuito: o Sheets calcula os dois ramos inteiros
 * antes de escolher, entao os SUMIFS rodavam tambem nas ~900 linhas vazias.
 */
const DEGRAU_LINHAS_RESUMO_ = 50;
const MARGEM_LINHAS_RESUMO_ = 25;
const PRIMEIRA_LINHA_RESUMO_ = 4;

function alturaResumo_() {
  const teto = LIMITE_VEICULOS + 100;   // altura fisica garantida por montarResumo_
  let veiculos;
  try {
    const sheet = ss_().getSheetByName(ABAS.VEICULOS);
    veiculos = sheet ? Math.max(sheet.getLastRow() - 1, 0) : null;
  } catch (e) {
    veiculos = null;
  }
  if (veiculos === null || !isFinite(veiculos)) return teto;   // na duvida, varre tudo
  const alvo = Math.ceil((veiculos + MARGEM_LINHAS_RESUMO_) / DEGRAU_LINHAS_RESUMO_) *
    DEGRAU_LINHAS_RESUMO_;
  return Math.min(PRIMEIRA_LINHA_RESUMO_ - 1 + Math.max(alvo, DEGRAU_LINHAS_RESUMO_), teto);
}

/** Os dois tetos juntos: muda a assinatura, as formulas do Resumo sao regravadas. */
const PROP_VARREDURA_RESUMO_ = 'VARREDURA_RESUMO_V471';

function assinaturaVarredura_() {
  return fimLancamentosFormula_() + 'x' + alturaResumo_();
}

/**
 * V4.8: o Resumo deixou de ter fórmulas matriciais (ver calcularLinhasResumo_), então
 * não existe mais teto de varredura para sincronizar. Mantida como no-op porque vários
 * fluxos antigos ainda a chamam.
 */
function sincronizarVarreduraResumo_() {
  return { alterou: false, assinatura: '' };
}

/**
 * Ponto unico por onde passam todas as gravacoes que mexem no volume da base.
 *
 * Alem de expandir a capacidade (comportamento original), V4.7.1 sincroniza aqui
 * o teto de varredura das formulas do Resumo. Antes desta versao havia um vao
 * silencioso: ao expandir de 20 mil para 40 mil linhas, as formulas do Resumo
 * continuavam apontando para 20 mil ate alguem reconstruir os relatorios a mao.
 */
function garantirCapacidadeLancamentos_(minimoOuForcar) {
  return garantirCapacidadeLancamentosBase_(minimoOuForcar);
}

/**
 * Expande a base antes que as fórmulas cheguem ao limite. A expansão é geométrica
 * (20 mil -> 40 mil -> 80 mil...) e regrava somente as fórmulas/formatos necessários.
 */
function garantirCapacidadeLancamentosBase_(minimoOuForcar) {
  const sheet = ss_().getSheetByName(ABAS.LANCAMENTOS);
  const odo = ss_().getSheetByName(ABAS.ODOMETRO);
  if (!sheet) return { expandiu: false, capacidade: limiteLancamentosAtual_() };
  const atual = limiteLancamentosAtual_();
  const usados = quantidadeLancamentosReais_();
  const minimoSolicitado = typeof minimoOuForcar === 'number' && isFinite(minimoOuForcar)
    ? Math.max(0, Math.ceil(minimoOuForcar)) : 0;
  const forcar = minimoOuForcar === true;
  const atingiuLimiar = usados >= Math.floor(atual * LIMIAR_EXPANSAO_LANCAMENTOS_);
  const precisaPorTamanho = minimoSolicitado > atual || usados + 1 > atual;
  if (!forcar && !atingiuLimiar && !precisaPorTamanho) {
    return { expandiu: false, capacidade: atual, usados: usados };
  }

  let alvo = Math.max(usados + 1, minimoSolicitado);
  // Quando atingiu o limiar, expande preventivamente mesmo que ainda caiba na capacidade atual.
  if (forcar || atingiuLimiar) alvo = Math.max(alvo, atual + 1);
  let nova = atual;
  while (nova < alvo) nova *= FATOR_EXPANSAO_LANCAMENTOS_;
  if (nova === atual) return { expandiu: false, capacidade: atual, usados: usados };

  // Só publica a nova capacidade depois que a grade foi realmente ampliada.
  // Se o Sheets atingir algum limite físico, preservamos o parâmetro anterior
  // para não deixar fórmulas apontando para uma faixa que não existe.
  const propsCapacidade = PropertiesService.getDocumentProperties();
  try {
    garantirLinhas_(sheet, nova);
    if (odo) garantirLinhas_(odo, nova);
    propsCapacidade.setProperty(PROP_CAPACIDADE_LANCAMENTOS_, String(nova));

    // Atualiza os intervalos matriciais como operação interna já autorizada pelo fluxo chamador.
    const contextoInternoAnterior = CONTEXTO_SISTEMA_INTERNO_;
    CONTEXTO_SISTEMA_INTERNO_ = true;
    try {
      formatarLancamentos_();
      if (odo) formatarOdometro_();
    } finally {
      CONTEXTO_SISTEMA_INTERNO_ = contextoInternoAnterior;
    }
  } catch (e) {
    propsCapacidade.setProperty(PROP_CAPACIDADE_LANCAMENTOS_, String(atual));
    throw new Error('Não foi possível ampliar a capacidade de ' + atual + ' para ' + nova +
      ' linhas. A capacidade anterior foi preservada. Detalhe: ' + e.message);
  }
  invalidarCacheSaude_();
  registrarLog_('Expandir capacidade', usados + ' / ' + atual + ' -> ' + nova + ' linhas');
  return { expandiu: true, capacidade: nova, usados: usados };
}

// ==========================================================================
// 02_Estrutura.gs
// ==========================================================================

/**
 * Criacao e formatacao das abas de DADOS + intervalos nomeados + validacoes.
 * Tudo aqui e idempotente: pode rodar quantas vezes quiser sem perder dados.
 */

const CENTRO_ADM_CENTRAL_ = 'ADM Central';

/**
 * Normaliza nomes legados de centro de custo.
 * Regra operacional: o antigo código AC passa a ser ADM Central.
 */
function normalizarCentroCusto_(valor) {
  const texto = String(valor == null ? '' : valor).trim();
  const chave = texto.toUpperCase();
  if (chave === 'AC' || chave === CENTRO_ADM_CENTRAL_.toUpperCase()) return CENTRO_ADM_CENTRAL_;
  return texto;
}

/**
 * Migração idempotente do centro legado AC para ADM Central.
 * - garante ADM Central na aba Centros de Custo;
 * - troca AC por ADM Central no cadastro de Veículos;
 * - preserva percentuais existentes se houver uma linha AC antiga;
 * - quando o centro precisa ser criado do zero, usa 0% e Recebe Rateio = NAO
 *   para não alterar silenciosamente o rateio já fechado em 100%.
 */
function migrarCentroAcParaAdmCentral_() {
  exigirExecucaoMutacao_();
  const centrosSheet = aba_(ABAS.CENTROS, true);
  const veiculosSheet = aba_(ABAS.VEICULOS, true);

  // ---- Centros de Custo
  const ultimaCentros = Math.max(centrosSheet.getLastRow(), 1);
  const dadosCentros = ultimaCentros >= 2
    ? centrosSheet.getRange(2, 1, ultimaCentros - 1, 3).getValues()
    : [];

  let linhaAdm = -1;
  let linhaAc = -1;
  dadosCentros.forEach(function (linha, i) {
    const nome = String(linha[0] || '').trim();
    if (nome.toUpperCase() === CENTRO_ADM_CENTRAL_.toUpperCase() && linhaAdm === -1) linhaAdm = i + 2;
    if (nome.toUpperCase() === 'AC' && linhaAc === -1) linhaAc = i + 2;
  });

  if (linhaAdm === -1 && linhaAc !== -1) {
    // Se já existia AC como centro, apenas renomeia e preserva %/Recebe Rateio.
    centrosSheet.getRange(linhaAc, 1).setValue(CENTRO_ADM_CENTRAL_);
    linhaAdm = linhaAc;
  } else if (linhaAdm === -1) {
    // Centro novo: não interfere na soma de rateio existente.
    linhaAdm = centrosSheet.getLastRow() + 1;
    centrosSheet.getRange(linhaAdm, 1, 1, 3)
      .setValues([[CENTRO_ADM_CENTRAL_, 0, 'NAO']]);
  } else {
    // Padroniza a grafia caso já existisse como ADM CENTRAL/adm central.
    centrosSheet.getRange(linhaAdm, 1).setValue(CENTRO_ADM_CENTRAL_);
  }

  // Se por algum motivo coexistirem AC e ADM Central, preserva uma eventual
  // configuração útil da linha AC e remove a linha duplicada por completo.
  if (linhaAc !== -1 && linhaAdm !== linhaAc) {
    const ac = centrosSheet.getRange(linhaAc, 1, 1, 3).getValues()[0];
    const adm = centrosSheet.getRange(linhaAdm, 1, 1, 3).getValues()[0];
    if ((!adm[1] || Number(adm[1]) === 0) && Number(ac[1]) !== 0) adm[1] = ac[1];
    if (!String(adm[2] || '').trim() && String(ac[2] || '').trim()) adm[2] = ac[2];
    adm[0] = CENTRO_ADM_CENTRAL_;
    centrosSheet.getRange(linhaAdm, 1, 1, 3).setValues([adm]);
    centrosSheet.getRange(linhaAc, 1, 1, 3).clearContent();
  }

  // ---- Veículos: AC -> ADM Central
  if (veiculosSheet.getLastRow() >= 2) {
    const intervalo = veiculosSheet.getRange(2, COL_VEIC.CENTRO, veiculosSheet.getLastRow() - 1, 1);
    const valores = intervalo.getValues();
    let alterados = 0;
    valores.forEach(function (linha) {
      const atual = String(linha[0] || '').trim();
      const normalizado = normalizarCentroCusto_(atual);
      if (atual && normalizado !== atual) {
        linha[0] = normalizado;
        alterados++;
      }
    });
    if (alterados) intervalo.setValues(valores);
  }

  CENTROS_EXEC_CACHE_ = null;
  VEICULOS_EXEC_CACHE_ = null;
  invalidarCacheInicio_();
}

const CABECALHOS = {};
CABECALHOS[ABAS.CENTROS] = ['Centro de Custo', '% Rateio Depósito', 'Recebe Rateio',
  // V4.36: loja onde o veiculo NAO abastece. Acrescentada no fim, como sempre:
  // nenhuma coluna existente muda de letra e as formulas antigas (Centros!B)
  // continuam valendo.
  'Combustível'];
CABECALHOS[ABAS.VEICULOS] = ['Placa / ID', 'Descrição', 'Categoria', 'Centro de Custo',
  'Código Patrimônio', 'Depreciação Mensal', 'Emplacamento (não usado)', 'Seguro', 'Bônus',
  'Preço Comb. Próprio', 'Ativo', 'Aba de Origem', 'IPVA Anual', 'Combustível',
  'Cavalo do Conjunto'];
CABECALHOS[ABAS.LANCAMENTOS] = ['Data', 'Placa / ID', 'Tipo de Despesa', 'Litros',
  'Valor R$', 'NF / Documento / OS', 'Observação', 'Centro de Custo',
  'Categoria', 'Período', 'ID Lançamento', 'Natureza da Oficina', 'Detalhe da Peça / Serviço',
  'Fornecedor', 'Tipo de Abastecimento'];
CABECALHOS[ABAS.ODOMETRO] = ['Data', 'Placa / ID', 'KM / Horímetro'];
CABECALHOS[ABAS.FORNECEDORES] = ['Fornecedor', 'CNPJ', 'Ramo', 'Ativo', 'Observação'];
CABECALHOS[ABAS.CARGA_BOMBA] = ['Data', 'NF / Documento', 'Produto', 'Quantidade (L)',
  'Valor Total R$', 'R$ / Litro', 'Observação'];
CABECALHOS[ABAS.HISTORICO] = ['Período', 'Total Geral R$', 'Qtd. Lançamentos', 'Hash Integridade', 'Fechado / Baseline em', 'Responsável / Origem'];
CABECALHOS[ABAS.RATEIO_MENSAL] = ['Competência', 'Centro de Custo', '% Rateio',
  'Recebe Rateio', 'Atualizado em', 'Responsável'];
CABECALHOS[ABAS.ORCAMENTO] = ['Competência', 'Centro de Custo', 'Valor Previsto R$',
  'Atualizado em', 'Responsável'];
CABECALHOS[ABAS.DEPRECIACAO_MENSAL] = ['Competência', 'Bem / Patrimônio', 'Placa / ID',
  'Valor R$', 'Origem', 'Atualizado em', 'Responsável'];

const LARGURAS = {};
LARGURAS[ABAS.CENTROS] = [180, 140, 120, 120];
LARGURAS[ABAS.VEICULOS] = [110, 200, 170, 150, 130, 140, 130, 100, 80, 140, 70, 130, 110, 110];
LARGURAS[ABAS.LANCAMENTOS] = [95, 110, 190, 90, 110, 145, 220, 150, 150, 90, 155, 190, 300, 190, 145];
LARGURAS[ABAS.ODOMETRO] = [95, 110, 130];
LARGURAS[ABAS.FORNECEDORES] = [230, 160, 190, 70, 300];
LARGURAS[ABAS.CARGA_BOMBA] = [95, 150, 130, 130, 140, 110, 380];
LARGURAS[ABAS.HISTORICO] = [130, 150, 125, 360, 165, 220];
LARGURAS[ABAS.RATEIO_MENSAL] = [110, 200, 110, 120, 150, 220];
LARGURAS[ABAS.ORCAMENTO] = [110, 200, 150, 150, 220];
LARGURAS[ABAS.DEPRECIACAO_MENSAL] = [110, 140, 120, 130, 110, 150, 220];

/** Quantidade mínima de linhas de cada aba de dados (ver LIMITE_* em 00_Config). */
const LINHAS_MINIMAS = {};
LINHAS_MINIMAS[ABAS.CENTROS] = 200;
LINHAS_MINIMAS[ABAS.VEICULOS] = LIMITE_VEICULOS;
LINHAS_MINIMAS[ABAS.LANCAMENTOS] = LIMITE_LANCAMENTOS;
LINHAS_MINIMAS[ABAS.ODOMETRO] = LIMITE_LANCAMENTOS;
LINHAS_MINIMAS[ABAS.HISTORICO] = 200;
LINHAS_MINIMAS[ABAS.FORNECEDORES] = 500;
LINHAS_MINIMAS[ABAS.CARGA_BOMBA] = LIMITE_CARGA_BOMBA;
// 200 centros x 60 competências: cinco anos de histórico sem precisar ampliar.
LINHAS_MINIMAS[ABAS.RATEIO_MENSAL] = 12000;
LINHAS_MINIMAS[ABAS.ORCAMENTO] = 12000;
// 200 bens x 60 competencias: cinco anos sem precisar ampliar.
LINHAS_MINIMAS[ABAS.DEPRECIACAO_MENSAL] = 12000;
CABECALHOS[ABAS.PALETES_MENSAL] = ['Competência', 'Centro de Custo', 'Paletes',
  'Atualizado em', 'Responsável',
  // V4.52: acrescentadas no FIM, como sempre — nenhuma coluna existente muda de
  // letra. Paletes (coluna C) continua sendo o TOTAL, que e o driver do rateio.
  'Paletes frota própria', 'Paletes terceiros', 'Viagens', 'KM'];
LARGURAS[ABAS.PALETES_MENSAL] = [110, 200, 100, 150, 220, 140, 130, 100, 110];
LINHAS_MINIMAS[ABAS.PALETES_MENSAL] = 12000;

/** Cria as abas de dados que ainda nao existem e padroniza o visual. */
function montarAbasDeDados_() {
  exigirExecucaoMutacao_();
  montarParametros_();
  garantirAbaPendencias_(true);

  [ABAS.CENTROS, ABAS.VEICULOS, ABAS.LANCAMENTOS, ABAS.ODOMETRO, ABAS.HISTORICO,
   ABAS.FORNECEDORES, ABAS.CARGA_BOMBA, ABAS.RATEIO_MENSAL, ABAS.ORCAMENTO,
   ABAS.DEPRECIACAO_MENSAL, ABAS.PALETES_MENSAL]
    .forEach(function (nome) {
      const sheet = aba_(nome, true);
      const minimoLinhas = (nome === ABAS.LANCAMENTOS || nome === ABAS.ODOMETRO)
        ? limiteLancamentosAtual_() : LINHAS_MINIMAS[nome];
      garantirLinhas_(sheet, minimoLinhas);
      const cabecalho = CABECALHOS[nome];
      garantirColunas_(sheet, cabecalho.length);
      // Cabeçalhos são estrutura do sistema, não dado operacional; reescrevê-los é seguro
      // e permite evoluir o schema (ex.: metadados de integridade do Histórico).
      sheet.getRange(1, 1, 1, cabecalho.length).setValues([cabecalho]);
      estilizarCabecalho_(sheet.getRange(1, 1, 1, cabecalho.length));
      sheet.setRowHeight(1, 32);
      sheet.setFrozenRows(1);
      LARGURAS[nome].forEach(function (largura, i) {
        sheet.setColumnWidth(i + 1, largura);
      });
    });

  // Corrige o centro legado AC e garante o novo centro ADM Central antes de
  // montar fórmulas, validações e relatórios.
  migrarCentroAcParaAdmCentral_();
  migrarGrupoTransporteParaEntregas_();
  // V4.42: em planilha que ja rodava, o parametro GRUPOS_FROTA esta gravado sem
  // a categoria nova — e categoria fora de grupo cai em "Outros" sem avisar.
  garantirCategoriaNoGrupoDeTransporte_('Cavalo Mecanico');

  formatarLancamentos_();
  formatarOdometro_();
  formatarVeiculos_();
  formatarCentros_();
  formatarHistorico_();
  formatarFornecedores_();
  formatarCargaBomba_();
  garantirMetadadosHistorico_();
  criarIntervalosNomeados_();
  aplicarValidacoes_();
}

// ==========================================================================
// Fornecedores e Carga na Bomba (V4.7.2)
// ==========================================================================

function formatarFornecedores_() {
  exigirExecucaoMutacao_();
  const sheet = aba_(ABAS.FORNECEDORES);
  const ultima = sheet.getMaxRows();
  sheet.getRange(2, COL_FORN.CNPJ, ultima - 1, 1).setNumberFormat('@');
  sheet.setFrozenColumns(1);
}

function formatarCargaBomba_() {
  exigirExecucaoMutacao_();
  const sheet = aba_(ABAS.CARGA_BOMBA);
  const ultima = sheet.getMaxRows();
  sheet.getRange(2, COL_CARGA.DATA, ultima - 1, 1).setNumberFormat('dd/mm/yyyy');
  sheet.getRange(2, COL_CARGA.DOCUMENTO, ultima - 1, 1).setNumberFormat('@');
  sheet.getRange(2, COL_CARGA.QUANTIDADE, ultima - 1, 1).setNumberFormat('#,##0.000');
  sheet.getRange(2, COL_CARGA.VALOR, ultima - 1, 1).setNumberFormat('R$ #,##0.00');
  sheet.getRange(2, COL_CARGA.PRECO_LITRO, ultima - 1, 1).setNumberFormat('R$ #,##0.0000');

  // R$/litro e derivado: valor / quantidade. Se fosse digitado, os tres campos
  // poderiam nao fechar entre si e ninguem saberia qual acreditar.
  const fim = LIMITE_CARGA_BOMBA;
  const q = 'D2:D' + fim;
  const v = 'E2:E' + fim;
  sheet.getRange(1, COL_CARGA.PRECO_LITRO).setFormula(fx_(
    '={"R$ / Litro";ARRAYFORMULA(IF(' + q + '="","",IF(' + q + '=0,0,' + v + '/' + q + ')))}'));
  sheet.getRange(2, COL_CARGA.PRECO_LITRO, ultima - 1, 1)
    .setBackground(CORES.CINZA).setFontColor('#555555');
  sheet.setFrozenColumns(2);
}

/** Fornecedores em memoria, com cache de execucao (mesmo padrao dos veiculos). */
let FORNECEDORES_EXEC_CACHE_ = null;

function dadosFornecedoresExecucao_() {
  if (FORNECEDORES_EXEC_CACHE_) return FORNECEDORES_EXEC_CACHE_;
  const sheet = ss_().getSheetByName(ABAS.FORNECEDORES);
  if (!sheet || sheet.getLastRow() < 2) {
    FORNECEDORES_EXEC_CACHE_ = [];
    return FORNECEDORES_EXEC_CACHE_;
  }
  FORNECEDORES_EXEC_CACHE_ = sheet
    .getRange(2, 1, sheet.getLastRow() - 1, totalColunas_(COL_FORN)).getValues()
    .filter(function (l) { return String(l[COL_FORN.NOME - 1] || '').trim(); });
  return FORNECEDORES_EXEC_CACHE_;
}

function listaFornecedores_(somenteAtivos) {
  exigirExecucaoLeitura_();
  const vistos = {};
  return dadosFornecedoresExecucao_()
    .filter(function (l) {
      if (somenteAtivos === false) return true;
      return String(l[COL_FORN.ATIVO - 1] || 'SIM').trim().toUpperCase() !== 'NAO';
    })
    .map(function (l) { return String(l[COL_FORN.NOME - 1]).trim(); })
    .filter(function (nome) {
      if (!nome || vistos[nome]) return false;
      vistos[nome] = true;
      return true;
    });
}

/** Leituras da bomba, ordenadas por data. Linha invalida e ignorada, nao quebra. */
function lerCargasBomba_() {
  exigirExecucaoLeitura_();
  const sheet = ss_().getSheetByName(ABAS.CARGA_BOMBA);
  if (!sheet || sheet.getLastRow() < 2) return [];
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, totalColunas_(COL_CARGA)).getValues()
    .map(function (l, i) { l.linha = i + 2; return l; })   // linha da planilha, para editar/excluir
    .filter(function (l) {
      const data = l[COL_CARGA.DATA - 1];
      const qtd = Number(l[COL_CARGA.QUANTIDADE - 1]);
      // V4.8: ajuste de estoque pode ser negativo (sobra/perda apurada na medição).
      const ajuste = ehAjusteEstoque_(l[COL_CARGA.DOCUMENTO - 1]);
      return data instanceof Date && !isNaN(data.getTime()) && (qtd > 0 || (ajuste && qtd !== 0));
    })
    .sort(function (a, b) { return a[COL_CARGA.DATA - 1] - b[COL_CARGA.DATA - 1] || a.linha - b.linha; });
}

/** O tipo de despesa diz de qual produto o abastecimento saiu. */
function produtoDoTipo_(tipo) {
  const t = String(tipo || '');
  if (t.indexOf('Combustivel') === 0) return PRODUTO_DIESEL;
  if (t === 'Arla 32') return PRODUTO_ARLA;
  return null;
}

/**
 * Estado do tanque de um produto ATE uma data: litros e valor em estoque, e o
 * custo medio ponderado movel resultante.
 *
 * Media MOVEL, nao media simples do periodo: cada carga recalcula o custo do
 * saldo inteiro, e cada retirada sai pelo custo vigente NAQUELE momento. Com uma
 * media simples, um abastecimento de janeiro seria valorizado por uma carga de
 * marco — o custo do veiculo mudaria depois do fato consumado.
 *
 * Retiradas sao os abastecimentos internos ja lancados. O lancamento em curso
 * ainda nao esta na base, entao chamar isto antes de gravar devolve exatamente
 * o custo que ele deve receber.
 */
/**
 * Preco do litro de UMA carga. Dono unico da divisao.
 *
 * Existe para a regra nao ficar escrita em dois lugares: `estadoTanque_` e
 * `recalcularAbastecimentosInternos_` simulam o MESMO tanque, cada um no seu
 * laco. Quando o preco cobrado mudou de media para ultima carga, mexer num
 * so faria o valor gravado no abastecimento divergir do valor que o
 * recalculo poria no lugar — sem erro, so um numero que muda sozinho na
 * proxima carga.
 */
function precoLitroCarga_(litros, valor) {
  const l = Number(litros) || 0;
  const v = Number(valor) || 0;
  return l > 0 ? v / l : 0;
}

function estadoTanque_(produto, dataReferencia) {
  const alvo = String(produto || PRODUTO_DIESEL).trim().toUpperCase();
  const limite = dataReferencia instanceof Date && !isNaN(dataReferencia.getTime())
    ? dataReferencia : null;

  const movimentos = [];
  lerCargasBomba_().forEach(function (c) {
    if (String(c[COL_CARGA.PRODUTO - 1] || '').trim().toUpperCase() !== alvo) return;
    const data = c[COL_CARGA.DATA - 1];
    if (limite && data > limite) return;
    movimentos.push({
      data: data, entrada: true,
      litros: Number(c[COL_CARGA.QUANTIDADE - 1]) || 0,
      valor: Number(c[COL_CARGA.VALOR - 1]) || 0,
    });
  });

  lerLancamentos_().forEach(function (l) {
    if (produtoDoTipo_(l[L_.TIPO]) !== alvo) return;
    if (tipoAbastecimentoDe_(l[L_.TIPO], l[L_.TIPO_ABASTECIMENTO]) !== ABASTECIMENTO_INTERNO) return;
    const data = l[L_.DATA];
    if (!(data instanceof Date) || isNaN(data.getTime())) return;
    if (limite && data > limite) return;
    const litros = Number(l[L_.LITROS]) || 0;
    if (litros <= 0) return;
    movimentos.push({ data: data, entrada: false, litros: litros, valor: 0 });
  });

  // Empate de data: entrada antes de saida. O contrario faria o tanque ficar
  // negativo no dia em que a carga chega e e consumida na mesma data.
  movimentos.sort(function (a, b) {
    if (a.data - b.data !== 0) return a.data - b.data;
    return (a.entrada === b.entrada) ? 0 : (a.entrada ? -1 : 1);
  });

  let litros = 0;
  let valor = 0;
  let custoMedio = 0;
  let litrosSemLastro = 0;
  // V4.34: o litro sai do tanque pelo preco da ULTIMA carga, nao pela media.
  // `custoMedio` continua sendo o que foi de fato PAGO pelo que esta no
  // tanque — e por isso o saldo em R$ nao muda. A diferenca entre os dois
  // criterios vira um numero proprio, em vez de ficar escondida dentro do
  // custo de cada veiculo.
  let precoLitro = 0;
  let diferencaValorizacao = 0;
  movimentos.forEach(function (m) {
    if (m.entrada) {
      litros += m.litros;
      valor += m.valor;
      custoMedio = litros > 0 ? valor / litros : custoMedio;
      // Ajuste de estoque entra com litros negativos (perda medida) e nao
      // redefine o preco: `precoLitroCarga_` devolve 0 para litro nao
      // positivo, e o `||` mantem o preco da ultima carga de verdade.
      precoLitro = precoLitroCarga_(m.litros, m.valor) || precoLitro;
      return;
    }
    if (litros <= 0) {
      // Saida sem estoque: acontece quando ha abastecimento interno antes de
      // qualquer carga registrada. Nao inventa custo — contabiliza para a
      // conferencia acusar.
      litrosSemLastro += m.litros;
      return;
    }
    const consumidos = Math.min(m.litros, litros);
    litrosSemLastro += m.litros - consumidos;
    diferencaValorizacao += consumidos * (precoLitro - custoMedio);
    valor -= consumidos * custoMedio;
    litros -= consumidos;
    if (litros <= 0.0001) { litros = 0; valor = 0; }
  });

  return {
    produto: alvo,
    litros: litros,
    valor: valor,
    custoMedio: custoMedio,
    // O que o tanque COBRA de um abastecimento interno.
    precoLitro: precoLitro,
    diferencaValorizacao: Math.round(diferencaValorizacao * 100) / 100,
    litrosSemLastro: litrosSemLastro,
  };
}

/**
 * Tipo de abastecimento efetivo.
 *
 * Campo vazio (base legada, ou importacao) cai no que o TIPO DE DESPESA ja dizia:
 * "Combustivel Proprio" saiu do tanque, "Combustivel Terceiros" veio de posto.
 * Assim o historico inteiro responde a pergunta sem precisar ser reeditado.
 */
function tipoAbastecimentoDe_(tipo, valorGravado) {
  const gravado = String(valorGravado || '').trim();
  if (gravado) {
    return gravado.toUpperCase() === ABASTECIMENTO_INTERNO.toUpperCase()
      ? ABASTECIMENTO_INTERNO : ABASTECIMENTO_EXTERNO;
  }
  const t = String(tipo || '');
  if (TIPOS_DO_TANQUE.indexOf(t) === -1) return '';
  // ARLA nao tem par Proprio/Terceiros para herdar, entao campo vazio cai em
  // Externo: e o lado que NAO mexe no estoque do tanque, e supor consumo que
  // talvez nao tenha existido seria pior do que pedir a informacao.
  if (t === 'Arla 32') return ABASTECIMENTO_EXTERNO;
  return t === 'Combustivel Proprio'
    ? ABASTECIMENTO_INTERNO : ABASTECIMENTO_EXTERNO;
}

function invalidarCacheFornecedores_() {
  FORNECEDORES_EXEC_CACHE_ = null;
}

/** Reescreve a aba Parâmetros num layout fixo, preservando valores já digitados. */
function montarParametros_() {
  exigirExecucaoMutacao_();
  const sheet = aba_(ABAS.PARAMETROS, true);
  const existentes = {};
  if (sheet.getLastRow() >= LINHA_PARAM_INICIAL) {
    sheet.getRange(LINHA_PARAM_INICIAL, 1, sheet.getLastRow() - LINHA_PARAM_INICIAL + 1, 2)
      .getValues()
      .forEach(function (linha) {
        if (linha[0]) existentes[String(linha[0]).trim()] = linha[1];
      });
  }

  sheet.clear();
  sheet.getRange('A1').setValue('PARÂMETROS DO SISTEMA')
    .setFontSize(14).setFontWeight('bold').setFontColor(CORES.LARANJA);
  sheet.getRange('A2').setValue('Altere apenas a coluna B. O período é recalculado sozinho.  •  Código V' + VERSAO_SISTEMA)
    .setFontStyle('italic').setFontColor('#666666');

  const cabecalho = sheet.getRange(3, 1, 1, 3);
  cabecalho.setValues([['Parâmetro', 'Valor', 'Descrição']]);
  estilizarCabecalho_(cabecalho);

  // V4.7.2: o corte é saneado UMA vez, antes do laço. DIA_INICIO_PERIODO vem antes
  // de DIA_FIM_PERIODO na lista, então derivar um do outro dentro do laço dependeria
  // da ordem dos parâmetros — coisa que ninguém lembra ao inserir um item novo.
  let corteSaneado = Math.floor(Number(
    existentes.hasOwnProperty('DIA_FIM_PERIODO') && existentes['DIA_FIM_PERIODO'] !== ''
      ? existentes['DIA_FIM_PERIODO'] : DIA_CORTE_PADRAO_));
  if (!isFinite(corteSaneado) || corteSaneado < 1 || corteSaneado > 31) {
    corteSaneado = DIA_CORTE_PADRAO_;
  }
  const inicioDerivado = corteSaneado >= DIA_CORTE_MES_CIVIL_ ? 1 : corteSaneado + 1;

  const linhas = PARAMETROS_PADRAO.map(function (p) {
    let valor = existentes.hasOwnProperty(p[0]) && existentes[p[0]] !== '' ? existentes[p[0]] : p[1];

    // Não perpetua um MES_REFERENCIA corrompido (ex.: NaN-NaN) de uma versão anterior.
    // Mantém o valor existente somente se estiver no formato AAAA-MM e representar mês 01..12.
    if (p[0] === 'MES_REFERENCIA') {
      // Em uma instalação nova, a competência nasce automaticamente no período que contém hoje.
      if (!existentes.hasOwnProperty(p[0]) || existentes[p[0]] === '') valor = mesReferenciaSugeridoHoje_();
      try {
        valor = normalizarMesReferencia_(valor);
      } catch (e) {
        valor = mesReferenciaSugeridoHoje_();
      }
    }

    // O corte deixou de ser fixo: o instalador SANEIA em vez de sobrescrever, então
    // um corte legítimo configurado pelo administrador sobrevive à reinstalação.
    if (p[0] === 'DIA_FIM_PERIODO') valor = corteSaneado;
    if (p[0] === 'DIA_INICIO_PERIODO') valor = inicioDerivado;

    // V4.5: autorrecuperação de parâmetros administrativos após restauração/edição manual.
    // Se um valor incompatível entrar por um backup antigo, o instalador corrige sem exigir código.
    if (p[0] === 'EMPRESA') {
      valor = String(valor || '').trim().slice(0, 150) || String(p[1]);
    }
    if (p[0] === 'CUSTO_HORA_MOTORISTA') {
      const custo = Number(String(valor).replace(',', '.'));
      valor = isFinite(custo) && custo >= 0 && custo <= 1000000 ? custo : p[1];
    }
    if (p[0] === 'BASE_RATEIO') {
      valor = String(valor || '').trim().slice(0, 500) || String(p[1]);
    }
    if (p[0] === 'DOMINIOS_LOGIN') {
      const dominios = normalizarDominiosLogin_(valor);
      valor = dominios.dominios.length && !dominios.invalidos.length ? dominios.valor : String(p[1]);
    }

    return [p[0], valor, p[2]];
  });
  sheet.getRange(LINHA_PARAM_INICIAL, 1, linhas.length, 3).setValues(linhas);
  // Impede o Sheets de converter 2026-07 automaticamente em uma data.
  sheet.getRange(LINHA_PARAM_INICIAL, 2).setNumberFormat('@').setValue(String(linhas[0][1]));
  sheet.getRange(LINHA_PARAM_INICIAL, 2, linhas.length, 1)
    .setBackground(CORES.LARANJA_CLARO)
    .setFontWeight('bold')
    .setHorizontalAlignment('left');
  normalizarFormatosParametros_(sheet, linhas.length);

  const linhaCalc = LINHA_PARAM_INICIAL + linhas.length + 1;
  sheet.getRange(linhaCalc, 1).setValue('PERÍODO CALCULADO')
    .setFontWeight('bold').setFontColor(CORES.LARANJA);

  const celMes = 'B' + LINHA_PARAM_INICIAL;
  const celDiaIni = 'B' + (LINHA_PARAM_INICIAL + 3);
  const celDiaFim = 'B' + (LINHA_PARAM_INICIAL + 4);

  // V4.8: o período usa o dia de corte (B8), não mais 26/25 fixos. Com o corte
  // configurável, as fórmulas fixas davam um PERIODO_INI/FIM diferente do que o script
  // usava — e todo relatório por fórmula filtrava outro intervalo.
  const fPeriodo = formulasPeriodoParametros_();
  sheet.getRange(linhaCalc + 1, 1).setValue('Início do período');
  sheet.getRange(linhaCalc + 1, 2).setFormula(fx_(fPeriodo.inicio));
  sheet.getRange(linhaCalc + 2, 1).setValue('Fim do período');
  sheet.getRange(linhaCalc + 2, 2).setFormula(fx_(fPeriodo.fim));
  sheet.getRange(linhaCalc + 3, 1).setValue('Lançamentos no período');
  // Faixa fechada: A:A inteiro varria a grade toda (20 mil+ linhas) a cada edição.
  const fimLanc = limiteLancamentosAtual_();
  sheet.getRange(linhaCalc + 3, 2).setFormula(fx_(
    '=COUNTIFS(' + ref_(ABAS.LANCAMENTOS) + '!A2:A' + fimLanc + ',">="&B' + (linhaCalc + 1) +
    ',' + ref_(ABAS.LANCAMENTOS) + '!A2:A' + fimLanc + ',"<"&(B' + (linhaCalc + 2) + '+1))'));
  // (V4.8: "< fim+1" com número inteiro. O "+0,99999" anterior foi escrito com ponto
  // decimal e virava #ERROR! em planilha pt-BR, onde o decimal é vírgula.)
  sheet.getRange(linhaCalc + 4, 1).setValue('Soma dos % de rateio');
  sheet.getRange(linhaCalc + 4, 2).setFormula(fx_(
    '=SUM(' + ref_(ABAS.CENTROS) + '!B2:B)'));

  sheet.getRange(linhaCalc + 1, 2, 2, 1).setNumberFormat('dd/mm/yyyy');
  sheet.getRange(linhaCalc + 4, 2).setNumberFormat('0.00%');
  sheet.getRange(linhaCalc + 1, 2, 4, 1)
    .setBackground(CORES.CINZA).setFontWeight('bold');

  // alerta visual quando os percentuais nao fecham 100%
  const regra = SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied(fx_('=ROUND(B' + (linhaCalc + 4) + ',4)<>1'))
    .setBackground(CORES.VERMELHO)
    .setRanges([sheet.getRange(linhaCalc + 4, 2)])
    .build();
  sheet.setConditionalFormatRules([regra]);

  sheet.setColumnWidth(1, 210);
  sheet.setColumnWidth(2, 190);
  sheet.setColumnWidth(3, 420);
  sheet.setHiddenGridlines(true);

  PropertiesService.getDocumentProperties()
    .setProperty('LINHA_PERIODO_INI', String(linhaCalc + 1));
  // Se houver período com datas livres, as células recebem as datas escolhidas.
  aplicarPeriodoNaPlanilha_();
}

/** Fórmulas padrão (por dia de corte) de início/fim do período na aba Parâmetros. */
function formulasPeriodoParametros_() {
  const celMes = 'B' + LINHA_PARAM_INICIAL;
  const celDiaFim = 'B' + (LINHA_PARAM_INICIAL + 4);
  const anoMes = 'VALUE(LEFT(' + celMes + ',4)),VALUE(MID(' + celMes + ',6,2))';
  return {
    inicio: '=IF(' + celDiaFim + '>=' + DIA_CORTE_MES_CIVIL_ + ',DATE(' + anoMes + ',1),' +
      'DATE(VALUE(LEFT(' + celMes + ',4)),VALUE(MID(' + celMes + ',6,2))-1,' + celDiaFim + '+1))',
    fim: '=IF(' + celDiaFim + '>=' + DIA_CORTE_MES_CIVIL_ + ',' +
      'DATE(VALUE(LEFT(' + celMes + ',4)),VALUE(MID(' + celMes + ',6,2))+1,0),' +
      'DATE(' + anoMes + ',' + celDiaFim + '))',
  };
}

/**
 * Sincroniza as células PERIODO_INI/PERIODO_FIM (usadas pelas fórmulas da planilha:
 * títulos, Consulta, Relatórios) com o período em vigor: datas livres, quando houver,
 * ou as fórmulas padrão do dia de corte.
 */
/**
 * Tira o formato de DATA das celulas de parametro.
 *
 * A lista de parametros cresceu ao longo das versoes, e as linhas do "PERIODO
 * CALCULADO" — que sao datas — foram descendo junto. O formato dd/mm/yyyy
 * ficou onde elas estavam: na planilha do usuario, HORA_ALERTA aparecia como
 * 07/01/1900 e ESTOQUE_MINIMO_L como 14/05/1901. Os valores (7 e 500) estavam
 * certos por dentro; o que mentia era a tela — e quem editasse ali veria o
 * Sheets converter o que digitou em data.
 *
 * MES_REFERENCIA continua como texto: "2026-07" vira data sozinho.
 */
function normalizarFormatosParametros_(sheet, quantas) {
  if (!sheet || !quantas) return;
  const cel = sheet.getRange(LINHA_PARAM_INICIAL, 2);

  // Le ANTES de mexer em formato nenhum: e a unica leitura em que a celula ainda
  // devolve o que o usuario enxerga.
  let mes = '';
  try { mes = normalizarMesReferencia_(cel.getValue()); } catch (e) { mes = ''; }

  // V4.48.1: 'General' comeca na SEGUNDA linha. Tirar o formato texto da linha do
  // MES_REFERENCIA faz o Sheets reinterpretar "2026-12" como data na hora, e o '@'
  // reaplicado em seguida passa a mostrar o numero de serie (46357). Foi o defeito
  // que a V4.48.0 introduziu: a correcao do formato quebrava a competencia.
  if (quantas > 1) {
    sheet.getRange(LINHA_PARAM_INICIAL + 1, 2, quantas - 1, 1).setNumberFormat('General');
  }
  cel.setNumberFormat('@');

  // Regrava como texto: conserta a celula que ja nasceu convertida. Se nao deu para
  // entender o valor, deixa como esta — melhor um valor estranho que um apagado.
  if (mes) cel.setValue(mes);
}

function aplicarPeriodoNaPlanilha_() {
  const sheet = ss_().getSheetByName(ABAS.PARAMETROS);
  const linhaIni = Number(PropertiesService.getDocumentProperties().getProperty('LINHA_PERIODO_INI'));
  if (!sheet || !linhaIni) return;
  let mes = '';
  try { mes = normalizarMesReferencia_(sheet.getRange(LINHA_PARAM_INICIAL, 2).getValue()); } catch (e) { mes = ''; }
  const livre = periodoLivreAtivo_(mes);
  const celIni = sheet.getRange(linhaIni, 2);
  const celFim = sheet.getRange(linhaIni + 1, 2);
  if (livre) {
    celIni.setValue(new Date(livre.inicio.getFullYear(), livre.inicio.getMonth(), livre.inicio.getDate()));
    celFim.setValue(new Date(livre.fim.getFullYear(), livre.fim.getMonth(), livre.fim.getDate()));
    sheet.getRange(linhaIni, 3).setValue('DATAS LIVRES — para mudar, digite novas datas em B' + linhaIni +
      '/B' + (linhaIni + 1) + '; para voltar à regra do dia de corte, altere DIA_FIM_PERIODO');
  } else {
    const f = formulasPeriodoParametros_();
    celIni.setFormula(fx_(f.inicio));
    celFim.setFormula(fx_(f.fim));
    sheet.getRange(linhaIni, 3).setValue('');
  }
  celIni.setNumberFormat('dd/mm/yyyy');
  celFim.setNumberFormat('dd/mm/yyyy');
  // Conserta tambem aqui, e nao so no Instalar: trocar o dia de corte e a
  // operacao que o usuario faz quando o formato o incomoda.
  normalizarFormatosParametros_(sheet, PARAMETROS_PADRAO.length);
  // Contagem de lançamentos do período (regravada aqui para corrigir planilhas que
  // ficaram com a fórmula antiga "+0.99999", que dava #ERROR! em pt-BR).
  const fimLanc = limiteLancamentosAtual_();
  sheet.getRange(linhaIni + 2, 2).setFormula(fx_(
    '=COUNTIFS(' + ref_(ABAS.LANCAMENTOS) + '!A2:A' + fimLanc + ',">="&B' + linhaIni +
    ',' + ref_(ABAS.LANCAMENTOS) + '!A2:A' + fimLanc + ',"<"&(B' + (linhaIni + 1) + '+1))'))
    .setNumberFormat('#,##0');
  sheet.getRange('A2').setValue('Altere apenas a coluna B. O período é recalculado sozinho.  •  Código V' + VERSAO_SISTEMA);
}

function criarIntervalosNomeados_() {
  exigirExecucaoMutacao_();
  const planilha = ss_();
  const sheet = aba_(ABAS.PARAMETROS);
  const linhaIni = Number(PropertiesService.getDocumentProperties().getProperty('LINHA_PERIODO_INI'));

  const nomeados = {
    PERIODO_INI: sheet.getRange(linhaIni, 2),
    PERIODO_FIM: sheet.getRange(linhaIni + 1, 2),
    PARAM_MES: sheet.getRange(LINHA_PARAM_INICIAL, 2),
    PARAM_EMPRESA: sheet.getRange(LINHA_PARAM_INICIAL + 1, 2),
    PARAM_HORA_MOTORISTA: sheet.getRange(LINHA_PARAM_INICIAL + 2, 2),
    PARAM_DIA_INICIO: sheet.getRange(LINHA_PARAM_INICIAL + 3, 2),
    PARAM_DIA_FIM: sheet.getRange(LINHA_PARAM_INICIAL + 4, 2),
    PARAM_BASE_RATEIO: sheet.getRange(LINHA_PARAM_INICIAL + 5, 2),
  };

  planilha.getNamedRanges().forEach(function (nr) {
    if (nomeados.hasOwnProperty(nr.getName())) nr.remove();
  });
  Object.keys(nomeados).forEach(function (nome) {
    planilha.setNamedRange(nome, nomeados[nome]);
  });
}

function novoIdLancamento_() {
  const data = Utilities.formatDate(new Date(), timezone_(), 'yyyyMMdd');
  return 'LAN-' + data + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 10).toUpperCase();
}

/** Garante IDs para o histórico sem alterar os dados financeiros. */
function garantirIdsLancamentos_() {
  const sheet = ss_().getSheetByName(ABAS.LANCAMENTOS);
  if (!sheet || quantidadeLancamentosReais_() < 1) return 0;
  garantirColunas_(sheet, COL_LANC.ID);
  const n = quantidadeLancamentosReais_();
  const placas = sheet.getRange(2, COL_LANC.PLACA, n, 1).getDisplayValues();
  const ids = sheet.getRange(2, COL_LANC.ID, n, 1).getDisplayValues();
  let mudou = false, total = 0;
  for (let i = 0; i < n; i++) {
    if (!String(placas[i][0] || '').trim() || String(ids[i][0] || '').trim()) continue;
    ids[i][0] = novoIdLancamento_();
    mudou = true; total++;
  }
  if (mudou) sheet.getRange(2, COL_LANC.ID, n, 1).setValues(ids).setNumberFormat('@');
  return total;
}

/**
 * Assinatura de duplicidade — com documento e TAMBEM sem.
 *
 * Ate a V4.43 ela devolvia vazio quando nao havia documento, e
 * `localizarDuplicidadeLancamento_` desistia. Abastecimento INTERNO nao tem NF
 * por decisao de projeto (a nota e a da carga do tanque), entao o fluxo mais
 * usado da operacao era o UNICO sem nenhuma guarda contra lancamento em dobro:
 * dois envios baixavam o tanque duas vezes e estragavam o km/L do veiculo.
 *
 * Sem documento, o que identifica o lancamento e o conjunto: data, placa,
 * tipo, valor e litros. O prefixo separa os dois mundos — um lancamento COM
 * nota nao e duplicata de um SEM nota, e sem o prefixo as duas assinaturas
 * poderiam coincidir por acaso.
 *
 * `toFixed` aqui e CHAVE de comparacao, nunca texto que alguem le.
 */
function assinaturaLancamento_(data, placa, tipo, valor, documento, litros) {
  const doc = String(documento || '').trim().toUpperCase().replace(/\s+/g, ' ');
  const dataChave = ehDataReal_(data)
    ? Utilities.formatDate(data, timezone_(), 'yyyy-MM-dd') : String(data || '');
  const base = [dataChave, normalizaPlaca_(placa), String(tipo || '').trim().toUpperCase(),
    Number(valor || 0).toFixed(2)];
  if (doc) return 'D|' + base.concat([doc]).join('|');
  return 'S|' + base.concat([Number(litros || 0).toFixed(3)]).join('|');
}

/** A mensagem da duplicidade, que muda conforme exista ou não a NF. */
function textoDuplicidadeLancamento_(duplicado, documento, litros) {
  const onde = duplicado.id
    ? ' (ID ' + duplicado.id + ', linha ' + duplicado.linha + ')' : '';
  if (String(documento || '').trim()) {
    return 'Possível lançamento duplicado: o documento "' + documento +
      '" já foi lançado para esta placa/data/tipo/valor' + onde + '. Revise antes de continuar.';
  }
  return 'Possível lançamento duplicado: já existe um lançamento com a MESMA data, placa, ' +
    'tipo, valor' + (litros > 0 ? ' e ' + numBR_(litros, 3) + ' L' : '') + onde +
    '. Abastecimento interno não tem NF — a nota é a da carga do tanque —, então a ' +
    'conferência é essa. Se for mesmo um segundo lançamento, confirme para gravar.';
}

function localizarDuplicidadeLancamento_(data, placa, tipo, valor, documento, litros) {
  const alvo = assinaturaLancamento_(data, placa, tipo, valor, documento, litros);
  if (!alvo) return null;
  const sheet = ss_().getSheetByName(ABAS.LANCAMENTOS);
  const n = quantidadeLancamentosReais_();
  if (!sheet || n < 1) return null;

  // Sem documento nao da para usar a coluna da NF como atalho: ela esta vazia
  // em TODO abastecimento interno. Uma leitura so, de A..F, e a comparacao e
  // feita em memoria — a coluna do documento vem junto de proposito, para um
  // lancamento COM nota nunca casar com um SEM nota.
  if (String(documento || '').trim() === '') {
    const faixa = sheet.getRange(2, 1, n, COL_LANC.DOCUMENTO).getValues();
    for (let i = faixa.length - 1; i >= 0; i--) {
      const l = faixa[i];
      if (assinaturaLancamento_(l[L_.DATA], l[L_.PLACA], l[L_.TIPO], l[L_.VALOR],
          l[L_.DOCUMENTO], l[L_.LITROS]) !== alvo) continue;
      const numeroLinha = i + 2;
      const completa = sheet.getRange(numeroLinha, 1, 1, COL_LANC.ID).getValues()[0];
      return {
        linha: numeroLinha,
        id: String(completa[L_.ID] || ''),
        documento: '',
        litros: Number(l[L_.LITROS]) || 0,
      };
    }
    return null;
  }

  // O documento costuma ser único. Primeiro lemos apenas a coluna G (1 célula por linha),
  // em vez de trazer as 12 colunas da base em todo lançamento. Só buscamos a linha completa
  // quando o documento normalizado coincide — importante quando a base crescer.
  const docAlvo = String(documento || '').trim().toUpperCase().replace(/\s+/g, ' ');
  const documentos = sheet.getRange(2, COL_LANC.DOCUMENTO, n, 1).getDisplayValues();
  for (let i = documentos.length - 1; i >= 0; i--) {
    const docLinha = String(documentos[i][0] || '').trim().toUpperCase().replace(/\s+/g, ' ');
    if (docLinha !== docAlvo) continue;
    const numeroLinha = i + 2;
    const l = sheet.getRange(numeroLinha, 1, 1, COL_LANC.ID).getValues()[0];
    // Indices nomeados: l[6] era o Documento no layout ate a V4.7 e virou a Observacao
    // na V4.7.2. Cru, isso comparava a assinatura contra o campo errado e a deteccao
    // de duplicidade parava de achar duplicata nenhuma — em silencio.
    if (assinaturaLancamento_(l[L_.DATA], l[L_.PLACA], l[L_.TIPO], l[L_.VALOR],
        l[L_.DOCUMENTO], l[L_.LITROS]) === alvo) {
      return {
        linha: numeroLinha,
        id: String(l[L_.ID] || ''),
        documento: String(l[L_.DOCUMENTO] || ''),
      };
    }
  }
  return null;
}

/**
 * Memo da classificacao, por execucao.
 *
 * `classificacaoVeiculoAtual_` varre a lista inteira de veiculos a cada
 * chamada, e e chamada DENTRO DE LACOS em cinco lugares (importacao, reparo de
 * colagem deslocada, reclassificacao, onEdit em bloco). Com 167 veiculos isso
 * vira varredura sobre varredura.
 *
 * O memo e amarrado a IDENTIDADE do array de veiculos, nao a uma flag paralela.
 * Onze pontos do codigo zeram VEICULOS_EXEC_CACHE_, e um memo com invalidacao
 * propria teria de ser limpo nos onze — o decimo-segundo ponto escrito no
 * futuro gravaria centro errado no lancamento, em silencio. Quando o cache cai,
 * a releitura devolve um array NOVO, a identidade muda, e o memo se descarta
 * sozinho. Nao ha segundo lugar para lembrar.
 */
let CLASSIF_MEMO_EXEC_ = null;

function classificacaoVeiculoAtual_(placaOuPatrimonio) {
  const fonte = dadosVeiculosExecucao_();
  if (!CLASSIF_MEMO_EXEC_ || CLASSIF_MEMO_EXEC_.fonte !== fonte) {
    CLASSIF_MEMO_EXEC_ = { fonte: fonte, mapa: {} };
  }
  // Prefixo: uma placa chamada "__proto__" nao pode alcancar o prototipo.
  const chave = '#' + String(placaOuPatrimonio == null ? '' : placaOuPatrimonio);
  const guardado = CLASSIF_MEMO_EXEC_.mapa[chave];
  if (guardado) return { centro: guardado.centro, categoria: guardado.categoria };

  const calculado = classificacaoVeiculoAtualSemMemo_(placaOuPatrimonio);
  CLASSIF_MEMO_EXEC_.mapa[chave] = calculado;
  return { centro: calculado.centro, categoria: calculado.categoria };
}

function classificacaoVeiculoAtualSemMemo_(placaOuPatrimonio) {
  const resolvido = resolverVeiculo_(placaOuPatrimonio, false);
  if (!resolvido.ok) return { centro: '⚠ sem cadastro', categoria: '⚠ sem cadastro' };
  return {
    centro: normalizarCentroCusto_(resolvido.veiculo.centro) || '⚠ sem cadastro',
    categoria: String(resolvido.veiculo.categoria || '').trim() || '⚠ sem cadastro'
  };
}

/**
 * Centro/Categoria deixam de ser lookup vivo e viram snapshots do lançamento.
 * Na migração, os valores já exibidos pela versão anterior são preservados como baseline.
 */
function garantirSnapshotsClassificacaoLancamentos_() {
  const sheet = ss_().getSheetByName(ABAS.LANCAMENTOS);
  if (!sheet) return 0;
  const n = quantidadeLancamentosReais_();
  const faixaCab = sheet.getRange(1, COL_LANC.CENTRO, 1, 2);
  const formulasCab = faixaCab.getFormulas()[0];
  const migrandoFormulaAntiga = formulasCab.some(function(f){ return !!String(f || '').trim(); });
  const existentes = n > 0 ? sheet.getRange(2, COL_LANC.CENTRO, n, 2).getDisplayValues() : [];
  const placas = n > 0 ? sheet.getRange(2, COL_LANC.PLACA, n, 1).getDisplayValues() : [];
  faixaCab.setValues([['Centro de Custo', 'Categoria']]);
  if (!n) return 0;
  let alterados = 0;
  for (let i = 0; i < n; i++) {
    if (!String(placas[i][0] || '').trim()) continue;
    const atualCentro = String(existentes[i][0] || '').trim();
    const atualCategoria = String(existentes[i][1] || '').trim();
    const precisaCentro = !atualCentro || atualCentro === '⚠ sem cadastro' || atualCentro === '#REF!';
    const precisaCategoria = !atualCategoria || atualCategoria === '⚠ sem cadastro' || atualCategoria === '#REF!';
    if (!precisaCentro && !precisaCategoria) continue;
    const c = classificacaoVeiculoAtual_(placas[i][0]);
    if (precisaCentro) existentes[i][0] = c.centro;
    if (precisaCategoria) existentes[i][1] = c.categoria;
    alterados++;
  }
  if (migrandoFormulaAntiga || alterados) sheet.getRange(2, COL_LANC.CENTRO, n, 2).setValues(existentes);
  return alterados;
}

function preencherClassificacaoLinhaLancamento_(sheet, linha, placa) {
  const c = classificacaoVeiculoAtual_(placa);
  sheet.getRange(linha, COL_LANC.CENTRO, 1, 2).setValues([[c.centro, c.categoria]]);
  return c;
}

/**
 * Migração única V4.7: registros de oficina criados antes do novo detalhamento recebem
 * uma marca explícita de legado. Assim a atualização não cria pendências retroativas nem
 * inventa peça/serviço que não existia na origem.
 */
function garantirBaselineDetalhesOficina_() {
  const props = PropertiesService.getDocumentProperties();
  if (props.getProperty(PROP_BASELINE_OFICINA_V47_) === 'SIM') return 0;
  const sheet = ss_().getSheetByName(ABAS.LANCAMENTOS);
  const n = quantidadeLancamentosReais_();
  if (!sheet || n < 1) {
    props.setProperty(PROP_BASELINE_OFICINA_V47_, 'SIM');
    return 0;
  }
  garantirColunas_(sheet, TOTAL_COL_LANC);
  const tipos = sheet.getRange(2, COL_LANC.TIPO, n, 1).getDisplayValues();
  const detalhes = sheet.getRange(2, COL_LANC.NATUREZA_OFICINA, n, 2).getDisplayValues();
  let alterados = 0;
  for (let i = 0; i < n; i++) {
    const tipo = String(tipos[i][0] || '').trim();
    if (TIPOS_OFICINA.indexOf(tipo) === -1) continue;
    const nat = String(detalhes[i][0] || '').trim();
    const det = String(detalhes[i][1] || '').trim();
    if (nat || det) continue;
    detalhes[i][0] = NATUREZA_OFICINA_LEGADO_;
    detalhes[i][1] = 'Registro anterior à V4.7; peça/serviço não estava discriminado na versão de origem.';
    alterados++;
  }
  if (alterados) sheet.getRange(2, COL_LANC.NATUREZA_OFICINA, n, 2).setValues(detalhes);
  props.setProperty(PROP_BASELINE_OFICINA_V47_, 'SIM');
  return alterados;
}

/**
 * V4.8: conserta linhas coladas com as colunas deslocadas uma casa para a direita
 * (layout antigo, com a coluna Setor). Sintomas nessas linhas: um valor digitado na
 * coluna J (Período), que derruba a fórmula da coluna inteira com #REF!, e um nome de
 * CENTRO gravado no lugar da CATEGORIA.
 *
 * Não adivinha o significado do que estava deslocado: preserva o texto na Observação
 * (com a marca "colagem deslocada"), refaz Centro/Categoria pelo cadastro do veículo e
 * limpa J. Valor, data, placa, tipo e documento não são tocados.
 */
function repararLancamentosDeslocados_(sheet) {
  const n = quantidadeLancamentosReais_();
  if (n < 1) return 0;
  // Sem a fórmula em J1, o que sobra em J2:J é só o que foi digitado/colado.
  sheet.getRange(1, COL_LANC.PERIODO).setValue('Período');
  SpreadsheetApp.flush();
  const dados = sheet.getRange(2, 1, n, TOTAL_COL_LANC).getValues();
  const centros = {};
  dadosCentrosExecucao_().forEach(function (c) {
    const nome = normalizarCentroCusto_(c[0]);
    if (nome) centros[nome.toUpperCase()] = true;
  });
  const categorias = {};
  CATEGORIAS_VEICULO_PADRAO.concat(dadosVeiculosExecucao_().map(function (v) {
    return String(v[COL_VEIC.CATEGORIA - 1] || '');
  })).forEach(function (c) { if (String(c).trim()) categorias[String(c).trim().toUpperCase()] = true; });

  let corrigidas = 0;
  dados.forEach(function (l, i) {
    if (!String(l[L_.PLACA] || '').trim()) return;
    const literalJ = String(l[L_.PERIODO] == null ? '' : l[L_.PERIODO]).trim();
    const cat = String(l[L_.CATEGORIA] || '').trim().toUpperCase();
    const categoriaEhCentro = cat && centros[cat] && !categorias[cat];
    if (!literalJ && !categoriaEhCentro) return;
    const linha = i + 2;
    const deslocado = [l[L_.OBSERVACAO], l[L_.CENTRO]]
      .map(function (x) { return String(x == null ? '' : x).trim(); })
      .filter(function (x) { return x; });
    const c = classificacaoVeiculoAtual_(l[L_.PLACA]);
    sheet.getRange(linha, COL_LANC.OBSERVACAO).setValue(
      deslocado.length ? ('Colagem deslocada corrigida — ' + deslocado.join(' | ')).slice(0, 1000) : '');
    sheet.getRange(linha, COL_LANC.CENTRO, 1, 2).setValues([[c.centro, c.categoria]]);
    sheet.getRange(linha, COL_LANC.PERIODO).clearContent();
    corrigidas++;
  });
  if (corrigidas) registrarLog_('Reparar lançamentos deslocados', corrigidas + ' linha(s) realinhada(s); coluna Período restaurada');
  return corrigidas;
}

/**
 * V4.8: renomeações pedidas pela operação.
 *   - natureza de oficina "Peça + serviço" passa a ser "Serviço" (base inteira: a
 *     natureza não entra no lacre de integridade dos meses fechados);
 *   - categoria de veículo "Carro Novo" passa a ser "Carro" (cadastro e lançamentos do
 *     período aberto; a categoria de meses fechados faz parte do lacre e não muda).
 */
function migrarNomesV48_() {
  let total = 0;
  const lanc = ss_().getSheetByName(ABAS.LANCAMENTOS);
  const n = quantidadeLancamentosReais_();
  if (lanc && n > 0) {
    const nat = lanc.getRange(2, COL_LANC.NATUREZA_OFICINA, n, 1);
    const vNat = nat.getValues();
    let mudouNat = false;
    vNat.forEach(function (l) { if (String(l[0]).trim() === 'Peça + serviço') { l[0] = 'Serviço'; mudouNat = true; total++; } });
    if (mudouNat) nat.setValues(vNat);
    let inicio = null;
    try { inicio = periodoAtual_().inicio; } catch (e) { inicio = null; }
    if (inicio) {
      const datas = lanc.getRange(2, COL_LANC.DATA, n, 1).getValues();
      const cat = lanc.getRange(2, COL_LANC.CATEGORIA, n, 1);
      const vCat = cat.getValues();
      let mudouCat = false;
      vCat.forEach(function (l, i) {
        const d = datas[i][0];
        if (String(l[0]).trim() === 'Carro Novo' && d instanceof Date && d >= inicio) { l[0] = 'Carro'; mudouCat = true; total++; }
      });
      if (mudouCat) cat.setValues(vCat);
    }
  }
  const veic = ss_().getSheetByName(ABAS.VEICULOS);
  if (veic && veic.getLastRow() > 1) {
    const faixa = veic.getRange(2, COL_VEIC.CATEGORIA, veic.getLastRow() - 1, 1);
    const v = faixa.getValues();
    let mudou = false;
    v.forEach(function (l) { if (String(l[0]).trim() === 'Carro Novo') { l[0] = 'Carro'; mudou = true; total++; } });
    if (mudou) { faixa.setValues(v); VEICULOS_EXEC_CACHE_ = null; }
  }
  if (total) registrarLog_('Renomear nomes V4.8', total + ' célula(s): "Peça + serviço" → "Serviço", categoria "Carro Novo" → "Carro"');
  return total;
}

function formatarLancamentos_() {
  exigirExecucaoMutacao_();
  const sheet = aba_(ABAS.LANCAMENTOS);
  const ultima = sheet.getMaxRows();
  repararLancamentosDeslocados_(sheet);
  migrarNomesV48_();
  sheet.getRange(2, COL_LANC.DATA, ultima - 1, 1).setNumberFormat('dd/mm/yyyy');
  sheet.getRange(2, COL_LANC.LITROS, ultima - 1, 1).setNumberFormat('#,##0.000');
  sheet.getRange(2, COL_LANC.VALOR, ultima - 1, 1).setNumberFormat('R$ #,##0.00');

  // Centro/Categoria são snapshots imutáveis do momento do lançamento.
  garantirSnapshotsClassificacaoLancamentos_();

  // Período de competência: dia de corte configurável (DIA_FIM_PERIODO).
  // Continua sem EDATE, que sobre faixa matricial pode propagar #REF! na coluna toda.
  //
  // A versão anterior deslocava 7 dias quando DAY >= 26. Esse truque não generaliza:
  // com corte 1, o dia 31 somado a 31 cairia DOIS meses à frente. DATE() com o mês
  // incrementado resolve na aritmética de calendário — DATE(a,13,1) já vira janeiro
  // do ano seguinte sozinho — e continua indiferente a idioma.
  //
  // Em mês civil (corte >= 28) o corte vira 31 na fórmula, e aí nada desloca:
  // a competência é o próprio mês da data.
  const corteCompetencia = ehMesCivil_() ? 31 : diaCortePeriodo_();
  const faixaData = 'A2:A' + limiteLancamentosAtual_();
  const dataCompetencia = 'DATE(YEAR(' + faixaData + '),MONTH(' + faixaData + ')+' +
    'IF(DAY(' + faixaData + ')>' + corteCompetencia + ',1,0),1)';
  sheet.getRange(1, COL_LANC.PERIODO).setFormula(fx_(
    '={"Período";ARRAYFORMULA(IF(' + faixaData + '="","",' +
    mesIso_(dataCompetencia) + '))}'));

  // ID imutável de negócio. Linhas antigas recebem ID uma única vez na atualização.
  sheet.getRange(1, COL_LANC.ID).setValue('ID Lançamento');
  garantirIdsLancamentos_();
  garantirBaselineDetalhesOficina_();

  estilizarCabecalho_(sheet.getRange(1, COL_LANC.CENTRO, 1, 4));
  sheet.getRange(2, COL_LANC.CENTRO, ultima - 1, 3)
    .setBackground(CORES.CINZA).setFontColor('#555555');
  sheet.getRange(2, COL_LANC.ID, ultima - 1, 1)
    .setBackground('#FAF9F8').setFontColor('#706B6C').setNumberFormat('@');
  sheet.getRange(2, COL_LANC.NATUREZA_OFICINA, ultima - 1, 2)
    .setBackground('#FFF9F4').setFontColor('#4A4546');
  sheet.getRange(1, COL_LANC.NATUREZA_OFICINA).setNote(
    'Preencher nos tipos Oficina Despesa / Oficina Ativo / Oficina Deb Loja.');
  sheet.getRange(1, COL_LANC.DETALHE_OFICINA).setNote(
    'Descreva a peça ou serviço: ex. pastilha de freio dianteira, reparo alternador, troca de embreagem.');
  // I:L são campos técnicos (classificação congelada, competência e ID). Ficam ocultos
  // para reduzir edição acidental; ADMIN pode alternar a visualização pelo menu.
  try { sheet.hideColumns(COL_LANC.CENTRO, COL_LANC.ID - COL_LANC.CENTRO + 1); } catch (e) {}

  const regras = [
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied(fx_('=AND($B2<>"",$I2="⚠ sem cadastro")'))
      .setBackground(CORES.VERMELHO)
      .setRanges([sheet.getRange(2, 1, ultima - 1, COL_LANC.PERIODO)])
      .build(),
    // V4.8 (velocidade): a regra que pintava datas fora do período usava INDIRECT em
    // todas as linhas — função volátil, recalculada a cada edição em qualquer aba.
    // Removida: os formulários já recusam data fora do período e a Validação acusa.
  ];
  sheet.setConditionalFormatRules(regras);
  sheet.setFrozenColumns(2);
}

function formatarOdometro_() {
  exigirExecucaoMutacao_();
  const sheet = aba_(ABAS.ODOMETRO);
  const ultima = sheet.getMaxRows();
  sheet.getRange(2, 1, ultima - 1, 1).setNumberFormat('dd/mm/yyyy');
  sheet.getRange(2, 3, ultima - 1, 1).setNumberFormat('#,##0');
}

/**
 * V4.8: células de texto do cadastro com fórmula quebrada (ex.: "=#REF!", sobra de cópia
 * de outra planilha) viram um aviso legível. Senão o erro se espalha para o Resumo, o
 * Dashboard e os Relatórios, e o "Verificar fórmulas" acusa erro onde não há fórmula.
 */
function corrigirCelulasComErroVeiculos_(sheet) {
  const n = sheet.getLastRow() - 1;
  if (n < 1) return 0;
  let corrigidas = 0;
  [[COL_VEIC.DESCRICAO, '⚠ DESCRIÇÃO A CORRIGIR'], [COL_VEIC.CATEGORIA, '⚠ CATEGORIA A CORRIGIR'],
   [COL_VEIC.CENTRO, '⚠ CENTRO A CORRIGIR'], [COL_VEIC.CODIGO, '']].forEach(function (c) {
    const faixa = sheet.getRange(2, c[0], n, 1);
    const valores = faixa.getValues();
    const formulas = faixa.getFormulas();
    let mudou = false;
    valores.forEach(function (l, i) {
      const erro = ERROS_DE_CELULA.indexOf(String(l[0]).trim()) !== -1 || /#REF!/i.test(formulas[i][0]);
      if (erro) { l[0] = c[1]; mudou = true; corrigidas++; }
      else if (formulas[i][0]) { /* fórmula válida: mantém o valor calculado */ }
    });
    if (mudou) faixa.setValues(valores);
  });
  if (corrigidas) registrarLog_('Cadastro de veículos', corrigidas + ' célula(s) com erro (#REF!) marcadas para correção');
  return corrigidas;
}

function formatarVeiculos_() {
  exigirExecucaoMutacao_();
  const sheet = aba_(ABAS.VEICULOS);
  corrigirCelulasComErroVeiculos_(sheet);
  VEICULOS_EXEC_CACHE_ = null;
  const ultima = sheet.getMaxRows();
  [COL_VEIC.DEPRECIACAO, COL_VEIC.EMPLACAMENTO, COL_VEIC.SEGURO, COL_VEIC.IPVA].forEach(function (c) {
    sheet.getRange(2, c, ultima - 1, 1).setNumberFormat('R$ #,##0.00');
  });
  sheet.getRange(2, COL_VEIC.PRECO_COMBUSTIVEL, ultima - 1, 1).setNumberFormat('R$ #,##0.000');
  sheet.setFrozenColumns(1);

  const regra = SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied(fx_('=$K2="NAO"'))
    .setBackground('#efefef')
    .setFontColor('#999999')
    .setRanges([sheet.getRange(2, 1, ultima - 1, COL_VEIC.ABA_ORIGEM)])
    .build();
  sheet.setConditionalFormatRules([regra]);
}

function formatarCentros_() {
  exigirExecucaoMutacao_();
  const sheet = aba_(ABAS.CENTROS);
  const ultima = sheet.getMaxRows();
  sheet.getRange(2, 2, ultima - 1, 1).setNumberFormat('0.000%');
  preencherCombustivelDosCentros_(sheet);
}

/**
 * Preenche a coluna Combustivel das lojas que ainda nao a tem.
 *
 * So escreve na celula VAZIA. Quem ja decidiu (a loja 05 que abastece, por
 * excecao) nao e sobrescrito a cada Instalar — e o Instalar roda de novo a
 * cada versao. O padrao vem de `centroSemCombustivelPorPadrao_`: lojas 01 a 19
 * e CB01 a CB10 nascem bloqueadas, o resto liberado.
 */
function preencherCombustivelDosCentros_(sheetOpcional) {
  exigirExecucaoMutacao_();
  const sheet = sheetOpcional || aba_(ABAS.CENTROS);
  if (sheet.getLastRow() < 2) return 0;
  const n = sheet.getLastRow() - 1;
  const nomes = sheet.getRange(2, COL_CENTRO.NOME, n, 1).getValues();
  const coluna = sheet.getRange(2, COL_CENTRO.COMBUSTIVEL, n, 1);
  const atuais = coluna.getValues();
  let preenchidos = 0;
  const novos = atuais.map(function (linha, i) {
    const nome = String(nomes[i][0] || '').trim();
    if (!nome) return [linha[0]];
    if (String(linha[0] == null ? '' : linha[0]).trim() !== '') return [linha[0]];
    preenchidos++;
    return [centroSemCombustivelPorPadrao_(nome) ? 'NAO' : 'SIM'];
  });
  if (preenchidos) {
    coluna.setValues(novos);
    CENTROS_EXEC_CACHE_ = null;
    CENTROS_COMBUSTIVEL_EXEC_ = null;
    registrarLog_('Combustível por loja',
      preenchidos + ' loja(s) receberam o padrão (01 a 19 e CB01 a CB10 sem combustível)');
  }
  return preenchidos;
}

function formatarHistorico_() {
  exigirExecucaoMutacao_();
  const sheet = aba_(ABAS.HISTORICO);
  // V4.8: remove linhas duplicadas da mesma competência (ex.: "Wed Jul 01 2026 ..."
  // gravada como texto ao lado da linha 2026-07 correta). Fica a que tem lacre (hash).
  if (sheet.getLastRow() >= 3) {
    const dados = sheet.getRange(2, 1, sheet.getLastRow() - 1, 6).getValues();
    const melhor = {};
    dados.forEach(function (l, i) {
      let mes = '';
      try { mes = normalizarMesReferencia_(l[0]); } catch (e) { return; }
      const pontos = (String(l[3] || '').trim() ? 2 : 0) + (l[0] instanceof Date ? 1 : 0);
      if (!melhor[mes] || pontos > melhor[mes].pontos) melhor[mes] = { i: i, pontos: pontos };
    });
    const apagar = [];
    dados.forEach(function (l, i) {
      let mes = '';
      try { mes = normalizarMesReferencia_(l[0]); } catch (e) { return; }
      if (melhor[mes] && melhor[mes].i !== i) apagar.push(i + 2);
    });
    apagar.reverse().forEach(function (linha) { sheet.deleteRow(linha); });
    if (apagar.length) registrarLog_('Histórico', apagar.length + ' linha(s) duplicada(s) removida(s)');
  }
  const ultima = sheet.getMaxRows();
  sheet.getRange(2, 2, ultima - 1, 1).setNumberFormat('R$ #,##0.00');
  sheet.getRange(2, 3, ultima - 1, 1).setNumberFormat('#,##0');
  sheet.getRange(2, 4, ultima - 1, 1).setNumberFormat('@');
  sheet.getRange(2, 5, ultima - 1, 1).setNumberFormat('dd/mm/yyyy hh:mm:ss');
}

/** Dropdowns de placa, tipo de despesa e centro de custo. */
function aplicarValidacoes_() {
  exigirExecucaoMutacao_();
  const veiculos = aba_(ABAS.VEICULOS);
  const centros = aba_(ABAS.CENTROS);
  const lancamentos = aba_(ABAS.LANCAMENTOS);
  const odometro = aba_(ABAS.ODOMETRO);

  const regraPlaca = SpreadsheetApp.newDataValidation()
    .requireValueInRange(veiculos.getRange('A2:A'), true)
    .setAllowInvalid(true)
    .setHelpText('Selecione uma placa/ID. Nos formulários do sistema também é possível informar o Código Patrimônio.')
    .build();

  const regraTipo = SpreadsheetApp.newDataValidation()
    .requireValueInList(TIPOS_DESPESA, true)
    .setAllowInvalid(false)
    .setHelpText('Escolha um dos tipos de despesa do sistema.')
    .build();

  const regraNaturezaOficina = SpreadsheetApp.newDataValidation()
    .requireValueInList(NATUREZAS_OFICINA.concat([NATUREZA_OFICINA_LEGADO_]), true)
    .setAllowInvalid(false)
    .setHelpText('Obrigatório nos lançamentos de Oficina. Escolha a natureza principal do gasto.')
    .build();

  const regraCentro = SpreadsheetApp.newDataValidation()
    .requireValueInRange(centros.getRange('A2:A'), true)
    .setAllowInvalid(true)
    .build();

  const regraSimNao = SpreadsheetApp.newDataValidation()
    .requireValueInList(['SIM', 'NAO'], true)
    .setAllowInvalid(false)
    .build();

  lancamentos.getRange(2, COL_LANC.PLACA, lancamentos.getMaxRows() - 1, 1).setDataValidation(regraPlaca);
  lancamentos.getRange(2, COL_LANC.TIPO, lancamentos.getMaxRows() - 1, 1).setDataValidation(regraTipo);
  lancamentos.getRange(2, COL_LANC.NATUREZA_OFICINA, lancamentos.getMaxRows() - 1, 1)
    .setDataValidation(regraNaturezaOficina);
  odometro.getRange(2, 2, odometro.getMaxRows() - 1, 1).setDataValidation(regraPlaca);
  veiculos.getRange(2, COL_VEIC.CENTRO, veiculos.getMaxRows() - 1, 1).setDataValidation(regraCentro);
  veiculos.getRange(2, COL_VEIC.ATIVO, veiculos.getMaxRows() - 1, 1).setDataValidation(regraSimNao);
  veiculos.getRange(2, COL_VEIC.COMBUSTIVEL, veiculos.getMaxRows() - 1, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(COMBUSTIVEIS_VEICULO, true)
      .setAllowInvalid(true).build());
  // V4.8: dropdown de categoria (inclui "Carro Novo"); aceita outra categoria digitada.
  veiculos.getRange(2, COL_VEIC.CATEGORIA, veiculos.getMaxRows() - 1, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(listaCategorias_(), true)
      .setAllowInvalid(true).setHelpText('Escolha a categoria do veículo (ex.: Leve, Carro Novo, Truck).').build());
  centros.getRange(2, 3, centros.getMaxRows() - 1, 1).setDataValidation(regraSimNao);

  // ----- V4.7.2: fornecedores, tipo de abastecimento e carga na bomba
  const fornecedores = ss_().getSheetByName(ABAS.FORNECEDORES);
  const bomba = ss_().getSheetByName(ABAS.CARGA_BOMBA);

  if (fornecedores) {
    const regraFornecedor = SpreadsheetApp.newDataValidation()
      .requireValueInRange(fornecedores.getRange('A2:A'), true)
      .setAllowInvalid(true)
      .setHelpText('Escolha um fornecedor cadastrado na aba ' + ABAS.FORNECEDORES + '.')
      .build();
    lancamentos.getRange(2, COL_LANC.FORNECEDOR, lancamentos.getMaxRows() - 1, 1)
      .setDataValidation(regraFornecedor);
    fornecedores.getRange(2, COL_FORN.TIPO, fornecedores.getMaxRows() - 1, 1)
      .setDataValidation(SpreadsheetApp.newDataValidation()
        .requireValueInList(TIPOS_FORNECEDOR, true).setAllowInvalid(true).build());
    fornecedores.getRange(2, COL_FORN.ATIVO, fornecedores.getMaxRows() - 1, 1)
      .setDataValidation(regraSimNao);
  }

  lancamentos.getRange(2, COL_LANC.TIPO_ABASTECIMENTO, lancamentos.getMaxRows() - 1, 1)
    .setDataValidation(SpreadsheetApp.newDataValidation()
      .requireValueInList(TIPOS_ABASTECIMENTO, true).setAllowInvalid(true)
      .setHelpText('Interno = tanque próprio (custo vem da bomba). Externo = posto, com NF.')
      .build());

  if (bomba) {
    bomba.getRange(2, COL_CARGA.PRODUTO, bomba.getMaxRows() - 1, 1)
      .setDataValidation(SpreadsheetApp.newDataValidation()
        .requireValueInList(PRODUTOS_BOMBA, true).setAllowInvalid(false).build());
  }
}

// ==========================================================================
// 03_Relatorios.gs
// ==========================================================================

/**
 * Abas calculadas: Resumo, Rateio por Centro, Dashboard e Consulta Veículo.
 * Nenhuma delas guarda dado digitado - sao 100% formula sobre as abas de dados,
 * entao podem ser reconstruidas a qualquer momento.
 */

/**
 * Envolve uma expressao num ARRAYFORMULA que ignora linhas vazias.
 *
 * ultimaLinha (V4.7.1) fecha a altura do array. Sem ela o comportamento e o
 * original ($A4:$A aberto) - e o que o Rateio continua usando, porque la a
 * coluna A e de centros de custo, com dimensao propria.
 */
function arr_(expressao, ultimaLinha) {
  const fim = ultimaLinha || '';
  return '=ARRAYFORMULA(IF($A4:$A' + fim + '="","",' + expressao + '))';
}

// ---------------------------------------------------------------- RESUMO

/** Colunas congeladas no Resumo (placa + descrição). O título é dividido aqui. */
const COLUNAS_CONGELADAS_RESUMO = 2;

// V4.7.2: 'IPVA R$' entrou como coluna N, ao lado de Emplacamento e Seguro — os
// tres sao encargos anuais do cadastro, diluidos por mes. Tudo de N para a direita
// andou uma casa; o TOTAL segue sendo a ultima coluna, agora U.
// 'Arla 32 R$' entrou como coluna H, junto do Lubrificante — os dois sao fluidos
// de consumo que nao sao combustivel. 'Litros Comb.' (E) segue contando SO litro de
// combustivel: somar ARLA ali estragaria o KM/litro de toda a frota.
const RESUMO_COLUNAS = ['Placa / ID', 'Descrição', 'Categoria', 'Centro de Custo',
  'Litros Comb.', 'Combustível R$', 'Lubrificante R$', 'Arla 32 R$', 'Lavação/Graxa R$',
  'Oficina R$', 'Ativo (Oficina/Plotagem/Carro Novo) R$', 'Pneus R$', 'Multa R$', 'Emplacamento R$',
  'IPVA R$', 'Seguro R$', 'Diária/Pedágio R$', 'Depreciação R$', 'KM Rodado',
  'KM/Litro', 'R$ por KM', 'TOTAL R$',
  // V4.8: gás entra DEPOIS do total, para nenhuma coluna existente mudar de letra
  // (relatórios, Dashboard e Rateio referenciam as letras A..V).
  'Gás (kg)', 'Gás R$',
  // V4.21: as duas colunas que a formatação condicional passa a usar. Vão no
  // FIM pelo mesmo motivo do Gás: as letras A..V são referenciadas por
  // fórmula em Relatórios, Dashboard e Rateio.
  'R$/KM Rodagem', 'Limite da Categoria (2× mediana)'];

/**
 * RESUMO CALCULADO PELO SCRIPT (V4.8)
 * -----------------------------------
 * Até a V4.7 a linha 4 do Resumo tinha 20 ARRAYFORMULA com SUMIFS/MAXIFS/MINIFS.
 * Havia dois problemas graves:
 *
 *   1. CORREÇÃO: no Google Sheets, SUMIFS, MAXIFS e MINIFS NÃO iteram sobre um
 *      critério matricial dentro de ARRAYFORMULA — devolvem um único número, que é
 *      repetido em todas as linhas. Resultado real na base: todos os 168 veículos
 *      com os mesmos 1.005 litros e R$ 3.768,75 (os valores do primeiro veículo), e
 *      os relatórios/contadores mostrando dados que não correspondiam ao lançado.
 *   2. DESEMPENHO: ~18 varreduras de milhares de linhas por veículo, recalculadas a
 *      cada edição em qualquer aba — a principal causa de lentidão da planilha.
 *
 * Agora o Resumo é calculado em memória (uma leitura de Lançamentos, Odômetro e
 * Veículos) e gravado como VALORES num único setValues. Mesmo layout de colunas, então
 * Dashboard, Rateio, Consulta, Relatórios e o Web App continuam lendo do mesmo lugar.
 *
 * Quando recalcula: em toda gravação/exclusão feita pelo sistema, em "Atualizar
 * relatórios", no fechamento/reabertura e quando alguém edita as abas de dados à mão
 * (o onEdit marca o Resumo como desatualizado e o próximo acesso recalcula).
 */
const PROP_RESUMO_DESATUALIZADO_ = 'RESUMO_DESATUALIZADO_V48';

/** Célula com erro de fórmula (#REF!, #N/A…) vira texto vazio no Resumo. */
function textoSemErro_(valor) {
  const t = String(valor == null ? '' : valor);
  return ERROS_DE_CELULA.indexOf(t.trim()) !== -1 ? '' : t;
}

/** Tipo de despesa -> índice (R_) da coluna de valor no Resumo. */
function mapaTipoColunaResumo_() {
  const m = {};  // chaves de exibição; abaixo vira mapa por chave normalizada
  m['Combustivel Proprio'] = R_.COMBUSTIVEL;
  m['Combustivel Terceiros'] = R_.COMBUSTIVEL;
  m['Lubrificante'] = R_.LUBRIFICANTE;
  m['Arla 32'] = R_.ARLA;
  m['Lavacao/Graxa'] = R_.LAVACAO;
  m['Oficina Despesa'] = R_.OFICINA;
  m['Oficina Deb Loja'] = R_.OFICINA;
  m['Oficina Ativo'] = R_.OFICINA_ATIVO;
  m['Plotagem'] = R_.OFICINA_ATIVO;
  m['Carro Novo'] = R_.OFICINA_ATIVO;
  m['Gás'] = R_.GAS;
  m['Pneus'] = R_.PNEUS;
  m['Multa'] = R_.MULTA;
  m['Emplacamento/IPVA/Seguro'] = R_.EMPLACAMENTO;
  m['IPVA'] = R_.IPVA;
  m['Diaria/Pedagio'] = R_.PEDAGIO;
  m['Depreciação'] = R_.DEPRECIACAO;
  m['Depreciacao'] = R_.DEPRECIACAO;
  // As chaves saem NORMALIZADAS (sem acento, sem caixa): "Gás", "Gas", "GÁS" e o "a"
  // decomposto (a + acento combinante, que o Sheets grava ao colar de alguns lugares)
  // caem todos na mesma coluna. Antes, qualquer grafia diferente de "Gás" era
  // descartada em silêncio pelo `indice === undefined` de calcularLinhasResumo_.
  const normalizado = {};
  Object.keys(m).forEach(function (k) { normalizado[chaveTipoDespesa_(k)] = m[k]; });
  return normalizado;
}

/**
 * KM rodado por placa num intervalo: maior menos menor leitura, com pelo menos
 * DUAS leituras.
 *
 * Dono unico de propósito. O Resumo calculava isto no meio de
 * `calcularLinhasResumo_`, e o painel da frota (V4.42) precisa do MESMO numero
 * para um periodo escolhido na tela. Duas implementacoes dariam dois "R$/km"
 * do mesmo veiculo no mesmo mes, sem nada que explicasse a diferenca — e
 * quando dois numeros discordam, ninguem usa nenhum.
 *
 * Uma leitura so nao vira km: ela nao diz percurso nenhum, e tratar como zero
 * e diferente de tratar como "o odometro inteiro".
 */
function kmRodadoPorPlaca_(ini, fim, aceita) {
  const odo = ss_().getSheetByName(ABAS.ODOMETRO);
  const saida = {};
  if (!odo || odo.getLastRow() < 2) return saida;
  const leituras = {};
  lerOdometro_().forEach(function (o) {
    const data = o[0];
    if (!ehDataReal_(data)) return;
    const t = data.getTime();
    if (t < ini || t > fim) return;
    const km = Number(o[2]);
    if (!isFinite(km) || o[2] === '' || o[2] === null) return;
    const chave = normalizaPlaca_(o[1]);
    if (aceita && !aceita(chave)) return;
    const r = leituras[chave] || (leituras[chave] = { n: 0, min: km, max: km });
    r.n++;
    if (km < r.min) r.min = km;
    if (km > r.max) r.max = km;
  });
  Object.keys(leituras).forEach(function (chave) {
    const r = leituras[chave];
    saida[chave] = r.n >= 2 ? r.max - r.min : 0;
  });
  return saida;
}

/** Chave de comparação de um tipo de despesa: sem acento, sem caixa, sem espaço sobrando. */
function chaveTipoDespesa_(tipo) {
  return String(tipo == null ? '' : tipo)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ').trim().toLowerCase();
}

/** Colunas que compõem o TOTAL (Ativo fica de fora: é imobilizado, não despesa). */
const R_COMPOEM_TOTAL_ = ['COMBUSTIVEL', 'LUBRIFICANTE', 'ARLA', 'LAVACAO', 'OFICINA',
  'PNEUS', 'MULTA', 'EMPLACAMENTO', 'IPVA', 'SEGURO', 'PEDAGIO', 'DEPRECIACAO', 'GAS'];

/**
 * Calcula as linhas do Resumo (uma por veículo cadastrado) para o período informado.
 * Função pura sobre os dados lidos: não escreve nada.
 */
function calcularLinhasResumo_(periodo) {
  const p = periodo || periodoAtual_();
  const ini = p.inicio.getTime();
  const fim = p.fim.getTime();
  const largura = TOTAL_COL_RESUMO;
  const linhas = [];
  const porPlaca = {};

  dadosVeiculosExecucao_().forEach(function (v) {
    const placa = String(v[COL_VEIC.PLACA - 1] || '').trim();
    if (!placa) return;
    const chave = normalizaPlaca_(placa);
    if (porPlaca[chave]) return; // placa duplicada no cadastro: conta uma vez
    const l = new Array(largura).fill(0);
    l[R_.PLACA] = placa;
    l[R_.DESCRICAO] = textoSemErro_(v[COL_VEIC.DESCRICAO - 1]);
    l[R_.CATEGORIA] = textoSemErro_(v[COL_VEIC.CATEGORIA - 1]);
    l[R_.CENTRO] = normalizarCentroCusto_(v[COL_VEIC.CENTRO - 1]);
    // V4.36: o EMPLACAMENTO do cadastro NAO entra mais. Ele era o unico valor
    // do sistema que virava custo sem ser lancado: sem data, sem documento,
    // sem competencia e sem log, somado todo mes a cada veiculo, e caindo na
    // MESMA coluna que recebe os lancamentos do tipo 'Emplacamento/IPVA/Seguro'
    // — dois caminhos indistinguiveis para a mesma conta. Emplacamento que
    // acontece de verdade se lanca, como qualquer despesa. O campo IPVA do
    // cadastro ficou, e com outro papel: e so o valor SUGERIDO das 12 parcelas.
    // A coluna R_.EMPLACAMENTO continua existindo e recebendo o que for
    // lancado — inclusive o que ja foi lancado nos meses passados.
    // IPVA NAO entra aqui: desde a V4.8.7 ele e despesa lancada em 12 parcelas e
    // chega pelo laco de lancamentos, como qualquer outro tipo. O campo IPVA do
    // cadastro virou apenas o valor SUGERIDO na hora de lancar.
    l[R_.SEGURO] = Number(v[COL_VEIC.SEGURO - 1]) || 0;
    porPlaca[chave] = l;
    linhas.push(l);
  });

  const colunaDoTipo = mapaTipoColunaResumo_();
  const chavesCombustivel = TIPOS_COMBUSTIVEL.map(chaveTipoDespesa_);
  const chaveGas = chaveTipoDespesa_('Gás');
  const memoChave = {};
  lerLancamentos_().forEach(function (lanc) {
    const data = lanc[L_.DATA];
    if (!(data instanceof Date)) return;
    const t = data.getTime();
    if (isNaN(t) || t < ini || t > fim) return;
    const l = porPlaca[normalizaPlaca_(lanc[L_.PLACA])];
    if (!l) return;
    const tipo = String(lanc[L_.TIPO] || '').trim();
    const chave = memoChave[tipo] !== undefined ? memoChave[tipo] : (memoChave[tipo] = chaveTipoDespesa_(tipo));
    const indice = colunaDoTipo[chave];
    if (indice === undefined) return;
    l[indice] += Number(lanc[L_.VALOR]) || 0;
    if (chavesCombustivel.indexOf(chave) !== -1) l[R_.LITROS] += Number(lanc[L_.LITROS]) || 0;
    if (chave === chaveGas) l[R_.GAS_KG] += Number(lanc[L_.LITROS]) || 0;
  });

  const kmDoPeriodo = kmRodadoPorPlaca_(ini, fim, function (chave) {
    return !!porPlaca[chave];
  });
  Object.keys(kmDoPeriodo).forEach(function (chave) {
    porPlaca[chave][R_.KM] = kmDoPeriodo[chave];
  });

  linhas.forEach(function (l) {
    let total = 0;
    R_COMPOEM_TOTAL_.forEach(function (nome) { total += Number(l[R_[nome]]) || 0; });
    // arredonda em centavos para o total bater com a soma que o usuário faz na tela
    Object.keys(R_).forEach(function (nome) {
      const i = R_[nome];
      if (typeof l[i] === 'number' && i !== R_.LITROS && i !== R_.KM && i !== R_.GAS_KG) l[i] = Math.round(l[i] * 100) / 100;
    });
    l[R_.TOTAL] = Math.round(total * 100) / 100;
    l[R_.LITROS] = Math.round(l[R_.LITROS] * 1000) / 1000;
    l[R_.GAS_KG] = Math.round(l[R_.GAS_KG] * 1000) / 1000;
    l[R_.KM_LITRO] = l[R_.LITROS] > 0 ? l[R_.KM] / l[R_.LITROS] : 0;
    l[R_.RS_KM] = l[R_.KM] > 0 ? l[R_.TOTAL] / l[R_.KM] : 0;
  });
  return linhas;
}

/**
 * Diagnóstico: por que o Gás não entrou no TOTAL?
 * Lista os "tipos" gravados em Lançamentos que o Resumo não reconhece e o valor
 * que cada um deixaria de somar. Rodar pelo editor do Apps Script (ou menu, se quiser).
 */
function diagnosticarGasNoResumo() {
  exigirExecucaoMutacao_();
  const periodo = periodoAtual_();
  const conhecidos = mapaTipoColunaResumo_();
  const contagem = {};
  lerLancamentos_().forEach(function (l) {
    const d = l[L_.DATA];
    if (!(d instanceof Date) || d < periodo.inicio || d > periodo.fim) return;
    const tipo = String(l[L_.TIPO] || '').trim();
    if (conhecidos[chaveTipoDespesa_(tipo)] !== undefined) return;
    const c = contagem[tipo] || (contagem[tipo] = { n: 0, valor: 0 });
    c.n++; c.valor += Number(l[L_.VALOR]) || 0;
  });
  const nomes = Object.keys(contagem);
  alerta_('Diagnóstico do Resumo', nomes.length
    ? 'Tipos no período que o Resumo NÃO soma:\n\n' + nomes.map(function (t) {
        return '• "' + t + '" — ' + contagem[t].n + ' lançamento(s), R$ ' + numBR_(contagem[t].valor, 2);
      }).join('\n')
    : 'Todos os lançamentos do período têm um tipo que o Resumo reconhece.');
}

/**
 * Recalcula e grava os valores do Resumo. Uso interno (sem checagem de perfil): é
 * chamado depois de operações que já foram autorizadas. Devolve quantos veículos.
 */
/**
 * Recalcula e regrava o Resumo inteiro.
 *
 * TRAVADO desde a V4.8.7, e o motivo nao e teorico: lerResumo_ chama
 * garantirResumoAtualizado_, entao ABRIR o dashboard pode disparar esta escrita.
 * Dois usuarios abrindo ao mesmo tempo, depois de alguem editar a aba a mao,
 * entravam os dois aqui. Entre o clearContent de um e o setValues do outro, um
 * terceiro leitor encontrava o Resumo VAZIO — e caia no "Não foi possível
 * calcular o Resumo", que e mensagem de falha grave para uma condicao passageira.
 *
 * Quem nao pega o lock NAO recalcula em paralelo: devolve -2 para o chamador
 * reler o que o outro acabou de gravar. Recalcular junto e justamente o que
 * produz a janela de aba vazia.
 */
const RESUMO_OCUPADO_ = -2;

function atualizarResumo_() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return RESUMO_OCUPADO_;
  try {
    return atualizarResumoSemLock_();
  } finally {
    lock.releaseLock();
  }
}

function atualizarResumoSemLock_() {
  const sheet = ss_().getSheetByName(ABAS.RESUMO);
  if (!sheet) return 0;
  garantirColunas_(sheet, TOTAL_COL_RESUMO);
  // As duas colunas de referência só podem ser calculadas depois que TODAS as
  // linhas existem: a mediana da categoria depende do grupo inteiro.
  const linhas = preencherReferenciaRodagem_(calcularLinhasResumo_(periodoAtual_()));
  const largura = TOTAL_COL_RESUMO;
  const inicio = PRIMEIRA_LINHA_RESUMO_;
  garantirLinhas_(sheet, Math.max(inicio + linhas.length + 5, LIMITE_VEICULOS + 100));
  const ocupadas = Math.max(sheet.getLastRow() - inicio + 1, 0);
  // Remove resíduos (fórmulas antigas ou veículos excluídos) antes de gravar.
  if (ocupadas > 0) sheet.getRange(inicio, 1, ocupadas, largura).clearContent();
  if (linhas.length) sheet.getRange(inicio, 1, linhas.length, largura).setValues(linhas);
  // Cabeçalho das colunas novas (ex.: Gás) antes de o Instalar redesenhar a aba.
  const cab = sheet.getRange(2, 1, 1, largura);
  const rotulos = cab.getValues()[0];
  if (RESUMO_COLUNAS.some(function (r, i) { return i > R_.TOTAL && String(rotulos[i] || '') !== r; })) {
    sheet.getRange(2, R_.TOTAL + 2, 1, largura - R_.TOTAL - 1).setValues([RESUMO_COLUNAS.slice(R_.TOTAL + 1)]);
  }
  try { PropertiesService.getDocumentProperties().deleteProperty(PROP_RESUMO_DESATUALIZADO_); } catch (e) {}
  try { CacheService.getScriptCache().remove(CACHE_INICIO_ATUAL_); } catch (e) {}
  return linhas.length;
}

/**
 * Garante que as regras de validação das colunas Tipo e Natureza aceitam os valores
 * atuais do sistema (evita gravação interrompida depois de uma atualização de código
 * sem rodar o Instalar). Só regrava a regra quando falta algum valor.
 */
function garantirValidacaoTiposLancamento_(sheet, tipo, natureza) {
  function listaDaRegra(coluna) {
    try {
      const regra = sheet.getRange(2, coluna).getDataValidation();
      if (!regra) return null;
      const crit = regra.getCriteriaValues();
      return crit && Array.isArray(crit[0]) ? crit[0].map(String) : null;
    } catch (e) { return null; }
  }
  const max = sheet.getMaxRows() - 1;
  const tipos = listaDaRegra(COL_LANC.TIPO);
  if (tipos && tipo && tipos.indexOf(String(tipo)) === -1) {
    sheet.getRange(2, COL_LANC.TIPO, max, 1).setDataValidation(SpreadsheetApp.newDataValidation()
      .requireValueInList(TIPOS_DESPESA, true).setAllowInvalid(false)
      .setHelpText('Escolha um dos tipos de despesa do sistema.').build());
  }
  const nats = listaDaRegra(COL_LANC.NATUREZA_OFICINA);
  if (nats && natureza && nats.indexOf(String(natureza)) === -1) {
    sheet.getRange(2, COL_LANC.NATUREZA_OFICINA, max, 1).setDataValidation(SpreadsheetApp.newDataValidation()
      .requireValueInList(NATUREZAS_OFICINA.concat([NATUREZA_OFICINA_LEGADO_]), true).setAllowInvalid(false)
      .setHelpText('Obrigatório nos lançamentos de Oficina. Escolha a natureza principal do gasto.').build());
  }
}

/**
 * V4.8 (velocidade): depois de UM lançamento só a linha daquele veículo muda. Grava só
 * essa linha (1 x 22 células) em vez de limpar e regravar o Resumo inteiro. Se a ordem
 * da aba não bater com o cadastro (veículo novo, excluído...), cai no recálculo completo.
 */
function atualizarResumoPlacaSeguro_(placa) {
  try {
    const sheet = ss_().getSheetByName(ABAS.RESUMO);
    if (!sheet) return 0;
    const alvo = normalizaPlaca_(placa);
    const linhas = calcularLinhasResumo_(periodoAtual_());
    const i = linhas.map(function (l) { return normalizaPlaca_(l[R_.PLACA]); }).indexOf(alvo);
    const linhaAba = PRIMEIRA_LINHA_RESUMO_ + i;
    const naAba = i >= 0 ? normalizaPlaca_(sheet.getRange(linhaAba, 1).getValue()) : '';
    const totalAba = Math.max(sheet.getLastRow() - PRIMEIRA_LINHA_RESUMO_ + 1, 0);
    if (i < 0 || naAba !== alvo || totalAba !== linhas.length) return atualizarResumoSeguro_();
    // Mesma trava do recalculo completo: esta grava uma linha so, mas pode cair
    // no meio de um clearContent do recalculo inteiro e escrever numa aba que
    // esta prestes a ser limpa.
    const lockLinha = LockService.getScriptLock();
    if (!lockLinha.tryLock(15000)) return atualizarResumoSeguro_();
    try {
      sheet.getRange(linhaAba, 1, 1, TOTAL_COL_RESUMO).setValues([linhas[i]]);
    } finally {
      lockLinha.releaseLock();
    }
    try { CacheService.getScriptCache().remove(CACHE_INICIO_ATUAL_); } catch (e) {}
    return 1;
  } catch (erro) {
    return atualizarResumoSeguro_();
  }
}

/** Versão tolerante: nunca derruba a operação principal (gravação, exclusão...). */
let ULTIMO_ERRO_RESUMO_ = '';

function atualizarResumoSeguro_() {
  try {
    ULTIMO_ERRO_RESUMO_ = '';
    return atualizarResumo_();
  } catch (erro) {
    ULTIMO_ERRO_RESUMO_ = String(erro && erro.message || erro);
    console.error('atualizarResumo_: ' + erro.message);
    marcarResumoDesatualizado_();
    try { registrarLog_('Aviso Resumo', 'recalcular falhou: ' + erro.message); } catch (e) {}
    return -1;
  }
}

/**
 * TOTAL R$ do período. Antes o fechamento lia a célula T3, que desde a entrada das
 * colunas Arla e IPVA passou a ser o KM/Litro — o Histórico recebia o número errado.
 */
function totalGeralResumo_() {
  SpreadsheetApp.flush();
  const celula = letraColuna_(R_.TOTAL + 1) + '3';
  return Number(aba_(ABAS.RESUMO).getRange(celula).getValue()) || 0;
}

function marcarResumoDesatualizado_() {
  try { PropertiesService.getDocumentProperties().setProperty(PROP_RESUMO_DESATUALIZADO_, '1'); } catch (e) {}
}

/** Recalcula só se alguém editou as abas de dados à mão desde o último cálculo. */
/** Espera quem esta recalculando terminar. Nao recalcula: so da a vez. */
function aguardarResumoLivre_() {
  const espera = LockService.getScriptLock();
  try { espera.waitLock(25000); } catch (e) { /* segue com o que houver na aba */ }
  finally { try { espera.releaseLock(); } catch (e) {} }
}

function garantirResumoAtualizado_() {
  let sujo = false;
  try { sujo = PropertiesService.getDocumentProperties().getProperty(PROP_RESUMO_DESATUALIZADO_) === '1'; } catch (e) {}
  if (!sujo) return;
  // Outro processo ja esta recalculando: esperar o lock dele e mais barato (e mais
  // correto) do que recalcular por cima. Ao sair, a aba ja tem o resultado dele.
  if (atualizarResumoSeguro_() === RESUMO_OCUPADO_) aguardarResumoLivre_();
}

function montarResumo_() {
  exigirExecucaoMutacao_();
  const sheet = aba_(ABAS.RESUMO, true);
  garantirLinhas_(sheet, LIMITE_VEICULOS + 100);
  garantirColunas_(sheet, RESUMO_COLUNAS.length);
  removerFiltro_(sheet);
  sheet.clear();
  limparGraficos_(sheet);
  sheet.clearConditionalFormatRules();

  const n = RESUMO_COLUNAS.length;

  // O título vai em dois blocos: A1:B1 e C1:T1. Um bloco único de A1 até T1
  // impediria congelar as 2 primeiras colunas — o Sheets recusa congelamento
  // que corte uma célula mesclada ao meio.
  sheet.getRange(1, 1, 1, n).breakApart();
  sheet.getRange(1, 1, 1, COLUNAS_CONGELADAS_RESUMO).merge()
    .setValue('RESUMO OPERACIONAL');
  sheet.getRange(1, COLUNAS_CONGELADAS_RESUMO + 1, 1, n - COLUNAS_CONGELADAS_RESUMO).merge()
    .setFormula(fx_(
      '=PARAM_EMPRESA&"   |   PERÍODO: "&' + dataBR_('PERIODO_INI') +
      '&" a "&' + dataBR_('PERIODO_FIM')));
  sheet.getRange(1, 1, 1, n)
    .setBackground(CORES.LARANJA).setFontColor(CORES.TEXTO_CLARO)
    .setFontWeight('bold').setFontSize(13).setVerticalAlignment('middle');
  sheet.setRowHeight(1, 34);

  sheet.getRange(2, 1, 1, n).setValues([RESUMO_COLUNAS]);
  estilizarCabecalho_(sheet.getRange(2, 1, 1, n));
  sheet.setRowHeight(2, 34);

  // ----- linha 3: totais gerais (sempre visivel)
  sheet.getRange('A3').setValue('TOTAL GERAL');
  sheet.getRange('D3').setFormula(fx_('=COUNTA(A4:A)&" veículos"'));
  ['E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'V', 'W', 'X']
    .forEach(function (c) {
      sheet.getRange(c + '3').setFormula(fx_('=SUM(' + c + '4:' + c + ')'));
    });
  // T3 e U3 são médias da FROTA (KM total / litros totais), não soma das médias.
  sheet.getRange('T3').setFormula(fx_('=IFERROR(S3/E3,0)'));
  sheet.getRange('U3').setFormula(fx_('=IFERROR(V3/S3,0)'));
  sheet.getRange(3, 1, 1, n)
    .setBackground(CORES.LARANJA_CLARO).setFontWeight('bold').setBorder(
      true, true, true, true, false, false, CORES.LARANJA, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);

  // ----- linha 4 em diante: VALORES calculados pelo script (V4.8)
  atualizarResumo_();
  // A propriedade do teto de varredura das fórmulas antigas não se aplica mais.
  PropertiesService.getDocumentProperties().deleteProperty(PROP_VARREDURA_RESUMO_);

  // ----- visual
  const ultima = sheet.getMaxRows();
  sheet.getRange(3, 5, ultima - 2, 1).setNumberFormat('#,##0.000');
  'FGHIJKLMNOPQR'.split('').concat(['V']).forEach(function (c) {
    sheet.getRange(c + '3:' + c).setNumberFormat('R$ #,##0.00');
  });
  sheet.getRange('S3:S').setNumberFormat('#,##0');
  sheet.getRange('T3:T').setNumberFormat('#,##0.00;-#,##0.00;""');
  sheet.getRange('U3:U').setNumberFormat('R$ #,##0.000;-R$ #,##0.000;""');
  sheet.getRange('V3:V').setFontWeight('bold');
  sheet.getRange('W3:W').setNumberFormat('#,##0.000');
  sheet.getRange('X3:X').setNumberFormat('R$ #,##0.00');

  [110, 190, 155, 140, 105, 125, 120, 110, 120, 120, 150, 110, 100, 120, 110, 110, 130, 125, 105, 95, 105, 130, 95, 115]
    .forEach(function (largura, i) { sheet.setColumnWidth(i + 1, largura); });
  sheet.setFrozenRows(3);
  sheet.setFrozenColumns(COLUNAS_CONGELADAS_RESUMO);

  sheet.setConditionalFormatRules([
    // veiculo sem nenhum custo no periodo
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied(fx_('=AND($A4<>"",$V4=0)'))
      .setBackground('#f5f5f5').setFontColor('#999999')
      .setRanges([sheet.getRange(4, 1, ultima - 3, RESUMO_COLUNAS.length)])
      .build(),
    // V4.21: fora da curva passa a ser o CUSTO DE RODAGEM contra o limite da
    // PRÓPRIA CATEGORIA, escrito na coluna ao lado por
    // preencherReferenciaRodagem_ — a mesma conta que o alerta diário faz.
    //
    // A regra antiga era `$U4 > 2*$U$3`: o R$/km do veículo contra o dobro do
    // número da frota inteira. Com transporte a 85% do custo, pintava toda
    // carreta de vermelho todo dia, e vermelho que aparece sempre deixa de
    // significar alguma coisa.
    //
    // Pinta a coluna que é JULGADA (rodagem), não a R$/km total: manutenção é
    // gasto por evento e não entra no critério, então pintar o total seria
    // colorir um número com a régua de outro.
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied(fx_('=AND($' + letraColuna_(R_.RS_KM_RODAGEM + 1) + '4>0,' +
        'N($' + letraColuna_(R_.LIMITE_CATEGORIA + 1) + '4)>0,' +
        '$' + letraColuna_(R_.RS_KM_RODAGEM + 1) + '4>$' +
        letraColuna_(R_.LIMITE_CATEGORIA + 1) + '4)'))
      .setBackground(CORES.VERMELHO).setBold(true)
      .setRanges([sheet.getRange(4, R_.RS_KM_RODAGEM + 1, ultima - 3, 1)])
      .build(),
  ]);

  sheet.getRange(2, 1, sheet.getMaxRows() - 1, RESUMO_COLUNAS.length).createFilter();
  return sheet;
}

// ------------------------------------------------------- RATEIO POR CENTRO

const RATEIO_COLUNAS = ['Centro de Custo', 'Custo Direto R$', 'Recebe Rateio',
  '% Rateio', 'Rateio Recebido R$', 'Custo Distribuído R$', 'TOTAL R$', '% do Total'];

function montarRateio_() {
  exigirExecucaoMutacao_();
  const sheet = aba_(ABAS.RATEIO, true);
  garantirLinhas_(sheet, 300);
  sheet.clear();
  limparGraficos_(sheet);
  sheet.clearConditionalFormatRules();

  const C = ref_(ABAS.CENTROS);
  const R = ref_(ABAS.RESUMO);
  // V4.8: coluna do TOTAL derivada de R_. Era 'T' fixo, que virou KM/Litro quando o
  // Resumo ganhou Arla e IPVA — o rateio distribuía KM/litro em vez de reais.
  const LT = letraColuna_(R_.TOTAL + 1);
  const n = RATEIO_COLUNAS.length;

  sheet.getRange(1, 1, 1, n).breakApart();
  sheet.getRange('A1').setFormula(fx_(
    '="RATEIO POR CENTRO DE CUSTO   |   "&PARAM_MES&"   |   base do rateio: "&PARAM_BASE_RATEIO'));
  sheet.getRange(1, 1, 1, n).merge()
    .setBackground(CORES.LARANJA).setFontColor(CORES.TEXTO_CLARO)
    .setFontWeight('bold').setFontSize(13).setVerticalAlignment('middle');
  sheet.setRowHeight(1, 34);

  sheet.getRange(2, 1, 1, n).setValues([RATEIO_COLUNAS]);
  estilizarCabecalho_(sheet.getRange(2, 1, 1, n));

  sheet.getRange('A3').setValue('TOTAL GERAL');
  ['B', 'E', 'F', 'G', 'H'].forEach(function (c) {
    sheet.getRange(c + '3').setFormula(fx_('=SUM(' + c + '4:' + c + ')'));
  });
  sheet.getRange(3, 1, 1, n)
    .setBackground(CORES.LARANJA_CLARO).setFontWeight('bold');

  // valor total a distribuir = soma dos centros listados em BASE_RATEIO
  sheet.getRange('J2').setValue('Valor a distribuir (base)');
  sheet.getRange('K2').setFormula(fx_(
    '=SUMPRODUCT(SUMIF(' + R + '!$D$4:$D,TRIM(SPLIT(PARAM_BASE_RATEIO,",")),' + R + '!$' + LT + '$4:$' + LT + '))'));
  sheet.getRange('J3').setValue('Soma dos percentuais');
  sheet.getRange('K3').setFormula(fx_('=SUM(' + C + '!B2:B)'));
  sheet.getRange('J4').setValue('Sobra (centro não cadastrado)');
  sheet.getRange('K4').setFormula(fx_('=ROUND(G3-' + R + '!' + LT + '3,2)'));
  sheet.getRange('J2:J4').setFontWeight('bold');
  sheet.getRange('K2').setNumberFormat('R$ #,##0.00');
  sheet.getRange('K3').setNumberFormat('0.00%');
  sheet.getRange('K4').setNumberFormat('R$ #,##0.00');
  sheet.getRange('J2:K4').setBackground(CORES.CINZA);

  sheet.getRange('A4').setFormula(fx_(
    '=ARRAYFORMULA(IFERROR(FILTER(' + C + '!A2:A,' + C + '!A2:A<>""),""))'));
  sheet.getRange('B4').setFormula(fx_(
    arr_('SUMIF(' + R + '!$D$4:$D,$A4:$A,' + R + '!$' + LT + '$4:$' + LT + ')')));
  sheet.getRange('C4').setFormula(fx_(
    arr_('IFERROR(VLOOKUP($A4:$A,' + C + '!$A:$C,3,FALSE),"NAO")')));
  sheet.getRange('D4').setFormula(fx_(
    arr_('IFERROR(VLOOKUP($A4:$A,' + C + '!$A:$C,2,FALSE),0)')));
  // divide pela soma dos percentuais: eles somam 100,001% na base herdada, e sem
  // normalizar o rateio distribui mais do que existe
  sheet.getRange('E4').setFormula(fx_(
    arr_('IF($C4:$C="SIM",IF($K$3=0,0,$K$2*$D4:$D/$K$3),0)')));
  sheet.getRange('F4').setFormula(fx_(
    arr_('IF(ISNUMBER(MATCH($A4:$A,TRIM(SPLIT(PARAM_BASE_RATEIO,",")),0)),-$B4:$B,0)')));
  sheet.getRange('G4').setFormula(fx_(arr_('$B4:$B+$E4:$E+$F4:$F')));
  sheet.getRange('H4').setFormula(fx_(arr_('IF($G$3=0,"",$G4:$G/$G$3)')));

  ['B', 'E', 'F', 'G'].forEach(function (c) {
    sheet.getRange(c + '3:' + c).setNumberFormat('R$ #,##0.00');
  });
  sheet.getRange('D3:D').setNumberFormat('0.000%');
  sheet.getRange('H3:H').setNumberFormat('0.00%');
  sheet.getRange('G3:G').setFontWeight('bold');
  [190, 140, 110, 100, 145, 150, 140, 100].forEach(function (largura, i) {
    sheet.setColumnWidth(i + 1, largura);
  });
  sheet.setFrozenRows(3);

  sheet.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied(fx_('=$F4<0'))
      .setBackground(CORES.AMARELO)
      .setRanges([sheet.getRange(4, 1, sheet.getMaxRows() - 3, n)])
      .build(),
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied(fx_('=ROUND($K$3,4)<>1'))
      .setBackground(CORES.VERMELHO)
      .setRanges([sheet.getRange('K3')])
      .build(),
  ]);
  return sheet;
}

// ------------------------------------------------------------- DASHBOARD

function montarDashboard_() {
  exigirExecucaoMutacao_();
  const sheet = aba_(ABAS.DASHBOARD, true);
  sheet.clear();
  limparGraficos_(sheet);
  sheet.clearConditionalFormatRules();
  sheet.setHiddenGridlines(true);

  const R = ref_(ABAS.RESUMO);
  const H = ref_(ABAS.HISTORICO);

  sheet.getRange('A1:L1').breakApart();
  sheet.getRange('A1').setFormula(fx_(
    '=PARAM_EMPRESA&"   —   PAINEL DE CUSTOS DA FROTA   —   "&PARAM_MES'));
  sheet.getRange('A1:L1').merge()
    .setBackground(CORES.LARANJA).setFontColor(CORES.TEXTO_CLARO)
    .setFontWeight('bold').setFontSize(16).setVerticalAlignment('middle');
  sheet.setRowHeight(1, 46);

  // ----- cartoes de indicador
  // V4.8: letras derivadas de R_. As antigas (T3, S3, Q3) ficaram para trás quando o
  // Resumo ganhou colunas: o card "Custo total" mostrava KM/Litro, "Custo por KM"
  // mostrava o KM rodado, e "KM rodados" mostrava a diária/pedágio.
  const LR = function (indice) { return R + '!' + letraColuna_(indice + 1) + '3'; };
  const cartoes = [
    ['CUSTO TOTAL DO PERÍODO', '=' + LR(R_.TOTAL), 'R$ #,##0.00'],
    ['CUSTO POR KM', '=' + LR(R_.RS_KM), 'R$ #,##0.000'],
    ['KM RODADOS', '=' + LR(R_.KM), '#,##0'],
    ['LITROS ABASTECIDOS', '=' + LR(R_.LITROS), '#,##0'],
    ['PREÇO MÉDIO DO LITRO', '=IFERROR(' + LR(R_.COMBUSTIVEL) + '/' + LR(R_.LITROS) + ',"")', 'R$ #,##0.000'],
    ['VARIAÇÃO vs. MÊS ANTERIOR',
      '=IFERROR(' + LR(R_.TOTAL) + '/INDEX(' + H + '!B:B,COUNTA(' + H + '!B:B))-1,"")', '0.0%'],
  ];
  cartoes.forEach(function (cartao, i) {
    const coluna = 1 + i * 2;
    sheet.getRange(3, coluna, 1, 2).merge().setValue(cartao[0])
      .setBackground(CORES.LARANJA_CLARO).setFontWeight('bold').setFontSize(9)
      .setHorizontalAlignment('center').setFontColor(CORES.LARANJA);
    const valor = sheet.getRange(4, coluna, 1, 2).merge();
    valor.setFormula(fx_(cartao[1])).setNumberFormat(cartao[2])
      .setFontSize(15).setFontWeight('bold')
      .setHorizontalAlignment('center').setBackground(CORES.BRANCO)
      .setBorder(true, true, true, true, false, false, CORES.LARANJA_CLARO,
        SpreadsheetApp.BorderStyle.SOLID);
  });
  sheet.setRowHeight(3, 26);
  sheet.setRowHeight(4, 40);

  // variacao: verde quando cai, vermelho quando sobe
  sheet.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule()
      .whenNumberGreaterThan(0).setFontColor('#c00000')
      .setRanges([sheet.getRange('K4:L4')]).build(),
    SpreadsheetApp.newConditionalFormatRule()
      .whenNumberLessThan(0).setFontColor('#1e7145')
      .setRanges([sheet.getRange('K4:L4')]).build(),
  ]);

  // ----- despesa por natureza
  sheet.getRange('A6').setValue('DESPESA POR NATUREZA')
    .setFontWeight('bold').setFontColor(CORES.LARANJA);
  const L = function (indice) { return letraColuna_(indice + 1); };
  // Emplacamento e IPVA dividem uma linha para caber o Gás sem empurrar os blocos de baixo.
  const naturezas = [
    ['Combustível', [R_.COMBUSTIVEL]], ['Gás', [R_.GAS]], ['Lubrificante', [R_.LUBRIFICANTE]],
    ['Arla 32', [R_.ARLA]], ['Lavação/Graxa', [R_.LAVACAO]],
    ['Oficina', [R_.OFICINA]], ['Pneus', [R_.PNEUS]], ['Multas', [R_.MULTA]],
    ['Emplacamento/IPVA', [R_.EMPLACAMENTO, R_.IPVA]],
    ['Seguro', [R_.SEGURO]], ['Diária/Pedágio', [R_.PEDAGIO]],
    ['Depreciação', [R_.DEPRECIACAO]],
  ];
  sheet.getRange(7, 1, 1, 3).setValues([['Natureza', 'Valor R$', '% do Total']]);
  estilizarCabecalho_(sheet.getRange(7, 1, 1, 3));
  naturezas.forEach(function (item, i) {
    const linha = 8 + i;
    sheet.getRange(linha, 1).setValue(item[0]);
    sheet.getRange(linha, 2).setFormula(fx_('=' + item[1].map(function (i) {
      return R + '!' + L(i) + '3';
    }).join('+')));
    sheet.getRange(linha, 3).setFormula(fx_('=IFERROR(B' + linha + '/$B$' + (8 + naturezas.length) + ',"")'));
  });
  const linhaTotalNat = 8 + naturezas.length;
  sheet.getRange(linhaTotalNat, 1).setValue('TOTAL');
  sheet.getRange(linhaTotalNat, 2).setFormula(fx_('=SUM(B8:B' + (linhaTotalNat - 1) + ')'));
  sheet.getRange(linhaTotalNat, 3).setValue(1);
  sheet.getRange(linhaTotalNat, 1, 1, 3).setFontWeight('bold').setBackground(CORES.LARANJA_CLARO);
  sheet.getRange(8, 2, naturezas.length + 1, 1).setNumberFormat('R$ #,##0.00');
  sheet.getRange(8, 3, naturezas.length + 1, 1).setNumberFormat('0.0%');

  // ----- custo por categoria de frota
  sheet.getRange('E6').setValue('CUSTO POR CATEGORIA DE FROTA')
    .setFontWeight('bold').setFontColor(CORES.LARANJA);
  sheet.getRange('E7').setFormula(fx_(
    '=IFERROR(QUERY(' + R + '!$A$4:$V,' +
    '"select C, count(A), sum(V), sum(S) where C is not null group by C order by sum(V) desc ' +
    'label C \'Categoria\', count(A) \'Veículos\', sum(V) \'Total R$\', sum(S) \'KM\'",0),"")'));
  estilizarCabecalho_(sheet.getRange('E7:H7'));
  sheet.getRange('I7').setValue('R$ / KM');
  estilizarCabecalho_(sheet.getRange('I7'));
  // Esta matriz pertence apenas ao bloco por categoria (linhas 8 a 20).
  // Não pode avançar até I22, pois I22 é o cabeçalho "Variação" da Evolução Mensal.
  sheet.getRange('I8').setFormula(fx_(
    '=ARRAYFORMULA(IF(E8:E20="","",IF(N(H8:H20)=0,"",G8:G20/H8:H20)))'));
  sheet.getRange('G8:G20').setNumberFormat('R$ #,##0.00');
  sheet.getRange('H8:H20').setNumberFormat('#,##0');
  sheet.getRange('I8:I20').setNumberFormat('R$ #,##0.000');

  // ----- top 15 veiculos
  sheet.getRange('A21').setValue('15 VEÍCULOS DE MAIOR CUSTO NO PERÍODO')
    .setFontWeight('bold').setFontColor(CORES.LARANJA);
  sheet.getRange('A22').setFormula(fx_(
    '=IFERROR(QUERY(' + R + '!$A$4:$V,' +
    '"select A, B, D, S, V where V > 0 order by V desc limit 15 ' +
    'label A \'Placa\', B \'Veículo\', D \'Centro de Custo\', S \'KM\', V \'Total R$\'",0),"")'));
  estilizarCabecalho_(sheet.getRange('A22:E22'));
  sheet.getRange('D23:D').setNumberFormat('#,##0');
  sheet.getRange('E23:E').setNumberFormat('R$ #,##0.00');

  // ----- evolucao mensal
  sheet.getRange('G21').setValue('EVOLUÇÃO MENSAL')
    .setFontWeight('bold').setFontColor(CORES.LARANJA);
  sheet.getRange('G22').setFormula(fx_(
    '=IFERROR(QUERY(' + H + '!A:B,"select A, B where A is not null order by A",1),"")'));
  estilizarCabecalho_(sheet.getRange('G22:H22'));
  sheet.getRange('I22').setValue('Variação');
  estilizarCabecalho_(sheet.getRange('I22'));
  sheet.getRange('I23').setFormula(fx_(
    '=ARRAYFORMULA(IF(G23:G="","",IF(ROW(G23:G)=23,"",IFERROR(H23:H/OFFSET(H23:H,-1,0)-1,""))))'));
  sheet.getRange('H23:H').setNumberFormat('R$ #,##0.00');
  sheet.getRange('I23:I').setNumberFormat('0.0%');

  [150, 130, 100, 30, 170, 90, 130, 100, 100, 30, 140, 110]
    .forEach(function (largura, i) { sheet.setColumnWidth(i + 1, largura); });

  criarGraficosDashboard_(sheet);
  return sheet;
}

function criarGraficosDashboard_(sheet) {
  exigirExecucaoMutacao_();
  const naturezas = sheet.getRange('A8:B19');
  const pizza = sheet.newChart()
    .setChartType(Charts.ChartType.PIE)
    .addRange(naturezas)
    .setPosition(6, 11, 0, 0)
    .setOption('title', 'Composição da despesa')
    .setOption('pieHole', 0.45)
    .setOption('legend', { position: 'right', textStyle: { fontSize: 10 } })
    .setOption('width', 430)
    .setOption('height', 260)
    .build();
  sheet.insertChart(pizza);

  const evolucao = sheet.newChart()
    .setChartType(Charts.ChartType.COLUMN)
    .addRange(sheet.getRange('G22:H140'))
    .setPosition(21, 11, 0, 0)
    .setOption('title', 'Custo total por período')
    .setOption('legend', { position: 'none' })
    .setOption('width', 430)
    .setOption('height', 260)
    .build();
  sheet.insertChart(evolucao);
}

// -------------------------------------------------------- CONSULTA VEÍCULO

function montarConsulta_() {
  exigirExecucaoMutacao_();
  const sheet = aba_(ABAS.CONSULTA, true);
  sheet.clear();
  limparGraficos_(sheet);
  sheet.setHiddenGridlines(true);

  const R = ref_(ABAS.RESUMO);
  const L = ref_(ABAS.LANCAMENTOS);
  const O = ref_(ABAS.ODOMETRO);

  sheet.getRange('A1:H1').breakApart();
  sheet.getRange('A1:H1').merge().setValue('CONSULTA POR VEÍCULO')
    .setBackground(CORES.LARANJA).setFontColor(CORES.TEXTO_CLARO)
    .setFontWeight('bold').setFontSize(14).setVerticalAlignment('middle');
  sheet.setRowHeight(1, 38);

  sheet.getRange('A3').setValue('Placa / patrimônio:').setFontWeight('bold');
  const celula = sheet.getRange('B3');
  celula.setBackground(CORES.AMARELO).setFontWeight('bold').setFontSize(12)
    .setBorder(true, true, true, true, false, false, CORES.LARANJA,
      SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  celula.setDataValidation(
    SpreadsheetApp.newDataValidation()
      .requireValueInRange(aba_(ABAS.VEICULOS).getRange('A2:A'), true)
      .setAllowInvalid(true)
      .setHelpText('Escolha uma placa/ID ou digite o número do patrimônio.')
      .build());
  if (!celula.getValue()) {
    const placas = listaPlacas_(false);
    if (placas.length) celula.setValue(placas[0]);
  }
  const VConsulta = ref_(ABAS.VEICULOS);
  // H3 é uma célula técnica: converte placa OU patrimônio para a placa/ID oficial.
  sheet.getRange('H3').setFormula(fx_(
    '=IFERROR(VLOOKUP($B$3,' + VConsulta + '!$A:$E,1,FALSE),' +
    'IFERROR(INDEX(' + VConsulta + '!$A:$A,MATCH(TO_TEXT($B$3),ARRAYFORMULA(TO_TEXT(' + VConsulta + '!$E:$E)),0)),""))'))
    .setNumberFormat(';;;');
  sheet.getRange('D3').setFormula(fx_(
    '=IF($H$3="","Veículo não encontrado",' +
    'IFERROR(VLOOKUP($H$3,' + VConsulta + '!$A:$E,2,FALSE),"")&"  •  Patrimônio "&' +
    'IFERROR(VLOOKUP($H$3,' + VConsulta + '!$A:$E,5,FALSE),"-")&"  •  "&' +
    'IFERROR(VLOOKUP($H$3,' + VConsulta + '!$A:$E,4,FALSE),""))'));
  sheet.getRange('D3').setFontStyle('italic').setFontColor('#444444');

  const indicadores = [
    ['Custo total no período', vlookupResumo_(R, R_.TOTAL), 'R$ #,##0.00'],
    ['KM rodados', vlookupResumo_(R, R_.KM), '#,##0'],
    ['R$ por KM', vlookupResumo_(R, R_.RS_KM, '""'), 'R$ #,##0.000'],
    ['KM por litro', vlookupResumo_(R, R_.KM_LITRO, '""'), '#,##0.00'],
    ['Litros abastecidos', vlookupResumo_(R, R_.LITROS), '#,##0.000'],
    ['Oficina no período', vlookupResumo_(R, R_.OFICINA), 'R$ #,##0.00'],
    ['IPVA no período (1/12)', vlookupResumo_(R, R_.IPVA), 'R$ #,##0.00'],
  ];
  indicadores.forEach(function (item, i) {
    const coluna = 1 + i;
    sheet.getRange(5, coluna).setValue(item[0])
      .setBackground(CORES.LARANJA_CLARO).setFontWeight('bold').setFontSize(9)
      .setHorizontalAlignment('center').setWrap(true).setFontColor(CORES.LARANJA);
    sheet.getRange(6, coluna).setFormula(fx_(item[1])).setNumberFormat(item[2])
      .setFontSize(13).setFontWeight('bold').setHorizontalAlignment('center')
      .setBorder(true, true, true, true, false, false, CORES.LARANJA_CLARO,
        SpreadsheetApp.BorderStyle.SOLID);
  });
  sheet.setRowHeight(5, 32);
  sheet.setRowHeight(6, 36);

  sheet.getRange('A8').setValue('LANÇAMENTOS DO PERÍODO')
    .setFontWeight('bold').setFontColor(CORES.LARANJA);
  sheet.getRange('A9').setFormula(fx_(
    '=IFERROR(QUERY(' + L + '!$A$2:$G,' +
    '"select A, C, D, E, F, G where B = \'"&$H$3&"\' ' +
    'and A >= date \'"&' + dataIso_('PERIODO_INI') + '&"\' ' +
    'and A < date \'"&' + dataIso_('(PERIODO_FIM+1)') + '&"\' order by A ' +
    'label A \'Data\', C \'Tipo de Despesa\', D \'Litros\', E \'Valor R$\', ' +
    'F \'Documento\', G \'Observação\'",0),"Sem lançamentos no período.")'));
  estilizarCabecalho_(sheet.getRange('A9:F9'));
  sheet.getRange('A10:A').setNumberFormat('dd/mm/yyyy');
  sheet.getRange('C10:C').setNumberFormat('#,##0.000');
  sheet.getRange('D10:D').setNumberFormat('R$ #,##0.00');

  sheet.getRange('I8').setValue('LEITURAS DE ODÔMETRO')
    .setFontWeight('bold').setFontColor(CORES.LARANJA);
  sheet.getRange('I9').setFormula(fx_(
    '=IFERROR(QUERY(' + O + '!$A$2:$C,' +
    '"select A, C where B = \'"&$H$3&"\' ' +
    'and A >= date \'"&' + dataIso_('PERIODO_INI') + '&"\' ' +
    'and A < date \'"&' + dataIso_('(PERIODO_FIM+1)') + '&"\' order by A ' +
    'label A \'Data\', C \'KM\'",0),"Sem leituras no período.")'));
  estilizarCabecalho_(sheet.getRange('I9:J9'));
  sheet.getRange('I10:I').setNumberFormat('dd/mm/yyyy');
  sheet.getRange('J10:J').setNumberFormat('#,##0');

  [130, 130, 110, 110, 90, 130, 220, 30, 110, 110]
    .forEach(function (largura, i) { sheet.setColumnWidth(i + 1, largura); });
  sheet.setFrozenRows(9);
  return sheet;
}

/** Reconstrói todas as abas calculadas. */
function reconstruirRelatorios_() {
  exigirExecucaoMutacao_();
  montarResumo_();
  montarRateio_();
  montarDashboard_();
  montarConsulta_();
  SpreadsheetApp.flush();      // o Resumo precisa estar calculado...
  montarCentralRelatorios_();   // ...porque os relatórios consultam ele
  SpreadsheetApp.flush();
}

// ==========================================================================
// 04_Lancamento.gs
// ==========================================================================

/**
 * Formulario lateral de lancamento diario.
 * Substitui a digitacao direta na aba de cada veiculo do modelo antigo.
 */

function abrirFormularioLancamento() {
  if (!execucaoTemPlanilhaAtiva_()) throw new Error('Esta ação só funciona com a planilha aberta: use o menu 🚚 Sistema de Frota dentro da planilha (o botão Executar do editor não abre telas).');
  exigirExecucaoOperacional_();
  const html = HtmlService.createTemplateFromFile('Lancamento')
    .evaluate()
    .setTitle('Novo lançamento')
    .setWidth(360);
  SpreadsheetApp.getUi().showSidebar(html);
}

/** Dados que o formulario precisa para montar os campos. */
function dadosFormulario() {
  exigirExecucaoLeitura_();
  const mesRef = normalizarMesReferencia_(param_('MES_REFERENCIA'));
  const periodo = periodoDoMes_(mesRef);
  const hoje = new Date();
  const dentroDoPeriodo = hoje >= periodo.inicio && hoje <= periodo.fim;
  const tz = timezone_();
  return {
    placas: listaPlacas_(true), // legado/compatibilidade
    veiculos: opcoesVeiculos_(true),
    tipos: TIPOS_DESPESA_MANUAL,
    tiposComLitros: TIPOS_COM_LITROS,
    tiposOficina: TIPOS_OFICINA,
    tiposExigemDocumento: TIPOS_EXIGEM_DOCUMENTO,
    tiposKg: TIPOS_QUANTIDADE_KG,
    tiposAtivo: TIPOS_ATIVO,
    naturezasOficina: NATUREZAS_OFICINA,
    // V4.7.2: o formulario precisa saber quais tipos aceitam KM (so combustivel),
    // quais fornecedores existem e quais sao os produtos da bomba.
    tiposCombustivel: TIPOS_COMBUSTIVEL,
    tiposDoTanque: TIPOS_DO_TANQUE,
    tiposAbastecimento: TIPOS_ABASTECIMENTO,
    fornecedores: listaFornecedores_(true),
    tiposFornecedor: TIPOS_FORNECEDOR,
    produtosBomba: PRODUTOS_BOMBA,
    combustiveis: COMBUSTIVEIS_VEICULO,
    mes: mesRef,
    inicio: Utilities.formatDate(periodo.inicio, tz, 'yyyy-MM-dd'),
    fim: Utilities.formatDate(periodo.fim, tz, 'yyyy-MM-dd'),
    dataSugerida: Utilities.formatDate(dentroDoPeriodo ? hoje : periodo.fim, tz, 'yyyy-MM-dd'),
  };
}

/**
 * Custo da bomba para o formulario lateral da planilha.
 *
 * Gemeo de webCustoBomba, sem token: o sidebar roda dentro da planilha e a
 * identidade ja vem do proprio Apps Script, entao quem controla o acesso aqui e
 * exigirExecucaoLeitura_, nao uma sessao web.
 */
function webCustoBombaPlanilha(dataIso) {
  exigirExecucaoLeitura_();
  if (!execucaoTemPlanilhaAtiva_()) {
    throw new Error('Disponível somente pelo formulário da planilha vinculada.');
  }
  const data = parseDataIsoEstrita_(dataIso || '');
  const tanque = estadoTanque_(PRODUTO_DIESEL, data);
  return {
    produto: PRODUTO_DIESEL,
    custoMedio: tanque.precoLitro,
    custoMedioEstoque: tanque.custoMedio,
    diferencaValorizacao: tanque.diferencaValorizacao,
    saldo: tanque.litros,
    disponivel: tanque.precoLitro > 0,
  };
}

/** Última leitura de odômetro registrada para a placa (para conferência no form). */
/**
 * Ultima leitura de odometro de uma placa JA normalizada.
 *
 * Le pelo cache de execucao (`lerOdometro_`), nao com um getValues proprio.
 * A versao antiga abria a aba por conta propria: quando a mesma execucao
 * tambem montava o historico, a aba de odometro era lida DUAS vezes.
 */
function ultimaLeituraOdometro_(placaNormalizada) {
  let melhor = null;
  lerOdometro_().forEach(function (linha) {
    if (normalizaPlaca_(linha[1]) !== placaNormalizada) return;
    const d = linha[0];
    if (!(d instanceof Date) || isNaN(d.getTime())) return;
    const kmLinha = Number(linha[2]);
    if (!isFinite(kmLinha)) return;
    if (!melhor || d > melhor.data ||
        (d.getTime() === melhor.data.getTime() && kmLinha > melhor.km)) {
      melhor = { data: d, km: kmLinha };
    }
  });
  if (!melhor) return null;
  return { data: formatarData_(melhor.data), km: melhor.km };
}

function ultimoOdometro(placa) {
  exigirExecucaoLeitura_();
  const resolvido = resolverVeiculo_(placa, false);
  if (!resolvido.ok) return null;
  return ultimaLeituraOdometro_(normalizaPlaca_(resolvido.veiculo.placa));
}

/**
 * Leituras imediatamente antes/depois da data informada.
 * Usa datas estritamente menores/maiores porque o modelo guarda somente o dia,
 * não a hora; várias leituras no mesmo dia não têm ordem cronológica confiável.
 */
/**
 * Ritmo normal do veiculo: a MEDIANA de km por dia entre leituras seguidas.
 *
 * Mediana, nao media: uma unica leitura errada (o digito a mais que criou
 * este recurso) multiplica a media e passa a "autorizar" o proximo erro
 * ainda maior. A mediana ignora o ponto fora da curva.
 *
 * Usa as ultimas leituras, nao a serie inteira: caminhao que mudou de rota em
 * marco nao deve ser julgado pelo que fazia em janeiro.
 */
const LEITURAS_RITMO_ = 12;
const FATOR_KM_ALTO_ = 3;
/**
 * Piso em km/dia. Sem ele, veiculo que roda 8 km por dia dentro do galpao
 * dispararia aviso ao sair uma vez para a oficina — e aviso que toca sem
 * motivo e aviso que a pessoa aprende a ignorar.
 */
const PISO_KM_DIA_ = 200;

function ritmoDoVeiculo_(placa) {
  const alvo = normalizaPlaca_(placa);
  const leituras = [];
  lerOdometro_().forEach(function (linha) {
    if (normalizaPlaca_(linha[1]) !== alvo) return;
    const d = linha[0];
    const km = Number(linha[2]);
    if (!ehDataReal_(d) || !isFinite(km) || km <= 0) return;
    leituras.push({ data: d, km: km });
  });
  leituras.sort(function (a, b) { return a.data - b.data; });
  const recentes = leituras.slice(-LEITURAS_RITMO_);
  const ritmos = [];
  for (let i = 1; i < recentes.length; i++) {
    const dias = (recentes[i].data - recentes[i - 1].data) / 86400000;
    const percurso = recentes[i].km - recentes[i - 1].km;
    // Percurso negativo e troca de odometro ou erro ja corrigido; dia zero
    // seriam duas leituras no mesmo dia, que nao medem ritmo nenhum.
    if (dias < 1 || percurso < 0) continue;
    ritmos.push(percurso / dias);
  }
  return { leituras: recentes.length, amostras: ritmos.length, mediana: mediana_(ritmos) };
}

/**
 * Este KM implica um percurso grande demais desde a leitura anterior?
 *
 * O caso real: digitar 1.015.000 no lugar de 101.500. O sistema ja recusava
 * KM MENOR que o anterior, mas o lado de cima estava aberto — e um digito a
 * mais nao volta: ele estraga o km/l e o R$/km do veiculo e da frota inteira,
 * e so aparece no fechamento.
 */
function avaliarPercursoAlto_(placa, km, data, anteriorOpcional) {
  const vazio = { alto: false, percurso: 0, dias: 0, kmPorDia: 0, limite: 0, mediana: 0 };
  if (!isFinite(km) || !(km > 0) || !ehDataReal_(data)) return vazio;
  const anterior = anteriorOpcional !== undefined
    ? anteriorOpcional : vizinhosOdometro_(placa, data).anterior;
  if (!anterior) return vazio;
  const dias = Math.max((data - anterior.data) / 86400000, 1);
  const percurso = km - anterior.km;
  if (percurso <= 0) return vazio;      // o lado de baixo ja tem guarda propria
  const kmPorDia = percurso / dias;
  const ritmo = ritmoDoVeiculo_(placa);
  const teto = Number(paramOuPadrao_('KM_DIA_MAXIMO', 1500)) || 1500;
  // Sem historico suficiente vale so o teto: inventar um "normal" a partir de
  // uma amostra seria transformar a primeira leitura do veiculo em regra.
  const limiteVeiculo = ritmo.amostras >= 3
    ? Math.max(ritmo.mediana * FATOR_KM_ALTO_, PISO_KM_DIA_)
    : teto;
  // O teto vale SEMPRE: veiculo com historico alto nao ganha licenca para o
  // digito a mais.
  const limite = Math.min(limiteVeiculo, teto);
  return {
    alto: kmPorDia > limite,
    percurso: percurso, dias: dias, kmPorDia: kmPorDia,
    limite: limite, mediana: ritmo.mediana, amostras: ritmo.amostras,
    anterior: anterior,
  };
}

/**
 * A leitura ANTERIOR e que parece errada?
 *
 * O caso que travava o veiculo: um KM com digito a mais entra na base; dali
 * em diante TODO lancamento seguinte vem menor que ele e e recusado com
 * "marque forcar". E forcar e a pior saida possivel — grava como se o
 * odometro tivesse sido trocado e deixa o numero errado na base, estragando
 * o km/l daquele veiculo para sempre.
 *
 * Entao, antes de mandar forcar, o sistema pergunta: a leitura anterior
 * passaria no teste de percurso contra a que veio ANTES dela? Se nao passa,
 * o erro provavelmente e ela, e a saida certa e corrigi-la.
 */
function leituraAnteriorSuspeita_(placa, anterior) {
  if (!anterior || !ehDataReal_(anterior.data)) return { alto: false };
  return avaliarPercursoAlto_(placa, anterior.km, anterior.data);
}

/** A frase do aviso, uma vez só: a tela e o servidor dizem a MESMA coisa. */
function textoPercursoAlto_(a) {
  return 'Esse KM dá ' + numBR_(a.percurso, 0) + ' km em ' +
    numBR_(a.dias, 0) + ' dia(s) — ' + numBR_(a.kmPorDia, 0) + ' km por dia, ' +
    (a.amostras >= 3
      ? 'contra ' + numBR_(a.mediana, 0) + ' km/dia que este veículo costuma fazer'
      : 'acima do teto de ' + numBR_(a.limite, 0) + ' km/dia') +
    '. A leitura anterior é ' + numBR_(a.anterior.km, 0) + ' em ' +
    formatarData_(a.anterior.data) + '. Confira se não entrou um dígito a mais.';
}

function vizinhosOdometro_(placa, data) {
  const sheet = aba_(ABAS.ODOMETRO);
  if (!data || !(data instanceof Date) || sheet.getLastRow() < 2) {
    return { anterior: null, posterior: null };
  }
  const alvo = normalizaPlaca_(placa);
  const dados = sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).getValues();
  let anterior = null, posterior = null;
  dados.forEach(function(linha) {
    const d = linha[0];
    const km = Number(linha[2]);
    if (normalizaPlaca_(linha[1]) !== alvo || !(d instanceof Date) || isNaN(d.getTime()) || !isFinite(km)) return;
    if (d < data) {
      if (!anterior || d > anterior.data || (d.getTime() === anterior.data.getTime() && km > anterior.km)) {
        anterior = { data: d, km: km };
      }
    } else if (d > data) {
      if (!posterior || d < posterior.data || (d.getTime() === posterior.data.getTime() && km < posterior.km)) {
        posterior = { data: d, km: km };
      }
    }
  });
  return { anterior: anterior, posterior: posterior };
}

/**
 * Grava um lancamento (e, se informado, a leitura de odometro).
 * Devolve uma mensagem de confirmacao para a sidebar.
 */
function salvarLancamento_(dados, opcoesSalvar) {
  exigirExecucaoOperacional_();
  // semLock: chamado de dentro de uma operação que já detém o lock (ex.: correção).
  const semLockSalvar = !!(opcoesSalvar && opcoesSalvar.semLock === true);
  const lock = LockService.getScriptLock();
  if (!semLockSalvar && !lock.tryLock(15000)) {
    return { ok: false, mensagem: 'Outro lançamento está sendo processado. Aguarde alguns segundos e tente novamente.' };
  }
  try {
    garantirCapacidadeLancamentos_(false);
    const erros = [];
    const resolucaoVeiculo = resolverVeiculo_(dados.placa, false);
    const placa = resolucaoVeiculo.ok ? normalizaPlaca_(resolucaoVeiculo.veiculo.placa) : '';
    if (!resolucaoVeiculo.ok) {
      erros.push(resolucaoVeiculo.mensagem || 'Informe a placa/ID ou o patrimônio.');
    } else if (!resolucaoVeiculo.veiculo.ativo) {
      erros.push('Veículo "' + placa + '" está inativo. Reative o cadastro antes de registrar novos lançamentos.');
    }
    if (TIPOS_DESPESA.indexOf(dados.tipo) === -1) erros.push('Tipo de despesa inválido.');
    // Loja sem combustivel: o veiculo fica na loja e abastece por conta dela.
    // A recusa e do SERVIDOR, nao so da tela — tela escondida continua
    // alcancavel por quem monta a chamada, e o custo entraria sem ninguem ver.
    if (resolucaoVeiculo.ok && TIPOS_COMBUSTIVEL.indexOf(String(dados.tipo || '').trim()) !== -1) {
      const centroVeiculo = classificacaoVeiculoAtual_(placa).centro;
      if (!centroPermiteCombustivel_(centroVeiculo)) {
        erros.push('O veículo ' + placa + ' está na loja "' + centroVeiculo + '", que não ' +
          'lança combustível. Para liberar, mude a loja em Centros de custo.');
      }
    }
    if (!dados.data) erros.push('Informe a data.');

    const valor = dados.valor === '' || dados.valor == null ? 0 : Number(dados.valor);
    const litros = dados.litros === '' || dados.litros == null ? 0 : Number(dados.litros);
    const documento = String(dados.documento || '').trim().slice(0, 160);
    const observacao = String(dados.observacao || '').trim().slice(0, 1000);
    const ehOficina = TIPOS_OFICINA.indexOf(String(dados.tipo || '').trim()) !== -1;
    const tipoLimpo = String(dados.tipo || '').trim();
    const ehCombustivel = TIPOS_COMBUSTIVEL.indexOf(tipoLimpo) !== -1;
    const saiDoTanque = TIPOS_DO_TANQUE.indexOf(tipoLimpo) !== -1;
    const naturezaOficina = ehOficina ? String(dados.naturezaOficina || '').trim().slice(0, 120) : '';
    const detalheOficina = ehOficina ? String(dados.detalheOficina || '').trim().slice(0, 500) : '';
    const fornecedor = String(dados.fornecedor || '').trim().slice(0, 180);
    // Vazio cai no que o tipo de despesa ja dizia (Proprio = Interno).
    const tipoAbastecimento = saiDoTanque
      ? tipoAbastecimentoDe_(dados.tipo, dados.tipoAbastecimento) : '';

    if (ehOficina) {
      if (NATUREZAS_OFICINA.indexOf(naturezaOficina) === -1) erros.push('Escolha a natureza da despesa de oficina.');
      if (!detalheOficina) erros.push('Descreva a peça de reposição ou o serviço realizado.');
      if (!documento) erros.push('Informe o número da NF, OS ou documento da despesa de oficina.');
      // Fornecedor NAO e obrigatorio: servico feito na propria oficina, retrabalho
      // e debito de loja nao tem terceiro do outro lado. Exigir ali empurraria o
      // operador a escolher um fornecedor qualquer so para o formulario passar —
      // e um dado errado e pior do que campo vazio no relatorio por fornecedor.
    }
    // O fornecedor tem de existir no cadastro; caso contrario o relatorio por
    // fornecedor viraria uma lista de grafias diferentes da mesma empresa.
    if (fornecedor && listaFornecedores_(false).indexOf(fornecedor) === -1) {
      erros.push('Fornecedor não cadastrado: ' + fornecedor + '. Cadastre-o antes de lançar.');
    }
    if (TIPOS_EXIGEM_DOCUMENTO.indexOf(tipoLimpo) !== -1 && !documento) {
      erros.push('Informe a NF / documento da ' + tipoLimpo.toLowerCase() + '.');
    }
    if (saiDoTanque && tipoAbastecimento === ABASTECIMENTO_EXTERNO) {
      if (!documento) erros.push('Abastecimento externo exige o número da NF.');
      if (!(valor > 0)) erros.push('Abastecimento externo exige o valor da NF.');
    }
    // Interno nao tem NF propria: a nota e a da CARGA do tanque, ja registrada em
    // "Carga na Bomba". Exigir documento aqui faria o operador inventar um numero,
    // e um numero inventado e pior que campo vazio na hora de conferir.
    const documentoFinal = (saiDoTanque && tipoAbastecimento === ABASTECIMENTO_INTERNO)
      ? '' : documento;
    if (!isFinite(valor) || !isFinite(litros)) erros.push('Valor e litros precisam ser numéricos.');
    if (isFinite(valor) && isFinite(litros) && (valor < 0 || litros < 0)) erros.push('Valor e litros não podem ser negativos.');
    if (isFinite(valor) && isFinite(litros) && valor === 0 && litros === 0) erros.push('Informe pelo menos o valor ou os litros.');
    if (isFinite(valor) && valor > 1000000000) erros.push('Valor acima do limite de segurança. Confira o lançamento.');
    if (isFinite(litros) && litros > 1000000) erros.push('Quantidade de litros acima do limite de segurança. Confira o lançamento.');

    const data = parseDataIsoEstrita_(dados.data);
    const periodo = periodoAtual_();
    if (!data) {
      erros.push('Data inválida.');
    } else if (data < periodo.inicio || data > periodo.fim) {
      erros.push('Data fora do período aberto (' +
        formatarData_(periodo.inicio) + ' a ' + formatarData_(periodo.fim) + ').');
    }

    if (dados.tipo === 'Depreciação' && placa && data) {
      const dataFechamentoDep = dataUltimoDiaPeriodo_(periodo);
      if (!mesmaData_(data, dataFechamentoDep)) {
        erros.push('A depreciação só pode ser lançada no último dia do período (' +
          formatarData_(dataFechamentoDep) + ').');
      }
      if (!depreciacaoLiberada_(periodo, param_('MES_REFERENCIA'))) {
        erros.push(textoDepreciacaoAguardando_(periodo, formatarData_(dataFechamentoDep)));
      }
      const existenteDep = totalDepreciacaoLancadaPlacaPeriodo_(placa, periodo);
      if (existenteDep > 0) {
        erros.push('Já existe depreciação lançada para ' + placa + ' neste período (R$ ' +
          existenteDep.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) + ').');
      }
    }

    // Item 3 do escopo: KM so faz sentido no abastecimento. Manutencao, multa e
    // pedagio nao movem odometro, e um KM digitado ali sujava a serie que alimenta
    // o consumo (KM/litro) e o custo por KM.
    let km = dados.km === '' || dados.km == null ? null : Number(dados.km);
    if (km !== null && !ehCombustivel) {
      erros.push('KM / horímetro só é aceito em lançamento de combustível. ' +
        'Este tipo de despesa não movimenta o odômetro.');
      km = null;
    }
    if (km !== null) {
      if (!isFinite(km) || !(km > 0)) {
        erros.push('KM/horímetro deve ser um número maior que zero.');
      } else if (km > 1000000000) {
        erros.push('KM/horímetro acima do limite de segurança. Confira a leitura.');
      } else if (data) {
        const vizinhos = vizinhosOdometro_(placa, data);
        if (vizinhos.anterior && km < vizinhos.anterior.km && !dados.forcarKm) {
          const suspeita = leituraAnteriorSuspeita_(placa, vizinhos.anterior);
          erros.push('KM ' + km.toLocaleString('pt-BR') + ' é menor que a leitura anterior (' +
            vizinhos.anterior.km.toLocaleString('pt-BR') + ' em ' + formatarData_(vizinhos.anterior.data) +
            '). ' + (suspeita.alto
              ? 'E essa leitura anterior é que parece errada: ela deu ' +
                numBR_(suspeita.kmPorDia, 0) + ' km por dia, ' +
                (suspeita.amostras >= 3
                  ? 'contra ' + numBR_(suspeita.mediana, 0) + ' km/dia normais deste veículo'
                  : 'acima do teto de ' + numBR_(suspeita.limite, 0) + ' km/dia') +
                '. Corrija-a em "⛽ Histórico / estornar" — forçar aqui deixaria o número ' +
                'errado na base e o km/l do veículo estragado.'
              : 'Marque "forçar" se houve troca/zeragem real do odômetro.'));
        }
        if (vizinhos.posterior && km > vizinhos.posterior.km && !dados.forcarKm) {
          erros.push('KM ' + km.toLocaleString('pt-BR') + ' é maior que uma leitura posterior (' +
            vizinhos.posterior.km.toLocaleString('pt-BR') + ' em ' + formatarData_(vizinhos.posterior.data) +
            '). Confira a data/KM ou marque "forçar" somente se a sequência excepcional for legítima.');
        }
        // O lado de CIMA. A recusa e do servidor, nao so da tela: aviso que a
        // tela da e o servidor nao cobra e aviso que se fecha sem ler.
        //
        // `forcarKm` tambem confirma, e isso nao afrouxa nada: as duas
        // condicoes sao mutuamente exclusivas — um KM nao pode ser ao mesmo
        // tempo MENOR que a leitura anterior e muito ACIMA dela. Sem isso, o
        // formulario da planilha e a Central, que tem "forcar" e nao tem a
        // caixa nova, ficariam sem saida nenhuma.
        const alto = avaliarPercursoAlto_(placa, km, data, vizinhos.anterior);
        if (alto.alto && dados.confirmarKmAlto !== true && dados.forcarKm !== true) {
          erros.push(textoPercursoAlto_(alto) +
            ' Se estiver certo, marque "confirmar KM acima do normal" ' +
            '(ou "forçar", no formulário da planilha).');
        }
      }
    }

    if (erros.length) return { ok: false, mensagem: erros.join('\n') };

    // Abastecimento INTERNO nao tem preco proprio: o custo e o do tanque naquele
    // momento. Calculado aqui, DEPOIS das validacoes e ANTES de gravar, porque
    // estadoTanque_ le os lancamentos ja existentes — se este ja estivesse na base,
    // ele consumiria a si mesmo.
    let valorFinal = valor;
    let custoBomba = null;
    if (saiDoTanque && tipoAbastecimento === ABASTECIMENTO_INTERNO && litros > 0) {
      const produtoTanque = produtoDoTipo_(dados.tipo) || PRODUTO_DIESEL;
      const tanque = estadoTanque_(produtoTanque, data);
      if (!(tanque.precoLitro > 0)) {
        return {
          ok: false,
          mensagem: 'Não há carga de ' + produtoTanque + ' registrada até ' +
            formatarData_(data) + ', então o sistema não sabe quanto custa o litro do tanque. ' +
            'Registre a NF de carga em "' + ABAS.CARGA_BOMBA + '" antes deste abastecimento.',
        };
      }
      if (tanque.litros < litros) {
        return {
          ok: false,
          mensagem: 'O tanque tem ' + numBR_(tanque.litros, 3) + ' L de ' + produtoTanque +
            ' em ' + formatarData_(data) + ', menos que os ' + numBR_(litros, 3) +
            ' L deste abastecimento. Confira a carga da bomba ou a quantidade lançada.',
        };
      }
      custoBomba = tanque.precoLitro;
      valorFinal = Math.round(litros * custoBomba * 100) / 100;
    }

    // A conferência de duplicidade mora AQUI, depois do custo do tanque, porque
    // ela compara o que vai ser GRAVADO. No abastecimento interno o valor não
    // vem da tela — é o tanque que o define —, então comparar o valor digitado
    // (zero) contra o valor gravado (R$ 600) nunca encontrava nada. Junte-se a
    // isso o fato de o interno não ter NF, e esse era o único fluxo do sistema
    // sem NENHUMA guarda contra lançamento em dobro.
    const duplicado = ehDataReal_(data)
      ? localizarDuplicidadeLancamento_(data, placa, dados.tipo, valorFinal, documentoFinal, litros)
      : null;
    if (duplicado && dados.permitirDuplicado !== true) {
      return {
        ok: false,
        duplicidade: true,
        mensagem: textoDuplicidadeLancamento_(duplicado, documentoFinal, litros),
      };
    }

    const lancamentos = aba_(ABAS.LANCAMENTOS);
    const idLancamento = novoIdLancamento_();
    // A lista de validação da coluna Tipo/Natureza pode ser de uma versão anterior (sem
    // "Gás", "Carro Novo", "Serviço"...). Com validação estrita o Google grava a data e
    // a placa e interrompe no tipo, deixando a linha pela metade. Atualiza antes.
    garantirValidacaoTiposLancamento_(lancamentos, dados.tipo, naturezaOficina);
    const veic = resolucaoVeiculo.veiculo;
    const gravacao = gravarBlocoLancamentos_(lancamentos, [linhaLancamento_({
      DATA: data,
      PLACA: placa,
      TIPO: dados.tipo,
      LITROS: litros || '',
      VALOR: valorFinal || 0,
      DOCUMENTO: documentoFinal,
      OBSERVACAO: observacao,
      CENTRO: normalizarCentroCusto_(veic.centro) || '⚠ sem cadastro',
      CATEGORIA: String(veic.categoria || '').trim() || '⚠ sem cadastro',
      ID: idLancamento,
      NATUREZA_OFICINA: naturezaOficina,
      DETALHE_OFICINA: detalheOficina,
      FORNECEDOR: fornecedor,
      TIPO_ABASTECIMENTO: tipoAbastecimento,
    })]);
    if (!gravacao.ok) return { ok: false, mensagem: gravacao.mensagem };
    const linha = gravacao.linha;

    // A LINHA entra na mensagem de proposito. "Gravado" sem dizer onde nao da
    // para conferir, e foi assim que a duvida "diz gravado e nao aparece" ficou
    // de pe por tres versoes: o lancamento estava na linha 9.001, abaixo de
    // milhares de linhas vazias, e ninguem tinha como saber.
    let mensagem = 'Lançamento gravado: ' + placa + ' • ' + dados.tipo +
      (ehOficina ? ' • ' + naturezaOficina : '') +
      (fornecedor ? ' • ' + fornecedor : '') +
      (litros > 0 ? ' • ' + numBR_(litros, 3) + ' L' : '') +
      ' • R$ ' + numBR_(valorFinal) + ' • ' + idLancamento +
      ' • linha ' + linha;
    if (custoBomba !== null) {
      mensagem += ' • bomba a R$ ' + numBR_(custoBomba, 4) + '/L';
    }

    if (km !== null) {
      const odometro = aba_(ABAS.ODOMETRO);
      const linhaOdo = odometro.getLastRow() + 1;
      garantirLinhas_(odometro, linhaOdo);
      odometro.getRange(linhaOdo, 1, 1, 3).setValues([[data, placa, km]]);
      // O cache tem de cair AQUI, nao so no fim da requisicao: o proprio fluxo
      // de gravacao le o odometro depois (resumo, validacao), e serviria a
      // leitura anterior a esta — cache velho e pior do que cache nenhum.
      invalidarCacheOdometro_();
      mensagem += ' • KM ' + km;
    }

    registrarLog_('Lançamento', idLancamento + ' • ' + placa + ' • ' + dados.tipo +
      ' • R$ ' + numBR_(valorFinal) + ' • linha ' + linha);
    invalidarCacheInicio_();
    // V4.8: o Resumo é recalculado aqui (antes era fórmula), só na linha do veículo
    // afetado. Dentro do lock, então duas gravações simultâneas não se atropelam.
    atualizarResumoPlacaSeguro_(placa);
    return { ok: true, mensagem: mensagem, id: idLancamento, valor: valorFinal, custoBomba: custoBomba };
  } finally {
    if (!semLockSalvar) lock.releaseLock();
  }
}


/**
 * Menu da planilha: mostra em QUE arquivo e em QUE linha o sistema grava.
 *
 * Rodar isto DENTRO da planilha e o teste decisivo da causa 1: se o nome e o
 * link mostrados nao forem os desta planilha, o app da web esta gravando em
 * outro arquivo.
 */
function mostrarDiagnosticoGravacao() {
  if (!execucaoTemPlanilhaAtiva_()) {
    throw new Error('Esta ação só funciona com a planilha aberta: use o menu ' +
      '🚚 Sistema de Frota dentro da planilha.');
  }
  const d = diagnosticoGravacao_(null);
  const sobras = d.aba.dadoSolto ? sobrasAbaixoDosLancamentos_() : { linhas: [] };
  const extra = sobras.linhas.length
    ? '\n\nDADO SOLTO ABAIXO DOS LANÇAMENTOS\n' +
      sobras.linhas.slice(0, 10).map(function (l) {
        return '  linha ' + l.linha + ': ' + l.conteudo;
      }).join('\n') +
      (sobras.linhas.length > 10
        ? '\n  … e mais ' + (sobras.linhas.length - 10) + ' linha(s)' : '') +
      '\n\nApagar essas células (sem apagar linha com placa) faz o próximo ' +
      'lançamento voltar para junto dos outros.'
    : '';
  alerta_('Onde o sistema grava', textoDiagnosticoGravacao_(d) + extra);
}

/** Gateway público exclusivo do formulário lateral vinculado à planilha. */
function salvarLancamentoPlanilha(dados) {
  if (!execucaoTemPlanilhaAtiva_() || !emailUsuarioPlanilha_(null)) {
    throw new Error('Este endpoint de lançamento só pode ser usado pelo formulário da planilha vinculada.');
  }
  return salvarLancamento_(dados);
}

// ==========================================================================
// 05_Importador.gs
// ==========================================================================

/**
 * Importa um MAPA no formato antigo (uma aba por veiculo) para as tabelas
 * normalizadas. Serve para trazer meses anteriores ou para conviver com o
 * modelo antigo durante a transicao.
 *
 * O arquivo precisa estar no Drive JA CONVERTIDO para Planilhas Google
 * (Arquivo > Salvar como Planilhas Google), porque o Apps Script nao le .xlsx.
 */

const ABAS_IGNORADAS_IMPORT = ['Resumo', 'Grafico', 'Gráfico', 'Centro Custo',
  'Centro de Custo', 'Parâmetros', 'Dashboard'];

/** Layout antigo: coluna (1-indexada) de cada informacao. */
const LAYOUT_ANTIGO = {
  veiculo: {
    litrosTerceiros: 2, valorTerceiros: 3, litrosProprio: 4, valorProprio: 5,
    litrosLubrificante: 6, valorLubrificante: 7, lavacao: 8, oficinaDespesa: 9,
    oficinaAtivo: 10, oficinaDebLoja: 11, pneus: 12, multa: 13,
    pedagio: 14, odometro: 15, setor: 16, total: 17,
  },
  empilhadeira: {
    litrosTerceiros: 2, valorTerceiros: 3, litrosProprio: 4, valorProprio: 5,
    litrosLubrificante: 6, valorLubrificante: 7, lavacao: 8, oficinaDespesa: 9,
    oficinaAtivo: 10, pneus: 11, emplacamento: 12, pedagio: 13,
    odometro: 14, setor: 15, total: 16,
  },
};

/** campo do layout -> tipo de despesa do sistema (e campo de litros, se houver). */
const MAPA_TIPOS = [
  { tipo: 'Combustivel Terceiros', valor: 'valorTerceiros', litros: 'litrosTerceiros' },
  { tipo: 'Combustivel Proprio', valor: 'valorProprio', litros: 'litrosProprio' },
  { tipo: 'Lubrificante', valor: 'valorLubrificante', litros: 'litrosLubrificante' },
  { tipo: 'Lavacao/Graxa', valor: 'lavacao' },
  { tipo: 'Oficina Despesa', valor: 'oficinaDespesa' },
  { tipo: 'Oficina Ativo', valor: 'oficinaAtivo' },
  { tipo: 'Oficina Deb Loja', valor: 'oficinaDebLoja' },
  { tipo: 'Pneus', valor: 'pneus' },
  { tipo: 'Multa', valor: 'multa' },
  { tipo: 'Diaria/Pedagio', valor: 'pedagio' },
  { tipo: 'Emplacamento/IPVA/Seguro', valor: 'emplacamento' },
];

function importarMapaAntigo() {
  exigirExecucaoMutacao_();
  const ui = SpreadsheetApp.getUi();

  const respostaUrl = ui.prompt(
    'Importar MAPA antigo',
    `Cole o link (ou o ID) da planilha no formato antigo.

Ela precisa estar no Drive convertida para Planilhas Google.`,
    ui.ButtonSet.OK_CANCEL);
  if (respostaUrl.getSelectedButton() !== ui.Button.OK) return;
  const id = extrairIdPlanilha_(respostaUrl.getResponseText());
  if (!id) { alerta_('Importação', 'Não consegui identificar o ID da planilha.'); return; }

  const respostaMes = ui.prompt(
    'Período do arquivo',
    `Qual o mês de referência desse MAPA? Use o formato AAAA-MM (ex.: 2026-07).

O período vai do dia 26 do mês anterior ao dia 25 desse mês.`,
    ui.ButtonSet.OK_CANCEL);
  if (respostaMes.getSelectedButton() !== ui.Button.OK) return;
  let mesRef = '';
  try { mesRef = normalizarMesReferencia_(respostaMes.getResponseText().trim()); }
  catch (e) { alerta_('Importação', 'Mês inválido. Use o formato AAAA-MM.'); return; }

  const periodo = periodoDoMes_(mesRef);
  toast_('Validando a planilha de origem…');
  let resultado;
  try { resultado = lerMapaAntigo_(id, periodo); }
  catch (e) {
    alerta_('Importação cancelada', `A origem não pôde ser lida. Nada foi alterado.\n\n${e.message}`);
    return;
  }
  if (!resultado || resultado.abasLidas < 1 || !resultado.lancamentos.length) {
    alerta_('Importação cancelada', 'Nenhum lançamento válido foi preparado. Nada foi alterado.');
    return;
  }

  const jaExistem = contarLancamentosNoPeriodo_(periodo);
  if (jaExistem > 0) {
    const confirma = ui.alert(
      'Substituir período existente?',
      `Origem validada: ${resultado.abasLidas} aba(s), ${resultado.lancamentos.length} lançamento(s).

A base atual possui ${jaExistem} lançamento(s) em ${formatarData_(periodo.inicio)} a ${formatarData_(periodo.fim)}.

SIM = criar backup e substituir o período
NÃO = cancelar sem alterar nada.`,
      ui.ButtonSet.YES_NO);
    if (confirma !== ui.Button.YES) return;
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) {
    alerta_('Importação', 'Outra operação crítica está em andamento. Tente novamente em instantes.');
    return;
  }
  let backup = null;
  try {
    // Com o lock já obtido, o backup representa exatamente o estado que será substituído.
    backup = criarBackupSistema_('pré-importação ' + mesRef);
    if (jaExistem > 0) apagarPeriodo_(periodo);
    const usadosDepois = resultado.lancamentos.length + quantidadeLancamentosReais_();
    garantirCapacidadeLancamentos_(usadosDepois + 1);
    if (resultado.lancamentos.length) {
      const sheet = aba_(ABAS.LANCAMENTOS);
      // Cada linha importada traz 7 campos (DATA..OBSERVAÇÃO); o resto da linha
      // é montado aqui e gravado pelo dono único, que exige linha livre.
      const linhasImport = resultado.lancamentos.map(function (l) {
        const c = classificacaoVeiculoAtual_(l[1]);
        return linhaLancamento_({
          DATA: l[0], PLACA: l[1], TIPO: l[2], LITROS: l[3], VALOR: l[4],
          DOCUMENTO: l[5], OBSERVACAO: l[6],
          CENTRO: c.centro, CATEGORIA: c.categoria, ID: novoIdLancamento_(),
        });
      });
      const gravacao = gravarBlocoLancamentos_(sheet, linhasImport, { formatar: true });
      if (!gravacao.ok) throw new Error('Importação interrompida: ' + gravacao.mensagem);
    }
    if (resultado.odometros.length) {
      const sheet = aba_(ABAS.ODOMETRO);
      sheet.getRange(sheet.getLastRow() + 1, 1, resultado.odometros.length, 3).setValues(resultado.odometros);
      invalidarCacheOdometro_();
    }
    cadastrarVeiculosNovos_(resultado.veiculos);
    formatarLancamentos_();
    formatarOdometro_();
    reconstruirRelatorios_();
    escreverConferencia_(coletarProblemas_());
    invalidarCacheInicio_();
    registrarLog_('Importar MAPA antigo', mesRef + ' • ' + resultado.lancamentos.length +
      ' lançamentos • backup ' + backup.nome);
  } catch (e) {
    if (!backup) {
      alerta_('Importação cancelada', 'Não foi possível criar/validar o backup obrigatório. Nada foi substituído.\n\n' + e.message);
      return;
    }
    registrarLog_('Falha importação', mesRef + ' • ' + e.message + ' • restaurando ' + backup.nome);
    try { restaurarDadosDeBackupSemLock_(backup.id); }
    catch (rest) {
      alerta_('Falha crítica na importação', `A importação falhou e a restauração automática também encontrou erro.

Backup preservado: ${backup.nome}

Importação: ${e.message}
Restauração: ${rest.message}`);
      throw e;
    }
    alerta_('Importação revertida', `A importação encontrou um erro e o sistema restaurou automaticamente o backup anterior.\n\n${e.message}`);
    return;
  } finally {
    lock.releaseLock();
  }

  alerta_('Importação concluída',
    `Abas lidas: ${resultado.abasLidas}
Lançamentos importados: ${resultado.lancamentos.length}
Leituras de odômetro: ${resultado.odometros.length}
Veículos novos cadastrados: ${resultado.novos}

Backup de segurança: ${backup.nome}

` +
    (resultado.avisos.length ? 'Avisos:\n• ' + resultado.avisos.slice(0, 15).join('\n• ') : 'Nenhum aviso.'));
}

function extrairIdPlanilha_(texto) {
  const valor = String(texto || '').trim();
  const m = valor.match(/[-\w]{25,}/);
  return m ? m[0] : null;
}

function lerMapaAntigo_(id, periodo) {
  const origem = SpreadsheetApp.openById(id);
  const calendario = calendarioDoPeriodo_(periodo);
  const lancamentos = [];
  const odometros = [];
  const veiculos = [];
  const avisos = [];
  let abasLidas = 0;

  origem.getSheets().forEach(function (sheet) {
    const nome = sheet.getName();
    if (ABAS_IGNORADAS_IMPORT.indexOf(nome) !== -1) return;
    if (sheet.getLastRow() < 36) return;

    const bloco = sheet.getRange(1, 1, 40, 18).getValues();
    const ehVeiculo = String(bloco[1][16]).trim().toUpperCase() === 'TOTAL' ||
      String(bloco[3][16]).trim().toUpperCase().indexOf('VE') === 0;
    const cols = ehVeiculo ? LAYOUT_ANTIGO.veiculo : LAYOUT_ANTIGO.empilhadeira;
    abasLidas++;

    const placa = normalizaPlaca_(nome);
    veiculos.push({
      placa: placa,
      descricao: String(bloco[0][6] || bloco[0][5] || '').trim(),
      depreciacao: numero_(bloco[38][3]),
      emplacamento: ehVeiculo ? numero_(bloco[0][10]) : 0,
      seguro: ehVeiculo ? numero_(bloco[0][12]) : 0,
      bonus: numero_(bloco[0][2]),
      codigo: String(bloco[38][4] || bloco[38][2] || '').trim(),
      aba: nome,
    });

    for (let linha = 5; linha <= 35; linha++) {
      const dia = numero_(bloco[linha][0]);
      if (!dia) continue;
      const data = calendario[dia];
      if (!data) continue;
      const setor = String(bloco[linha][cols.setor - 1] || '').trim();

      MAPA_TIPOS.forEach(function (item) {
        if (!cols[item.valor]) return;
        const valor = numero_(bloco[linha][cols[item.valor] - 1]);
        const litros = item.litros ? numero_(bloco[linha][cols[item.litros] - 1]) : 0;
        if (!valor && !litros) return;
        lancamentos.push([
          data, placa, item.tipo,
          litros || '', valor || 0, '',
          'Importado de ' + nome + (setor ? ' • setor de origem: ' + setor : ''),
        ]);
      });

      const km = numero_(bloco[linha][cols.odometro - 1]);
      if (km) odometros.push([data, placa, km]);
    }

    const totalAba = numero_(bloco[36][cols.total - 1]);
    if (totalAba) {
      const totalLido = lancamentos
        .filter(function (l) {
          return l[1] === placa && TIPOS_FORA_DO_CUSTO.indexOf(l[2]) === -1;
        })
        .reduce(function (soma, l) { return soma + Number(l[4] || 0); }, 0);
      if (Math.abs(totalAba - totalLido) > 0.05) {
        avisos.push(nome + ': total da aba ' + totalAba.toFixed(2) +
          ' x importado ' + totalLido.toFixed(2));
      }
    }
  });

  const novos = cadastrarVeiculosNovos_(veiculos, true);
  return {
    lancamentos: lancamentos,
    odometros: odometros,
    veiculos: veiculos,
    abasLidas: abasLidas,
    novos: novos,
    avisos: avisos,
  };
}

/**
 * Dia da linha -> data real. As linhas 26..31 caem no mes anterior; quando o mes
 * tem menos dias, sobram linhas que sao dobradas no ultimo dia real.
 */
function calendarioDoPeriodo_(periodo) {
  const calendario = {};
  const ultimoDiaAnterior = new Date(
    periodo.inicio.getFullYear(), periodo.inicio.getMonth() + 1, 0).getDate();
  for (let dia = periodo.inicio.getDate(); dia <= 31; dia++) {
    calendario[dia] = new Date(
      periodo.inicio.getFullYear(), periodo.inicio.getMonth(),
      Math.min(dia, ultimoDiaAnterior));
  }
  for (let dia = 1; dia <= periodo.fim.getDate(); dia++) {
    calendario[dia] = new Date(periodo.fim.getFullYear(), periodo.fim.getMonth(), dia);
  }
  return calendario;
}

function numero_(valor) {
  if (typeof valor === 'number') return valor;
  const limpo = String(valor == null ? '' : valor).replace(/[^\d,.-]/g, '').replace(',', '.');
  const n = parseFloat(limpo);
  return isNaN(n) ? 0 : n;
}

/** Acrescenta na aba Veículos os IDs que ainda nao existem. Retorna quantos entraram. */
function cadastrarVeiculosNovos_(veiculos, apenasContar) {
  exigirExecucaoMutacao_();
  const sheet = aba_(ABAS.VEICULOS);
  const existentes = {};
  listaPlacas_(false).forEach(function (p) { existentes[p] = true; });

  const novos = veiculos.filter(function (v) { return v.placa && !existentes[v.placa]; });
  if (apenasContar) return novos.length;
  if (!novos.length) return 0;

  // A linha vai COMPLETADA ate TOTAL_COL_VEIC. Antes tinha 13 posicoes fixas
  // contra uma aba de 14 colunas, e `setValues` LANCA quando a largura nao
  // bate: o cadastro em lote do importador quebrava por um motivo que nao
  // aparecia no codigo. Com o completamento, acrescentar coluna no fim
  // (combustivel na V4.29, cavalo na V4.42) deixa de mexer aqui.
  const linhas = novos.map(function (v) {
    const linha = [v.placa, v.descricao, 'Leve', '', v.codigo, v.depreciacao,
      v.emplacamento, v.seguro, v.bonus, '', 'SIM', v.aba, 0];
    while (linha.length < TOTAL_COL_VEIC) linha.push('');
    return linha.slice(0, TOTAL_COL_VEIC);
  });
  garantirColunasVeiculos_(sheet);
  sheet.getRange(sheet.getLastRow() + 1, 1, linhas.length, TOTAL_COL_VEIC).setValues(linhas);
  VEICULOS_EXEC_CACHE_ = null;
  invalidarCacheInicio_();
  marcarResumoDesatualizado_();
  return linhas.length;
}

function contarLancamentosCompetencia_(mesRef) {
  // V4.8: conta pela DATA, não pela coluna J. Com J em #REF! a contagem dava zero e
  // o contador "lançamentos no período" do painel ficava vazio.
  const alvo = normalizarMesReferencia_(mesRef);
  const periodo = periodoDoMes_(alvo);
  const sheet = aba_(ABAS.LANCAMENTOS);
  const n = quantidadeLancamentosReais_();
  if (n < 1) return 0;
  return sheet.getRange(2, 1, n, 2).getValues().reduce(function (total, l) {
    const d = l[0];
    return total + (l[1] && d instanceof Date && d >= periodo.inicio && d <= periodo.fim ? 1 : 0);
  }, 0);
}

function contarLancamentosNoPeriodo_(periodo) {
  if (periodo && periodo.mesRef) return contarLancamentosCompetencia_(periodo.mesRef);
  const sheet = aba_(ABAS.LANCAMENTOS);
  const n = quantidadeLancamentosReais_();
  if (n < 1) return 0;
  return sheet.getRange(2, 1, n, 1).getValues()
    .filter(function (linha) {
      const data = linha[0];
      return data instanceof Date && data >= periodo.inicio && data <= periodo.fim;
    }).length;
}

/** Apaga lançamentos e leituras de odômetro dentro do período informado. */
function apagarPeriodo_(periodo) {
  exigirExecucaoMutacao_();
  [ABAS.LANCAMENTOS, ABAS.ODOMETRO].forEach(function (nome) {
    const sheet = aba_(nome);
    const ultimaDados = nome === ABAS.LANCAMENTOS ? ultimaLinhaLancamentoReal_() : sheet.getLastRow();
    if (ultimaDados < 2) return;
    const datas = sheet.getRange(2, 1, ultimaDados - 1, 1).getValues();
    const linhas = [];
    datas.forEach(function(l, i) {
      const data = l[0];
      if (data instanceof Date && data >= periodo.inicio && data <= periodo.fim) linhas.push(i + 2);
    });
    // Exclui blocos contíguos de baixo para cima: muito mais rápido que deleteRow linha a linha.
    for (let i = linhas.length - 1; i >= 0;) {
      let fim = linhas[i], inicio = fim;
      while (i > 0 && linhas[i - 1] === inicio - 1) { i--; inicio = linhas[i]; }
      sheet.deleteRows(inicio, fim - inicio + 1);
      i--;
    }
  });
}

// ==========================================================================
// 06_Fechamento.gs
// ==========================================================================

/**
 * Fechamento do periodo: congela o Resumo numa aba de arquivo, grava o total no
 * Historico e abre o mes seguinte.
 */

function validarFechamentoCompleto_() {
  const dep = statusDepreciacaoMensal_();
  if (!dep.liberada) return { ok: false, mensagem: 'Fechamento ainda não liberado. Disponível a partir de ' + dep.dataLancamento + '.' };
  if (dep.pendentes > 0 || dep.divergentes > 0) {
    return { ok: false, mensagem: 'Regularize a depreciação mensal. Pendentes: ' + dep.pendentes + ' • Divergentes: ' + dep.divergentes + '.' };
  }
  const problemas = coletarProblemas_({ fechamento: true });
  escreverConferencia_(problemas);
  const estado = estadoConferencia_();
  if (estado.pendentes > 0) {
    return { ok: false, mensagem: 'Fechamento bloqueado: existem ' + estado.pendentes +
      ' pendência(s) ativa(s). Resolva ou marque como RESOLVIDO após conferência e revalide os dados.' };
  }
  return { ok: true, depreciacao: dep, pendencias: 0, excecoes: estado.excecoes };
}

function executarFechamentoCritico_(mesRef) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { ok: false, mensagem: 'Outra operação crítica está em andamento. Tente novamente em instantes.' };
  try {
    const atual = normalizarMesReferencia_(param_('MES_REFERENCIA'));
    if (atual !== mesRef) return { ok: false, mensagem: 'A competência mudou durante a operação. Atualize a tela e tente novamente.' };
    const validacao = validarFechamentoCompleto_();
    if (!validacao.ok) return validacao;
    reconstruirRelatorios_();
    const total = totalGeralResumo_();
    const backup = criarBackupSistema_('pré-fechamento ' + mesRef);
    // Fotografia independente obrigatória: se falhar, o fechamento não avança.
    const exportacao = exportarPeriodoPlanilha_(mesRef, 'automático pré-fechamento');
    congelarResumo_(mesRef);
    gravarHistorico_(mesRef, total);
    // Período com datas livres: o próximo começa no dia seguinte ao fim dele, para não
    // deixar dias sem período (buraco) nem contados duas vezes.
    const livreFechado = periodoLivreAtivo_(mesRef);
    const proximo = proximoMes_(mesRef);
    if (livreFechado) {
      limparPeriodoLivre_();
      const fimPadrao = periodoDoMes_(proximo).fim;
      const iniProx = new Date(livreFechado.fim.getFullYear(), livreFechado.fim.getMonth(), livreFechado.fim.getDate() + 1);
      if (iniProx <= fimPadrao) gravarPeriodoLivre_(proximo, iniProx, fimPadrao);
    }
    gravarParam_('MES_REFERENCIA', proximo);
    reconstruirRelatorios_();
    escreverConferencia_(coletarProblemas_());
    invalidarCacheInicio_();
    // As excecoes aceitas vao para o Log NOMEADAS, junto do fechamento. E o
    // unico lugar onde isso fica depois: a aba de conferencia e reescrita na
    // proxima validacao, e com ela some o rastro de quem aceitou o que.
    const excecoes = (validacao.excecoes || []);
    registrarLog_('Fechar período', mesRef + ' • R$ ' + Number(total).toFixed(2) +
      ' • backup ' + backup.nome +
      (excecoes.length ? ' • ' + excecoes.length + ' exceção(ões) aceita(s)' : ''));
    if (excecoes.length) {
      registrarLog_('Exceções do fechamento ' + mesRef, resumirExcecoes_(excecoes).join(' | ').slice(0, 2000));
    }
    return { ok: true, total: Number(total) || 0, backup: backup, exportacao: exportacao,
      excecoes: excecoes };
  } finally { lock.releaseLock(); }
}

function fecharPeriodo() {
  exigirExecucaoMutacao_();
  const ui = SpreadsheetApp.getUi();
  const mesRef = normalizarMesReferencia_(param_('MES_REFERENCIA'));
  const periodo = periodoAtual_();
  const previa = validarFechamentoCompleto_();
  if (!previa.ok) { alerta_('Fechamento bloqueado', previa.mensagem); return; }
  reconstruirRelatorios_();
  const total = totalGeralResumo_();
  const confirma = ui.alert(
    'Fechar ' + nomeDoMes_(mesRef),
    `Período: ${formatarData_(periodo.inicio)} a ${formatarData_(periodo.fim)}
Custo total apurado: R$ ${Number(total).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
Pendências ativas: 0

O sistema validará novamente, criará um backup verificado, uma exportação independente do período e só então fechará. Confirma?`,
    ui.ButtonSet.YES_NO);
  if (confirma !== ui.Button.YES) return;
  const r = executarFechamentoCritico_(mesRef);
  if (!r.ok) { alerta_('Fechamento não realizado', r.mensagem); return; }
  alerta_('Período fechado', `${nomeDoMes_(mesRef)} fechado em R$ ${r.total.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}.

Backup: ${r.backup.nome}
Exportação do período: ${r.exportacao ? r.exportacao.nome : 'não informada'}
Agora o sistema está aberto em ${nomeDoMes_(proximoMes_(mesRef))}.`);
}

/** Copia o Resumo do mês para uma aba somente-leitura. */
function congelarResumo_(mesRef) {
  exigirExecucaoMutacao_();
  const nome = 'Fechado ' + mesRef;
  const planilha = ss_();
  const existente = planilha.getSheetByName(nome);
  if (existente) planilha.deleteSheet(existente);

  const resumo = aba_(ABAS.RESUMO);
  const copia = resumo.copyTo(planilha).setName(nome);
  const intervalo = copia.getDataRange();
  intervalo.copyTo(intervalo, SpreadsheetApp.CopyPasteType.PASTE_VALUES, false);
  const filtro = copia.getFilter();
  if (filtro) filtro.remove();
  copia.setTabColor('#999999');
  planilha.setActiveSheet(copia);
  planilha.moveActiveSheet(planilha.getNumSheets());
  // A fotografia do fechamento nasce protegida; não depende de uma sincronização posterior.
  try { protegerFolhaPerfil_(copia, nome, emailsUsuariosAtivosPorPerfil_(['ADMIN']), []); }
  catch (e) { registrarLog_('Aviso proteção fechamento', nome + ' • ' + e.message); }
  return copia;
}

/** Hash SHA-256 em hexadecimal para lacre de integridade histórica. */
function hashIntegridade_(texto) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,
    String(texto == null ? '' : texto), Utilities.Charset.UTF_8);
  return bytes.map(function(b){ const v=b<0?b+256:b; return ('0'+v.toString(16)).slice(-2); }).join('');
}

/**
 * Competência (AAAA-MM) de uma data, pelo MESMO dia de corte do período.
 * V4.8: antes o 26 era fixo aqui, enquanto o resto do sistema já usava DIA_FIM_PERIODO.
 * O corte é lido uma vez por execução (cache), porque isto roda uma vez por lançamento.
 */
let CORTE_COMPETENCIA_EXEC_ = null;

function mesCompetenciaDaData_(data) {
  if (!(data instanceof Date) || isNaN(data.getTime())) return '';
  if (CORTE_COMPETENCIA_EXEC_ === null) {
    CORTE_COMPETENCIA_EXEC_ = ehMesCivil_() ? 31 : diaCortePeriodo_();
  }
  // Datas dentro de um período com datas livres pertencem à competência dele.
  const livre = lerPeriodoLivre_();
  if (livre && data >= livre.inicio && data <= livre.fim) return livre.mes;
  let ano = data.getFullYear();
  let mes = data.getMonth() + 1;
  if (data.getDate() > CORTE_COMPETENCIA_EXEC_) { mes++; if (mes > 12) { mes = 1; ano++; } }
  const pelaRegra = ano + '-' + ('0' + mes).slice(-2);
  // Dias que o corte poria na competência livre, mas que ficaram fora das datas
  // escolhidas, vão para o mês vizinho (depois do fim -> seguinte; antes -> anterior).
  if (livre && pelaRegra === livre.mes) {
    if (data > livre.fim) return proximoMes_(livre.mes);
    if (data < livre.inicio) {
      const partes = livre.mes.split('-').map(Number);
      const m = partes[1] === 1 ? 12 : partes[1] - 1;
      return (partes[1] === 1 ? partes[0] - 1 : partes[0]) + '-' + ('0' + m).slice(-2);
    }
  }
  return pelaRegra;
}

/**
 * Lê uma vez Lançamentos/Odômetro e monta um lacre por competência.
 * O hash é independente da ordem das linhas e inclui o ID do lançamento.
 */
function snapshotIntegridadeBase_() {
  const grupos = {};
  function grupo(mes) {
    if (!grupos[mes]) grupos[mes] = { itens: [], qtdLancamentos: 0, qtdOdometros: 0 };
    return grupos[mes];
  }
  const lanc = ss_().getSheetByName(ABAS.LANCAMENTOS);
  const n = quantidadeLancamentosReais_();
  if (lanc && n > 0) {
    const dados = lanc.getRange(2, 1, n, COL_LANC.ID).getValues();
    dados.forEach(function(l) {
      if (!l[1] || !(l[0] instanceof Date) || isNaN(l[0].getTime())) return;
      const mes = mesCompetenciaDaData_(l[0]);
      const g = grupo(mes);
      const dataIso_ = Utilities.formatDate(l[0], timezone_(), 'yyyy-MM-dd');
      // Campos nomeados. Alem de corrigir o deslocamento, isto documenta o que
      // entra no hash — e o hash de um periodo fechado nao pode mudar por acidente.
      //
      // ATENCAO: a composicao MUDOU na V4.7.2, porque o Setor saiu da base. Hash de
      // periodo fechado antes da migracao nao bate mais, e nao ha como recalcula-lo:
      // o dado de origem nao existe. Por isso o prefixo de versao — assim a diferenca
      // aparece como "schema diferente", e nao como "base adulterada".
      const item = ['L2', dataIso_, normalizaPlaca_(l[L_.PLACA]), String(l[L_.TIPO]||'').trim(),
        Number(l[L_.LITROS]||0).toFixed(6), Number(l[L_.VALOR]||0).toFixed(2),
        String(l[L_.DOCUMENTO]||'').trim(), String(l[L_.OBSERVACAO]||'').trim(),
        String(l[L_.CENTRO]||'').trim(), String(l[L_.CATEGORIA]||'').trim(),
        String(l[L_.ID]||'').trim()].join('|');
      g.itens.push(item); g.qtdLancamentos++;
    });
  }
  const odo = ss_().getSheetByName(ABAS.ODOMETRO);
  if (odo && odo.getLastRow() >= 2) {
    lerOdometro_().forEach(function(l) {
      if (!l[1] || !(l[0] instanceof Date) || isNaN(l[0].getTime())) return;
      const mes = mesCompetenciaDaData_(l[0]);
      const g = grupo(mes);
      const dataIso_ = Utilities.formatDate(l[0], timezone_(), 'yyyy-MM-dd');
      g.itens.push(['O', dataIso_, normalizaPlaca_(l[1]), Number(l[2]||0).toFixed(3)].join('|'));
      g.qtdOdometros++;
    });
  }
  Object.keys(grupos).forEach(function(mes) {
    grupos[mes].itens.sort();
    grupos[mes].hash = hashIntegridade_(grupos[mes].itens.join('\n'));
    delete grupos[mes].itens;
  });
  return grupos;
}

/** Cria um baseline V4.5 para históricos antigos que ainda não tinham lacre. */
function garantirMetadadosHistorico_() {
  const sheet = ss_().getSheetByName(ABAS.HISTORICO);
  if (!sheet || sheet.getLastRow() < 2) return 0;
  garantirColunas_(sheet, 6);
  const linhas = sheet.getLastRow()-1;
  const dados = sheet.getRange(2,1,linhas,6).getValues();
  const snapshot = snapshotIntegridadeBase_();
  let alterou = false, total = 0;
  dados.forEach(function(l) {
    let mes='';
    try { mes = normalizarMesReferencia_(l[0]); } catch(e) { return; }
    if (String(l[3]||'').trim()) return;
    const s = snapshot[mes] || { hash: hashIntegridade_(''), qtdLancamentos: 0, qtdOdometros: 0 };
    l[2] = s.qtdLancamentos;
    l[3] = s.hash;
    l[4] = new Date();
    l[5] = 'BASELINE V4.5 — estado existente na atualização';
    alterou = true; total++;
  });
  if (alterou) sheet.getRange(2,1,linhas,6).setValues(dados);
  return total;
}

function auditarIntegridadeHistorico_() {
  const sheet = ss_().getSheetByName(ABAS.HISTORICO);
  if (!sheet || sheet.getLastRow() < 2) return { ok:true, divergencias:[], semHash:0, semFechado:[], verificados:0 };
  const snapshot = snapshotIntegridadeBase_();
  const dados = sheet.getRange(2,1,sheet.getLastRow()-1,6).getValues();
  const divergencias=[]; const semFechado=[]; let semHash=0, verificados=0;
  dados.forEach(function(l) {
    if (!l[0]) return;
    let mes=''; try { mes=normalizarMesReferencia_(l[0]); } catch(e) { return; }
    if (!ss_().getSheetByName('Fechado ' + mes)) semFechado.push(mes);
    const esperado=String(l[3]||'').trim();
    if (!esperado) { semHash++; return; }
    const atual=(snapshot[mes]||{hash:hashIntegridade_('')}).hash;
    verificados++;
    if (atual !== esperado) divergencias.push(mes);
  });
  const ok = divergencias.length===0 && semHash===0;
  if (ok) {
    try { PropertiesService.getScriptProperties().deleteProperty(PROP_ALERTA_INTEGRIDADE_HISTORICO_); } catch (e) {}
    invalidarCacheSaude_();
  }
  return { ok: ok, divergencias:divergencias, semHash:semHash, semFechado:semFechado, verificados:verificados };
}

/** Insere (ou atualiza) a linha do mês no Histórico e sela a base fechada. */
function gravarHistorico_(mesRef, total) {
  exigirExecucaoMutacao_();
  const sheet = aba_(ABAS.HISTORICO);
  garantirColunas_(sheet, 6);
  const snap = snapshotIntegridadeBase_()[mesRef] || { hash: hashIntegridade_(''), qtdLancamentos: 0 };
  const responsavel = emailContextoAtual_();
  const linhaNova = [mesRef, total, snap.qtdLancamentos || 0, snap.hash, new Date(), responsavel];
  const ultima = sheet.getLastRow();
  if (ultima >= 2) {
    const periodos = sheet.getRange(2, 1, ultima - 1, 1).getValues();
    for (let i = 0; i < periodos.length; i++) {
      // V4.8: compara normalizado. A célula pode guardar uma data (o Sheets converte
      // "2026-07" sozinho), e a comparação de texto criava uma linha duplicada.
      let mesLinha = '';
      try { mesLinha = normalizarMesReferencia_(periodos[i][0]); } catch (e) { mesLinha = String(periodos[i][0]).trim(); }
      if (mesLinha === mesRef) {
        sheet.getRange(i + 2, 1).setNumberFormat('@');
        sheet.getRange(i + 2, 1, 1, 6).setValues([linhaNova]);
        sheet.getRange(i + 2, 2).setNumberFormat('R$ #,##0.00');
        sheet.getRange(i + 2, 5).setNumberFormat('dd/mm/yyyy hh:mm:ss');
        return;
      }
    }
  }
  const nova = sheet.getLastRow() + 1;
  sheet.getRange(nova, 1).setNumberFormat('@');
  sheet.getRange(nova, 1, 1, 6).setValues([linhaNova]);
  sheet.getRange(sheet.getLastRow(), 2).setNumberFormat('R$ #,##0.00');
  sheet.getRange(sheet.getLastRow(), 5).setNumberFormat('dd/mm/yyyy hh:mm:ss');
}


/** "2026-07" -> "2026-08" */
function proximoMes_(mesRef) {
  const partes = String(mesRef).trim().split('-');
  let ano = Number(partes[0]);
  let mes = Number(partes[1]) + 1;
  if (mes > 12) { mes = 1; ano++; }
  return ano + '-' + ('0' + mes).slice(-2);
}

/** Volta o sistema para o mês anterior (desfaz um avanço feito por engano). */
function reabrirMesAnterior() {
  exigirExecucaoMutacao_();
  const ui = SpreadsheetApp.getUi();
  const mesRef = normalizarMesReferencia_(param_('MES_REFERENCIA'));
  const partes = mesRef.split('-');
  let ano = Number(partes[0]);
  let mes = Number(partes[1]) - 1;
  if (mes < 1) { mes = 12; ano--; }
  const anterior = ano + '-' + ('0' + mes).slice(-2);

  const confirma = ui.alert('Reabrir período',
    'Voltar o parâmetro MES_REFERENCIA de ' + mesRef + ' para ' + anterior + '?\n' +
    'As abas "Fechado ..." já criadas continuam intactas. Um backup validado será criado antes da alteração.',
    ui.ButtonSet.YES_NO);
  if (confirma !== ui.Button.YES) return;

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) { alerta_('Reabertura', 'Outra operação crítica está em andamento. Tente novamente em instantes.'); return; }
  try {
    const atual = normalizarMesReferencia_(param_('MES_REFERENCIA'));
    if (atual !== mesRef) { alerta_('Reabertura cancelada', 'A competência mudou durante a operação. Atualize e tente novamente.'); return; }
    const backup = criarBackupSistema_('pré-reabertura ' + mesRef + ' -> ' + anterior);
    gravarParam_('MES_REFERENCIA', anterior);
    reconstruirRelatorios_();
    escreverConferencia_(coletarProblemas_());
    invalidarCacheInicio_();
    registrarLog_('Reabrir período', mesRef + ' -> ' + anterior + ' • backup ' + backup.nome);
    toast_('Período reaberto em ' + nomeDoMes_(anterior));
  } finally { lock.releaseLock(); }
}

// ==========================================================================
// 07_Validacao.gs
// ==========================================================================

/**
 * Conferencia de qualidade dos dados. Gera a aba "Pendências de Conferência"
 * com tudo que precisa de olho humano antes de fechar o mes.
 */

function validarDados() {
  exigirExecucaoMutacao_();
  const problemas = coletarProblemas_();
  escreverConferencia_(problemas);
  invalidarCacheInicio_();
  registrarLog_('Validar dados', problemas.length + ' ponto(s)');
  alerta_('Validação concluída',
    problemas.length
      ? 'Encontrei ' + problemas.length + ' ponto(s) para conferir.\n' +
        'Veja a aba "' + ABAS.CONFERENCIA + '".'
      : 'Nenhum problema encontrado. Dados consistentes.');
}

/** Roda todas as checagens e devolve a lista de problemas. */
function coletarProblemas_(opcoesColeta) {
  const problemas = [];
  // Quantos abastecimentos e quantas leituras de odômetro cada veículo teve NO
  // PERÍODO. É o que separa "o operador esqueceu de anotar o KM" de "ainda não
  // houve uma segunda leitura" — ver a pendência de KM rodado, mais abaixo.
  const abastecimentosNoPeriodo = {};
  const leiturasNoPeriodo = {};
  // Numero da linha -> ID do lancamento, preenchido na varredura de Lançamentos.
  // Usado no fim para carimbar o ID em cada pendencia; ver carimbarIds_.
  const idPorLinha = {};
  const periodo = periodoAtual_();
  const placas = {};
  const placasAtivas = {};
  const veiculosDados = aba_(ABAS.VEICULOS).getDataRange().getValues().slice(1);
  const patrimonios = {};
  veiculosDados.forEach(function (linha) {
    const placa = String(linha[COL_VEIC.PLACA - 1] || '').trim();
    if (!placa) return;
    placas[placa] = linha;
    if (String(linha[COL_VEIC.ATIVO - 1] || '').trim().toUpperCase() !== 'NAO') placasAtivas[placa] = true;
    const pat = chavePatrimonio_(linha[COL_VEIC.CODIGO - 1]);
    if (pat) { if(!patrimonios[pat]) patrimonios[pat]=[]; patrimonios[pat].push(placa); }
  });
  Object.keys(patrimonios).forEach(function(pat){
    if(patrimonios[pat].length>1) problemas.push([ABAS.VEICULOS,pat,'Código Patrimônio duplicado',patrimonios[pat].join(', ')]);
  });

  // V4.18: a depreciacao importada casa por PATRIMONIO. Veiculo ativo sem
  // patrimonio nunca casa com o arquivo, nunca da erro, e fica depreciando
  // pela reserva do cadastro para sempre — uma divergencia que so aparece
  // quando alguem soma o Resumo a mao e compara com o contabil.
  veiculosDados.forEach(function (linha) {
    const placa = String(linha[COL_VEIC.PLACA - 1] || '').trim();
    if (!placa) return;
    if (String(linha[COL_VEIC.ATIVO - 1] || '').trim().toUpperCase() === 'NAO') return;
    if (chavePatrimonio_(linha[COL_VEIC.CODIGO - 1])) return;
    problemas.push([ABAS.VEICULOS, placa, 'Veículo ativo sem Código Patrimônio',
      'sem patrimônio este veículo nunca casa com o arquivo de depreciação, ' +
      'e segue depreciando pelo valor do cadastro']);
  });

  // ---- V4.8: células do cadastro com erro de fórmula (ex.: descrição "=#REF!").
  veiculosDados.forEach(function (linha, i) {
    const placa = String(linha[COL_VEIC.PLACA - 1] || '').trim();
    if (!placa) return;
    [[COL_VEIC.DESCRICAO, 'Descrição'], [COL_VEIC.CATEGORIA, 'Categoria'], [COL_VEIC.CENTRO, 'Centro de Custo']]
      .forEach(function (c) {
        const t = String(linha[c[0] - 1] == null ? '' : linha[c[0] - 1]).trim();
        if (ERROS_DE_CELULA.indexOf(t) !== -1 || t.indexOf('⚠') === 0 && t.indexOf('A CORRIGIR') !== -1) {
          problemas.push([ABAS.VEICULOS, placa, c[1] + ' do veículo com erro (' + t + ')',
            'linha ' + (i + 2) + ' • digite o valor correto na coluna ' + letraColuna_(c[0])]);
        }
      });
  });

  // ---- cadastro dos veículos ativos: inativos não devem gerar pendência mensal sozinhos.
  Object.keys(placasAtivas).forEach(function (placa) {
    const v = placas[placa];
    if (!v[COL_VEIC.CENTRO - 1]) {
      problemas.push([ABAS.VEICULOS, placa, 'Veículo ativo sem centro de custo', '']);
    }
    if (!v[COL_VEIC.CATEGORIA - 1]) {
      problemas.push([ABAS.VEICULOS, placa, 'Veículo ativo sem categoria', '']);
    }
  });

  const centros = {};
  aba_(ABAS.CENTROS).getDataRange().getValues().slice(1).forEach(function (linha) {
    const nomeCentro = normalizarCentroCusto_(linha[0]);
    if (nomeCentro) centros[nomeCentro] = linha;
  });
  Object.keys(placasAtivas).forEach(function (placa) {
    const centro = normalizarCentroCusto_(placas[placa][COL_VEIC.CENTRO - 1]);
    if (centro && !centros[centro]) {
      problemas.push([ABAS.VEICULOS, placa,
        'Centro de custo do veículo ativo não existe na aba Centros de Custo', centro]);
    }
  });

  const somaPercentuais = Object.keys(centros).reduce(function (soma, nome) {
    return soma + Number(centros[nome][1] || 0);
  }, 0);
  if (Math.abs(somaPercentuais - 1) > 0.0001) {
    problemas.push([ABAS.CENTROS, '', 'Soma dos percentuais de rateio não fecha 100%',
      (somaPercentuais * 100).toFixed(3) + '%']);
  }

  // ---- lançamentos
  // Pendências mensais devem refletir o período ABERTO. Histórico fechado é auditado
  // pelo lacre SHA-256/Auditoria Profunda, não volta a bloquear todos os meses seguintes.
  const lancamentos = aba_(ABAS.LANCAMENTOS);
  const qtdLancamentosValidacao = quantidadeLancamentosReais_();
  if (qtdLancamentosValidacao >= 1) {
    const dados = lancamentos.getRange(2, 1, qtdLancamentosValidacao, TOTAL_COL_LANC).getValues();
    const contagemIds = {};
    dados.forEach(function(linha, i) {
      const id = String(linha[COL_LANC.ID - 1] || '').trim();
      if (id) {
        contagemIds[id] = (contagemIds[id] || 0) + 1;
        idPorLinha[i + 2] = id;
      }
    });

    dados.forEach(function (linha, i) {
      const numeroLinha = i + 2;
      const data = linha[COL_LANC.DATA - 1];
      const placa = String(linha[COL_LANC.PLACA - 1] || '').trim();
      const tipo = String(linha[COL_LANC.TIPO - 1] || '').trim();
      const valor = Number(linha[COL_LANC.VALOR - 1] || 0);
      const litros = Number(linha[COL_LANC.LITROS - 1] || 0);
      const idLancamento = String(linha[COL_LANC.ID - 1] || '').trim();
      if (!placa && !valor && !litros) return;

      const dataValida = data instanceof Date && !isNaN(data.getTime());
      if (!dataValida) {
        problemas.push([ABAS.LANCAMENTOS, placa, 'Data inválida', 'linha ' + numeroLinha]);
        return; // sem data válida não é seguro inferir competência.
      }

      const noPeriodoAtual = data >= periodo.inicio && data <= periodo.fim;
      const futuro = data > periodo.fim;
      // Parcela de IPVA agendada tem data futura de propósito. Ver lancamentoAgendado_.
      const agendado = lancamentoAgendado_(linha);
      if (futuro && !agendado) {
        problemas.push([ABAS.LANCAMENTOS, placa, 'Lançamento em período futuro',
          'linha ' + numeroLinha + ' • ' + formatarData_(data)]);
      }
      // Registro anterior ao período aberto permanece na base para histórico, mas não é
      // uma pendência mensal. Integridade histórica é tratada separadamente pelo hash.
      // A parcela agendada segue a mesma regra: fora do mês aberto, ela existe na base
      // e não é assunto do fechamento de agora. Quando a competência dela abrir, as
      // checagens de centro, categoria e placa passam a valer normalmente.
      if (!noPeriodoAtual && (!futuro || agendado)) return;

      if (!idLancamento) {
        problemas.push([ABAS.LANCAMENTOS, placa, 'Lançamento sem ID de auditoria', 'linha ' + numeroLinha]);
      } else if ((contagemIds[idLancamento] || 0) > 1) {
        problemas.push([ABAS.LANCAMENTOS, placa, 'ID de lançamento duplicado',
          'linha ' + numeroLinha + ' • ' + idLancamento]);
      }

      if (placa && !placas[placa]) {
        problemas.push([ABAS.LANCAMENTOS, placa, 'Placa não cadastrada em Veículos', 'linha ' + numeroLinha]);
      } else if (placa && !placasAtivas[placa]) {
        problemas.push([ABAS.LANCAMENTOS, placa, 'Lançamento do período em veículo inativo',
          'linha ' + numeroLinha + ' • reative o cadastro ou confirme/corrija o lançamento']);
      }

      const centroSnapshot = String(linha[COL_LANC.CENTRO - 1] || '').trim();
      const categoriaSnapshot = String(linha[COL_LANC.CATEGORIA - 1] || '').trim();
      if (!centroSnapshot || centroSnapshot === '⚠ sem cadastro' || centroSnapshot === '#REF!') {
        problemas.push([ABAS.LANCAMENTOS, placa, 'Lançamento sem centro de custo congelado', 'linha ' + numeroLinha]);
      }
      if (!categoriaSnapshot || categoriaSnapshot === '⚠ sem cadastro' || categoriaSnapshot === '#REF!') {
        problemas.push([ABAS.LANCAMENTOS, placa, 'Lançamento sem categoria congelada', 'linha ' + numeroLinha]);
      }
      if (!tipo) {
        problemas.push([ABAS.LANCAMENTOS, placa, 'Lançamento incompleto (sem tipo de despesa)',
          'linha ' + numeroLinha + ' • exclua em "Corrigir / excluir lançamento" e lance de novo']);
      }
      if (tipo && TIPOS_DESPESA.indexOf(tipo) === -1) {
        problemas.push([ABAS.LANCAMENTOS, placa, 'Tipo de despesa desconhecido',
          'linha ' + numeroLinha + ' • ' + tipo]);
      }
      if (TIPOS_OFICINA.indexOf(tipo) !== -1) {
        const naturezaOficina = String(linha[COL_LANC.NATUREZA_OFICINA - 1] || '').trim();
        const detalheOficina = String(linha[COL_LANC.DETALHE_OFICINA - 1] || '').trim();
        const documentoOficina = String(linha[COL_LANC.DOCUMENTO - 1] || '').trim();
        const legadoOficina = naturezaOficina === NATUREZA_OFICINA_LEGADO_;
        if (!legadoOficina && NATUREZAS_OFICINA.indexOf(naturezaOficina) === -1) {
          problemas.push([ABAS.LANCAMENTOS, placa, 'Oficina sem natureza da despesa',
            'linha ' + numeroLinha + ' • classifique como peça, serviço ou outra natureza']);
        }
        if (!legadoOficina && !detalheOficina) {
          problemas.push([ABAS.LANCAMENTOS, placa, 'Oficina sem detalhe da peça/serviço',
            'linha ' + numeroLinha + ' • descreva o que foi comprado ou executado']);
        }
        if (!legadoOficina && !documentoOficina) {
          problemas.push([ABAS.LANCAMENTOS, placa, 'Oficina sem NF/OS/documento',
            'linha ' + numeroLinha + ' • informe o documento que comprova a despesa']);
        }
      }
      if (valor < 0) {
        problemas.push([ABAS.LANCAMENTOS, placa, 'Valor negativo', 'linha ' + numeroLinha]);
      }
      if (litros > 0 && TIPOS_COM_LITROS.indexOf(tipo) === -1) {
        problemas.push([ABAS.LANCAMENTOS, placa, 'Litros informados num tipo que não é abastecimento',
          'linha ' + numeroLinha + ' • ' + tipo]);
      }
      if (litros > 0 && TIPOS_COM_LITROS.indexOf(tipo) !== -1) {
        const chaveAb = normalizaPlaca_(placa);
        abastecimentosNoPeriodo[chaveAb] = (abastecimentosNoPeriodo[chaveAb] || 0) + 1;
      }
      const precoAbsurdo = pendenciaPrecoUnitario_(tipo, valor, litros, numeroLinha, placa);
      if (precoAbsurdo) problemas.push(precoAbsurdo);
    });
  }

  // ---- odômetro
  // Usa todo o histórico apenas como referência de sequência, mas só gera pendência
  // quando a leitura problemática pertence ao período aberto (ou está no futuro).
  const odometro = aba_(ABAS.ODOMETRO);
  if (odometro.getLastRow() >= 2) {
    const brutos = lerOdometro_();
    const dadosValidos = [];
    brutos.forEach(function(l, i) {
      const linhaPlanilha = i + 2;
      const data = l[0];
      const placa = String(l[1] || '').trim();
      const km = Number(l[2]);
      if (!placa && !l[2]) return;
      if (!(data instanceof Date) || isNaN(data.getTime())) {
        problemas.push([ABAS.ODOMETRO, placa, 'Data de odômetro inválida', 'linha ' + linhaPlanilha]);
        return;
      }
      if (data > periodo.fim) {
        problemas.push([ABAS.ODOMETRO, placa, 'Leitura de KM em período futuro',
          'linha ' + linhaPlanilha + ' • ' + formatarData_(data)]);
      }
      if (!isFinite(km) || km <= 0) {
        if (data >= periodo.inicio) problemas.push([ABAS.ODOMETRO, placa, 'KM/horímetro inválido', 'linha ' + linhaPlanilha]);
        return;
      }
      if (data >= periodo.inicio && data <= periodo.fim) {
        const chaveLeitura = normalizaPlaca_(placa);
        leiturasNoPeriodo[chaveLeitura] = (leiturasNoPeriodo[chaveLeitura] || 0) + 1;
      }
      dadosValidos.push([data, placa, km, linhaPlanilha]);
    });
    dadosValidos.sort(function (a, b) {
      const placaA = String(a[1]), placaB = String(b[1]);
      if (placaA !== placaB) return placaA < placaB ? -1 : 1;
      return a[0] - b[0];
    });
    for (let i = 1; i < dadosValidos.length; i++) {
      if (String(dadosValidos[i][1]) !== String(dadosValidos[i - 1][1])) continue;
      const dataAtual = dadosValidos[i][0];
      if (dataAtual < periodo.inicio || dataAtual > periodo.fim) continue;
      if (Number(dadosValidos[i][2]) < Number(dadosValidos[i - 1][2])) {
        // O numero da linha vem PRIMEIRO, como em todas as outras pendencias:
        // e dele que a correcao na tela tira o alvo. Esta aqui estava com
        // "(linha N)" no fim e, por isso, era a unica corrigivel que nao
        // oferecia o campo — o parser nao a reconhecia.
        problemas.push([ABAS.ODOMETRO, String(dadosValidos[i][1]),
          'Leitura de KM menor que a anterior',
          'linha ' + dadosValidos[i][3] + ' • ' + periodo.mesRef + ' • ' +
          formatarData_(dataAtual) + ': ' + dadosValidos[i][2] +
          ' < ' + dadosValidos[i - 1][2]]);
      }
    }
  }

  // ---- (V4.8) o Resumo não usa mais fórmulas com teto de varredura: é recalculado
  // pelo script a partir da base inteira, então a checagem antiga deixou de existir.
  garantirResumoAtualizado_();

  // ---- indicadores do período atual
  // V4.8: "sem custo" e "sem KM rodado" só são conferidos NA VALIDAÇÃO DO FECHAMENTO.
  // Durante o período os valores ainda estão sendo lançados, e essas conferências
  // viravam pendência falsa a cada validação.
  const resumo = aba_(ABAS.RESUMO);
  if (opcoesColeta && opcoesColeta.fechamento === true && resumo.getLastRow() >= 4) {
    resumo.getRange(4, 1, resumo.getLastRow() - 3, TOTAL_COL_RESUMO).getValues().forEach(function (linha) {
      const placa = String(linha[R_.PLACA] || '').trim();
      if (!placa) return;
      const litros = Number(linha[R_.LITROS] || 0);
      const km = Number(linha[R_.KM] || 0);
      const total = Number(linha[R_.TOTAL] || 0);
      // KM rodado = maior menos menor leitura DO PERÍODO, e por isso ele só
      // existe a partir da SEGUNDA leitura. A pendência antiga dizia
      // "abasteceu e não tem KM rodado" sempre que o resultado era zero — e no
      // primeiro abastecimento do veículo no mês isso é verdade por
      // construção, não por descuido de ninguém. Cobrar uma segunda leitura
      // que ainda não podia existir é acusar o operador de um erro que ele não
      // cometeu, e pendência que não procede ensina a ignorar a lista inteira.
      if (litros > 0 && km === 0) {
        const chaveKm = normalizaPlaca_(placa);
        const leituras = leiturasNoPeriodo[chaveKm] || 0;
        const abastecimentos = abastecimentosNoPeriodo[chaveKm] || 0;
        if (leituras === 0) {
          problemas.push([ABAS.RESUMO, placa, 'Abasteceu e não registrou KM nenhum',
            periodo.mesRef + ' • ' + abastecimentos + ' abastecimento(s) e nenhuma leitura ' +
            'de odômetro no período']);
        } else if (leituras === 1 && abastecimentos > 1) {
          problemas.push([ABAS.RESUMO, placa, 'Abasteceu mais de uma vez e só tem uma leitura de KM',
            periodo.mesRef + ' • ' + abastecimentos + ' abastecimentos • 1 leitura de odômetro']);
        } else if (leituras >= 2) {
          problemas.push([ABAS.RESUMO, placa, 'Leituras de KM do período são todas iguais',
            periodo.mesRef + ' • ' + leituras + ' leituras • nenhum KM rodado entre elas']);
        }
        // leituras === 1 com UM abastecimento não entra: é o primeiro
        // abastecimento do veículo no período, e não falta nada.
      }
      // V4.47: "veículo ativo sem custo no período" SAIU da conferência. Nunca
      // foi defeito — o próprio texto dela começava com "Não é defeito" — e
      // pendência que não procede ensina a ignorar a lista inteira. Virou o
      // relatório "Veículos sem lançamento no período", que é o que ela sempre
      // quis ser: uma lista para decidir o que inativar, não uma acusação.
    });
  }

  // ---- depreciação mensal: só entra na conferência no último dia do período.
  const dep = statusDepreciacaoMensal_();
  if (dep.liberada) {
    dep.itens.forEach(function (item) {
      if (item.situacao === 'PENDENTE') {
        problemas.push([ABAS.VEICULOS, item.placa, 'Depreciação mensal não lançada',
          dep.mesExtenso + ' • lançamento exigido em ' + dep.dataLancamento +
          ' • previsto R$ ' + item.valorMensal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })]);
      } else if (item.situacao === 'DIVERGENTE') {
        problemas.push([ABAS.LANCAMENTOS, item.placa, 'Depreciação mensal divergente',
          dep.mesExtenso + ' • previsto R$ ' + item.valorMensal.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) +
          ' • lançado R$ ' + item.lancado.toLocaleString('pt-BR', { minimumFractionDigits: 2 })]);
      } else if (item.situacao === 'DATA INCORRETA') {
        problemas.push([ABAS.LANCAMENTOS, item.placa, 'Depreciação lançada fora do último dia do período',
          dep.mesExtenso + ' • data correta ' + dep.dataLancamento +
          ' • valor fora da data R$ ' + item.lancadoForaData.toLocaleString('pt-BR', { minimumFractionDigits: 2 })]);
      }
    });
  }

  carimbarIds_(problemas, idPorLinha);
  return problemas;
}

/**
 * Acrescenta o ID do lancamento ao detalhe de cada pendencia de Lançamentos.
 *
 * Duas razoes, e a segunda e a que importa.
 *
 * 1. O operador le "linha 39" e precisa abrir a planilha para saber de que
 *    despesa se trata. Com "LAN-20261013-A1B2C3D4" ele identifica o registro,
 *    e o mesmo ID aparece em "Corrigir / excluir lançamento".
 *
 * 2. O ID e um alvo ESTAVEL. O numero da linha nao e: excluir um lancamento
 *    sobe as de baixo uma casa (removerLinhaLancamento_), e dai em diante a
 *    "linha 39" aponta para outra despesa. Com o ID, alvoCorrecaoPendencia_
 *    reencontra o registro certo mesmo depois do deslocamento, em vez de
 *    recusar ou — pior — gravar no vizinho.
 *
 * Carimbado aqui, num lugar so, em vez de nos ~25 `problemas.push`: cada um
 * deles teria de lembrar do ID, e bastaria um esquecer para a pendencia dele
 * virar a unica sem alvo estavel, sem erro nenhum.
 */
function carimbarIds_(problemas, idPorLinha) {
  problemas.forEach(function (p) {
    if (String(p[0]) !== ABAS.LANCAMENTOS) return;
    const linha = linhaAlvoPendencia_(p[3]);
    if (!linha) return;
    const id = idPorLinha[linha];
    // Lancamento SEM ID e dito com todas as letras, nao pulado em silencio.
    // Pular escondia duas coisas de uma vez: que aquela linha nao tem ID (que e
    // pendencia por si so, com rotina propria para gerar) e que a correcao dela
    // vai mirar pelo numero da linha, que e o alvo fragil. Sem o aviso, o
    // operador so veria o ID faltando em alguns itens e nao saberia por que.
    const carimbo = id || 'sem ID — gere em "Lançamento sem ID de auditoria"';
    // Entra logo depois de "linha N", antes do resto: o detalhe passa a ser
    // "linha 39 • LAN-... • classifique como peça...".
    p[3] = String(p[3]).replace(/^(linha\s+\d+)/, '$1 • ' + carimbo);
  });
}

/**
 * ID do lancamento carimbado no detalhe, ou vazio.
 *
 * O padrao atual e LAN-AAAAMMDD-XXXXXXXXXX, mas o reconhecimento e TOLERANTE de
 * proposito. Um regex preso ao formato faria qualquer ID fora do padrao — base
 * antiga, migracao, ID digitado a mao — cair em silencio de volta para o numero
 * da linha, que e o alvo fragil que este carimbo veio substituir. Falhar assim
 * nao daria erro nenhum: so voltaria a gravar no vizinho depois de uma exclusao.
 */
function idAlvoPendencia_(detalhe) {
  const m = /\bLAN-[A-Za-z0-9][A-Za-z0-9-]*/.exec(String(detalhe || ''));
  return m ? m[0] : '';
}

function ehPendenciaDepreciacao_(problema) {
  return String(problema || '').toLowerCase().indexOf('deprecia') !== -1;
}

function depreciacaoPodeContarComoPendencia_() {
  try { return depreciacaoLiberada_(periodoAtual_(), param_('MES_REFERENCIA')) === true; }
  catch (e) { return false; }
}

/**
 * Le a aba de conferencia UMA vez e separa o que bloqueia do que foi aceito.
 *
 * RESOLVIDO nao bloqueia o fechamento (`resolvidoSobrevive_` devolve true: e
 * uma excecao aprovada, nao um conserto). Mas sair da contagem nao pode ser a
 * mesma coisa que sumir: um dado que continua errado passando calado pelo
 * fechamento e pior que um bloqueio. Entao as excecoes voltam NOMEADAS, e
 * quem fecha assina sabendo quantas e quais.
 *
 * A contagem e a lista saem do MESMO passe de propósito: dois passes
 * separados sao duas chances de o numero e a lista discordarem.
 */
function estadoConferencia_() {
  const sheet = garantirAbaPendencias_(false);
  if (!sheet || sheet.getLastRow() < 3) return { pendentes: 0, excecoes: [], informativos: 0 };
  const dados = sheet.getRange(3, 1, sheet.getLastRow() - 2, 6).getDisplayValues();
  const contarDepreciacao = depreciacaoPodeContarComoPendencia_();
  const excecoes = [];
  let pendentes = 0;
  let informativos = 0;
  dados.forEach(function (linha) {
    const origem = String(linha[0] || '').trim();
    if (!origem || origem === 'Nenhum problema encontrado.') return;
    if (!contarDepreciacao && ehPendenciaDepreciacao_(linha[2])) return;
    const status = String(linha[4] || 'PENDENTE').trim().toUpperCase();
    // Informativo não é pendência nem exceção aprovada: é um ponto de atenção
    // que o fechamento não precisa de ninguém para liberar.
    if (status === STATUS_INFORMATIVO_) { informativos++; return; }
    if (status === 'RESOLVIDO') {
      excecoes.push({
        origem: origem,
        placa: String(linha[1] || ''),
        problema: String(linha[2] || ''),
        detalhe: String(linha[3] || ''),
        observacao: String(linha[5] || ''),
      });
      return;
    }
    pendentes++;
  });
  return { pendentes: pendentes, excecoes: excecoes, informativos: informativos };
}

function contarPendenciasConferencia_() {
  return estadoConferencia_().pendentes;
}

/** Uma linha por excecao, para o Log e para o e-mail do fechamento. */
function resumirExcecoes_(excecoes) {
  return (excecoes || []).map(function (e) {
    return e.origem + ' • ' + (e.placa || '—') + ' • ' + e.problema +
      (e.observacao ? ' • "' + e.observacao + '"' : ' • sem observação');
  });
}

/**
 * Chave de uma pendencia, para casar o que foi coletado agora com o status e a
 * observacao de antes.
 *
 * O numero da linha sai da chave de proposito. Excluir um lancamento nao apaga
 * a linha: ele SOBE as de baixo uma casa (ver removerLinhaLancamento_). Com o
 * numero na chave, uma exclusao mudava a chave de TODAS as pendencias abaixo, e
 * o operador perdia o status e a observacao que tinha escrito — sem erro, sem
 * aviso, e sem relacao aparente com o que ele acabou de fazer.
 *
 * Duas pendencias iguais do mesmo veiculo passam a ter a MESMA chave. Isso nao
 * as confunde: escreverConferencia_ casa a primeira com a primeira, a segunda
 * com a segunda. Veja casarAnteriores_.
 */
function chavePendencia_(linha) {
  const detalhe = String(linha[3] == null ? '' : linha[3]).trim()
    .replace(/^linha\s+\d+\s*(•\s*)?/, '');
  return [linha[0], linha[1], linha[2], detalhe].map(function (x) {
    return String(x == null ? '' : x).trim();
  }).join('||');
}

/**
 * Casa cada pendencia nova com a anterior de mesma chave, por ordem de
 * aparicao. Fila por chave em vez de um valor so: com duas pendencias iguais do
 * mesmo veiculo, um mapa simples daria o mesmo status as duas, e marcar uma
 * como EM ANALISE marcaria a outra junto.
 */
function chaveEstavelPendencia_(linha) {
  // Chave de fallback: identifica o mesmo tipo de ocorrência sem depender
  // do texto do detalhe, que pode mudar quando o coletor recalcula valores.
  return [linha[0], linha[1], linha[2]].map(function (x) {
    return String(x == null ? '' : x).trim().toUpperCase();
  }).join('||');
}

function casarAnteriores_(linhasAnteriores, problemasAtuais) {
  // Preserva status/observacao em duas etapas:
  // 1) correspondencia exata (origem + placa + problema + detalhe);
  // 2) correspondencia por grupo estavel (origem + placa + problema),
  //    somente quando a quantidade de ocorrencias restantes e igual.
  // Assim, detalhes que mudam por recalculo nao apagam a aprovacao, mas uma
  // aprovacao nunca atravessa para outro veiculo ou outro tipo de problema.
  const filasExatas = Object.create(null);
  const gruposAntigos = Object.create(null);
  const gruposAtuais = Object.create(null);
  const resultado = new Array((problemasAtuais || []).length);

  function novoItem(linha) {
    const inicial = statusInicialPendencia_(linha[2]);
    let status = String(linha[4] || inicial).trim().toUpperCase();
    // A lista vem do dono único: escrita aqui à mão, ela rejeitaria
    // INFORMATIVO e devolveria a linha para PENDENTE a cada revalidação — o
    // informativo voltaria a bloquear o fechamento sem ninguém entender.
    if (STATUS_PENDENCIA_.indexOf(status) === -1) status = inicial;
    return { status: status, observacao: String(linha[5] || ''), consumido: false };
  }

  (linhasAnteriores || []).forEach(function (linha) {
    const item = novoItem(linha);
    const exata = chavePendencia_(linha);
    const estavel = chaveEstavelPendencia_(linha);
    (filasExatas[exata] || (filasExatas[exata] = [])).push(item);
    (gruposAntigos[estavel] || (gruposAntigos[estavel] = [])).push(item);
  });

  (problemasAtuais || []).forEach(function (p, indice) {
    const estavel = chaveEstavelPendencia_(p);
    (gruposAtuais[estavel] || (gruposAtuais[estavel] = [])).push(indice);

    const fila = filasExatas[chavePendencia_(p)] || [];
    while (fila.length && fila[0].consumido) fila.shift();
    if (fila.length) {
      const item = fila.shift();
      item.consumido = true;
      resultado[indice] = item;
    }
  });

  // Para os itens que nao casaram exatamente, preserva por ordem de ocorrencia
  // somente se a quantidade antiga e a atual restante for identica. Se a
  // quantidade divergir, a associacao e ambigua e a nova ocorrencia fica PENDENTE.
  Object.keys(gruposAtuais).forEach(function (grupo) {
    const indicesNovos = gruposAtuais[grupo].filter(function (i) { return !resultado[i]; });
    if (!indicesNovos.length) return;

    const itensAntigos = (gruposAntigos[grupo] || []).filter(function (item) { return !item.consumido; });
    if (itensAntigos.length !== indicesNovos.length) return;

    // A ordem de coleta e a ordem de exibicao da conferencia. Emparelhar por
    // ordem so e seguro aqui porque origem/placa/problema e cardinalidade batem.
    indicesNovos.forEach(function (indice, posicao) {
      const item = itensAntigos[posicao];
      item.consumido = true;
      resultado[indice] = item;
    });
  });

  return {
    proximo: function (problema, indice) {
      return resultado[indice] || {};
    },
  };
}

/**
 * RESOLVIDO sobrevive a revalidacao? Depende do tipo de problema.
 *
 * Para quem NAO tem conserto por campo — "sem nenhum custo no periodo" num
 * veiculo que de fato ficou parado — marcar resolvido e um julgamento do
 * operador, e tem de valer nas proximas revalidacoes. Senao o aviso volta todo
 * mes e ele aprende a ignorar a tela.
 *
 * Para quem TEM conserto (CORRECOES_PENDENCIA_), nao: se o coletor ainda o
 * encontra, o dado continua errado. Antes da V4.9.1 marcar RESOLVIDO era a
 * UNICA forma de limpar a tela, e o habito ficou — com o efeito de sumir da
 * contagem um lancamento que segue sem centro de custo. Agora ele volta a
 * PENDENTE, com a observacao preservada e o motivo anotado.
 */
function resolvidoSobrevive_(problema) {
  // RESOLVIDO representa uma decisão consciente do responsável após análise.
  // A existência de uma rotina de correção não deve apagar essa decisão.
  // A correção do dado continua recomendada, mas não é condição para registrar
  // uma exceção aprovada e permitir o fechamento.
  return true;
}

/**
 * Recria a lista ativa de pendências, preservando status/observação quando o
 * mesmo problema continua existindo. Itens RESOLVIDOS permanecem registrados como
 * exceções já conferidas; se a inconsistência desaparecer, somem na revalidação.
 */
function escreverConferencia_(problemas) {
  exigirExecucaoMutacao_();
  const sheet = garantirAbaPendencias_(true);
  const brutasAnteriores = (sheet.getLastRow() >= 3)
    ? sheet.getRange(3, 1, sheet.getLastRow() - 2, 7).getValues().filter(function (linha) {
      return linha[0] && String(linha[0]).trim() !== 'Nenhum problema encontrado.';
    })
    : [];
  const anteriores = casarAnteriores_(brutasAnteriores, problemas);

  removerFiltro_(sheet);
  // A versão antiga tinha A1:D1 mesclado; desfaz antes de ampliar o cabeçalho para A1:G1.
  sheet.getDataRange().breakApart();
  sheet.clear();
  sheet.clearConditionalFormatRules();

  sheet.getRange('A1:G1').merge()
    .setFormula(fx_('="PENDÊNCIAS DE CONFERÊNCIA   —   atualizada em "&' + dataHoraBR_('NOW()')))
    .setBackground(CORES.LARANJA).setFontColor(CORES.TEXTO_CLARO)
    .setFontWeight('bold').setFontSize(13).setVerticalAlignment('middle');
  sheet.setRowHeight(1, 32);

  const cabecalho = ['Origem', 'Placa / ID', 'Problema', 'Detalhe', 'Status', 'Observação', 'Validado em'];
  sheet.getRange(2, 1, 1, cabecalho.length).setValues([cabecalho]);
  estilizarCabecalho_(sheet.getRange(2, 1, 1, cabecalho.length));

  if (problemas.length) {
    const agora = new Date();
    const linhas = problemas.map(function (p, indice) {
      const ant = anteriores.proximo(p, indice);
      const inicial = statusInicialPendencia_(p[2]);
      let status = String(ant.status || inicial).toUpperCase();
      if (STATUS_PENDENCIA_.indexOf(status) === -1) status = inicial;
      // Problema informativo por natureza NÃO herda PENDENTE de uma validação
      // anterior: a linha antiga continuaria travando o fechamento, e não há o
      // que o operador faça para destravar.
      if (ehProblemaInformativo_(p[2])) status = STATUS_INFORMATIVO_;
      let observacao = ant.observacao || '';
      // Uma pendência RESOLVIDA permanece como exceção conferida mesmo que o
      // coletor continue identificando a condição. A aprovação não corrige o
      // lançamento de origem; apenas registra que o responsável analisou o caso.
      return [p[0], p[1], p[2], p[3], status, observacao, agora];
    });
    sheet.getRange(3, 1, linhas.length, 7).setValues(linhas);
    sheet.getRange(3, 7, linhas.length, 1).setNumberFormat('dd/mm/yyyy hh:mm');

    const regraStatus = SpreadsheetApp.newDataValidation()
      .requireValueInList(STATUS_PENDENCIA_, true)
      .setAllowInvalid(false).build();
    sheet.getRange(3, 5, linhas.length, 1).setDataValidation(regraStatus);

    const faixa = sheet.getRange(3, 1, linhas.length, 7);
    const regras = [
      SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(fx_('=$E3="PENDENTE"'))
        .setBackground(CORES.VERMELHO).setRanges([faixa]).build(),
      SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(fx_('=$E3="EM ANÁLISE"'))
        .setBackground(CORES.AMARELO).setRanges([faixa]).build(),
      SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(fx_('=$E3="RESOLVIDO"'))
        .setBackground(CORES.VERDE).setRanges([faixa]).build(),
      // Informativo em cinza: não é vermelho de problema nem verde de resolvido.
      SpreadsheetApp.newConditionalFormatRule()
        .whenFormulaSatisfied(fx_('=$E3="' + STATUS_INFORMATIVO_ + '"'))
        .setBackground('#F3F1F0').setRanges([faixa]).build()
    ];
    sheet.setConditionalFormatRules(regras);
    sheet.getRange(2, 1, 1, 7).createFilter();
  } else {
    sheet.getRange('A3').setValue('Nenhum problema encontrado.').setFontColor('#1e7145');
  }

  [170, 130, 360, 300, 120, 320, 150].forEach(function (largura, i) {
    sheet.setColumnWidth(i + 1, largura);
  });
  sheet.setFrozenRows(2);
}

// --------------------------------------------------- diagnóstico de fórmulas

const ERROS_DE_CELULA = ['#ERROR!', '#REF!', '#NAME?', '#VALUE!', '#DIV/0!',
  '#N/A', '#NUM!', '#NULL!'];

/**
 * Varre as abas calculadas atrás de célula com erro e diz exatamente onde está.
 * Serve para responder de cara a pergunta "sobrou alguma fórmula quebrada?".
 */
function verificarFormulas_() {
  const planilha = ss_();
  const alvos = [ABAS.RESUMO, ABAS.RATEIO, ABAS.DASHBOARD, ABAS.RELATORIOS,
    ABAS.CONSULTA, ABAS.LANCAMENTOS, ABAS.PARAMETROS];
  const problemas = [];
  let celulasLidas = 0;

  alvos.forEach(function (nome) {
    const sheet = planilha.getSheetByName(nome);
    if (!sheet || sheet.getLastRow() < 1) return;
    const linhas = Math.min(sheet.getLastRow(), 400);
    const colunas = Math.min(sheet.getLastColumn(), 40);
    if (!linhas || !colunas) return;

    const valores = sheet.getRange(1, 1, linhas, colunas).getValues();
    const formulas = sheet.getRange(1, 1, linhas, colunas).getFormulas();
    celulasLidas += linhas * colunas;

    for (let i = 0; i < linhas; i++) {
      for (let j = 0; j < colunas; j++) {
        const valor = String(valores[i][j]);
        if (ERROS_DE_CELULA.indexOf(valor) === -1) continue;
        problemas.push([
          nome,
          sheet.getRange(i + 1, j + 1).getA1Notation(),
          valor,
          String(formulas[i][j] || '').slice(0, 220) ||
            '(sem fórmula: é um VALOR com erro copiado de outra aba — ' +
            (nome === ABAS.RESUMO || nome === ABAS.RELATORIOS
              ? 'confira o cadastro na aba Veículos e rode Atualizar relatórios)'
              : 'apague e digite o valor correto)'),
        ]);
      }
    }
  });

  return { problemas: problemas, celulasLidas: celulasLidas };
}

function agruparErrosFormula_(problemas) {
  const grupos = {};
  (problemas || []).forEach(function(p) {
    const a1 = String(p[1] || '');
    const col_ = (a1.match(/^[A-Z]+/) || ['?'])[0];
    const chave = [p[0], col_, p[2], p[3]].join('|');
    if (!grupos[chave]) grupos[chave] = { aba:p[0], coluna:col_, erro:p[2], formula:p[3], quantidade:0, primeira:a1, ultima:a1 };
    grupos[chave].quantidade++;
    grupos[chave].ultima = a1;
  });
  return Object.keys(grupos).map(function(k){ return grupos[k]; });
}

/** Auditoria detalhada da matriz de proteção por perfil. */
function auditarProtecoesPerfil_() {
  const planilha = ss_();
  const admins = emailsUsuariosAtivosPorPerfil_(['ADMIN']);
  const operacionais = emailsUsuariosAtivosPorPerfil_(['OPERADOR','ADMIN']);
  const todos = emailsUsuariosAtivosPorPerfil_(['CONSULTA','OPERADOR','ADMIN']);
  const falhas = [];
  let verificacoes = 0;

  function listaEsperada(emails) { return normalizarEmailsProtecao_(emails).sort(); }
  function emailsProtecao(p) {
    try { return p.getEditors().map(function(u){ return String(u.getEmail()||'').trim().toLowerCase(); }).filter(Boolean).sort(); }
    catch(e) { return []; }
  }
  function validarComum(rotulo, p, esperados) {
    verificacoes++;
    if (!p) { falhas.push(rotulo + ': proteção ausente'); return; }
    if (p.isWarningOnly()) falhas.push(rotulo + ': proteção está somente em aviso');
    try { if (p.canDomainEdit()) falhas.push(rotulo + ': edição por domínio está habilitada'); } catch(e) {}
    const eds = emailsProtecao(p);
    const exp = listaEsperada(esperados || []);
    exp.forEach(function(e){ if (eds.indexOf(e)<0) falhas.push(rotulo + ': editor esperado ausente ' + e); });
    eds.forEach(function(e){ if (exp.indexOf(e)<0) falhas.push(rotulo + ': editor não previsto ' + e); });
  }
  function protecaoFolha(nome) {
    const sheet=planilha.getSheetByName(nome); if(!sheet)return null;
    return sheet.getProtections(SpreadsheetApp.ProtectionType.SHEET).filter(function(x){
      return String(x.getDescription()||'').indexOf('Sistema de Frota — perfil —')===0;
    })[0] || null;
  }
  function exigirFolha(nome, esperados, faixasLiberadasEsperadas) {
    const sheet=planilha.getSheetByName(nome); if(!sheet){falhas.push(nome+': aba ausente');return;}
    const p = protecaoFolha(nome);
    validarComum(nome, p, esperados);
    if (!p) return;
    const esperadas = (faixasLiberadasEsperadas || []).map(function(a1){
      try { return sheet.getRange(a1).getA1Notation(); } catch(e) { return String(a1); }
    }).sort();
    let atuais = [];
    try { atuais = p.getUnprotectedRanges().map(function(r){ return r.getA1Notation(); }).sort(); }
    catch(e) { falhas.push(nome + ': não foi possível ler as faixas liberadas'); return; }
    esperadas.forEach(function(a1){ if (atuais.indexOf(a1) < 0) falhas.push(nome + ': faixa liberada esperada ausente ' + a1); });
    atuais.forEach(function(a1){ if (esperadas.indexOf(a1) < 0) falhas.push(nome + ': faixa liberada não prevista ' + a1); });
  }
  function exigirFaixa(nome, a1, esperados) {
    const sheet=planilha.getSheetByName(nome); if(!sheet)return;
    const alvo=sheet.getRange(a1).getA1Notation();
    const p=sheet.getProtections(SpreadsheetApp.ProtectionType.RANGE).filter(function(x){
      try { return x.getRange().getA1Notation()===alvo && String(x.getDescription()||'').indexOf('Sistema de Frota — perfil —')===0; }
      catch(e){return false;}
    })[0] || null;
    validarComum(nome+'!'+alvo,p,esperados);
  }

  [ABAS.DASHBOARD,ABAS.RATEIO,ABAS.LOG,ABAS.PARAMETROS,ABAS.USUARIOS,
   ABAS.VEICULOS,ABAS.CENTROS,ABAS.HISTORICO,
   ABAS.RATEIO_MENSAL,ABAS.ORCAMENTO,
   ABAS.DEPRECIACAO_MENSAL,ABAS.PALETES_MENSAL].forEach(function(n){ exigirFolha(n,admins,[]); });
  exigirFolha(ABAS.RESUMO,operacionais,[]);
  exigirFolha(ABAS.CONSULTA,admins,['B3']);
  exigirFaixa(ABAS.CONSULTA,'B3',todos);

  const filtrosRel = [CEL_TIPO,CEL_CENTRO,CEL_CATEGORIA,CEL_VEICULO];
  exigirFolha(ABAS.RELATORIOS,admins,filtrosRel);
  filtrosRel.forEach(function(a1){ exigirFaixa(ABAS.RELATORIOS,a1,todos); });

  const conf=planilha.getSheetByName(ABAS.CONFERENCIA);
  const faixaConf = conf ? 'E3:F'+conf.getMaxRows() : '';
  exigirFolha(ABAS.CONFERENCIA,admins,faixaConf?[faixaConf]:[]);
  if(conf) exigirFaixa(ABAS.CONFERENCIA,faixaConf,operacionais);

  const opCentral = ['B8','E8','H8','B10','E10','H10','B12','E12','H12','B14:D14','F14:J14','B16:J16','B19','E19'];
  const admCentral = ['B25','E25','H25'];
  const navCentral = ['B29','E29','H29','J29'];
  exigirFolha(ABAS.CENTRAL_OPERACIONAL,admins,opCentral.concat(admCentral,navCentral));
  opCentral.forEach(function(a1){ exigirFaixa(ABAS.CENTRAL_OPERACIONAL,a1,operacionais); });
  admCentral.forEach(function(a1){ exigirFaixa(ABAS.CENTRAL_OPERACIONAL,a1,admins); });
  navCentral.forEach(function(a1){ exigirFaixa(ABAS.CENTRAL_OPERACIONAL,a1,todos); });

  exigirFolha(ABAS.LANCAMENTOS,operacionais,[]);
  exigirFaixa(ABAS.LANCAMENTOS,'A1:' + letraColuna_(TOTAL_COL_LANC) + '1',admins);
  exigirFaixa(ABAS.LANCAMENTOS,letraColuna_(COL_LANC.PERIODO) + ':' + letraColuna_(COL_LANC.PERIODO),admins);
  exigirFolha(ABAS.ODOMETRO,operacionais,[]);
  exigirFaixa(ABAS.ODOMETRO,'A1:C1',admins);
  // Carga da bomba e operacao do dia a dia; cadastro de fornecedor e administrativo.
  exigirFolha(ABAS.CARGA_BOMBA,operacionais,[]);
  exigirFaixa(ABAS.CARGA_BOMBA,'A1:G1',admins);
  exigirFolha(ABAS.FORNECEDORES,admins,[]);

  planilha.getSheets().forEach(function(sheet){
    if (/^Fechado\s+\d{4}-\d{2}$/i.test(sheet.getName())) exigirFolha(sheet.getName(),admins,[]);
    if (/^Log Arquivo\s+\d{4}$/i.test(sheet.getName())) exigirFolha(sheet.getName(),admins,[]);
  });

  return { ok: !falhas.length, falhas: falhas, verificacoes: verificacoes };
}

/** Versão de menu: mostra o resultado e escreve o detalhe numa aba. */
function verificarFormulasComRelatorio() {
  exigirExecucaoMutacao_();
  toast_('Varrendo as abas calculadas…');
  const resultado = verificarFormulas_();
  const separador = separadorFormula_();

  if (!resultado.problemas.length) {
    const antiga = ss_().getSheetByName('Fórmulas com Erro');
    if (antiga) { try { ss_().deleteSheet(antiga); } catch (e) {} }
    alerta_('Fórmulas conferidas',
      'Nenhuma célula com erro em ' + resultado.celulasLidas + ' verificadas.\n\n' +
      'Separador desta planilha: "' + separador + '".');
    return;
  }

  const sheet = aba_('Fórmulas com Erro', true);
  removerFiltro_(sheet);
  sheet.clear();
  sheet.getRange(1, 1, 1, 4)
    .setValues([['Aba', 'Célula', 'Erro', 'Fórmula']]);
  estilizarCabecalho_(sheet.getRange(1, 1, 1, 4));
  sheet.getRange(2, 1, resultado.problemas.length, 4).setValues(resultado.problemas);
  [150, 90, 100, 700].forEach(function (l, i) { sheet.setColumnWidth(i + 1, l); });
  sheet.setFrozenRows(1);
  planilhaAtiva_(sheet);

  const tipos = {};
  resultado.problemas.forEach(function (p) { tipos[p[2]] = (tipos[p[2]] || 0) + 1; });
  const resumoTipos = Object.keys(tipos)
    .map(function (t) { return t + ': ' + tipos[t]; }).join(', ');

  alerta_('Fórmulas com erro',
    resultado.problemas.length + ' célula(s) com erro.\n' + resumoTipos + '\n\n' +
    'Separador desta planilha: "' + separador + '".\n\n' +
    (tipos['#ERROR!']
      ? 'Erro de LEITURA da fórmula (normalmente separador errado). ' +
        'Rode "Instalar / atualizar sistema" com o código atualizado.\n\n'
      : '') +
    'O detalhe, com a fórmula de cada célula, está na aba "Fórmulas com Erro".');
}

function planilhaAtiva_(sheet) {
  ss_().setActiveSheet(sheet);
}

// ==========================================================================
// 08_Menu.gs
// ==========================================================================

/**
 * Menu do sistema e rotina de instalacao.
 * Este e o arquivo por onde tudo comeca.
 */

function onOpen() {
  const ui = SpreadsheetApp.getUi();

  const lancamentos = ui.createMenu('Lançamentos')
    .addItem('➕ Novo lançamento', 'abrirFormularioLancamento')
    .addItem('📋 Ir para Lançamentos', 'irParaLancamentos')
    .addItem('🛣️ Ir para Odômetro', 'irParaOdometro')
    .addItem('🗑️ Excluir lançamento (com justificativa)', 'excluirLancamentoPlanilha')
    .addSeparator()
    .addItem('📥 Importar MAPA antigo', 'importarMapaAntigo');

  const relatorios = ui.createMenu('Relatórios')
    .addItem('📊 Dashboard', 'irParaDashboard')
    .addItem('📈 Central de Relatórios', 'irParaRelatorios')
    .addItem('📋 Resumo por veículo', 'irParaResumo')
    .addItem('🏬 Rateio por centro de custo', 'irParaRateio')
    .addItem('🔍 Consultar um veículo', 'irParaConsulta')
    .addSeparator()
    .addItem('📦 Exportar período em planilha', 'exportarPeriodoComAviso')
    .addItem('📄 Exportar a aba atual em PDF', 'exportarAbaAtualPdf')
    .addItem('✉️ Enviar a aba atual por e-mail', 'enviarResumoPorEmail');

  const cadastros = ui.createMenu('Cadastros')
    .addItem('🚛 Veículos', 'irParaVeiculos')
    .addItem('🏬 Centros de custo', 'irParaCentros')
    .addItem('⚙️ Parâmetros', 'irParaParametros')
    .addSeparator()
    .addItem('🗑️ Excluir veículo', 'excluirVeiculoPlanilha');

  const fechamento = ui.createMenu('Fechamento')
    .addItem('⚠️ Pendências de conferência', 'irParaPendencias')
    .addItem('✅ Validar dados', 'validarDados')
    .addItem('📉 Gerar depreciação mensal', 'gerarDepreciacaoMensalComAviso')
    .addItem('✔️ Confirmar data da depreciação', 'confirmarDataDepreciacaoComAviso')
    .addItem('🔒 Fechar período', 'fecharPeriodo')
    .addItem('↩️ Reabrir mês anterior', 'reabrirMesAnterior')
    .addItem('📅 Alterar período aberto', 'alterarPeriodoPlanilha')
    .addItem('🗓️ Definir datas do período (início e fim)', 'definirPeriodoLivrePlanilha')
    .addSeparator()
    .addItem('📦 Exportar período em planilha', 'exportarPeriodoComAviso')
    .addItem('📚 Histórico mensal', 'irParaHistorico');

  const contingencia = ui.createMenu('Contingência')
    .addItem('🧰 Abrir Central Operacional', 'irParaCentralOperacional')
    .addItem('💾 Salvar lançamento preenchido', 'salvarLancamentoCentralOperacional')
    .addSeparator()
    .addItem('✅ Validar dados', 'validarDados')
    .addItem('🔄 Atualizar relatórios', 'atualizarRelatorios')
    .addItem('📉 Gerar depreciação mensal', 'gerarDepreciacaoMensalComAviso')
    .addSeparator()
    .addItem('🛡️ Diagnosticar sistema', 'diagnosticarSistemaPlanilha')
    .addItem('🔎 Onde foi gravado? (planilha e linha)', 'mostrarDiagnosticoGravacao')
    .addItem('🔬 Auditoria profunda', 'auditoriaProfundaPlanilha')
    .addItem('💾 Criar backup agora', 'criarBackupSistemaComAviso')
    .addItem('🛠️ Reparar sistema', 'repararSistemaComAviso');

  const administracao = ui.createMenu('Administração')
    .addItem('⚙️ Instalar / atualizar sistema', 'instalar')
    .addItem('🔑 Redefinir senha do administrador', 'redefinirSenhaAdministrador')
    .addItem('🔄 Atualizar relatórios', 'atualizarRelatorios')
    .addItem('🔐 Sincronizar proteção por perfil', 'protegerAbasCalculadasComAviso')
    .addItem('🩺 Verificar fórmulas', 'verificarFormulasComRelatorio')
    .addItem('🔬 Auditoria profunda', 'auditoriaProfundaPlanilha')
    .addItem('🧩 Mostrar/ocultar colunas técnicas', 'alternarColunasTecnicasLancamentos')
    .addSeparator()
    .addItem('📱 Link do app da web', 'mostrarLinkDoApp')
    .addItem('🧾 Log de atividade', 'irParaLog')
    .addItem('ℹ️ Sobre o sistema', 'sobre')
    .addSeparator()
    .addItem('🧨 Zerar sistema (apagar informações)', 'zerarSistemaPlanilha');

  ui.createMenu('🚚 Sistema de Frota')
    .addItem('🎛️ Central de Controle', 'abrirCentral')
    .addItem('🧰 Central Operacional (contingência)', 'irParaCentralOperacional')
    .addItem('➕ Novo lançamento', 'abrirFormularioLancamento')
    .addSeparator()
    .addSubMenu(lancamentos)
    .addSubMenu(relatorios)
    .addSubMenu(cadastros)
    .addSubMenu(fechamento)
    .addSubMenu(contingencia)
    .addSubMenu(administracao)
    .addToUi();
}

/**
 * Instala (ou reinstala) o sistema: cria as abas que faltam, padroniza formato,
 * validacoes e reconstroi todos os relatorios. Pode rodar quantas vezes quiser.
 */
function instalar() {
  exigirExecucaoMutacao_();
  const ui = SpreadsheetApp.getUi();
  const inicio = new Date();
  const propsDocumento = PropertiesService.getDocumentProperties();
  const versaoAnterior = String(propsDocumento.getProperty(PROP_VERSAO_INSTALADA_) || '');
  const tinhaBaseAnterior = !!(ss_().getSheetByName(ABAS.LANCAMENTOS) ||
    ss_().getSheetByName(ABAS.VEICULOS) || ss_().getSheetByName(ABAS.PARAMETROS));
  let backupPreMigracao = null;

  registrarPlanilha_();

  // Antes de uma mudança de versão, preserva uma cópia bruta exatamente como estava.
  // Não depende do schema novo e serve como rollback caso a migração seja interrompida.
  if (tinhaBaseAnterior && versaoAnterior !== VERSAO_SISTEMA) {
    toast_('Criando backup pré-atualização…', 'Instalação');
    try { backupPreMigracao = criarBackupPreMigracao_('antes de atualizar para V' + VERSAO_SISTEMA); }
    catch (e) { throw new Error('Atualização interrompida: não foi possível criar o backup pré-migração. ' + e.message); }
  }

  // precisa vir antes de qualquer fórmula: numa planilha em português o
  // separador é ";" e escrever com "," faz a célula virar #ERROR!
  const separador = detectarSeparador_();

  // Migração de schema V4.7.2 ANTES de montar as abas: montarAbasDeDados_ reescreve
  // cabeçalhos, e se a coluna Setor ainda estivesse lá os rótulos novos cairiam
  // sobre dados antigos — cada lançamento passaria a ter o Setor rotulado como NF.
  // Depende do backup pré-migração acima, que já rodou.
  if (tinhaBaseAnterior) {
    toast_('Migrando o schema…', 'Instalação');
    migrarSchemaV472_();
  }

  toast_('Otimizando o tamanho das abas…', 'Instalação');
  try { reduzirCapacidadeLancamentos_(); } catch (e) { registrarLog_('Reduzir capacidade - aviso', e.message); }

  toast_('Preparando as abas de dados…', 'Instalação');
  montarAbasDeDados_();
  montarLog_();
  const acessoInicial = montarUsuarios_();
  const capacidadeAtualInst = limiteLancamentosAtual_();
  if (quantidadeLancamentosReais_() >= capacidadeAtualInst * LIMIAR_EXPANSAO_LANCAMENTOS_) {
    garantirCapacidadeLancamentos_(quantidadeLancamentosReais_() + 1);
  }

  // Antes dos relatórios: congela os percentuais da competência aberta, para o
  // mês de transição não ficar sem bloco próprio.
  try { semearRateioCompetenciaAtual_(); }
  catch (e) { registrarLog_('Semear rateio da competência - aviso', e.message); }

  toast_('Montando os relatórios…', 'Instalação');
  reconstruirRelatorios_();
  escreverConferencia_(coletarProblemas_());
  montarCentralOperacional_();

  toast_('Aplicando proteção por perfil…', 'Instalação');
  protegerAbasCalculadas_();

  organizarAbas_();

  // Blindagem V4.5: automações + backup já no schema novo e validado.
  let avisoBlindagem = '';
  try {
    garantirAutomacoesSistema_();
    garantirBackupInicial_();
    propsDocumento.setProperty(PROP_VERSAO_INSTALADA_, VERSAO_SISTEMA);
  } catch (e) {
    avisoBlindagem = 'ATENÇÃO: a estrutura foi atualizada, mas a blindagem automática precisa ser verificada em Saúde do Sistema. ' + e.message;
    registrarLog_('Blindagem V4.5 - aviso', e.message);
  }

  ss_().setActiveSheet(aba_(ABAS.CENTRAL_OPERACIONAL));
  invalidarCacheInicio_();

  const segundos = Math.round((new Date() - inicio) / 1000);
  registrarLog_('Instalar sistema', 'concluído em ' + segundos + 's');

  ui.alert('Sistema instalado',
    'Versão do código: V' + VERSAO_SISTEMA + ' — tudo pronto em ' + segundos + 's.\n' +
    'Separador de fórmulas desta planilha: "' + separador + '"\n\n' +
    'DADOS: Parâmetros, Centros de Custo, Veículos, Lançamentos, Odômetro, Histórico.\n' +
    'CALCULADO: Resumo, Rateio, Dashboard, Relatórios, Consulta Veículo.\n' +
    'CONTROLE: Central Operacional, Pendências de Conferência, Log de Atividade, Usuários.\n\n' +
    (acessoInicial ? 'ADMIN INICIAL: ' + acessoInicial.email + '\nSENHA TEMPORÁRIA: ' + acessoInicial.senhaTemporaria + '\n\nGuarde esta senha e altere no primeiro acesso.\n\n' : '') +
    'A aba "Central Operacional" é o modo de contingência e funciona sem depender da publicação do Web App.\n' +
    (backupPreMigracao ? 'Backup pré-atualização preservado: ' + backupPreMigracao.nome + '\n' : '') +
    (avisoBlindagem ? '\n' + avisoBlindagem + '\n' : '') +
    'Comece por ela ou pela "🎛️ Central de Controle".',
    ui.ButtonSet.OK);
}

/** Coloca as abas numa ordem que faz sentido para quem usa. */
function organizarAbas_() {
  exigirExecucaoMutacao_();
  const planilha = ss_();
  const ordem = [ABAS.CENTRAL_OPERACIONAL, ABAS.DASHBOARD, ABAS.RESUMO, ABAS.RELATORIOS, ABAS.RATEIO, ABAS.CONSULTA,
    ABAS.LANCAMENTOS, ABAS.ODOMETRO, ABAS.CARGA_BOMBA, ABAS.VEICULOS, ABAS.CENTROS,
    ABAS.RATEIO_MENSAL, ABAS.ORCAMENTO, ABAS.DEPRECIACAO_MENSAL, ABAS.PALETES_MENSAL,
    ABAS.FORNECEDORES,
    ABAS.HISTORICO, ABAS.PARAMETROS, ABAS.CONFERENCIA, ABAS.USUARIOS, ABAS.LOG];
  ordem.forEach(function (nome, i) {
    const sheet = planilha.getSheetByName(nome);
    if (!sheet) return;
    planilha.setActiveSheet(sheet);
    planilha.moveActiveSheet(i + 1);
  });

  const cores = {};
  cores[ABAS.CENTRAL_OPERACIONAL] = CORES.LARANJA;
  cores[ABAS.DASHBOARD] = CORES.LARANJA;
  cores[ABAS.RESUMO] = CORES.PRETO;
  cores[ABAS.RELATORIOS] = CORES.PRETO;
  cores[ABAS.RATEIO] = CORES.GRAFITE;
  cores[ABAS.CONSULTA] = CORES.LARANJA;
  cores[ABAS.LANCAMENTOS] = CORES.LARANJA;
  cores[ABAS.ODOMETRO] = CORES.LARANJA;
  cores[ABAS.VEICULOS] = CORES.GRAFITE;
  cores[ABAS.CENTROS] = CORES.GRAFITE;
  cores[ABAS.RATEIO_MENSAL] = CORES.GRAFITE;
  cores[ABAS.ORCAMENTO] = CORES.GRAFITE;
  cores[ABAS.DEPRECIACAO_MENSAL] = CORES.GRAFITE;
  cores[ABAS.PALETES_MENSAL] = CORES.GRAFITE;
  cores[ABAS.FORNECEDORES] = CORES.GRAFITE;
  cores[ABAS.CARGA_BOMBA] = CORES.LARANJA;
  cores[ABAS.HISTORICO] = CORES.PRETO;
  cores[ABAS.PARAMETROS] = '#6F6A6B';
  cores[ABAS.CONFERENCIA] = '#A52422';
  cores[ABAS.USUARIOS] = CORES.PRETO;
  cores[ABAS.LOG] = '#9B9694';
  Object.keys(cores).forEach(function (nome) {
    const sheet = planilha.getSheetByName(nome);
    if (sheet) sheet.setTabColor(cores[nome]);
  });
}

function atualizarRelatorios() {
  exigirExecucaoMutacao_();
  toast_('Recalculando…');
  reconstruirRelatorios_();
  invalidarCacheInicio_();
  registrarLog_('Atualizar relatórios', '');
  toast_('Relatórios atualizados.');
}

function protegerAbasCalculadasComAviso() {
  exigirExecucaoMutacao_();
  const r = protegerAbasCalculadas_();
  alerta_('Proteção por perfil sincronizada',
    'Proteção real aplicada às abas do sistema.\n\n' +
    'CONSULTA: edita apenas os filtros liberados (ex.: Consulta Veículo B3).\n' +
    'OPERADOR: além dos filtros, usa os campos operacionais da Central e as bases de lançamento/odômetro.\n' +
    'ADMIN: mantém acesso administrativo e consegue refazer as proteções.\n\n' +
    'Usuários contemplados: ' + r.todos + ' ativo(s), sendo ' + r.operacionais +
    ' operacional(is) e ' + r.admins + ' ADMIN(s).');
}

// ------------------------------------------------------------ navegação

function irPara_(nomeAba) {
  if (!execucaoTemPlanilhaAtiva_()) throw new Error('Navegação disponível somente pela planilha vinculada.');
  ss_().setActiveSheet(aba_(nomeAba, true));
}

function irParaCentralOperacional() { irPara_(ABAS.CENTRAL_OPERACIONAL); }
function irParaDashboard() { irPara_(ABAS.DASHBOARD); }
function irParaResumo() { irPara_(ABAS.RESUMO); }
function irParaRateio() { irPara_(ABAS.RATEIO); }
function irParaConsulta() { irPara_(ABAS.CONSULTA); }
function irParaLancamentos() { irPara_(ABAS.LANCAMENTOS); }
function irParaOdometro() { irPara_(ABAS.ODOMETRO); }
function irParaVeiculos() { irPara_(ABAS.VEICULOS); }
function irParaCentros() { irPara_(ABAS.CENTROS); }
function irParaParametros() { irPara_(ABAS.PARAMETROS); }
function irParaHistorico() { irPara_(ABAS.HISTORICO); }
function irParaPendencias() { irPara_(ABAS.CONFERENCIA); }

function gerarDepreciacaoMensalComAviso() {
  exigirExecucaoMutacao_();
  const r = gerarDepreciacaoMensal_();
  escreverConferencia_(coletarProblemas_());
  alerta_('Depreciação mensal', r.mensagem + '\n\nPendentes restantes: ' + r.status.pendentes +
    '\nDivergentes: ' + r.status.divergentes);
}

function alternarColunasTecnicasLancamentos() {
  exigirExecucaoMutacao_();
  const sheet = aba_(ABAS.LANCAMENTOS);
  const ocultas = sheet.isColumnHiddenByUser(COL_LANC.CENTRO);
  if (ocultas) {
    sheet.showColumns(COL_LANC.CENTRO, COL_LANC.ID - COL_LANC.CENTRO + 1);
    toast_('Colunas técnicas I:L exibidas para auditoria.');
  } else {
    sheet.hideColumns(COL_LANC.CENTRO, COL_LANC.ID - COL_LANC.CENTRO + 1);
    toast_('Colunas técnicas I:L ocultadas.');
  }
}

function sobre() {
  if (!execucaoTemPlanilhaAtiva_()) throw new Error('Esta ação só funciona com a planilha aberta: use o menu 🚚 Sistema de Frota dentro da planilha (o botão Executar do editor não abre telas).');
  const mesRef = normalizarMesReferencia_(param_('MES_REFERENCIA'));
  const periodo = periodoAtual_();
  alerta_('Sistema de Controle de Custos de Frota',
    'Período aberto: ' + nomeDoMes_(mesRef) + ' (' +
    formatarData_(periodo.inicio) + ' a ' + formatarData_(periodo.fim) + ')\n' +
    'Veículos cadastrados: ' + listaPlacas_(false).length +
    ' (' + listaPlacas_(true).length + ' ativos)\n' +
    'Lançamentos na base: ' + quantidadeLancamentosReais_() + '\n\n' +
    'Como funciona:\n' +
    '• Você lança as despesas em uma única tabela (aba Lançamentos).\n' +
    '• O Resumo é recalculado pelo sistema a cada gravação; Rateio, Dashboard e Relatórios saem dele.\n' +
    '• No fim do mês, "Fechar período" congela o Resumo e abre o mês seguinte.\n\n' +
    'Nenhuma aba calculada guarda dado digitado: pode reconstruir sem medo.');
}

// ==========================================================================
// 08B_Autenticacao.gs
// ==========================================================================

/**
 * Autenticação própria para o App da Web.
 *
 * Motivo: quando o Web App é implantado como "executar como eu",
 * Session.getActiveUser().getEmail() não é uma identidade confiável do visitante.
 * A planilha continua privada e cada usuário recebe uma sessão temporária.
 */

const TEMPO_SESSAO_SEGUNDOS = 21600; // 6 horas

/**
 * Contexto de segurança da execução atual.
 * Uma chamada pública antiga só pode alterar dados quando:
 *  - veio de uma API web que validou um token nesta mesma execução; ou
 *  - foi disparada diretamente na planilha por um usuário ADMIN.
 */
let CONTEXTO_WEB_AUTORIZADO_ = false;
let CONTEXTO_WEB_USUARIO_ = null;
let CONTEXTO_SISTEMA_INTERNO_ = false;
let CONTEXTO_PLANILHA_AUTORIZADO_ = null;

function execucaoTemPlanilhaAtiva_() {
  try {
    const ativa = SpreadsheetApp.getActiveSpreadsheet();
    if (!ativa) return false;
    const registrada = PropertiesService.getScriptProperties().getProperty('PLANILHA_ID');
    if (registrada && ativa.getId() !== registrada) return false;
    // No Web App não existe uma UI de planilha vinculada à execução. Exigir getUi()
    // reduz a superfície dos gateways usados exclusivamente por sidebar/menu.
    SpreadsheetApp.getUi();
    return true;
  } catch (e) { return false; }
}

function emailAtivoSeguro_() {
  try { return String(Session.getActiveUser().getEmail() || '').trim().toLowerCase(); } catch (e) { return ''; }
}

function emailEfetivoSomenteBootstrap_() {
  try { return String(Session.getEffectiveUser().getEmail() || '').trim().toLowerCase(); } catch (e) { return ''; }
}

/** Identidade para auditoria: token autenticado > contexto da planilha > ActiveUser. */
function emailContextoAtual_() {
  if (CONTEXTO_WEB_USUARIO_ && CONTEXTO_WEB_USUARIO_.email) return CONTEXTO_WEB_USUARIO_.email;
  if (CONTEXTO_PLANILHA_AUTORIZADO_ && CONTEXTO_PLANILHA_AUTORIZADO_.email) return CONTEXTO_PLANILHA_AUTORIZADO_.email;
  return emailAtivoSeguro_() || '(desconhecido)';
}

/** Identidade do usuário que está operando diretamente na planilha. */
function emailUsuarioPlanilha_(e) {
  if (!execucaoTemPlanilhaAtiva_()) return '';
  let email = '';
  try {
    if (e && e.user && typeof e.user.getEmail === 'function') email = e.user.getEmail() || '';
  } catch (erro) {}
  if (!email) email = emailAtivoSeguro_();
  return String(email || '').trim().toLowerCase();
}

/** Autoriza uma operação vinda da Central Operacional/planilha pelo cadastro interno. */
function autorizarContextoPlanilha_(e, permitidos) {
  const perfis = Array.isArray(permitidos) ? permitidos : [permitidos];
  const email = emailUsuarioPlanilha_(e);
  if (!email) {
    throw new Error('Não foi possível identificar seu e-mail corporativo. Use o menu "🚚 Sistema de Frota" para executar esta ação.');
  }
  const usuario = buscarUsuarioPorEmail_(email);
  if (!usuario || !usuario.ativo || perfis.indexOf(usuario.perfil) === -1) {
    throw new Error('Acesso negado para ' + email + '. Esta ação exige perfil ' + perfis.join(' ou ') + '.');
  }
  CONTEXTO_PLANILHA_AUTORIZADO_ = { email: email, perfil: usuario.perfil, nome: usuario.nome || email };
  return CONTEXTO_PLANILHA_AUTORIZADO_;
}

/** Operações de lançamento podem ser executadas por OPERADOR e ADMIN. */
function exigirExecucaoOperacional_() {
  if (CONTEXTO_WEB_AUTORIZADO_ && CONTEXTO_WEB_USUARIO_) return true;
  if (!execucaoTemPlanilhaAtiva_()) {
    throw new Error('Operação bloqueada fora de uma sessão autenticada ou da planilha vinculada.');
  }
  if (CONTEXTO_PLANILHA_AUTORIZADO_ &&
      ['OPERADOR', 'ADMIN'].indexOf(CONTEXTO_PLANILHA_AUTORIZADO_.perfil) !== -1) return true;

  const sheet = ss_().getSheetByName(ABAS.USUARIOS);
  const email = emailUsuarioPlanilha_(null);
  if (!sheet || sheet.getLastRow() < 2) return true; // primeira instalação apenas
  if (!email) throw new Error('Não foi possível identificar seu e-mail corporativo. Use uma conta Google cadastrada em Usuários.');
  const usuario = buscarUsuarioPorEmail_(email);
  if (!usuario || !usuario.ativo || ['OPERADOR', 'ADMIN'].indexOf(usuario.perfil) === -1) {
    throw new Error('Apenas OPERADOR ou ADMIN pode registrar lançamentos pela planilha.');
  }
  CONTEXTO_PLANILHA_AUTORIZADO_ = { email: usuario.email, perfil: usuario.perfil, nome: usuario.nome || usuario.email };
  return true;
}

/** Leituras sensíveis só podem ocorrer via token ou dentro da planilha vinculada. */
function exigirExecucaoLeitura_() {
  if (CONTEXTO_WEB_USUARIO_) return true;
  // Rotinas internas já autorizadas (ex.: recálculo do Resumo no gatilho instalável).
  if (CONTEXTO_SISTEMA_INTERNO_) return true;
  if (!execucaoTemPlanilhaAtiva_()) throw new Error('Leitura bloqueada fora de uma sessão autenticada.');
  const sheet = ss_().getSheetByName(ABAS.USUARIOS);
  if (!sheet || sheet.getLastRow() < 2) return true;
  const email = emailUsuarioPlanilha_(null);
  const usuario = email ? buscarUsuarioPorEmail_(email) : null;
  if (!usuario || !usuario.ativo || PERFIS_ACESSO.indexOf(usuario.perfil) === -1) {
    throw new Error('Acesso não autorizado à base do sistema.');
  }
  return true;
}

function autorizarContextoWeb_(token, permitidos) {
  const sessao = exigirPerfilToken_(token, permitidos);
  CONTEXTO_WEB_AUTORIZADO_ = true;
  CONTEXTO_WEB_USUARIO_ = sessao;
  return sessao;
}

function exigirExecucaoMutacao_() {
  if (CONTEXTO_SISTEMA_INTERNO_) return true;
  if (CONTEXTO_WEB_AUTORIZADO_ && CONTEXTO_WEB_USUARIO_) return true;
  if (!execucaoTemPlanilhaAtiva_()) {
    throw new Error('Operação administrativa bloqueada fora de uma sessão autenticada ou da planilha vinculada.');
  }
  if (CONTEXTO_PLANILHA_AUTORIZADO_ && CONTEXTO_PLANILHA_AUTORIZADO_.perfil === 'ADMIN') return true;

  const sheet = ss_().getSheetByName(ABAS.USUARIOS);
  const semAcl = !sheet || sheet.getLastRow() < 2;
  let email = emailAtivoSeguro_();
  // EffectiveUser é aceito SOMENTE no bootstrap inicial, quando ainda não existe ACL.
  if (semAcl) {
    email = email || emailEfetivoSomenteBootstrap_();
    if (!email) throw new Error('Não foi possível identificar a conta para a instalação inicial.');
    return true;
  }
  if (!email) throw new Error('Operação administrativa bloqueada: não foi possível identificar o usuário ativo.');
  const usuario = buscarUsuarioPorEmail_(email);
  if (!usuario || !usuario.ativo || usuario.perfil !== 'ADMIN') {
    throw new Error('Apenas administradores podem alterar a base pela planilha.');
  }
  CONTEXTO_PLANILHA_AUTORIZADO_ = { email: usuario.email, perfil: usuario.perfil, nome: usuario.nome || usuario.email };
  return true;
}

function montarUsuarios_() {
  exigirExecucaoMutacao_();
  const sheet = aba_(ABAS.USUARIOS, true);
  const cabecalho = ['Email', 'Nome', 'Perfil', 'Salt', 'Senha Hash', 'Ativo', 'Observação', 'Trocar Senha'];
  sheet.getRange(1, 1, 1, cabecalho.length).setValues([cabecalho]);
  estilizarCabecalho_(sheet.getRange(1, 1, 1, cabecalho.length));
  sheet.setFrozenRows(1);
  [260, 220, 130, 260, 420, 90, 360, 120].forEach(function (largura, i) {
    sheet.setColumnWidth(i + 1, largura);
  });
  // Salt e hash são técnicos: ficam ocultos para reduzir risco de edição acidental.
  try { sheet.hideColumns(4, 2); } catch (e) {}

  const validaPerfil = SpreadsheetApp.newDataValidation()
    .requireValueInList(PERFIS_ACESSO, true).setAllowInvalid(false).build();
  sheet.getRange('C2:C').setDataValidation(validaPerfil);

  const validaAtivo = SpreadsheetApp.newDataValidation()
    .requireValueInList(['SIM', 'NAO'], true).setAllowInvalid(false).build();
  sheet.getRange('F2:F').setDataValidation(validaAtivo);
  sheet.getRange('H2:H').setDataValidation(validaAtivo);

  // Cadastros antigos não tinham a coluna Trocar Senha. Mantemos como NÃO.
  if (sheet.getLastRow() >= 2) {
    const pendentes = sheet.getRange(2, 8, sheet.getLastRow() - 1, 1).getValues();
    let mudou = false;
    pendentes.forEach(function (linha) {
      if (!String(linha[0] || '').trim()) { linha[0] = 'NAO'; mudou = true; }
    });
    if (mudou) sheet.getRange(2, 8, pendentes.length, 1).setValues(pendentes);
  }

  // Primeiro administrador: a conta que executou a instalação.
  if (sheet.getLastRow() < 2) {
    const email = String(
      Session.getActiveUser().getEmail() || Session.getEffectiveUser().getEmail() || ''
    ).trim().toLowerCase();
    if (email) {
      const senhaTemporaria = gerarSenhaTemporaria_();
      const salt = Utilities.getUuid();
      sheet.appendRow([
        email, 'Administrador inicial', 'ADMIN', salt,
        hashSenha_(senhaTemporaria, salt), 'SIM',
        'Criado automaticamente na instalação; altere a senha após o primeiro acesso.', 'SIM'
      ]);
      return { email: email, senhaTemporaria: senhaTemporaria };
    }
  }
  return null;
}

/**
 * Recuperação administrativa pela própria planilha.
 * Gera uma nova senha temporária para o ADMIN que está executando o script
 * e obriga a definição de uma senha definitiva no próximo acesso ao Web App.
 */
function redefinirSenhaAdministrador() {
  exigirExecucaoMutacao_();
  const email = emailAtivoSeguro_();
  if (!email) throw new Error('Não foi possível identificar a conta administradora atual pela planilha.');

  const usuario = buscarUsuarioPorEmail_(email);
  if (!usuario || usuario.perfil !== 'ADMIN') {
    throw new Error('A conta atual não está cadastrada como ADMIN na aba Usuários.');
  }

  const senhaTemporaria = gerarSenhaTemporaria_();
  const novoSalt = Utilities.getUuid();
  const sheet = aba_(ABAS.USUARIOS);
  sheet.getRange(usuario.linha, 4).setValue(novoSalt);
  sheet.getRange(usuario.linha, 5).setValue(hashSenha_(senhaTemporaria, novoSalt));
  sheet.getRange(usuario.linha, 6).setValue('SIM');
  sheet.getRange(usuario.linha, 8).setValue('SIM');
  incrementarVersaoSessaoUsuario_(email);
  registrarLog_('Redefinir senha ADMIN', email + ' • senha temporária gerada');

  SpreadsheetApp.getUi().alert(
    'Senha do administrador redefinida',
    'USUÁRIO: ' + email + '\n\n' +
    'SENHA TEMPORÁRIA: ' + senhaTemporaria + '\n\n' +
    'No próximo acesso ao Web App será obrigatório criar uma senha definitiva.',
    SpreadsheetApp.getUi().ButtonSet.OK
  );
}

function gerarSenhaTemporaria_() {
  return Utilities.getUuid().replace(/-/g, '').slice(0, 12);
}

/** Senha temporária escolhida pelo ADMIN. Nunca é persistida em texto puro. */
function validarSenhaTemporariaAdmin_(senha) {
  const valor = String(senha == null ? '' : senha);
  if (!valor) return { ok: true, fornecida: false, senha: '' };
  if (valor.length < 10) return { ok: false, mensagem: 'A senha temporária precisa ter pelo menos 10 caracteres.' };
  if (valor.length > 128) return { ok: false, mensagem: 'A senha temporária pode ter no máximo 128 caracteres.' };
  if (valor !== valor.trim()) return { ok: false, mensagem: 'A senha temporária não pode começar ou terminar com espaço.' };
  return { ok: true, fornecida: true, senha: valor };
}

function hashSenha_(senha, salt) {
  const texto = String(salt) + '|' + String(senha);
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256, texto, Utilities.Charset.UTF_8);
  return bytes.map(function (b) {
    const v = b < 0 ? b + 256 : b;
    return ('0' + v.toString(16)).slice(-2);
  }).join('');
}

function buscarUsuarioPorEmail_(email) {
  const alvo = String(email || '').trim().toLowerCase();
  if (!alvo) return null;
  const sheet = ss_().getSheetByName(ABAS.USUARIOS);
  if (!sheet || sheet.getLastRow() < 2) return null;
  const dados = sheet.getRange(2, 1, sheet.getLastRow() - 1, 8).getValues();
  for (let i = 0; i < dados.length; i++) {
    if (String(dados[i][0] || '').trim().toLowerCase() !== alvo) continue;
    return {
      linha: i + 2,
      email: alvo,
      nome: String(dados[i][1] || alvo),
      perfil: String(dados[i][2] || '').trim().toUpperCase(),
      salt: String(dados[i][3] || ''),
      senhaHash: String(dados[i][4] || ''),
      ativo: String(dados[i][5] || '').trim().toUpperCase() === 'SIM',
      trocarSenha: String(dados[i][7] || '').trim().toUpperCase() === 'SIM',
    };
  }
  return null;
}

/** ACL curta para não reler a aba Usuários em toda chamada autenticada. */
function estadoUsuarioAcesso_(email) {
  const alvo = String(email || '').trim().toLowerCase();
  if (!alvo) return null;
  const cache = CacheService.getScriptCache();
  const chave = CACHE_USUARIO_ACESSO_PREFIXO_ + alvo;
  const bruto = cache.get(chave);
  if (bruto) {
    try {
      ULTIMO_USUARIO_CACHE_HIT_ = true;
      return JSON.parse(bruto);
    } catch (e) {}
  }
  ULTIMO_USUARIO_CACHE_HIT_ = false;
  const usuario = buscarUsuarioPorEmail_(alvo);
  if (!usuario) return null;
  const estado = {
    email: usuario.email, nome: usuario.nome, perfil: usuario.perfil,
    ativo: usuario.ativo, trocarSenha: usuario.trocarSenha === true,
    authVersion: versaoSessaoUsuario_(usuario.email)
  };
  try { cache.put(chave, JSON.stringify(estado), CACHE_USUARIO_ACESSO_SEGUNDOS_); } catch (e) {}
  return estado;
}

function invalidarCacheUsuario_(email) {
  const alvo = String(email || '').trim().toLowerCase();
  if (!alvo) return;
  try {
    const cache = CacheService.getScriptCache();
    cache.remove(CACHE_USUARIO_ACESSO_PREFIXO_ + alvo);
    cache.remove(CACHE_USUARIO_LOGIN_PREFIXO_ + alvo);
  } catch (e) {}
}

/** Versão de autenticação por usuário: redefinir senha/perfil revoga sessões antigas. */
function chaveVersaoSessaoUsuario_(email) {
  const alvo = String(email || '').trim().toLowerCase();
  if (!alvo) return '';
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, alvo, Utilities.Charset.UTF_8);
  const hex = bytes.map(function(b){ const v=b<0?b+256:b; return ('0'+v.toString(16)).slice(-2); }).join('');
  return 'USER_SESSION_VER_' + hex.slice(0, 24);
}

function versaoSessaoUsuario_(email) {
  const chave = chaveVersaoSessaoUsuario_(email);
  if (!chave) return 1;
  const atual = Number(PropertiesService.getScriptProperties().getProperty(chave) || 1);
  return isFinite(atual) && atual >= 1 ? Math.floor(atual) : 1;
}

function incrementarVersaoSessaoUsuario_(email) {
  const chave = chaveVersaoSessaoUsuario_(email);
  if (!chave) return 1;
  const nova = versaoSessaoUsuario_(email) + 1;
  PropertiesService.getScriptProperties().setProperty(chave, String(nova));
  invalidarCacheUsuario_(email);
  return nova;
}

/**
 * Registro de login sem abrir a planilha durante a autenticação.
 * O evento fica alguns instantes nas Script Properties e é descarregado no Log
 * na próxima operação normal. Assim o login não espera um appendRow().
 */
function registrarLoginPendente_(usuario) {
  try {
    const chave = PREFIXO_LOG_LOGIN_PENDENTE_ + Date.now() + '_' + Utilities.getUuid().slice(0, 8);
    PropertiesService.getScriptProperties().setProperty(chave, JSON.stringify({
      quando: new Date().toISOString(),
      quem: usuario.email,
      acao: 'Login no Web App',
      detalhe: usuario.email + ' • ' + usuario.perfil
    }));
  } catch (e) {}
}

function descarregarLoginsPendentes_() {
  try {
    const props = PropertiesService.getScriptProperties();
    const todos = props.getProperties();
    const chaves = Object.keys(todos).filter(function (k) {
      return k.indexOf(PREFIXO_LOG_LOGIN_PENDENTE_) === 0;
    }).sort();
    if (!chaves.length) return 0;

    const sheet = ss_().getSheetByName(ABAS.LOG);
    if (!sheet) return 0;
    const linhas = [];
    const consumidas = [];
    chaves.slice(0, 100).forEach(function (chave) {
      try {
        const item = JSON.parse(todos[chave]);
        linhas.push([new Date(item.quando), item.quem || '(desconhecido)', item.acao || 'Login no Web App', item.detalhe || '']);
        consumidas.push(chave);
      } catch (e) {
        consumidas.push(chave);
      }
    });
    if (linhas.length) {
      const primeira = sheet.getLastRow() + 1;
      sheet.getRange(primeira, 1, linhas.length, 4).setValues(linhas);
      sheet.getRange(primeira, 1, linhas.length, 1).setNumberFormat('dd/mm/yyyy hh:mm:ss');
    }
    consumidas.forEach(function (chave) { props.deleteProperty(chave); });
    arquivarExcedenteLog_();
    return linhas.length;
  } catch (e) {
    console.error('descarregarLoginsPendentes_: ' + e.message);
    return 0;
  }
}

/** Credenciais em cache servidor-side. A senha nunca é armazenada, apenas salt/hash já existentes. */
function usuarioLoginComCache_(email) {
  const alvo = String(email || '').trim().toLowerCase();
  if (!alvo) return null;
  const cache = CacheService.getScriptCache();
  const chave = CACHE_USUARIO_LOGIN_PREFIXO_ + alvo;
  const bruto = cache.get(chave);
  if (bruto) {
    try {
      ULTIMO_LOGIN_CACHE_HIT_ = true;
      return JSON.parse(bruto);
    } catch (e) {}
  }
  ULTIMO_LOGIN_CACHE_HIT_ = false;
  const usuario = buscarUsuarioPorEmail_(alvo);
  if (!usuario) return null;
  try { cache.put(chave, JSON.stringify(usuario), CACHE_USUARIO_LOGIN_SEGUNDOS_); } catch (e) {}
  return usuario;
}

function aquecerCacheAcessoUsuario_(usuario) {
  try {
    CacheService.getScriptCache().put(
      CACHE_USUARIO_ACESSO_PREFIXO_ + usuario.email,
      JSON.stringify({
        email: usuario.email, nome: usuario.nome, perfil: usuario.perfil,
        ativo: usuario.ativo, trocarSenha: usuario.trocarSenha === true,
        authVersion: versaoSessaoUsuario_(usuario.email)
      }),
      CACHE_USUARIO_ACESSO_SEGUNDOS_);
  } catch (e) {}
}

function chaveFalhaLogin_(email) {
  return PREFIXO_FALHA_LOGIN_ + String(email || '').trim().toLowerCase();
}

function estadoFalhaLogin_(email) {
  const cache = CacheService.getScriptCache();
  const bruto = cache.get(chaveFalhaLogin_(email));
  if (!bruto) return { tentativas: 0 };
  try { return JSON.parse(bruto); } catch (e) { return { tentativas: 0 }; }
}

function registrarFalhaLogin_(email) {
  const cache = CacheService.getScriptCache();
  const estado = estadoFalhaLogin_(email);
  estado.tentativas = Number(estado.tentativas || 0) + 1;
  estado.ultimoMs = Date.now();
  try { cache.put(chaveFalhaLogin_(email), JSON.stringify(estado), BLOQUEIO_LOGIN_SEGUNDOS_); } catch (e) {}
  return estado.tentativas;
}

function limparFalhasLogin_(email) {
  try { CacheService.getScriptCache().remove(chaveFalhaLogin_(email)); } catch (e) {}
}

function normalizarDominiosLogin_(valor) {
  const dominios = String(valor || '').split(/[,;\s]+/)
    .map(function(d){ return d.trim().toLowerCase().replace(/^@/,''); }).filter(Boolean)
    .filter(function(d,i,a){ return a.indexOf(d) === i; });
  const regex = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
  const invalidos = dominios.filter(function(d){ return !regex.test(d); });
  return { dominios: dominios, invalidos: invalidos, valor: dominios.join(',') };
}

function dominiosLoginPermitidos_() {
  try {
    const mapa = parametrosExecucao_();
    const r = normalizarDominiosLogin_(mapa.DOMINIOS_LOGIN || '');
    // Falha fechada: parâmetro vazio/corrompido nunca amplia acesso; volta ao domínio corporativo padrão.
    return r.dominios.length && !r.invalidos.length ? r.dominios : ['giassi.com.br'];
  } catch (e) { return ['giassi.com.br']; }
}

function emailDominioPermitido_(email) {
  const dominios = dominiosLoginPermitidos_();
  if (!dominios.length) return true;
  const partes = String(email || '').trim().toLowerCase().split('@');
  return partes.length === 2 && dominios.indexOf(partes[1]) !== -1;
}

function autenticarUsuario_(email, senha) {
  const alvo = String(email || '').trim().toLowerCase();
  if (!emailDominioPermitido_(alvo)) return { ok: false, mensagem: 'Usuário ou senha inválidos.' };
  const falhas = estadoFalhaLogin_(alvo);
  if (Number(falhas.tentativas || 0) >= MAX_TENTATIVAS_LOGIN_) {
    return { ok: false, mensagem: 'Muitas tentativas inválidas. Aguarde alguns minutos e tente novamente.' };
  }
  const usuario = usuarioLoginComCache_(alvo);
  if (!usuario || !usuario.ativo || !usuario.salt || !usuario.senhaHash ||
      hashSenha_(senha, usuario.salt) !== usuario.senhaHash) {
    registrarFalhaLogin_(alvo);
    return { ok: false, mensagem: 'Usuário ou senha inválidos.' };
  }
  if (PERFIS_ACESSO.indexOf(usuario.perfil) === -1) {
    registrarFalhaLogin_(alvo);
    return { ok: false, mensagem: 'Usuário ou senha inválidos.' };
  }
  limparFalhasLogin_(alvo);
  return { ok: true, usuario: usuario };
}

/**
 * Lastro das sessoes em PropertiesService (V4.8.7).
 *
 * O CacheService e memoria com DESPEJO: a entrada pode sumir muito antes das 6
 * horas de TTL, sob pressao do proprio Google. O sintoma e o usuario deslogar
 * sozinho, sem padrao, no meio do expediente — reclamacao praticamente
 * impossivel de diagnosticar, porque nao se reproduz.
 *
 * O cache continua sendo o caminho rapido. Isto aqui e so a rede: na falha de
 * leitura, a sessao e reconstruida e o cache reidratado.
 *
 * A chave gravada e o HASH do token, nao o token. Quem conseguir ler as
 * Properties leva hashes, nao credenciais utilizaveis — e o custo e um digest
 * por acesso que ja errou o cache.
 */
const PREFIXO_LASTRO_SESSAO_ = 'SESL_';

function chaveLastroSessao_(token) {
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256, String(token), Utilities.Charset.UTF_8);
  return PREFIXO_LASTRO_SESSAO_ + bytes.map(function (b) {
    const v = b < 0 ? b + 256 : b;
    return ('0' + v.toString(16)).slice(-2);
  }).join('').slice(0, 32);
}

function gravarLastroSessao_(token, email) {
  try {
    PropertiesService.getScriptProperties().setProperty(
      chaveLastroSessao_(token),
      JSON.stringify({ email: email, exp: Date.now() + TEMPO_SESSAO_SEGUNDOS * 1000 }));
  } catch (e) { /* lastro e melhoria, nao pode derrubar o login */ }
}

function removerLastroSessao_(token) {
  try { PropertiesService.getScriptProperties().deleteProperty(chaveLastroSessao_(token)); }
  catch (e) {}
}

/** Reconstroi a sessao a partir do lastro quando o cache despejou a entrada. */
function sessaoDoLastro_(token) {
  let bruto = null;
  try { bruto = PropertiesService.getScriptProperties().getProperty(chaveLastroSessao_(token)); }
  catch (e) { return null; }
  if (!bruto) return null;
  let dados;
  try { dados = JSON.parse(bruto); } catch (e) { return null; }
  if (!dados || !dados.email || !(Number(dados.exp) > Date.now())) {
    removerLastroSessao_(token);
    return null;
  }
  // O perfil NAO vem do lastro: vem do cadastro, agora. Guardar o perfil aqui
  // faria uma sessao sobreviver a um rebaixamento de permissao.
  const atual = estadoUsuarioAcesso_(dados.email);
  if (!atual || !atual.ativo) {
    removerLastroSessao_(token);
    return null;
  }
  return {
    email: dados.email, nome: atual.nome || '', perfil: atual.perfil,
    telas: TELAS_POR_PERFIL[atual.perfil] || [],
    trocarSenha: atual.trocarSenha === true,
    authVersion: Number(atual.authVersion || 1),
  };
}

/** Limpa lastros vencidos. Chamado pelo flush horario que ja existe. */
function limparLastrosVencidos_() {
  let props;
  try { props = PropertiesService.getScriptProperties(); } catch (e) { return 0; }
  const todas = props.getProperties();
  let removidos = 0;
  Object.keys(todas).forEach(function (chave) {
    if (chave.indexOf(PREFIXO_LASTRO_SESSAO_) !== 0) return;
    let exp = 0;
    try { exp = Number(JSON.parse(todas[chave]).exp) || 0; } catch (e) { exp = 0; }
    if (!(exp > Date.now())) { try { props.deleteProperty(chave); removidos++; } catch (e) {} }
  });
  return removidos;
}

function criarSessaoWeb_(usuario) {
  CONTEXTO_WEB_AUTORIZADO_ = true;
  const token = Utilities.getUuid() + Utilities.getUuid();
  const sessao = {
    email: usuario.email, nome: usuario.nome, perfil: usuario.perfil,
    telas: TELAS_POR_PERFIL[usuario.perfil] || [], trocarSenha: usuario.trocarSenha === true,
    authVersion: versaoSessaoUsuario_(usuario.email)
  };
  CONTEXTO_WEB_USUARIO_ = sessao;
  CacheService.getScriptCache().put(
    'SESSAO_' + token, JSON.stringify(sessao), TEMPO_SESSAO_SEGUNDOS);
  gravarLastroSessao_(token, usuario.email);
  aquecerCacheAcessoUsuario_(usuario);
  registrarLoginPendente_(usuario);
  return { token: token, sessao: sessao };
}

/** Entrada legada mantida para compatibilidade com versões anteriores do HTML. */
function webLogin(email, senha) {
  const auth = autenticarUsuario_(email, senha);
  if (!auth.ok) return auth;
  const criada = criarSessaoWeb_(auth.usuario);
  return { ok: true, token: criada.token, usuario: criada.sessao };
}

function sessaoPorToken_(token) {
  if (!token) throw new Error('Sessão ausente. Entre novamente no sistema.');
  const cache = CacheService.getScriptCache();
  const chave = 'SESSAO_' + String(token);
  let sessao;
  const bruto = cache.get(chave);
  if (bruto) {
    sessao = JSON.parse(bruto);
  } else {
    // Cache vazio nao significa sessao expirada: pode ter sido despejado.
    sessao = sessaoDoLastro_(token);
    if (!sessao) throw new Error('Sua sessão expirou. Entre novamente no sistema.');
    cache.put(chave, JSON.stringify(sessao), TEMPO_SESSAO_SEGUNDOS);   // reidrata
  }

  // Revalida o cadastro com ACL de curta duração. Evita reler Usuários a cada tela.
  const atual = estadoUsuarioAcesso_(sessao.email);
  if (!atual || !atual.ativo || atual.perfil !== sessao.perfil ||
      Number(atual.authVersion || 1) !== Number(sessao.authVersion || 1)) {
    cache.remove(chave);
    removerLastroSessao_(token);
    throw new Error('Seu acesso, senha ou perfil foi alterado. Entre novamente.');
  }

  sessao.nome = atual.nome || sessao.nome;
  sessao.trocarSenha = atual.trocarSenha === true;
  // Permissões de tela são recalculadas a cada chamada para que novas versões
  // administrativas apareçam sem exigir novo login.
  sessao.telas = TELAS_POR_PERFIL[atual.perfil] || [];
  const atualizado = JSON.stringify(sessao);
  cache.put(chave, atualizado, TEMPO_SESSAO_SEGUNDOS); // renova enquanto estiver usando
  return sessao;
}

function exigirPerfilToken_(token, permitidos) {
  const sessao = sessaoPorToken_(token);
  CONTEXTO_WEB_USUARIO_ = sessao;
  if (sessao.trocarSenha === true) {
    throw new Error('Troca de senha obrigatória. Defina sua senha definitiva para continuar.');
  }
  const perfis = Array.isArray(permitidos) ? permitidos : [permitidos];
  if (perfis.indexOf(sessao.perfil) === -1) {
    registrarLog_('Acesso negado', sessao.email + ' • requer ' + perfis.join('/'));
    throw new Error('Acesso negado para o perfil ' + sessao.perfil + '.');
  }
  return sessao;
}

function webSessao(token) {
  const s = sessaoPorToken_(token);
  if (PERFIS_ACESSO.indexOf(s.perfil) === -1) {
    return { ok: false, mensagem: 'Perfil de acesso inválido.' };
  }
  return { ok: true, usuario: s };
}

function webLogout(token) {
  if (token) {
    CacheService.getScriptCache().remove('SESSAO_' + String(token));
    // Sem isto o logout nao encerraria nada: o proximo acesso com o mesmo token
    // reconstruiria a sessao pelo lastro.
    removerLastroSessao_(token);
  }
  return { ok: true };
}

function webTrocarMinhaSenha(token, senhaAtual, novaSenha) {
  const sessao = sessaoPorToken_(token);
  if (PERFIS_ACESSO.indexOf(sessao.perfil) === -1) {
    return { ok: false, mensagem: 'Perfil de acesso inválido.' };
  }
  CONTEXTO_WEB_AUTORIZADO_ = true;
  CONTEXTO_WEB_USUARIO_ = sessao;
  if (String(novaSenha || '').length < 10) {
    return { ok: false, mensagem: 'A nova senha precisa ter pelo menos 10 caracteres.' };
  }
  if (String(novaSenha) === String(senhaAtual || '')) {
    return { ok: false, mensagem: 'A nova senha precisa ser diferente da senha temporária/atual.' };
  }
  const usuario = buscarUsuarioPorEmail_(sessao.email);
  if (!usuario || hashSenha_(senhaAtual, usuario.salt) !== usuario.senhaHash) {
    return { ok: false, mensagem: 'Senha atual incorreta.' };
  }
  const novoSalt = Utilities.getUuid();
  const sheet = aba_(ABAS.USUARIOS);
  sheet.getRange(usuario.linha, 4).setValue(novoSalt);
  sheet.getRange(usuario.linha, 5).setValue(hashSenha_(novaSenha, novoSalt));
  sheet.getRange(usuario.linha, 8).setValue('NAO');
  const novaVersaoSessao = incrementarVersaoSessaoUsuario_(sessao.email);

  sessao.trocarSenha = false;
  sessao.authVersion = novaVersaoSessao;
  aquecerCacheAcessoUsuario_({
    email: sessao.email, nome: sessao.nome, perfil: sessao.perfil, ativo: true, trocarSenha: false
  });
  CacheService.getScriptCache().put(
    'SESSAO_' + String(token), JSON.stringify(sessao), TEMPO_SESSAO_SEGUNDOS);
  registrarLog_('Trocar senha', sessao.email);
  return { ok: true, mensagem: 'Senha definitiva cadastrada com sucesso.', usuario: sessao };
}

function webUsuarios(token) {
  exigirPerfilToken_(token, 'ADMIN');
  const sheet = aba_(ABAS.USUARIOS);
  if (sheet.getLastRow() < 2) return [];
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, 8).getValues()
    .filter(function (l) { return l[0]; })
    .map(function (l) {
      return { email: l[0], nome: l[1], perfil: l[2], ativo: l[5], observacao: l[6], trocarSenha: l[7] };
    });
}

function webSalvarUsuario(token, dados) {
  const admin = autorizarContextoWeb_(token, 'ADMIN');
  const email = String(dados.email || '').trim().toLowerCase();
  const emailOriginal = String(dados.emailOriginal || '').trim().toLowerCase();
  const perfil = String(dados.perfil || '').trim().toUpperCase();
  const nomeUsuario = String(dados.nome || email).trim().slice(0, 150) || email;
  const observacaoUsuario = String(dados.observacao || '').trim().slice(0, 500);
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(email)) return { ok: false, mensagem: 'E-mail inválido.' };
  if (emailOriginal && emailOriginal !== email) {
    return { ok: false, mensagem: 'O e-mail é a identidade do usuário e não pode ser renomeado. Crie o novo usuário e depois desative o cadastro antigo.' };
  }
  if (!emailDominioPermitido_(email)) return { ok: false, mensagem: 'E-mail fora dos domínios corporativos permitidos em DOMINIOS_LOGIN.' };
  if (PERFIS_ACESSO.indexOf(perfil) === -1) return { ok: false, mensagem: 'Perfil inválido.' };

  const sheet = aba_(ABAS.USUARIOS);
  const existente = emailOriginal ? buscarUsuarioPorEmail_(emailOriginal) : buscarUsuarioPorEmail_(email);
  if (emailOriginal && !existente) return { ok: false, mensagem: 'O usuário original não foi localizado. Atualize a lista antes de salvar.' };
  let linha = existente ? existente.linha : sheet.getLastRow() + 1;
  let salt = existente ? existente.salt : Utilities.getUuid();
  let senhaHash = existente ? existente.senhaHash : '';
  let senhaTemporaria = '';
  let trocarSenha = existente && existente.trocarSenha ? 'SIM' : 'NAO';

  let senhaDefinidaPeloAdmin = false;
  if (!existente || dados.redefinirSenha === true) {
    const validacaoSenha = validarSenhaTemporariaAdmin_(dados.senhaTemporaria);
    if (!validacaoSenha.ok) return { ok: false, mensagem: validacaoSenha.mensagem };
    senhaDefinidaPeloAdmin = validacaoSenha.fornecida === true;
    senhaTemporaria = senhaDefinidaPeloAdmin ? validacaoSenha.senha : gerarSenhaTemporaria_();
    salt = Utilities.getUuid();
    senhaHash = hashSenha_(senhaTemporaria, salt);
    trocarSenha = 'SIM';
  }

  // Blindagem: depois que houver administradores, o sistema nunca permite
  // desativar/rebaixar um ADMIN ativo se isso deixar menos de 2 ADMINs ativos.
  const novoAtivo = dados.ativo === false ? false : true;
  const existenteEraAdminAtivo = !!(existente && existente.ativo && existente.perfil === 'ADMIN');
  const continuaraAdminAtivo = perfil === 'ADMIN' && novoAtivo;
  if (existenteEraAdminAtivo && !continuaraAdminAtivo) {
    const adminsAtivos = listarAdminsAtivos_();
    if (adminsAtivos.length <= 2) {
      return {
        ok: false,
        mensagem: 'Operação bloqueada. O sistema precisa manter pelo menos 2 administradores ativos. ' +
          'Cadastre/ative outro ADMIN antes de desativar ou alterar o perfil de ' + email + '.'
      };
    }
  }

  sheet.getRange(linha, 1, 1, 8).setValues([[
    email, nomeUsuario, perfil, salt, senhaHash,
    dados.ativo === false ? 'NAO' : 'SIM', observacaoUsuario, trocarSenha
  ]]);
  const mudouPermissao = !existente || existente.perfil !== perfil || existente.ativo !== novoAtivo;
  const mudouSeguranca = mudouPermissao || dados.redefinirSenha === true;
  if (mudouSeguranca) incrementarVersaoSessaoUsuario_(email);
  else invalidarCacheUsuario_(email); // nome/observação propagam sem derrubar a sessão
  invalidarCacheSaude_();
  registrarLog_('Cadastro de usuário', admin.email + ' → ' + email + ' • ' + perfil +
    (mudouSeguranca ? ' • sessões anteriores revogadas' : ''));

  let avisoProtecao = '';
  if (mudouPermissao) {
    try {
      protegerAbasCalculadas_();
    } catch (e) {
      avisoProtecao = ' Usuário salvo, mas a proteção por perfil não pôde ser sincronizada automaticamente: ' + e.message;
      registrarLog_('Aviso proteção por perfil', email + ' • ' + e.message);
    }
  }
  return {
    ok: true, mensagem: (existente ? 'Usuário atualizado.' : 'Usuário criado.') + avisoProtecao,
    // Só devolvemos a senha quando o sistema a gerou. Se o ADMIN digitou, ela não
    // volta pelo servidor e nunca é gravada no Log/planilha em texto puro.
    senhaTemporaria: senhaDefinidaPeloAdmin ? '' : senhaTemporaria,
    senhaDefinidaPeloAdmin: senhaDefinidaPeloAdmin
  };
}

/** Gera uma sugestão de senha temporária para o ADMIN copiar/entregar ao usuário. */
function webGerarSenhaTemporaria(token) {
  exigirPerfilToken_(token, 'ADMIN');
  return { ok: true, senha: gerarSenhaTemporaria_() };
}

/** Exclui um usuário do cadastro interno com proteção contra perda de administração. */
function webExcluirUsuario(token, email, confirmacao) {
  const admin = autorizarContextoWeb_(token, 'ADMIN');
  const alvo = String(email || '').trim().toLowerCase();
  const confirma = String(confirmacao || '').trim().toLowerCase();
  if (!alvo || confirma !== alvo) {
    return { ok: false, mensagem: 'Confirmação inválida. Informe exatamente o e-mail do usuário que será excluído.' };
  }
  if (alvo === String(admin.email || '').trim().toLowerCase()) {
    return { ok: false, mensagem: 'Você não pode excluir a própria conta enquanto está conectado. Use outro ADMIN para essa operação.' };
  }

  const usuario = buscarUsuarioPorEmail_(alvo);
  if (!usuario) return { ok: false, mensagem: 'Usuário não encontrado.' };
  if (usuario.ativo && usuario.perfil === 'ADMIN' && listarAdminsAtivos_().length <= 2) {
    return { ok: false, mensagem: 'Operação bloqueada. O sistema precisa manter pelo menos 2 administradores ativos.' };
  }

  const sheet = aba_(ABAS.USUARIOS);
  const backupLinha = sheet.getRange(usuario.linha, 1, 1, 8).getValues()[0];
  incrementarVersaoSessaoUsuario_(alvo); // derruba sessões já emitidas
  sheet.deleteRow(usuario.linha);
  invalidarCacheUsuario_(alvo);
  invalidarCacheSaude_();

  try {
    protegerAbasCalculadas_();
  } catch (e) {
    // Se não conseguimos retirar o usuário das exceções de proteção, restaura o
    // cadastro para não deixar a ACL interna divergente das proteções reais.
    try {
      sheet.insertRowBefore(usuario.linha);
      sheet.getRange(usuario.linha, 1, 1, 8).setValues([backupLinha]);
      invalidarCacheUsuario_(alvo);
      protegerAbasCalculadas_();
    } catch (rollbackErro) {}
    registrarLog_('Falha ao excluir usuário', admin.email + ' → ' + alvo + ' • ' + e.message);
    return { ok: false, mensagem: 'A exclusão foi revertida porque as proteções não puderam ser sincronizadas: ' + e.message };
  }

  registrarLog_('Excluir usuário', admin.email + ' → ' + alvo + ' • ' + usuario.perfil);
  return {
    ok: true,
    mensagem: 'Usuário ' + alvo + ' excluído do sistema e removido das permissões internas. ' +
      'Se ele também tiver acesso ao arquivo pelo botão Compartilhar do Google Drive, remova esse compartilhamento separadamente.'
  };
}

// ==========================================================================
// 09_WebApp.gs
// ==========================================================================

/**
 * App da web: lancamento pelo celular, sem abrir a planilha.
 *
 * Publicacao: Implantar > Nova implantacao > Tipo "App da Web".
 *   Executar como .......: Eu (dono da planilha)
 *   Quem pode acessar ...: Somente pessoas da organizacao  <- IMPORTANTE
 *
 * Com "Executar como: eu", o código roda com a identidade do implantador.
 * Por isso nenhuma mutação confia em EffectiveUser: o App exige a sessão/token interno.
 * Mantenha o acesso da implantação restrito à organização; o login interno é uma camada adicional.
 *
 * Depois de qualquer alteracao no codigo, publique uma NOVA VERSAO da
 * implantacao; o link continua o mesmo.
 */

/** Telas que o app aceita como ponto de entrada (?p=...). */
const TELAS_WEB = ['inicio', 'lancar', 'lancamentos', 'bomba', 'consulta', 'relatorios', 'resumo', 'rateio',
  'orcamento', 'veiculos', 'fornecedores', 'centros', 'pendencias', 'depreciacao', 'paletes', 'ipva', 'fechamento',
  'saude', 'config', 'usuarios', 'log'];

function doGet(e) {
  const pedida = (e && e.parameter && e.parameter.p) || 'inicio';
  const template = HtmlService.createTemplateFromFile('App');
  template.paginaInicial = TELAS_WEB.indexOf(pedida) !== -1 ? pedida : 'inicio';

  return template.evaluate()
    .setTitle('Sistema de Frota')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** Verifica se o sistema já foi instalado (o app depende das abas de dados). */
function sistemaInstalado_() {
  try {
    const planilha = ss_();
    return [ABAS.PARAMETROS, ABAS.VEICULOS, ABAS.LANCAMENTOS]
      .every(function (nome) { return planilha.getSheetByName(nome) !== null; });
  } catch (erro) {
    return false;
  }
}

/** Estado inicial do app: período, listas e quem está usando. */
function dadosApp_() {
  exigirExecucaoLeitura_();
  if (!sistemaInstalado_()) {
    return {
      ok: false,
      mensagem: 'O sistema ainda não foi instalado nesta planilha. ' +
        'Abra a planilha e rode "🚚 Sistema de Frota → Instalar / atualizar sistema".',
    };
  }
  const base = dadosFormulario();
  base.ok = true;
  base.usuario = Session.getActiveUser().getEmail() || '';
  return base;
}

/** Estado inicial autenticado do Web App. */
function webDadosApp(token) {
  const sessao = exigirPerfilToken_(token, PERFIS_ACESSO);
  const base = dadosApp_();
  if (!base.ok) return base;
  base.usuario = sessao.email;
  base.nomeUsuario = sessao.nome;
  base.perfil = sessao.perfil;
  base.telas = sessao.telas;
  return base;
}

/** Metadados estáveis da abertura: formulário + filtros. */
function bootstrapMetaComCache_(forcar) {
  const cache = CacheService.getScriptCache();
  if (!forcar) {
    const bruto = cache.get(CACHE_BOOTSTRAP_META_);
    if (bruto) {
      try {
        ULTIMO_META_CACHE_HIT_ = true;
        return JSON.parse(bruto);
      } catch (e) {}
    }
  }

  ULTIMO_META_CACHE_HIT_ = false;
  if (!sistemaInstalado_()) {
    return { ok:false, mensagem:'O sistema ainda não foi instalado nesta planilha. Rode "Instalar / atualizar sistema".' };
  }
  const pacote = {
    ok: true,
    config: dadosFormulario(),
    filtros: { centros: listaCentros_(), categorias: listaCategorias_(),
      grupos: gruposFrota_().ordem }
  };
  try { cache.put(CACHE_BOOTSTRAP_META_, JSON.stringify(pacote), CACHE_BOOTSTRAP_META_SEGUNDOS_); } catch (e) {}
  return pacote;
}

function invalidarCacheBootstrap_() {
  try { CacheService.getScriptCache().remove(CACHE_BOOTSTRAP_META_); } catch (e) {}
}

/**
 * Carga inicial otimizada do Web App. Reúne sessão, formulário, filtros e, quando
 * a tela inicial é o dashboard, os indicadores em UMA única chamada cliente→servidor.
 */
function montarBootstrapParaSessao_(sessao, paginaInicial, diagnosticoBase) {
  const t0 = Date.now();
  if (PERFIS_ACESSO.indexOf(sessao.perfil) === -1) {
    return { ok: false, mensagem: 'Perfil de acesso inválido.' };
  }
  if (sessao.trocarSenha === true) {
    return { ok: true, trocarSenha: true, usuario: sessao };
  }

  const tMeta = Date.now();
  const meta = bootstrapMetaComCache_(false);
  const metaMs = Date.now() - tMeta;
  const metaCache = ULTIMO_META_CACHE_HIT_;
  if (!meta || !meta.ok) return meta;

  const inicial = String(paginaInicial || 'inicio');
  const tInicio = Date.now();
  const inicio = inicial === 'inicio' ? dadosInicioComCache_(false) : null;
  const inicioMs = Date.now() - tInicio;
  const base = diagnosticoBase || {};
  const totalMs = Number(base.tempoAnteriorMs || 0) + (Date.now() - t0);

  if (inicio) {
    inicio.tempoServidorMs = totalMs;
    inicio.diagnostico = {
      loginMs: base.loginMs == null ? null : Number(base.loginMs),
      loginCache: base.loginCache === true,
      sessaoMs: Number(base.sessaoMs || 0),
      metaMs: metaMs,
      inicioMs: inicioMs,
      usuarioCache: base.usuarioCache === true,
      metaCache: metaCache,
      dashboardCache: inicio.cacheHit === true
    };
  }

  return {
    ok: true,
    trocarSenha: false,
    usuario: sessao,
    config: meta.config,
    filtros: meta.filtros,
    inicio: inicio
  };
}

function webBootstrap(token, paginaInicial) {
  const t0 = Date.now();
  const tSessao = Date.now();
  const sessao = sessaoPorToken_(token);
  const sessaoMs = Date.now() - tSessao;
  return montarBootstrapParaSessao_(sessao, paginaInicial, {
    sessaoMs: sessaoMs,
    usuarioCache: ULTIMO_USUARIO_CACHE_HIT_,
    tempoAnteriorMs: Date.now() - t0
  });
}

/**
 * V4.2: autentica e devolve a carga inicial completa em UMA chamada cliente→servidor.
 * Evita o ciclo webLogin() -> resposta -> webBootstrap() que duplicava latência.
 */
function webLoginBootstrap(email, senha, paginaInicial) {
  const t0 = Date.now();
  const auth = autenticarUsuario_(email, senha);
  const loginMs = Date.now() - t0;
  const loginCache = ULTIMO_LOGIN_CACHE_HIT_;
  if (!auth.ok) return auth;

  const criada = criarSessaoWeb_(auth.usuario);
  if (criada.sessao.trocarSenha === true) {
    return { ok: true, token: criada.token, usuario: criada.sessao, trocarSenha: true };
  }

  const pacote = montarBootstrapParaSessao_(criada.sessao, paginaInicial, {
    loginMs: loginMs,
    loginCache: loginCache,
    sessaoMs: 0,
    usuarioCache: true,
    tempoAnteriorMs: Date.now() - t0
  });
  pacote.token = criada.token;
  return pacote;
}


/**
 * Tudo que a tela de lancamento precisa saber ao trocar de veiculo.
 *
 * Uma ida so: a ultima leitura (para a dica de KM) e se a loja do veiculo
 * lanca combustivel (para a lista de tipos). Duas chamadas seriam duas
 * execucoes novas do Apps Script, cada uma relendo a planilha do zero.
 */
function webContextoLancamento(token, placa) {
  exigirPerfilToken_(token, PERFIS_ACESSO);
  const resolvido = resolverVeiculo_(placa, false);
  if (!resolvido.ok) {
    return { ok: false, ultimaLeitura: null, permiteCombustivel: true, centro: '' };
  }
  const alvo = normalizaPlaca_(resolvido.veiculo.placa);
  const centro = classificacaoVeiculoAtual_(alvo).centro;
  const ritmo = ritmoDoVeiculo_(alvo);
  const teto = Number(paramOuPadrao_('KM_DIA_MAXIMO', 1500)) || 1500;
  return {
    ok: true,
    placa: resolvido.veiculo.placa,
    centro: centro,
    permiteCombustivel: centroPermiteCombustivel_(centro),
    ultimaLeitura: ultimaLeituraOdometro_(alvo),
    // Vai junto para a tela avisar ANTES de a pessoa clicar em gravar, sem
    // uma segunda ida. O servidor recalcula e recusa de qualquer jeito: a
    // tela avisa, o servidor e que barra.
    ritmoKmDia: {
      mediana: ritmo.mediana,
      amostras: ritmo.amostras,
      limite: ritmo.amostras >= 3
        ? Math.min(Math.max(ritmo.mediana * FATOR_KM_ALTO_, PISO_KM_DIA_), teto)
        : teto,
    },
  };
}

/** Liga/desliga o combustivel de uma loja. */
function webCentroCombustivel(token, nome, permite) {
  autorizarContextoWeb_(token, 'ADMIN');
  return definirCombustivelDoCentro_(nome, permite);
}

function definirCombustivelDoCentro_(nomeBruto, permite) {
  exigirExecucaoMutacao_();
  const alvo = normalizarCentroCusto_(nomeBruto);
  if (!alvo) return { ok: false, mensagem: 'Informe a loja.' };
  const sheet = aba_(ABAS.CENTROS);
  if (sheet.getLastRow() < 2) return { ok: false, mensagem: 'Nenhuma loja cadastrada.' };
  const n = sheet.getLastRow() - 1;
  const nomes = sheet.getRange(2, COL_CENTRO.NOME, n, 1).getValues();
  let linha = -1;
  for (let i = 0; i < n; i++) {
    if (chaveCentro_(nomes[i][0]) === chaveCentro_(alvo)) { linha = i + 2; break; }
  }
  if (linha === -1) return { ok: false, mensagem: 'Loja "' + alvo + '" não está cadastrada.' };
  const valor = permite ? 'SIM' : 'NAO';
  sheet.getRange(linha, COL_CENTRO.COMBUSTIVEL).setValue(valor);
  CENTROS_EXEC_CACHE_ = null;
  CENTROS_COMBUSTIVEL_EXEC_ = null;
  invalidarCacheInicio_();
  registrarLog_('Combustível por loja', alvo + ' = ' + valor);
  return {
    ok: true,
    centro: alvo,
    permite: !!permite,
    mensagem: permite
      ? 'A loja "' + alvo + '" voltou a lançar combustível.'
      : 'A loja "' + alvo + '" não lança mais combustível. Os veículos dela saem do ' +
        'cálculo de km/l; o que já foi lançado não muda.',
  };
}

/** APIs autenticadas para recursos legados usados também pela planilha. */
function webUltimoOdometro(token, placa) {
  exigirPerfilToken_(token, PERFIS_ACESSO);
  return ultimoOdometro(placa);
}

/**
 * As ULTIMAS N linhas de Lancamentos, sem ler a base inteira.
 *
 * O painel de abastecimentos precisa dos 30 ultimos de UM veiculo, e pagava
 * por 20 mil linhas x 15 colunas para isso: 300 mil celulas por abertura.
 * Como o lancamento e sempre acrescentado no fim, o recente esta no fim.
 *
 * Nao substitui `lerLancamentos_` nem alimenta o cache dele: quem precisa da
 * base inteira continua lendo a base inteira. Isto e uma JANELA, e quem usa
 * tem de saber lidar com ela — por isso devolve `completo`, dizendo se a
 * janela alcancou a primeira linha.
 */
function lerLancamentosRecentes_(quantasLinhas) {
  exigirExecucaoLeitura_();
  // Com a base inteira ja em memoria nesta execucao, nao ha o que economizar.
  if (LANCAMENTOS_EXEC_CACHE_) {
    return { linhas: LANCAMENTOS_EXEC_CACHE_, completo: true };
  }
  const n = quantidadeLancamentosReais_();
  if (n < 1) return { linhas: [], completo: true };
  const quantas = Math.max(1, Math.min(Number(quantasLinhas) || 0, n));
  const primeira = n - quantas + 2;          // +2: cabecalho e base 1
  const linhas = aba_(ABAS.LANCAMENTOS).getRange(primeira, 1, quantas, TOTAL_COL_LANC)
    .getValues()
    .map(function (linha, i) { linha.linhaPlanilha = primeira + i; return linha; })
    .filter(function (linha) { return linha[L_.PLACA]; });
  linhas.forEach(function (linha) {
    linha[L_.PERIODO] = mesCompetenciaDaData_(linha[L_.DATA]);
  });
  return { linhas: linhas, completo: quantas >= n };
}

/**
 * Degraus da janela do historico: tenta a menor, amplia so se faltar.
 *
 * A primeira tem de caber os 30 abastecimentos de UM veiculo numa frota
 * inteira intercalada. Com ~170 veiculos e ~8 abastecimentos por mes cada,
 * 30 abastecimentos de um deles cabem em cerca de 5 mil linhas. 8 mil da
 * folga; menor que isso, a janela amplia quase sempre e sai mais caro do
 * que ler a base de uma vez.
 */
const JANELAS_HISTORICO_ = [8000, 30000];

/**
 * Historico de abastecimentos de UM veiculo, no formato da tela antiga.
 *
 * Uma linha por abastecimento, com o odometro daquele dia, o percurso desde
 * o anterior, a media do tanque e o valor. E a tela que o operador precisa
 * ter na frente quando o KM que ele digitou e menor que o ultimo: sem ver a
 * sequencia, nao da para saber se o errado e o que ele tem na mao ou o que
 * esta gravado.
 *
 * Toda a base, nao so o periodo aberto: um KM menor costuma ser erro de
 * digitacao de semanas atras.
 *
 * O odometro vem do indice por placa+dia, que so devolve leitura quando ha
 * UMA no dia. Com duas, o sistema nao sabe qual e deste abastecimento e
 * devolve vazio — dizer "nao sei" e melhor que escolher uma e calcular um
 * percurso inventado em cima dela.
 */
function historicoAbastecimentos_(placa, limite, periodo) {
  const comecou = Date.now();
  const alvo = normalizaPlaca_(placa);
  if (!alvo) return { placa: '', linhas: [], totais: null, mensagem: 'Informe o veículo.' };

  // O recorte de datas tem um dono unico, compartilhado com os relatorios
  // (V4.38). Duas implementacoes seriam a chance de o relatorio cortar o dia
  // ao meio-dia e o historico a meia-noite, com os dois mostrando numeros
  // diferentes do mesmo periodo.
  const janela = intervaloDeDatas_(periodo);
  const de = janela.inicio;
  const ate = janela.fim;
  const temPeriodo = janela.ativo;
  // Com periodo, o limite sobe: quem escolheu um intervalo quer o intervalo,
  // nao os 30 mais recentes dele. O teto de 200 continua valendo.
  const quantos = Math.min(Math.max(Number(limite) || (temPeriodo ? 200 : 30), 1), 200);


  function doVeiculo(linhas) {
    return linhas.filter(function (l) {
      return TIPOS_COMBUSTIVEL.indexOf(String(l[L_.TIPO])) !== -1 &&
        normalizaPlaca_(l[L_.PLACA]) === alvo &&
        Object.prototype.toString.call(l[L_.DATA]) === '[object Date]' &&
        // Uma Date INVALIDA passa no toString acima. Ela nao da erro aqui:
        // quebra na serializacao da resposta, e o google.script.run some sem
        // chamar nem o sucesso nem a falha — a tela fica no "carregando" para
        // sempre. `ultimaLeituraOdometro_` ja checava isso; este lado nao.
        !isNaN(l[L_.DATA].getTime()) &&
        (!temPeriodo || janela.contem(l[L_.DATA]));
    });
  }

  /**
   * A janela ja alcancou o comeco do periodo pedido?
   *
   * Sem esta pergunta, um periodo antigo devolveria lista vazia em silencio:
   * a primeira janela e feita dos lancamentos MAIS RECENTES, e marco de 2024
   * simplesmente nao esta nela. "Nenhum abastecimento" quando existem e pior
   * que demorar.
   */
  function janelaAlcancou(linhas) {
    if (!de) return false;
    for (let i = 0; i < linhas.length; i++) {
      const d = linhas[i][L_.DATA];
      if (Object.prototype.toString.call(d) === '[object Date]' && !isNaN(d.getTime()) && d < de) {
        return true;
      }
    }
    return false;
  }

  // Tenta a janela menor primeiro. Amplia so quando nao achou abastecimentos
  // suficientes E a janela ainda nao chegou ao comeco da base — parar sem
  // essa segunda condicao devolveria lista curta para quem simplesmente tem
  // poucos abastecimentos.
  //
  // Procura `quantos + 1`: o mais antigo que VAI APARECER precisa do
  // anterior a ele para ter percurso. Sem essa folga, a primeira linha da
  // tela sairia sempre sem KM percorrido.
  let crus = [];
  let completo = false;
  let janelaUsada = 0;
  for (let i = 0; i < JANELAS_HISTORICO_.length; i++) {
    const janela = lerLancamentosRecentes_(JANELAS_HISTORICO_[i]);
    crus = doVeiculo(janela.linhas);
    completo = janela.completo;
    janelaUsada = janela.linhas.length;
    if (completo) break;
    // Com periodo: para quando a janela ja passou do inicio dele. Sem
    // periodo: quando ja achou o suficiente (com a folga do percurso).
    if (temPeriodo ? janelaAlcancou(janela.linhas) : crus.length > quantos) break;
  }

  const itens = crus.map(function (l) {
    const data = l[L_.DATA];
    // `kmDoDia_` e o dono da regra: devolve vazio quando ha mais de uma
    // leitura no dia. Reimplementar a consulta aqui era a chance de este
    // painel escolher uma leitura e calcular um percurso que nenhuma outra
    // tela do sistema reconheceria.
    const km = kmDoDia_(alvo, data);
    return {
      data: data,
      dataIso: isoDoDia_(data),
      dataBR: formatarData_(data),
      km: km === '' ? null : Number(km),
      litros: Number(l[L_.LITROS]) || 0,
      valor: Number(l[L_.VALOR]) || 0,
      documento: String(l[L_.DOCUMENTO] || ''),
      tipo: String(l[L_.TIPO] || ''),
      abastecimento: tipoAbastecimentoDe_(l[L_.TIPO], l[L_.TIPO_ABASTECIMENTO]),
      id: String(l[L_.ID] || ''),
    };
  }).sort(function (a, b) { return a.data - b.data; });

  // Percurso e media em ordem CRESCENTE, que e a unica em que "desde o
  // anterior" quer dizer alguma coisa. A exibicao inverte depois.
  let anterior = null;
  itens.forEach(function (i) {
    i.percurso = (i.km !== null && anterior !== null) ? i.km - anterior : null;
    i.media = (i.percurso !== null && i.litros > 0) ? i.percurso / i.litros : null;
    i.retrocedeu = i.percurso !== null && i.percurso < 0;
    if (i.km !== null) anterior = i.km;
  });

  const recentes = itens.slice(-quantos).reverse();
  // A Date crua ja serviu (ordenar e calcular percurso) e nao e lida por
  // ninguem na tela, que usa `dataBR` e `dataIso`. Tirar do payload encolhe
  // a resposta e fecha a porta da serializacao.
  recentes.forEach(function (i) { delete i.data; });
  // Os totais sao dos que APARECEM, como na tela antiga ("Média no
  // período"). Totalizar a base inteira obrigaria a le-la inteira — que e
  // justamente o que deixava o painel lento — e daria um numero que nao
  // fecha com nenhuma coluna da tela.
  const litros = recentes.reduce(function (t, i) { return t + i.litros; }, 0);
  const valor = recentes.reduce(function (t, i) { return t + i.valor; }, 0);
  const percurso = recentes.reduce(function (t, i) { return t + (i.percurso > 0 ? i.percurso : 0); }, 0);

  return {
    placa: String(placa || ''),
    linhas: recentes,
    // A media do periodo e percurso total / litros totais. Media das medias
    // daria outro numero: um abastecimento de 40 L pesaria igual a um de 500.
    totais: {
      abastecimentos: recentes.length,
      litros: litros,
      valor: valor,
      percurso: percurso,
      media: litros > 0 ? percurso / litros : 0,
      retrocessos: recentes.filter(function (i) { return i.retrocedeu; }).length,
      semLeitura: recentes.filter(function (i) { return i.km === null; }).length,
    },
    // Vai junto para a tela nao precisar de uma SEGUNDA chamada so para a
    // dica "última leitura". Cada google.script.run e uma execucao nova, que
    // rele a planilha do zero — o custo fixo da ida pesa mais que a conta.
    ultimaLeitura: ultimaLeituraOdometro_(alvo),
    // Vai na resposta para a tela poder dizer onde o tempo foi, em vez de o
    // usuario so ver "esta lento".
    diagnostico: {
      ms: Date.now() - comecou,
      lidos: crus.length,
      janela: janelaUsada,
      completo: completo,
    },
    periodo: {
      de: de ? isoDoDia_(de) : '',
      ate: ate ? isoDoDia_(ate) : '',
    },
    mensagem: recentes.length
      ? recentes.length + ' abastecimento(s) mostrado(s)' +
        (temPeriodo ? ' no período escolhido'
                    : (completo ? '' : ' • janela dos lançamentos mais recentes')) + '.'
      : (temPeriodo
        ? 'Nenhum abastecimento deste veículo no período escolhido.'
        : 'Nenhum abastecimento registrado para este veículo.'),
  };
}

function webHistoricoAbastecimentos(token, placa, limite, periodo) {
  exigirPerfilToken_(token, PERFIS_ACESSO);
  return historicoAbastecimentos_(placa, limite, periodo);
}

/**
 * Estorna um abastecimento: exclui o lancamento e a leitura de KM do dia.
 *
 * Reaproveita `excluirLancamento_`, que ja guarda a copia em "Lancamentos
 * Excluidos", recusa periodo fechado, devolve os litros ao tanque quando o
 * abastecimento era interno e remove a leitura de odometro do dia quando nao
 * ha duvida de qual e. Um caminho proprio aqui perderia um desses quatro.
 */
function webEstornarAbastecimento(token, id, justificativa, placa, periodo) {
  autorizarContextoWeb_(token, ['OPERADOR', 'ADMIN']);
  const r = excluirLancamento_(id, justificativa);
  // A tela recebe o historico JA sem a linha estornada: recarregar por fora
  // deixaria a janela entre as duas chamadas mostrando o que nao existe mais.
  // O periodo volta junto, senao o estorno jogaria a tela de volta para os 30
  // mais recentes e a pessoa perderia o filtro que tinha acabado de montar.
  if (r.ok) r.historico = historicoAbastecimentos_(placa, 0, periodo);
  return r;
}

function webUltimosLancamentos(token, quantidade) {
  exigirPerfilToken_(token, PERFIS_ACESSO);
  return ultimosLancamentos_(quantidade);
}

function webSalvarLancamento(token, dados) {
  autorizarContextoWeb_(token, ['OPERADOR', 'ADMIN']);
  const resposta = salvarLancamento_(dados);
  if (resposta && resposta.ok) invalidarCacheInicio_();
  return resposta;
}

/**
 * "Onde foi gravado?" pela tela. Quem opera pelo app da web nao tem o menu da
 * planilha a mao — e e justamente quem ve a mensagem "gravado" sem o
 * lancamento aparecer, porque o app pode estar escrevendo em outro arquivo.
 */
function webDiagnosticoGravacao(token, idProcurado) {
  autorizarContextoWeb_(token, ['OPERADOR', 'ADMIN']);
  const d = diagnosticoGravacao_(idProcurado);
  d.texto = textoDiagnosticoGravacao_(d);
  return d;
}

/** A lista de dado solto abaixo dos lançamentos (só ADMIN decide o que fazer). */
function webSobrasLancamentos(token) {
  autorizarContextoWeb_(token, ['ADMIN']);
  return sobrasAbaixoDosLancamentos_();
}

/** Últimos lançamentos gravados, para conferência rápida no celular. */
function ultimosLancamentos_(quantidade) {
  exigirExecucaoLeitura_();
  if (!sistemaInstalado_()) return [];
  const sheet = aba_(ABAS.LANCAMENTOS);
  const total = quantidadeLancamentosReais_();
  if (total < 1) return [];
  const solicitado = Math.max(1, Math.min(50, Math.floor(Number(quantidade || 8)) || 8));
  const quantas = Math.min(solicitado, total);
  const ultima = ultimaLinhaLancamentoReal_();
  return sheet.getRange(ultima - quantas + 1, 1, quantas, 5).getValues()
    .reverse()
    .map(function (linha) {
      return {
        data: linha[0] instanceof Date ? formatarData_(linha[0]) : String(linha[0]),
        placa: String(linha[1] || ''),
        tipo: String(linha[2] || ''),
        valor: Number(linha[4]) || 0,
      };
    });
}

/** Mostra a URL do app publicado (menu da planilha). */
function mostrarLinkDoApp() {
  if (!execucaoTemPlanilhaAtiva_()) throw new Error('Esta ação só funciona com a planilha aberta: use o menu 🚚 Sistema de Frota dentro da planilha (o botão Executar do editor não abre telas).');
  const url = ScriptApp.getService().getUrl();
  if (!url) {
    alerta_('App da web',
      'O app ainda não foi publicado.\n\n' +
      'No editor do Apps Script: Implantar → Nova implantação → tipo "App da Web".\n' +
      'Executar como: Eu.\n' +
      'Quem pode acessar: somente pessoas da sua organização.');
    return;
  }
  alerta_('App da web publicado',
    'O sistema completo roda neste link:\n\n' + url + '\n\n' +
    'Atalhos diretos para uma tela: acrescente ?p=lancar, ?p=relatorios, ' +
    '?p=consulta, ?p=fechamento…\n\n' +
    'Depois de alterar o código, publique uma nova versão da mesma implantação ' +
    'para o link continuar valendo.');
}

// ==========================================================================
// 10_RelatoriosAvancados.gs
// ==========================================================================

/**
 * Aba "Relatorios": um painel com seletor de relatorio + filtros.
 *
 * A logica: o script escreve UMA formula QUERY na linha 7, montada conforme a
 * selecao. O resultado continua sendo formula viva - muda um lancamento, o
 * relatorio acompanha - mas cada relatorio tem cabecalho, formato e largura
 * proprios, o que nao daria para fazer com uma formula generica.
 */

const CEL_TIPO = 'B3';
const CEL_CENTRO = 'D3';
const CEL_CATEGORIA = 'F3';
const CEL_VEICULO = 'H3';
const LINHA_RELATORIO = 7;

/**
 * Catalogo de relatorios.
 *   fonte .....: 'resumo' (1 linha por veiculo, periodo aberto) ou
 *                'lancamentos' (base completa, todos os meses)
 *   selecao ...: clausula "select" da QUERY
 *   ordem .....: clausula "order by"
 *   onde ......: filtro fixo do relatorio
 *   filtros ...: quais filtros da barra se aplicam
 *   colunas ...: [rotulo, formato, largura] de cada coluna do resultado
 */
const CATALOGO_RELATORIOS = {
  'Gerencial por Centro de Custo': {
    descricao: 'Todos os veículos agrupados por centro de custo, com o custo do período.',
    fonte: 'resumo',
    selecao: 'D, A, B, C, F, H, X, J, L, Q, O, R, S, V',
    onde: 'A is not null',
    ordem: 'D, V desc',
    filtros: ['centro', 'categoria', 'veiculoResumo'],
    colunas: [
      ['Centro de Custo', '@', 150],
      ['Placa / ID', '@', 105],
      ['Veículo', '@', 175],
      ['Categoria', '@', 150],
      ['Combustível', 'R$ #,##0.00', 115],
      ['Arla', 'R$ #,##0.00', 105],
      ['Gás', 'R$ #,##0.00', 100],
      ['Oficina', 'R$ #,##0.00', 110],
      ['Pneus', 'R$ #,##0.00', 105],
      ['Diária/Pedágio', 'R$ #,##0.00', 120],
      ['IPVA (1/12)', 'R$ #,##0.00', 115],
      ['Depreciação', 'R$ #,##0.00', 115],
      ['KM Rodado', '#,##0', 100],
      ['TOTAL', 'R$ #,##0.00', 125],
    ],
  },

  'Depreciação por veículo': {
    descricao: 'Uma linha por veículo: a loja a que ele pertence e o valor depreciado ' +
      'na competência. Ordenado por loja.',
    somenteApp: true,
    fonte: 'resumo',
    filtros: ['centro', 'categoria', 'veiculoResumo'],
    colunas: [
      ['Loja', '@', 150],
      ['Placa / ID', '@', 110],
      ['Veículo', '@', 220],
      ['Depreciação', 'R$ #,##0.00', 130],
    ],
  },

  'Relatório Operacional dos Veículos': {
    descricao: 'O relatório que vai para a contabilidade, no formato da planilha antiga: ' +
      'uma linha por veículo, todas as rubricas em colunas e o setor no fim. O IPVA não ' +
      'tem coluna: já vem embutido no valor da depreciação.',
    somenteApp: true,
    fonte: 'resumo',
    filtros: ['centro', 'categoria', 'veiculoResumo'],
    colunas: [
      ['Placa', '@', 100], ['Tipo', '@', 170],
      ['Comb. litros', '#,##0.000', 95], ['Comb. R$', 'R$ #,##0.00', 105], ['Tipo com.', '@', 70],
      ['Lubrif. litros', '#,##0.000', 95], ['Lubrif. R$', 'R$ #,##0.00', 105],
      ['Lavação/graxa R$', 'R$ #,##0.00', 115], ['Oficina R$', 'R$ #,##0.00', 105],
      ['Pneus R$', 'R$ #,##0.00', 100], ['Arla 32 R$', 'R$ #,##0.00', 100],
      ['Gás R$', 'R$ #,##0.00', 95], ['Emplacam. R$', 'R$ #,##0.00', 105],
      ['Multa R$', 'R$ #,##0.00', 95], ['Seguro R$', 'R$ #,##0.00', 100],
      ['Pedágio R$', 'R$ #,##0.00', 100], ['Veículo novo R$', 'R$ #,##0.00', 110],
      ['Depreciação R$', 'R$ #,##0.00', 115], ['KM rodado', '#,##0', 95],
      ['KM/litro', '#,##0.00', 85], ['R$ por KM', 'R$ #,##0.000', 95],
      ['TOTAL R$', 'R$ #,##0.00', 120], ['Setor', '@', 140],
    ],
  },

  'Despesas por veículo (exceto depreciação)': {
    descricao: 'Todo o gasto do veículo na competência menos a depreciação. O IPVA ' +
      'não entra: já vem embutido no valor da depreciação. É a seção 2 do documento ' +
      'do fechamento.',
    somenteApp: true,
    fonte: 'resumo',
    filtros: ['centro', 'categoria', 'veiculoResumo'],
    colunas: [
      ['Loja', '@', 150],
      ['Placa / ID', '@', 110],
      ['Veículo', '@', 180],
      ['Categoria', '@', 130],
      ['Combustível', 'R$ #,##0.00', 120],
      ['Oficina', 'R$ #,##0.00', 115],
      ['Pneus', 'R$ #,##0.00', 110],
      ['Outros', 'R$ #,##0.00', 110],
      ['Despesa', 'R$ #,##0.00', 125],
    ],
  },

  'Manutenção por veículo': {
    descricao: 'Oficina e pneus de cada veículo na competência, com a loja a que ele ' +
      'pertence. Ordenado por loja e, dentro dela, do maior gasto para o menor.',
    somenteApp: true,
    fonte: 'resumo',
    filtros: ['centro', 'categoria', 'veiculoResumo'],
    colunas: [
      ['Loja', '@', 150],
      ['Placa / ID', '@', 110],
      ['Veículo', '@', 190],
      ['Categoria', '@', 140],
      ['Oficina', 'R$ #,##0.00', 120],
      ['Pneus', 'R$ #,##0.00', 115],
      ['Manutenção', 'R$ #,##0.00', 130],
    ],
  },

  'Depreciação por loja': {
    descricao: 'Quanto de depreciação cada loja carrega no período. O veículo já é ' +
      'vinculado à loja pelo centro de custo do cadastro.',
    somenteApp: true,
    fonte: 'resumo',
    filtros: ['centro', 'categoria', 'veiculoResumo'],
    colunas: [
      ['Centro de Custo', '@', 180],
      ['Veículos', '#,##0', 90],
      ['Depreciação', 'R$ #,##0.00', 130],
      ['% do total', '0.00"%"', 100],
    ],
  },

  'Custo por palete': {
    descricao: 'Quantos paletes cada loja recebeu na competência e quanto custou a frota ' +
      'própria dela, para chegar ao R$ por palete. É o número que se compara com o frete ' +
      'de terceiro da mesma loja.',
    somenteApp: true,
    fonte: 'resumo',
    filtros: ['centro', 'categoria', 'veiculoResumo'],
    colunas: [
      ['Centro de Custo', '@', 180],
      ['Paletes', '#,##0', 90],
      ['Frota própria', '#,##0', 105],
      ['Terceiros', '#,##0', 95],
      ['Custo da frota própria', 'R$ #,##0.00', 160],
      ['R$ / palete próprio', 'R$ #,##0.000', 140],
      ['% dos paletes', '0.00"%"', 105],
    ],
  },

  'Manutenção por loja': {
    descricao: 'Oficina e pneus de cada veículo, agrupados pela loja a que ele pertence. ' +
      'Mostra qual veículo puxa a manutenção de cada loja.',
    somenteApp: true,
    fonte: 'resumo',
    filtros: ['centro', 'categoria', 'veiculoResumo'],
    colunas: [
      ['Centro de Custo', '@', 160],
      ['Placa / ID', '@', 105],
      ['Veículo', '@', 175],
      ['Categoria', '@', 140],
      ['Oficina', 'R$ #,##0.00', 115],
      ['Pneus', 'R$ #,##0.00', 110],
      ['Manutenção', 'R$ #,##0.00', 125],
      ['% da loja', '0.00"%"', 100],
    ],
  },

  'Manutenção — oficina e pneus': {
    descricao: 'Quem está consumindo manutenção, do maior para o menor.',
    fonte: 'resumo',
    selecao: 'A, B, C, D, J, L, J+L, O, S, V',
    onde: 'J+L > 0',
    ordem: 'J+L desc',
    filtros: ['centro', 'categoria', 'veiculoResumo'],
    colunas: [
      ['Placa / ID', '@', 105],
      ['Veículo', '@', 175],
      ['Categoria', '@', 150],
      ['Centro de Custo', '@', 150],
      ['Oficina', 'R$ #,##0.00', 115],
      ['Pneus', 'R$ #,##0.00', 110],
      ['Manutenção total', 'R$ #,##0.00', 135],
      ['IPVA (1/12)', 'R$ #,##0.00', 115],
      ['KM Rodado', '#,##0', 100],
      ['Custo total', 'R$ #,##0.00', 125],
    ],
  },

  'Extrato do tanque': {
    descricao: 'Quantos litros foram dados BAIXA do estoque no período, com saldo inicial, ' +
      'cargas recebidas, aferições e saldo final. Dia a dia, com o saldo ao fim de cada dia. ' +
      'Baixa é o abastecimento interno do veículo — compra feita fora não passa pelo tanque.',
    fonte: 'lancamentos',
    filtros: [],
    colunas: [
      ['Produto', '@', 130], ['Saldo inicial (L)', '#,##0.0', 125],
      ['Entrou (L)', '#,##0.0', 110], ['Baixa do estoque (L)', '#,##0.0', 145],
      ['Ajustes (L)', '#,##0.0', 110], ['Saldo final (L)', '#,##0.0', 120],
      ['Valor em estoque', 'R$ #,##0.00', 130],
    ],
    somenteApp: true,
  },

  'Aferições de estoque do tanque': {
    descricao: 'Cada medição do tanque que corrigiu o saldo: data, produto, diferença em ' +
      'litros, valor e a justificativa de quem fez.',
    fonte: 'lancamentos',
    filtros: [],
    colunas: [
      ['Data', 'dd/mm/yyyy', 95], ['Produto', '@', 130], ['Diferença (L)', '#,##0.0', 115],
      ['Valor', 'R$ #,##0.00', 115], ['Quem fez e por quê', '@', 320],
    ],
    somenteApp: true,
  },

  'Diesel por mês e por semana': {
    descricao: 'Mês a mês (e, abaixo, semana a semana) quantos litros de diesel a frota ' +
      'consumiu, quanto custou, o preço médio pago e quanto variou em relação ao período ' +
      'anterior. Abastecimento interno é diesel por construção (sai do tanque); externo ' +
      'entra pelo campo Combustível do veículo, e veículo sem o campo preenchido é ' +
      'contado como diesel — o relatório diz quantos litros são esses.',
    fonte: 'lancamentos',
    filtros: ['centroLancamento', 'categoriaLancamento', 'veiculoLancamento'],
    colunas: [
      ['Mês', '@', 175], ['Litros', '#,##0.0', 110], ['Gasto R$', 'R$ #,##0.00', 125],
      ['Preço médio R$/L', 'R$ #,##0.000', 130], ['Variação de litros', '#,##0.00"%"', 120],
      ['Do tanque (L)', '#,##0.0', 115], ['Comprado fora (L)', '#,##0.0', 130],
      ['Abastecimentos', '#,##0', 115],
    ],
    // Calculado em codigo (agrupa por semana e por competencia): nao ha
    // formula QUERY que monte isso na aba Relatorios.
    somenteApp: true,
  },

  'Veículos sem lançamento no período': {
    descricao: 'Os veículos ATIVOS que não tiveram nenhum lançamento no período, com a ' +
      'data do último lançamento que tiveram e há quantos dias estão parados. É a lista ' +
      'para decidir o que inativar — e para achar o veículo que está rodando e ninguém ' +
      'está lançando. Abaixo, o contrário: veículo INATIVO que teve lançamento no ' +
      'período, que é inconsistência de cadastro.',
    somenteApp: true,
    fonte: 'lancamentos',
    filtros: ['centroLancamento', 'categoriaLancamento', 'veiculoLancamento'],
    colunas: [
      ['Placa / ID', '@', 110], ['Veículo', '@', 220], ['Categoria', '@', 150],
      ['Loja', '@', 150], ['Último lançamento', 'dd/mm/yyyy', 120],
      ['Dias sem lançar', '#,##0', 110], ['Último tipo', '@', 170],
    ],
  },

  'Frota de transporte (fixo x variável)': {
    descricao: 'Só a frota de transporte — cavalo mecânico, carreta e truck: custo fixo e ' +
      'variável, por natureza, por veículo e por CONJUNTO (cavalo + as carretas vinculadas ' +
      'a ele), com KM, litros, km/L e R$/km. O KM do conjunto é o do cavalo, porque carreta ' +
      'não tem odômetro. Direto e indireto não são separados: hoje todo lançamento tem ' +
      'placa, então todo custo aqui é direto. Imobilizado (Oficina Ativo, Plotagem, Carro ' +
      'Novo) fica fora do custo, como no Resumo, e sai listado à parte.',
    somenteApp: true,
    fonte: 'lancamentos',
    filtros: ['centroLancamento', 'categoriaLancamento', 'veiculoLancamento'],
    colunas: [
      ['Classificação', '@', 240], ['R$', 'R$ #,##0.00', 130],
      ['% do custo', '#,##0.00"%"', 110], ['R$/km', 'R$ #,##0.000', 110],
    ],
  },

  'Combustível lançado por veículo': {
    descricao: 'Cada abastecimento lançado: data, nota, litros, valor e o preço do litro ' +
      'daquele abastecimento, mais o consolidado de litros e valor por veículo. Usa toda ' +
      'a base. O consolidado sai também na planilha e no PDF (V4.37).',
    somenteApp: true,
    fonte: 'lancamentos',
    filtros: ['centroLancamento', 'categoriaLancamento', 'veiculoLancamento'],
    colunas: [
      ['Data', 'dd/mm/yyyy', 95], ['Placa', '@', 100], ['Patrimônio', '@', 110],
      ['Veículo', '@', 180], ['Tipo', '@', 150], ['Abastecimento', '@', 110],
      ['NF / Documento', '@', 140], ['Litros', '#,##0.000', 95],
      ['Valor', 'R$ #,##0.00', 110], ['R$ / litro', 'R$ #,##0.000', 100],
      ['Centro de Custo', '@', 150], ['ID Lançamento', '@', 160],
    ],
  },

  'Abastecimento e consumo': {
    descricao: 'Litros, preço médio pago por litro e km/litro de cada veículo.',
    fonte: 'resumo',
    selecao: 'A, B, C, E, F, F/E, S, T, U, O',
    onde: 'E > 0',
    ordem: 'F desc',
    filtros: ['centro', 'categoria', 'veiculoResumo'],
    colunas: [
      ['Placa / ID', '@', 105],
      ['Veículo', '@', 175],
      ['Categoria', '@', 150],
      ['Litros', '#,##0.000', 105],
      ['Valor gasto', 'R$ #,##0.00', 125],
      ['Preço médio/litro', 'R$ #,##0.000', 140],
      ['KM Rodado', '#,##0', 100],
      ['KM por litro', '#,##0.00', 115],
      ['R$ por KM', 'R$ #,##0.000', 110],
      ['IPVA (1/12)', 'R$ #,##0.00', 115],
    ],
  },

  'Ranking de custo por KM': {
    descricao: 'Do mais caro para o mais barato por quilômetro rodado.',
    fonte: 'resumo',
    selecao: 'A, B, C, D, S, O, V, U',
    onde: 'S > 0',
    ordem: 'U desc',
    filtros: ['centro', 'categoria', 'veiculoResumo'],
    colunas: [
      ['Placa / ID', '@', 105],
      ['Veículo', '@', 175],
      ['Categoria', '@', 150],
      ['Centro de Custo', '@', 150],
      ['KM Rodado', '#,##0', 105],
      ['IPVA (1/12)', 'R$ #,##0.00', 115],
      ['Custo total', 'R$ #,##0.00', 125],
      ['R$ por KM', 'R$ #,##0.000', 115],
    ],
  },

  'IPVA por veículo': {
    descricao: 'Valor anual do cadastro e o um doze avos que entra no período. ' +
      'Veículo sem IPVA cadastrado não aparece aqui nem soma no mapa.',
    fonte: 'resumo',
    selecao: 'A, B, C, D, O, O*12, V',
    onde: 'O > 0',
    ordem: 'O desc',
    filtros: ['centro', 'categoria', 'veiculoResumo'],
    colunas: [
      ['Placa / ID', '@', 105],
      ['Veículo', '@', 175],
      ['Categoria', '@', 150],
      ['Centro de Custo', '@', 150],
      ['IPVA no período (1/12)', 'R$ #,##0.00', 165],
      ['IPVA anual', 'R$ #,##0.00', 125],
      ['Custo total do veículo', 'R$ #,##0.00', 165],
    ],
  },

  'Manutenção realizada por veículo': {
    descricao: 'Histórico de manutenção: cada serviço, a natureza e a peça trocada, ' +
      'agrupado por veículo. Usa toda a base, não só o período aberto.',
    fonte: 'lancamentos',
    selecao: 'B, A, C, L, M, N, F, E',
    onde: "C contains 'Oficina' or C = 'Pneus'",
    ordem: 'B, A desc',
    filtros: ['centroLancamento', 'categoriaLancamento', 'veiculoLancamento'],
    colunas: [
      ['Placa / ID', '@', 105], ['Data', 'dd/mm/yyyy', 100],
      ['Tipo de Despesa', '@', 170], ['Serviço / Natureza', '@', 190],
      ['Peça ou serviço realizado', '@', 320], ['Fornecedor', '@', 190],
      ['NF / OS', '@', 150], ['Valor', 'R$ #,##0.00', 120],
    ],
  },

  'Manutenção em oficina por veículo': {
    descricao: 'Só serviços de oficina, sem pneus: mão de obra e peça, agrupado por ' +
      'veículo. Usa toda a base. O pneu domina o valor e distorce a leitura de oficina.',
    fonte: 'lancamentos',
    selecao: 'B, A, C, L, M, N, F, E',
    onde: "C contains 'Oficina'",
    ordem: 'B, A desc',
    filtros: ['centroLancamento', 'categoriaLancamento', 'veiculoLancamento'],
    colunas: [
      ['Placa / ID', '@', 105], ['Data', 'dd/mm/yyyy', 100],
      ['Tipo de Despesa', '@', 170], ['Serviço / Natureza', '@', 190],
      ['Peça ou serviço realizado', '@', 320], ['Fornecedor', '@', 190],
      ['NF / OS', '@', 150], ['Valor', 'R$ #,##0.00', 120],
    ],
  },

  'Histórico de KM por veículo': {
    descricao: 'Todas as leituras de odômetro, com o que rodou desde a anterior, ' +
      'em quantos dias e a média diária. Marca leitura menor que a anterior. ' +
      'Usa toda a base. Só no app: os cálculos entre linhas não cabem numa QUERY.',
    somenteApp: true,
    fonte: 'lancamentos',
    filtros: ['centroLancamento', 'categoriaLancamento', 'veiculoLancamento'],
    colunas: [],
  },

  'Buscar peça ou serviço (garantia)': {
    descricao: 'Procura uma peça ou serviço em toda a base e devolve a NF, a data e ' +
      'há quantos dias foi feito — para acionar garantia. Só no app; a versão da ' +
      'planilha não tem campo de busca.',
    somenteApp: true,
    fonte: 'lancamentos',
    filtros: ['centroLancamento', 'categoriaLancamento', 'veiculoLancamento', 'termo'],
    colunas: [],
  },

  'Evolução mensal por natureza': {
    descricao: 'Um mês por linha, um tipo de despesa por coluna. Usa toda a base ' +
      '(só custo operacional: não entram imobilizado nem os fixos de cadastro).',
    fonte: 'lancamentos',
    selecao: 'J, sum(E)',
    onde: "J is not null and C <> 'Oficina Ativo' and C <> 'Plotagem'",
    agrupamento: 'group by J pivot C',
    ordem: 'J',
    filtros: ['veiculoLancamento'],
    colunas: [['Período', '@', 110]],
    colunaPadrao: ['R$ #,##0.00', 135],
  },

  'Evolução mensal por centro de custo': {
    descricao: 'Um mês por linha, um centro de custo por coluna. Usa toda a base ' +
      '(só custo operacional: não entram imobilizado nem os fixos de cadastro).',
    fonte: 'lancamentos',
    selecao: 'J, sum(E)',
    onde: "J is not null and C <> 'Oficina Ativo' and C <> 'Plotagem'",
    agrupamento: 'group by J pivot H',
    ordem: 'J',
    filtros: ['veiculoLancamento'],
    colunas: [['Período', '@', 110]],
    colunaPadrao: ['R$ #,##0.00', 135],
  },

  'Detalhamento de oficina por veículo': {
    descricao: 'Peças e serviços de oficina linha a linha, com NF/OS, data, valor e classificação da manutenção.',
    fonte: 'lancamentos',
    selecao: 'A, B, C, L, M, N, F, E, H, I, K',
    onde: "A >= date \"INICIO\" and A <= date \"FIM\" and C contains 'Oficina'",
    ordem: 'A desc',
    filtros: ['centroLancamento', 'categoriaLancamento', 'veiculoLancamento'],
    colunas: [
      ['Data', 'dd/mm/yyyy', 100], ['Placa / ID', '@', 105], ['Tipo de Despesa', '@', 170],
      ['Natureza da Oficina', '@', 190], ['Detalhe da Peça / Serviço', '@', 300],
      ['Fornecedor', '@', 190],
      ['NF / Documento / OS', '@', 150], ['Valor', 'R$ #,##0.00', 120],
      ['Centro de Custo', '@', 150], ['Categoria', '@', 140], ['ID Lançamento', '@', 160],
    ],
  },

  'Ativos do período (Oficina Ativo e Plotagem)': {
    descricao: 'Gastos classificados como ativo/imobilizado no período aberto: Oficina Ativo e Plotagem. ' +
      'Aparecem no Resumo, mas não somam no custo operacional.',
    fonte: 'lancamentos',
    selecao: 'A, B, C, M, N, F, E, H, I, K',
    onde: "A >= date \"INICIO\" and A <= date \"FIM\" and (C = 'Oficina Ativo' or C = 'Plotagem')",
    ordem: 'A desc',
    filtros: ['centroLancamento', 'categoriaLancamento', 'veiculoLancamento'],
    colunas: [
      ['Data', 'dd/mm/yyyy', 100], ['Placa / ID', '@', 105], ['Tipo de Despesa', '@', 150],
      ['Detalhe', '@', 280], ['Fornecedor', '@', 180], ['NF / Documento', '@', 140],
      ['Valor', 'R$ #,##0.00', 120], ['Centro de Custo', '@', 150], ['Categoria', '@', 140],
      ['ID Lançamento', '@', 160],
    ],
  },

  'Extrato de lançamentos do período': {
    descricao: 'Linha a linha, tudo que foi lançado no período aberto, incluindo NF e detalhamento de oficina.',
    fonte: 'lancamentos',
    selecao: 'A, B, I, C, L, M, N, D, E, H, F, K',
    onde: 'A >= date "INICIO" and A <= date "FIM"',
    ordem: 'A desc',
    filtros: ['centroLancamento', 'categoriaLancamento', 'veiculoLancamento'],
    colunas: [
      ['Data', 'dd/mm/yyyy', 100], ['Placa / ID', '@', 105], ['Categoria', '@', 150],
      ['Tipo de Despesa', '@', 180], ['Natureza da Oficina', '@', 190],
      ['Detalhe da Peça / Serviço', '@', 300], ['Fornecedor', '@', 190],
      ['Litros', '#,##0.000', 100],
      ['Valor', 'R$ #,##0.00', 120], ['Centro de Custo', '@', 150],
      ['NF / Documento / OS', '@', 150], ['ID Lançamento', '@', 160],
    ],
  },
};

const TIPOS_RELATORIO = Object.keys(CATALOGO_RELATORIOS);

/**
 * Relatorios que a ABA "Relatorios" consegue montar.
 *
 * A busca por peca depende de um campo de texto livre, e a aba monta UMA formula
 * QUERY a partir de um seletor — nao ha onde digitar o termo. Oferecer o item la
 * so entregaria um relatorio vazio sem explicacao.
 */
const TIPOS_RELATORIO_PLANILHA = TIPOS_RELATORIO.filter(function (tipo) {
  return CATALOGO_RELATORIOS[tipo].somenteApp !== true;
});

/** Monta a aba Relatórios (painel + primeiro relatório). */
function montarCentralRelatorios_() {
  exigirExecucaoMutacao_();
  const sheet = aba_(ABAS.RELATORIOS, true);
  const tipoAtual = sheet.getRange(CEL_TIPO).getValue();
  const centroAtual = sheet.getRange(CEL_CENTRO).getValue();
  const categoriaAtual = sheet.getRange(CEL_CATEGORIA).getValue();
  const veiculoAtual = sheet.getRange(CEL_VEICULO).getDisplayValue();

  removerFiltro_(sheet);
  sheet.getRange(1, 1, 5, 20).breakApart();
  sheet.clear();
  sheet.clearConditionalFormatRules();
  sheet.setHiddenGridlines(true);
  garantirLinhas_(sheet, 3000);
  garantirColunas_(sheet, 60);

  sheet.getRange('A1:K1').merge()
    .setFormula(fx_('="CENTRAL DE RELATÓRIOS   |   "&PARAM_EMPRESA&"   |   período "&' +
      dataBR_('PERIODO_INI') + '&" a "&' + dataBR_('PERIODO_FIM')))
    .setBackground(CORES.LARANJA).setFontColor(CORES.TEXTO_CLARO)
    .setFontWeight('bold').setFontSize(13).setVerticalAlignment('middle');
  sheet.setRowHeight(1, 34);

  // ----- barra de seleção
  sheet.getRange('A3').setValue('Relatório:').setFontWeight('bold')
    .setHorizontalAlignment('right');
  sheet.getRange('C3').setValue('Centro:').setFontWeight('bold')
    .setHorizontalAlignment('right');
  sheet.getRange('E3').setValue('Categoria:').setFontWeight('bold')
    .setHorizontalAlignment('right');
  sheet.getRange('G3').setValue('Veículo:').setFontWeight('bold')
    .setHorizontalAlignment('right');

  const celulaTipo = sheet.getRange(CEL_TIPO);
  celulaTipo.setDataValidation(
    SpreadsheetApp.newDataValidation()
      .requireValueInList(TIPOS_RELATORIO_PLANILHA, true)
      .setAllowInvalid(false).build());
  celulaTipo.setValue(
    TIPOS_RELATORIO_PLANILHA.indexOf(tipoAtual) !== -1 ? tipoAtual : TIPOS_RELATORIO_PLANILHA[0]);

  const centros = ['TODOS'].concat(listaCentros_());
  const categorias = ['TODAS'].concat(listaCategorias_());
  sheet.getRange(CEL_CENTRO).setDataValidation(
    SpreadsheetApp.newDataValidation()
      .requireValueInList(centros, true).setAllowInvalid(false).build());
  sheet.getRange(CEL_CENTRO).setValue(
    centros.indexOf(centroAtual) !== -1 ? centroAtual : 'TODOS');
  sheet.getRange(CEL_CATEGORIA).setDataValidation(
    SpreadsheetApp.newDataValidation()
      .requireValueInList(categorias, true).setAllowInvalid(false).build());
  sheet.getRange(CEL_CATEGORIA).setValue(
    categorias.indexOf(categoriaAtual) !== -1 ? categoriaAtual : 'TODAS');

  const veiculosFiltro = ['TODOS'];
  opcoesVeiculos_(false).forEach(function(v) {
    veiculosFiltro.push(v.placa);
    if (v.patrimonio) veiculosFiltro.push(v.patrimonio);
  });
  sheet.getRange(CEL_VEICULO).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(veiculosFiltro, true)
      .setAllowInvalid(true).setHelpText('Selecione/digite a placa ou o Código Patrimônio.').build());
  sheet.getRange(CEL_VEICULO).setValue(veiculoAtual && veiculoAtual !== '' ? veiculoAtual : 'TODOS');

  [CEL_TIPO, CEL_CENTRO, CEL_CATEGORIA, CEL_VEICULO].forEach(function (cel) {
    sheet.getRange(cel).setBackground(CORES.AMARELO).setFontWeight('bold')
      .setBorder(true, true, true, true, false, false, CORES.LARANJA,
        SpreadsheetApp.BorderStyle.SOLID);
  });
  sheet.setRowHeight(3, 28);

  sheet.getRange('A5:K5').merge().setFontStyle('italic').setFontColor('#555555');

  [110, 200, 80, 170, 90, 160, 130, 130, 130, 130, 130]
    .forEach(function (largura, i) { sheet.setColumnWidth(i + 1, largura); });

  aplicarRelatorio_();
  sheet.setFrozenRows(LINHA_RELATORIO);
  return sheet;
}

/** Escreve a fórmula do relatório selecionado e ajusta cabeçalho e formatos. */
function aplicarRelatorio_() {
  exigirExecucaoMutacao_();
  const sheet = aba_(ABAS.RELATORIOS);
  const tipo = String(sheet.getRange(CEL_TIPO).getValue());
  const config = CATALOGO_RELATORIOS[tipo];
  if (!config) return;

  const centro = String(sheet.getRange(CEL_CENTRO).getValue() || 'TODOS');
  const categoria = String(sheet.getRange(CEL_CATEGORIA).getValue() || 'TODAS');
  const entradaVeiculo = String(sheet.getRange(CEL_VEICULO).getDisplayValue() || 'TODOS').trim();
  let placaFiltro = null;
  if (entradaVeiculo && entradaVeiculo !== 'TODOS') {
    const rv = resolverVeiculo_(entradaVeiculo, false);
    if (!rv.ok) {
      sheet.getRange('A5').setValue(rv.mensagem || 'Veículo não encontrado.');
      sheet.getRange(LINHA_RELATORIO, 1).setValue('Nenhum resultado: veículo não identificado.');
      return sheet;
    }
    placaFiltro = normalizaPlaca_(rv.veiculo.placa);
  }

  // limpa o resultado anterior (a QUERY vive na primeira célula e expande sozinha)
  sheet.getRange(LINHA_RELATORIO, 1, sheet.getMaxRows() - LINHA_RELATORIO + 1,
    sheet.getMaxColumns()).clearContent();

  sheet.getRange('A5').setValue(config.descricao +
    (config.fonte === 'lancamentos' ? '  •  fonte: base completa de lançamentos'
      : '  •  fonte: Resumo do período aberto'));

  const filtros = [];
  (config.filtros || []).forEach(function (nome) {
    if (nome === 'centro' && centro !== 'TODOS') filtros.push("D = '" + centro.replace(/'/g, '') + "'");
    if (nome === 'categoria' && categoria !== 'TODAS') filtros.push("C = '" + categoria.replace(/'/g, '') + "'");
    // V4.8: em Lançamentos o Centro é H e a Categoria é I (J é o Período). As letras
    // antigas vinham do layout com a coluna Setor e filtravam a coluna errada.
    if (nome === 'centroLancamento' && centro !== 'TODOS') {
      filtros.push(letraColuna_(COL_LANC.CENTRO) + " = '" + centro.replace(/'/g, '') + "'");
    }
    if (nome === 'categoriaLancamento' && categoria !== 'TODAS') {
      filtros.push(letraColuna_(COL_LANC.CATEGORIA) + " = '" + categoria.replace(/'/g, '') + "'");
    }
    if (nome === 'veiculoResumo' && placaFiltro) filtros.push("A = '" + placaFiltro + "'");
    if (nome === 'veiculoLancamento' && placaFiltro) filtros.push("B = '" + placaFiltro + "'");
  });

  let onde = config.onde || '';
  if (onde.indexOf('date "INICIO"') !== -1) {
    onde = onde
      .replace('date "INICIO"', 'date \'"&' + dataIso_('PERIODO_INI') + '&"\'')
      // V4.8: "< dia seguinte" em vez de "<= último dia". A data do lançamento tem hora
      // (08:00/12:00), e "<= date 25/09" excluía tudo que foi lançado no dia 25 —
      // inclusive a depreciação, que é sempre gravada no último dia.
      .replace('<= date "FIM"', '< date \'"&' + dataIso_('(PERIODO_FIM+1)') + '&"\'');
  }
  if (filtros.length) {
    onde = onde ? onde + ' and ' + filtros.join(' and ') : filtros.join(' and ');
  }

  // Faixas derivadas do schema: literais aqui foram a origem do desalinhamento
  // toda vez que uma coluna nova entrou.
  const intervalo = config.fonte === 'resumo'
    ? ref_(ABAS.RESUMO) + '!$A$4:$' + letraColuna_(TOTAL_COL_RESUMO)
    : ref_(ABAS.LANCAMENTOS) + '!$A$2:$' + letraColuna_(TOTAL_COL_LANC);

  const partes = ['select ' + config.selecao];
  if (onde) partes.push('where ' + onde);
  if (config.agrupamento) partes.push(config.agrupamento);
  if (config.ordem) partes.push('order by ' + config.ordem);

  // Os títulos entram como "label" da própria QUERY: assim o cabeçalho é gerado
  // pela fórmula e nenhuma célula precisa ser sobrescrita por cima dela.
  const rotulos = config.colunas.map(function (coluna, i) {
    const campo = campoDaSelecao_(config.selecao, i);
    return campo ? campo + " '" + coluna[0].replace(/'/g, '') + "'" : null;
  }).filter(function (rotulo) { return rotulo !== null; });
  if (rotulos.length) partes.push('label ' + rotulos.join(', '));

  const formula = '=IFERROR(QUERY(' + intervalo + ',"' + partes.join(' ') + '",0),' +
    '"Nenhum resultado para os filtros selecionados.")';
  sheet.getRange(LINHA_RELATORIO, 1).setFormula(fx_(formula));
  SpreadsheetApp.flush();

  escreverCabecalhoRelatorio_(sheet, config);
  return sheet;
}

/**
 * A QUERY já devolve uma linha de cabeçalho; ela é sobrescrita com os rótulos
 * do catálogo (mais legíveis) e recebe os formatos de cada coluna.
 */
function escreverCabecalhoRelatorio_(sheet, config) {
  exigirExecucaoMutacao_();
  const largura = sheet.getLastColumn();
  const linhas = Math.max(sheet.getLastRow() - LINHA_RELATORIO, 1);

  // formato padrão para relatórios com número de colunas variável (pivot)
  for (let c = 1; c <= largura; c++) {
    const coluna = config.colunas[c - 1];
    const formato = coluna ? coluna[1] : (config.colunaPadrao || ['@', 130])[0];
    const largCol = coluna ? coluna[2] : (config.colunaPadrao || ['@', 130])[1];
    sheet.getRange(LINHA_RELATORIO + 1, c, linhas, 1).setNumberFormat(formato);
    sheet.setColumnWidth(c, largCol);
  }
  const cabecalho = sheet.getRange(LINHA_RELATORIO, 1, 1, largura);
  estilizarCabecalho_(cabecalho);
  sheet.setRowHeight(LINHA_RELATORIO, 30);

  // zebrado leve, para leitura em tela cheia
  sheet.clearConditionalFormatRules();
  sheet.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied(fx_('=ISEVEN(ROW())'))
      .setBackground('#FAF9F8')
      .setRanges([sheet.getRange(LINHA_RELATORIO + 1, 1, linhas, largura)])
      .build(),
  ]);
}

/** Devolve a N-ésima expressão da cláusula select (para montar os labels). */
function campoDaSelecao_(selecao, indice) {
  const campos = selecao.split(',').map(function (campo) { return campo.trim(); });
  return campos[indice] || null;
}

function dadosCentrosExecucao_() {
  if (CENTROS_EXEC_CACHE_) return CENTROS_EXEC_CACHE_;
  const sheet = aba_(ABAS.CENTROS);
  if (sheet.getLastRow() < 2) {
    CENTROS_EXEC_CACHE_ = [];
    return CENTROS_EXEC_CACHE_;
  }
  // `Math.min` com getMaxColumns: em planilha que ainda nao rodou o Instalar a
  // coluna 4 nao existe, e pedi-la lanca. Sem ela, `centroPermiteCombustivel_`
  // cai no padrao SIM e nada muda de comportamento — que e a regra do projeto
  // para campo novo.
  const colunas = Math.min(TOTAL_COL_CENTRO, sheet.getMaxColumns());
  CENTROS_EXEC_CACHE_ = sheet.getRange(2, 1, sheet.getLastRow() - 1, colunas).getValues();
  return CENTROS_EXEC_CACHE_;
}

/**
 * Loja onde o veiculo NAO abastece.
 *
 * Pedido do usuario: nas lojas 01 a 19 e nos CB01 a CB10 o combustivel fica
 * desabilitado — o veiculo fica na loja e abastece por conta dela, fora do
 * sistema de frota. Lancar combustivel nesses veiculos nao e so um numero a
 * mais: suja o km/l e o R$/km de toda a frota, porque o KM continua correndo.
 *
 * A marca mora no CENTRO, nao no veiculo: veiculo muda de loja e a regra
 * acompanha sozinha, sem ninguem lembrar de remarcar 167 cadastros.
 */
const COL_CENTRO = { NOME: 1, PERCENTUAL: 2, RECEBE: 3, COMBUSTIVEL: 4 };
const TOTAL_COL_CENTRO = totalColunas_(COL_CENTRO);

/** Celula vazia = SIM. Campo novo nao pode mudar o que ja funcionava. */
function textoPermite_(valor) {
  const t = String(valor == null ? '' : valor).trim().toUpperCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (t === '') return true;
  return t !== 'NAO' && t !== 'N' && t !== 'FALSE' && t !== '0';
}

/**
 * Lojas que nascem sem combustivel na instalacao: 01 a 19 e CB01 a CB10.
 *
 * Le o NUMERO do nome, em vez de comparar texto, porque "Loja 01",
 * "LOJA 1 - Tubarao" e "01" sao a mesma loja escrita de tres jeitos — e
 * comparar texto erraria nos tres.
 */
function centroSemCombustivelPorPadrao_(nome) {
  const t = String(nome == null ? '' : nome).trim().toUpperCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const cb = t.match(/^CB\s*0*(\d{1,2})\b/);
  if (cb) return Number(cb[1]) >= 1 && Number(cb[1]) <= 10;
  const loja = t.match(/^(?:LOJA\s*)?0*(\d{1,2})\b/);
  if (loja) return Number(loja[1]) >= 1 && Number(loja[1]) <= 19;
  return false;
}

/** Mapa chaveCentro_ -> permite combustivel, montado uma vez por execucao. */
let CENTROS_COMBUSTIVEL_EXEC_ = null;
function mapaCombustivelPorCentro_() {
  const fonte = dadosCentrosExecucao_();
  if (CENTROS_COMBUSTIVEL_EXEC_ && CENTROS_COMBUSTIVEL_EXEC_.fonte === fonte) {
    return CENTROS_COMBUSTIVEL_EXEC_.mapa;
  }
  const mapa = {};
  fonte.forEach(function (linha) {
    const nome = normalizarCentroCusto_(linha[COL_CENTRO.NOME - 1]);
    if (!nome) return;
    mapa[chaveCentro_(nome)] = textoPermite_(linha[COL_CENTRO.COMBUSTIVEL - 1]);
  });
  CENTROS_COMBUSTIVEL_EXEC_ = { fonte: fonte, mapa: mapa };
  return mapa;
}

/** Centro desconhecido NAO bloqueia: bloquear o que nao se conhece esconde erro. */
function centroPermiteCombustivel_(centro) {
  const nome = normalizarCentroCusto_(centro);
  if (!nome) return true;
  const v = mapaCombustivelPorCentro_()[chaveCentro_(nome)];
  return v === undefined ? true : v;
}

/** A pergunta que a tela e o servidor fazem: este veiculo abastece? */
function veiculoPermiteCombustivel_(placaOuPatrimonio) {
  return centroPermiteCombustivel_(classificacaoVeiculoAtual_(placaOuPatrimonio).centro);
}

/**
 * Renomeia o grupo 'Transporte' para 'Frota Entregas' (V4.36).
 *
 * So age se o valor for o padrao antigo, palavra por palavra. Quem ja mexeu no
 * parametro tem a lista dele preservada — o Instalar roda a cada versao, e
 * sobrescrever uma escolha do usuario toda vez e a forma mais rapida de ele
 * parar de confiar no botao.
 */
function migrarGrupoTransporteParaEntregas_() {
  exigirExecucaoMutacao_();
  const atual = String(paramOuPadrao_('GRUPOS_FROTA', '') || '');
  if (atual.indexOf('Transporte:') !== 0) return false;
  const novo = 'Frota Entregas:' + atual.slice('Transporte:'.length);
  gravarParam_('GRUPOS_FROTA', novo);
  registrarLog_('Grupos de frota', 'grupo "Transporte" renomeado para "Frota Entregas"');
  return true;
}

/**
 * Põe uma categoria no grupo de frota onde ela pertence, sem desfazer nada.
 *
 * O parametro GRUPOS_FROTA e do usuario: ele pode ter renomeado o grupo e
 * mudado a composicao. Por isso a categoria nova entra no grupo que JA contem
 * a categoria de referencia (a carreta), e nao num nome fixo — e se ela ja
 * estiver em qualquer grupo, nada acontece. Idempotente e registrado no Log:
 * mexer em parametro do usuario em silencio e o tipo de coisa que ninguem
 * consegue explicar tres meses depois.
 */
function garantirCategoriaNoGrupoDeTransporte_(categoria, referencia) {
  exigirExecucaoMutacao_();
  const bruto = String(paramOuPadrao_('GRUPOS_FROTA', '') || '');
  if (!bruto.trim()) return false;
  const mapa = gruposFrota_();
  if (mapa.porCategoria[chaveCategoria_(categoria)] !== undefined) return false;
  const alvo = chaveCategoria_(referencia || 'Carreta Normal');
  const partes = bruto.split('|');
  let mexeu = false;
  const novo = partes.map(function (parte) {
    if (mexeu) return parte;
    const pos = parte.indexOf(':');
    if (pos === -1) return parte;
    const tem = parte.slice(pos + 1).split(',').some(function (c) {
      return chaveCategoria_(c) === alvo;
    });
    if (!tem) return parte;
    mexeu = true;
    return parte.replace(/\s*$/, '') + ', ' + categoria;
  }).join('|');
  if (!mexeu) return false;
  gravarParam_('GRUPOS_FROTA', novo);
  registrarLog_('Grupos de frota', 'categoria "' + categoria + '" acrescentada ao grupo de ' +
    (referencia || 'Carreta Normal'));
  return true;
}

function listaCentros_() {
  exigirExecucaoLeitura_();
  const vistos = {};
  return dadosCentrosExecucao_()
    .map(function (l) { return normalizarCentroCusto_(l[0]); })
    .filter(function (v) {
      if (!v || vistos[v]) return false;
      vistos[v] = true;
      return true;
    });
}

function listaCategorias_() {
  exigirExecucaoLeitura_();
  // V4.8: a lista padrão (com "Carro Novo") entra sempre; antes só apareciam as
  // categorias que algum veículo já usava, então uma categoria nova nunca surgia no
  // formulário de cadastro.
  const vistas = {};
  CATEGORIAS_VEICULO_PADRAO.forEach(function (c) { vistas[c] = true; });
  dadosVeiculosExecucao_().forEach(function (l) {
    const v = String(l[COL_VEIC.CATEGORIA - 1] || '').trim();
    if (v) vistas[v] = true;
  });
  return Object.keys(vistas).sort(function (a, b) { return a.localeCompare(b, 'pt-BR'); });
}

// ==========================================================================
// 10B_CentralOperacional.gs — contingência sem Web App
// ==========================================================================

const CENTRAL_CEL_ = {
  DATA: 'B8', PLACA: 'E8', TIPO: 'H8', LITROS: 'B10', VALOR: 'E10', KM: 'H10',
  FORNECEDOR: 'B12', DOCUMENTO: 'E12', FORCAR_KM: 'H12',
  TIPO_ABASTECIMENTO: 'H14',
  NATUREZA_OFICINA: 'B14', DETALHE_OFICINA: 'F14', OBSERVACAO: 'B16',
  SALVAR: 'B19', LIMPAR: 'E19', ATUALIZAR: 'B25', VALIDAR: 'E25', DEPRECIACAO: 'H25',
  NAV_DASH: 'B29', NAV_RESUMO: 'E29', NAV_PEND: 'H29', NAV_LANC: 'J29',
  MENSAGEM: 'A21:J22'
};

function dataSugeridaCentral_() {
  const periodo = periodoAtual_();
  const hoje = hojeNoFuso_();
  if (hoje >= periodo.inicio && hoje <= periodo.fim) return hoje;
  return new Date(periodo.fim.getFullYear(), periodo.fim.getMonth(), periodo.fim.getDate(), 12, 0, 0);
}

function centralStatus_(texto, erro) {
  const sheet = ss_().getSheetByName(ABAS.CENTRAL_OPERACIONAL);
  if (!sheet) return;
  const r = sheet.getRange(CENTRAL_CEL_.MENSAGEM);
  r.breakApart();
  r.merge();
  r.setValue(String(texto || ''))
    .setBackground(erro ? '#fde8e8' : '#FFF4EC')
    .setFontColor(erro ? '#9c1c1c' : '#1e7145')
    .setFontWeight('bold')
    .setVerticalAlignment('middle');
}

function montarCentralOperacional_() {
  const sheet = aba_(ABAS.CENTRAL_OPERACIONAL, true);
  sheet.getRange(1, 1, sheet.getMaxRows(), sheet.getMaxColumns()).breakApart();
  sheet.clear();
  sheet.clearConditionalFormatRules();
  sheet.getRange('A1:J1').merge().setValue('CENTRAL OPERACIONAL — MODO CONTINGÊNCIA')
    .setBackground(CORES.LARANJA).setFontColor(CORES.BRANCO).setFontWeight('bold')
    .setFontSize(16).setVerticalAlignment('middle');
  sheet.setRowHeight(1, 42);

  sheet.getRange('A2:J2').merge().setValue(
    'Funciona dentro da própria planilha e não depende da publicação do Web App. Preencha o formulário e marque SALVAR.')
    .setBackground('#FFF4EC').setFontColor('#5A3A26').setFontStyle('italic');

  sheet.getRange('A4:J4').merge().setValue('STATUS DO SISTEMA')
    .setBackground(CORES.LARANJA_CLARO).setFontColor(CORES.PRETO).setFontWeight('bold');
  sheet.getRange('A5').setValue('Competência').setFontWeight('bold');
  sheet.getRange('B5:C5').merge().setFormula(fx_('=PARAM_MES'));
  sheet.getRange('D5').setValue('Período').setFontWeight('bold');
  // Era TEXT(...,"dd/mm/yyyy"): fx_() conserta a vírgula, mas NÃO traduz o código
  // de formato — e em pt-BR o ano é "aaaa", não "yyyy". Resultado: ano errado, sem
  // erro nenhum na tela. dataBR_ monta a data com DAY/MONTH/YEAR, que não dependem
  // de idioma. Era a última ocorrência de TEXT() com código de data no projeto.
  sheet.getRange('E5:F5').merge()
    .setFormula(fx_('=' + dataBR_('PERIODO_INI') + '&" a "&' + dataBR_('PERIODO_FIM')));
  sheet.getRange('G5').setValue('Pendências').setFontWeight('bold');
  sheet.getRange('H5').setFormula(fx_('=IF(TODAY()<PERIODO_FIM,' +
    'COUNTIFS(' + ref_(ABAS.CONFERENCIA) + '!E3:E,"PENDENTE",' + ref_(ABAS.CONFERENCIA) + '!C3:C,"<>Depreciação*")+' +
    'COUNTIFS(' + ref_(ABAS.CONFERENCIA) + '!E3:E,"EM ANÁLISE",' + ref_(ABAS.CONFERENCIA) + '!C3:C,"<>Depreciação*"),' +
    'COUNTIF(' + ref_(ABAS.CONFERENCIA) + '!E3:E,"PENDENTE")+COUNTIF(' + ref_(ABAS.CONFERENCIA) + '!E3:E,"EM ANÁLISE"))'));
  sheet.getRange('I5').setValue('Veículos ativos').setFontWeight('bold');
  sheet.getRange('J5').setFormula(fx_('=COUNTIFS(' + ref_(ABAS.VEICULOS) + '!A2:A,"<>",' + ref_(ABAS.VEICULOS) + '!K2:K,"<>NAO")'));
  sheet.getRange('A5:J5').setBackground('#FAF9F8');

  sheet.getRange('A7:J7').merge().setValue('NOVO LANÇAMENTO')
    .setBackground(CORES.LARANJA).setFontColor(CORES.BRANCO).setFontWeight('bold');

  const labels = [['A8','Data'],['D8','Veículo / patrimônio'],['G8','Tipo de despesa'],
    ['A10','Litros'],['D10','Valor R$'],['G10','KM / Horímetro'],
    ['A12','Fornecedor'],['D12','NF / OS / Documento'],['G12','Forçar KM menor']];
  labels.forEach(function(x){ sheet.getRange(x[0]).setValue(x[1]).setFontWeight('bold'); });

  sheet.getRange(CENTRAL_CEL_.DATA).setValue(dataSugeridaCentral_()).setNumberFormat('dd/mm/yyyy');
  const placasCentral = listaPlacas_(true);
  if (placasCentral.length) {
    sheet.getRange(CENTRAL_CEL_.PLACA).setDataValidation(
      SpreadsheetApp.newDataValidation().requireValueInList(placasCentral, true).setAllowInvalid(true)
        .setHelpText('Selecione uma placa/ID ou digite o Código Patrimônio. O sistema converterá para a placa oficial ao salvar.').build());
  } else {
    sheet.getRange(CENTRAL_CEL_.PLACA).clearDataValidations();
  }
  sheet.getRange(CENTRAL_CEL_.TIPO).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(TIPOS_DESPESA, true).setAllowInvalid(false).build());
  sheet.getRange(CENTRAL_CEL_.LITROS).setNumberFormat('#,##0.000');
  sheet.getRange(CENTRAL_CEL_.VALOR).setNumberFormat('R$ #,##0.00');
  sheet.getRange(CENTRAL_CEL_.KM).setNumberFormat('#,##0');
  sheet.getRange(CENTRAL_CEL_.FORCAR_KM).insertCheckboxes().setValue(false);

  sheet.getRange('A14').setValue('Natureza oficina').setFontWeight('bold');
  sheet.getRange('B14:D14').merge();
  sheet.getRange(CENTRAL_CEL_.NATUREZA_OFICINA).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(NATUREZAS_OFICINA, true).setAllowInvalid(false)
      .setHelpText('Obrigatório para despesas de Oficina.').build());
  sheet.getRange('E14').setValue('Peça / serviço').setFontWeight('bold');
  sheet.getRange('F14:G14').merge();
  sheet.getRange('H13').setValue('Abastecimento').setFontWeight('bold');
  sheet.getRange(CENTRAL_CEL_.TIPO_ABASTECIMENTO + ':J14').merge();
  sheet.getRange(CENTRAL_CEL_.TIPO_ABASTECIMENTO).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(TIPOS_ABASTECIMENTO, true)
      .setAllowInvalid(true)
      .setHelpText('Só para combustível. Interno = tanque próprio (o valor vem do custo ' +
        'médio da bomba, não precisa digitar). Externo = posto, com NF e valor.').build());

  // Fornecedor: lista viva do cadastro, nao texto livre — senao o relatorio por
  // fornecedor vira uma lista de grafias diferentes da mesma empresa.
  const abaFornecedores = ss_().getSheetByName(ABAS.FORNECEDORES);
  if (abaFornecedores) {
    sheet.getRange(CENTRAL_CEL_.FORNECEDOR).setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireValueInRange(abaFornecedores.getRange('A2:A'), true)
        .setAllowInvalid(true)
        .setHelpText('Opcional: preencha quando houver terceiro. Cadastre em "' +
          ABAS.FORNECEDORES + '".').build());
  }
  sheet.getRange(CENTRAL_CEL_.KM).setNote(
    'Só em lançamento de combustível. Manutenção, multa e pedágio não movimentam odômetro.');
  sheet.getRange('A16').setValue('Observação').setFontWeight('bold');
  sheet.getRange('B16:J16').merge();
  ['B8','E8','H8','B10','E10','H10','B12','E12','H12','B14:D14','F14:G14','H14:J14','B16:J16']
    .forEach(function(a1){ sheet.getRange(a1).setBackground('#FFF9F4').setBorder(true,true,true,true,false,false); });

  sheet.getRange('A18:J18').merge().setValue('AÇÕES DO FORMULÁRIO')
    .setBackground('#F3F1F0').setFontWeight('bold');
  sheet.getRange('A19').setValue('SALVAR').setFontWeight('bold').setFontColor('#1e7145');
  sheet.getRange(CENTRAL_CEL_.SALVAR).insertCheckboxes().setValue(false).setNote(
    'Marque para salvar. Se sua conta não puder ser identificada pelo gatilho, use o menu 🚚 Sistema de Frota → Contingência → Salvar lançamento preenchido.');
  sheet.getRange('D19').setValue('LIMPAR').setFontWeight('bold');
  sheet.getRange(CENTRAL_CEL_.LIMPAR).insertCheckboxes().setValue(false);
  sheet.getRange('G19:J19').merge().setValue('Alternativa: 🚚 Sistema de Frota → Contingência → Salvar lançamento preenchido')
    .setFontSize(9).setFontColor('#666666');
  centralStatus_('Pronto para lançar. Oficina: natureza, peça/serviço e NF/OS ' +
    '(fornecedor é opcional). Combustível: KM e origem (Interno usa o custo da bomba).', false);

  sheet.getRange('A24:J24').merge().setValue('AÇÕES RÁPIDAS — ADMIN')
    .setBackground(CORES.PRETO).setFontColor(CORES.BRANCO).setFontWeight('bold');
  sheet.getRange('A25').setValue('Atualizar relatórios'); sheet.getRange(CENTRAL_CEL_.ATUALIZAR).insertCheckboxes().setValue(false);
  sheet.getRange('D25').setValue('Validar dados'); sheet.getRange(CENTRAL_CEL_.VALIDAR).insertCheckboxes().setValue(false);
  sheet.getRange('G25').setValue('Depreciação mensal'); sheet.getRange(CENTRAL_CEL_.DEPRECIACAO).insertCheckboxes().setValue(false);
  sheet.getRange('I25:J25').merge().setValue('Fechamento/backup/reparo: use o menu Contingência (exige confirmação).')
    .setFontSize(9).setFontColor('#666666');

  sheet.getRange('A28:J28').merge().setValue('NAVEGAÇÃO')
    .setBackground(CORES.LARANJA_CLARO).setFontColor(CORES.PRETO).setFontWeight('bold');
  sheet.getRange('A29').setValue('Dashboard'); sheet.getRange(CENTRAL_CEL_.NAV_DASH).insertCheckboxes().setValue(false);
  sheet.getRange('D29').setValue('Resumo'); sheet.getRange(CENTRAL_CEL_.NAV_RESUMO).insertCheckboxes().setValue(false);
  sheet.getRange('G29').setValue('Pendências'); sheet.getRange(CENTRAL_CEL_.NAV_PEND).insertCheckboxes().setValue(false);
  sheet.getRange('I29').setValue('Lançamentos'); sheet.getRange(CENTRAL_CEL_.NAV_LANC).insertCheckboxes().setValue(false);

  sheet.getRange('A32:J34').merge().setValue(
    'CONTINGÊNCIA: se o Web App ficar indisponível, use esta aba e o menu 🚚 Sistema de Frota. ' +
    'Lançamentos, relatórios, validação, depreciação, fechamento, diagnóstico, backup e reparo continuam disponíveis pela planilha. ' +
    'O Web App é uma interface adicional; a base operacional continua sendo esta planilha.')
    .setWrap(true).setBackground('#F3F1F0').setFontColor('#555555').setVerticalAlignment('middle');

  [130,110,30,130,150,30,145,190,130,100].forEach(function(w,i){ sheet.setColumnWidth(i+1,w); });
  [8,10,12,14,16,19,25,29].forEach(function(r){ sheet.setRowHeight(r,30); });
  sheet.setFrozenRows(7);
  sheet.setHiddenGridlines(true);
  return sheet;
}

function limparFormularioCentralOperacional_() {
  const sheet = aba_(ABAS.CENTRAL_OPERACIONAL);
  [CENTRAL_CEL_.PLACA, CENTRAL_CEL_.TIPO, CENTRAL_CEL_.LITROS, CENTRAL_CEL_.VALOR,
    CENTRAL_CEL_.KM, CENTRAL_CEL_.FORNECEDOR, CENTRAL_CEL_.TIPO_ABASTECIMENTO,
    CENTRAL_CEL_.DOCUMENTO, CENTRAL_CEL_.NATUREZA_OFICINA,
    CENTRAL_CEL_.DETALHE_OFICINA, CENTRAL_CEL_.OBSERVACAO]
    .forEach(function(a1){ sheet.getRange(a1).clearContent(); });
  sheet.getRange(CENTRAL_CEL_.FORCAR_KM).setValue(false);
  sheet.getRange(CENTRAL_CEL_.DATA).setValue(dataSugeridaCentral_()).setNumberFormat('dd/mm/yyyy');
}

function dadosLancamentoCentral_() {
  const sheet = aba_(ABAS.CENTRAL_OPERACIONAL);
  const data = sheet.getRange(CENTRAL_CEL_.DATA).getValue();
  const dataIso = data instanceof Date && !isNaN(data.getTime())
    ? Utilities.formatDate(data, timezone_(), 'yyyy-MM-dd')
    : String(data || '');
  return {
    data: dataIso,
    placa: sheet.getRange(CENTRAL_CEL_.PLACA).getDisplayValue(),
    tipo: sheet.getRange(CENTRAL_CEL_.TIPO).getDisplayValue(),
    litros: sheet.getRange(CENTRAL_CEL_.LITROS).getValue(),
    valor: sheet.getRange(CENTRAL_CEL_.VALOR).getValue(),
    km: sheet.getRange(CENTRAL_CEL_.KM).getValue(),
    fornecedor: sheet.getRange(CENTRAL_CEL_.FORNECEDOR).getDisplayValue(),
    tipoAbastecimento: sheet.getRange(CENTRAL_CEL_.TIPO_ABASTECIMENTO).getDisplayValue(),
    documento: sheet.getRange(CENTRAL_CEL_.DOCUMENTO).getDisplayValue(),
    naturezaOficina: sheet.getRange(CENTRAL_CEL_.NATUREZA_OFICINA).getDisplayValue(),
    detalheOficina: sheet.getRange(CENTRAL_CEL_.DETALHE_OFICINA).getDisplayValue(),
    observacao: sheet.getRange(CENTRAL_CEL_.OBSERVACAO).getDisplayValue(),
    forcarKm: sheet.getRange(CENTRAL_CEL_.FORCAR_KM).getValue() === true
  };
}

/** Callback do menu; não depende de Web App nem de onEdit. */
function salvarLancamentoCentralOperacional() {
  exigirExecucaoOperacional_();
  const dados = dadosLancamentoCentral_();
  let r = salvarLancamento_(dados);
  if (r && !r.ok && r.duplicidade) {
    const ui = SpreadsheetApp.getUi();
    const confirma = ui.alert('Possível duplicidade', r.mensagem + '\n\nSe você conferiu e é realmente outro lançamento legítimo, deseja gravar mesmo assim?', ui.ButtonSet.YES_NO);
    if (confirma === ui.Button.YES) {
      dados.permitirDuplicado = true;
      r = salvarLancamento_(dados);
    }
  }
  if (r && r.ok) {
    limparFormularioCentralOperacional_();
    centralStatus_(r.mensagem || 'Lançamento salvo com sucesso.', false);
  } else {
    centralStatus_((r && r.mensagem) || 'Não foi possível salvar o lançamento.', true);
  }
  return r;
}

function executarAcaoCentral_(e) {
  const sheet = e.range.getSheet();
  const a1 = e.range.getA1Notation();
  const marcado = e.value === 'TRUE' || e.range.getValue() === true;
  if (!marcado) return;

  try {
    if (a1 === CENTRAL_CEL_.SALVAR) {
      autorizarContextoPlanilha_(e, ['OPERADOR','ADMIN']);
      const r = salvarLancamento_(dadosLancamentoCentral_());
      if (r && r.ok) {
        limparFormularioCentralOperacional_();
        centralStatus_(r.mensagem || 'Lançamento salvo com sucesso.', false);
      } else {
        const msgBase = (r && r.mensagem) || 'Não foi possível salvar.';
        const msgExtra = r && r.duplicidade ? ' Use o menu Contingência → Salvar lançamento preenchido para confirmar uma duplicidade legítima.' : '';
        centralStatus_(msgBase + msgExtra, true);
      }
    } else if (a1 === CENTRAL_CEL_.LIMPAR) {
      limparFormularioCentralOperacional_();
      centralStatus_('Formulário limpo.', false);
    } else if (a1 === CENTRAL_CEL_.ATUALIZAR) {
      autorizarContextoPlanilha_(e, 'ADMIN');
      atualizarRelatorios();
      centralStatus_('Relatórios atualizados.', false);
    } else if (a1 === CENTRAL_CEL_.VALIDAR) {
      autorizarContextoPlanilha_(e, 'ADMIN');
      const problemas = coletarProblemas_({ fechamento: true });
      escreverConferencia_(problemas);
      invalidarCacheInicio_();
      registrarLog_('Validar dados (Central Operacional)', problemas.length + ' ponto(s)');
      centralStatus_(problemas.length ? problemas.length + ' pendência(s) para conferir.' : 'Nenhuma pendência encontrada.', problemas.length > 0);
    } else if (a1 === CENTRAL_CEL_.DEPRECIACAO) {
      autorizarContextoPlanilha_(e, 'ADMIN');
      const r = gerarDepreciacaoMensal_();
      escreverConferencia_(coletarProblemas_());
      centralStatus_(r.mensagem, false);
    } else if (a1 === CENTRAL_CEL_.NAV_DASH) {
      ss_().setActiveSheet(aba_(ABAS.DASHBOARD));
    } else if (a1 === CENTRAL_CEL_.NAV_RESUMO) {
      ss_().setActiveSheet(aba_(ABAS.RESUMO));
    } else if (a1 === CENTRAL_CEL_.NAV_PEND) {
      ss_().setActiveSheet(aba_(ABAS.CONFERENCIA));
    } else if (a1 === CENTRAL_CEL_.NAV_LANC) {
      ss_().setActiveSheet(aba_(ABAS.LANCAMENTOS));
    }
  } catch (erro) {
    centralStatus_('Ação não executada: ' + erro.message, true);
  } finally {
    CONTEXTO_PLANILHA_AUTORIZADO_ = null;
    try { sheet.getRange(a1).setValue(false); } catch (erro) {}
  }
}

function diagnosticarSistemaPlanilha() {
  exigirExecucaoMutacao_();
  const d = diagnosticoSaudeSistema_();
  const linhas = d.checks.map(function(c){ return c.status + ' — ' + c.nome + ': ' + c.detalhe; });
  SpreadsheetApp.getUi().alert('Saúde do sistema — V' + VERSAO_SISTEMA,
    'Estado: ' + d.estado + '\nADMINs ativos: ' + d.adminCount + '\nPendências: ' + d.pendencias + '\n\n' + linhas.join('\n'),
    SpreadsheetApp.getUi().ButtonSet.OK);
}


function auditoriaProfundaPlanilha() {
  exigirExecucaoMutacao_();
  toast_('Executando auditoria profunda…', 'Auditoria');
  const d = diagnosticoAuditoriaProfunda_();
  const linhas = d.checks.map(function(c){ return c.status + ' — ' + c.nome + ': ' + c.detalhe; });
  const extras = [];
  if (d.gruposFormula && d.gruposFormula.length) {
    extras.push('\nPrincipais grupos de fórmula:');
    d.gruposFormula.slice(0, 8).forEach(function(g){
      extras.push('• ' + g.aba + '!' + g.coluna + ' — ' + g.erro + ' — ' + g.quantidade + ' célula(s)');
    });
  }
  if (d.protecaoFalhas && d.protecaoFalhas.length) {
    extras.push('\nFalhas de proteção:');
    d.protecaoFalhas.slice(0, 8).forEach(function(f){ extras.push('• ' + f); });
  }
  SpreadsheetApp.getUi().alert('Auditoria profunda — V' + VERSAO_SISTEMA,
    'Estado: ' + d.estado + '\nTempo: ' + d.tempoMs + ' ms\n\n' + linhas.join('\n') + extras.join('\n'),
    SpreadsheetApp.getUi().ButtonSet.OK);
}

function criarBackupSistemaComAviso() {
  exigirExecucaoMutacao_();
  const b = criarBackupSistema_('manual pela planilha / contingência');
  SpreadsheetApp.getUi().alert('Backup criado', b.nome + '\n\nA cópia foi salva na pasta de backups do sistema.', SpreadsheetApp.getUi().ButtonSet.OK);
}

function repararSistemaComAviso() {
  exigirExecucaoMutacao_();
  const ui = SpreadsheetApp.getUi();
  const confirma = ui.alert('Reparar sistema',
    'O sistema criará um backup e reconstruirá fórmulas, relatórios, validações, proteções e a Central Operacional. Dados operacionais não serão apagados. Continuar?',
    ui.ButtonSet.YES_NO);
  if (confirma !== ui.Button.YES) return;
  const r = repararSistemaSeguro_();
  ui.alert(r.ok ? 'Reparo concluído' : 'Reparo não concluído', r.mensagem, ui.ButtonSet.OK);
}

/**
 * Gatilho simples: trocar o relatório ou um filtro já redesenha a aba.
 * É o que dá a sensação de sistema em vez de planilha.
 */
function onEdit(e) {
  try {
    if (!e || !e.range) return;
    const sheet = e.range.getSheet();
    const nomeAba = sheet.getName();
    if ([ABAS.PARAMETROS, ABAS.VEICULOS, ABAS.CENTROS, ABAS.LANCAMENTOS, ABAS.ODOMETRO, ABAS.USUARIOS,
         ABAS.RATEIO_MENSAL, ABAS.ORCAMENTO,
         ABAS.DEPRECIACAO_MENSAL, ABAS.PALETES_MENSAL].indexOf(nomeAba) !== -1) {
      invalidarCacheInicio_();
      invalidarCacheSaude_();
    }
    // V4.8: edição manual nas bases deixa o Resumo (agora calculado por script)
    // desatualizado. O gatilho instalável recalcula em segundo plano; se ele não
    // existir, o próximo acesso ao Resumo/Web App recalcula.
    if ([ABAS.VEICULOS, ABAS.LANCAMENTOS, ABAS.ODOMETRO, ABAS.PARAMETROS].indexOf(nomeAba) !== -1) {
      marcarResumoDesatualizado_();
    }
    // V4.8: a coluna Período (J) é UMA fórmula matricial em J1. Qualquer valor digitado
    // ou colado abaixo dela faz a coluna inteira virar #REF! — e todos os relatórios
    // por competência ficam vazios. Foi exatamente o que aconteceu com uma colagem de
    // linhas no layout antigo. Aqui o valor colado é removido na hora.
    if (nomeAba === ABAS.LANCAMENTOS && e.range.getRow() >= 2) {
      const cIni = e.range.getColumn();
      const cFim = cIni + e.range.getNumColumns() - 1;
      if (cIni <= COL_LANC.PERIODO && cFim >= COL_LANC.PERIODO) {
        const faixaPeriodo = sheet.getRange(e.range.getRow(), COL_LANC.PERIODO, e.range.getNumRows(), 1);
        // Células "espalhadas" pela fórmula de J1 também não têm fórmula própria, então o
        // sinal confiável de valor digitado é a própria J1 virar erro.
        SpreadsheetApp.flush();
        const cabecalhoJ = String(sheet.getRange(1, COL_LANC.PERIODO).getDisplayValue() || '');
        if (cabecalhoJ.indexOf('#') === 0) {
          faixaPeriodo.clearContent();
          try {
            ss_().toast('A coluna J (Período) é calculada. O que foi colado nela foi removido — ' +
              'confira se as colunas coladas estão alinhadas com o cabeçalho.', 'Lançamentos', 10);
          } catch (err) {}
        }
      }
    }
    // Se alguém lançar diretamente na base (situação de contingência extrema),
    // aceita placa OU patrimônio e normaliza para a placa oficial antes de gerar ID/snapshot.
    if (nomeAba === ABAS.LANCAMENTOS && e.range.getRow() >= 2) {
      const primeiraLinha = e.range.getRow();
      const qtdLinhas = e.range.getNumRows();
      const faixaPlacasManual = sheet.getRange(primeiraLinha, COL_LANC.PLACA, qtdLinhas, 1);
      const placasEditadas = faixaPlacasManual.getDisplayValues();
      let normalizouPlaca = false;
      for (let i = 0; i < placasEditadas.length; i++) {
        const bruto = String(placasEditadas[i][0] || '').trim();
        if (!bruto) continue;
        const rv = resolverVeiculo_(bruto, false);
        if (rv.ok && normalizaPlaca_(bruto) !== normalizaPlaca_(rv.veiculo.placa)) {
          placasEditadas[i][0] = rv.veiculo.placa; normalizouPlaca = true;
        }
      }
      if (normalizouPlaca) faixaPlacasManual.setValues(placasEditadas);
      const faixaIds = sheet.getRange(primeiraLinha, COL_LANC.ID, qtdLinhas, 1);
      const idsEditados = faixaIds.getDisplayValues();
      let criarIds = false;
      for (let i = 0; i < qtdLinhas; i++) {
        if (String(placasEditadas[i][0] || '').trim() && !String(idsEditados[i][0] || '').trim()) {
          idsEditados[i][0] = novoIdLancamento_();
          criarIds = true;
        }
      }
      if (criarIds) faixaIds.setValues(idsEditados).setNumberFormat('@');
      // Manual contingency input also receives immutable classification snapshots.
      const faixaClass = sheet.getRange(primeiraLinha, COL_LANC.CENTRO, qtdLinhas, 2);
      const classAtual = faixaClass.getDisplayValues();
      let mudouClass = false;
      for (let i = 0; i < qtdLinhas; i++) {
        if (!String(placasEditadas[i][0] || '').trim()) continue;
        if (!String(classAtual[i][0] || '').trim() || !String(classAtual[i][1] || '').trim()) {
          const c = classificacaoVeiculoAtual_(placasEditadas[i][0]);
          if (!String(classAtual[i][0] || '').trim()) classAtual[i][0] = c.centro;
          if (!String(classAtual[i][1] || '').trim()) classAtual[i][1] = c.categoria;
          mudouClass = true;
        }
      }
      if (mudouClass) faixaClass.setValues(classAtual);
    }
    if (nomeAba === ABAS.ODOMETRO && e.range.getRow() >= 2) {
      const primeira=e.range.getRow(), qtd=e.range.getNumRows();
      const faixa=sheet.getRange(primeira,2,qtd,1);
      const vals=faixa.getDisplayValues(); let mudou=false;
      vals.forEach(function(l){const bruto=String(l[0]||'').trim();if(!bruto)return;const rv=resolverVeiculo_(bruto,false);if(rv.ok&&normalizaPlaca_(bruto)!==normalizaPlaca_(rv.veiculo.placa)){l[0]=rv.veiculo.placa;mudou=true;}});
      if(mudou){faixa.setValues(vals);invalidarCacheOdometro_();}
    }
    // Alteração direta por ADMIN na aba Usuários revoga as sessões das linhas afetadas.
    if (nomeAba === ABAS.PARAMETROS && e.range.getColumn() === 2 && e.range.getNumRows() === 1) {
      const r = e.range.getRow();
      function restaurarParametro_(padrao, mensagem) {
        e.range.setValue(e.oldValue !== undefined ? e.oldValue : padrao);
        try { ss_().toast(mensagem, 'Proteção de parâmetros', 8); } catch(err) {}
      }
      // V4.8: o corte é configurável (DIA_FIM_PERIODO). Antes o onEdit regravava 26/25
      // em qualquer edição, desfazendo em silêncio o que o ADMIN configurou.
      if (r === LINHA_PARAM_INICIAL + 4) {
        const corte = Math.floor(Number(String(e.range.getDisplayValue() || '').replace(',', '.')));
        if (!isFinite(corte) || corte < 1 || corte > 31) {
          restaurarParametro_(DIA_CORTE_PADRAO_, 'DIA_FIM_PERIODO precisa ser de 1 a 31.');
        } else {
          sheet.getRange(LINHA_PARAM_INICIAL + 3, 2).setValue(corte >= DIA_CORTE_MES_CIVIL_ ? 1 : corte + 1);
          // Mudar o dia de corte = voltar à regra do corte (sai das datas livres).
          limparPeriodoLivre_();
          PARAM_EXEC_CACHE_ = null;
          aplicarPeriodoNaPlanilha_();
          marcarResumoDesatualizado_();
          try { ss_().toast('Período agora segue o dia de corte ' + corte + '. Relatórios serão recalculados.', 'Parâmetros', 8); } catch (err) {}
        }
      }
      // V4.8: digitar a data direto em "Início do período" / "Fim do período" define o
      // período com datas livres (a competência passa a ser o mês da data final).
      const linhaPerIni = Number(PropertiesService.getDocumentProperties().getProperty('LINHA_PERIODO_INI'));
      if (linhaPerIni && (r === linhaPerIni || r === linhaPerIni + 1)) {
        function dataDaCelula(celula) {
          const v = celula.getValue();
          if (v instanceof Date && !isNaN(v.getTime())) return new Date(v.getFullYear(), v.getMonth(), v.getDate());
          const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(celula.getDisplayValue() || '').trim());
          if (!m) return null;
          const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
          return d.getDate() === Number(m[1]) ? d : null;
        }
        const ini = dataDaCelula(sheet.getRange(linhaPerIni, 2));
        const fim = dataDaCelula(sheet.getRange(linhaPerIni + 1, 2));
        const dias = ini && fim ? Math.round((fim - ini) / 86400000) + 1 : 0;
        if (!ini || !fim || dias < 1 || dias > 92) {
          PARAM_EXEC_CACHE_ = null;
          aplicarPeriodoNaPlanilha_();
          try {
            ss_().toast(!ini || !fim ? 'Data inválida. Use dd/mm/aaaa.'
              : (dias < 1 ? 'A data inicial precisa ser anterior à final.' : 'O período pode ter no máximo 92 dias.'),
              'Período não alterado', 8);
          } catch (err) {}
        } else {
          const mesNovo = Utilities.formatDate(fim, timezone_(), 'yyyy-MM');
          gravarPeriodoLivre_(mesNovo, ini, fim);
          sheet.getRange(LINHA_PARAM_INICIAL, 2).setNumberFormat('@').setValue(mesNovo);
          PARAM_EXEC_CACHE_ = null;
          aplicarPeriodoNaPlanilha_();
          marcarResumoDesatualizado_();
          invalidarCacheInicio_();
          try {
            ss_().toast('Período aberto: ' + formatarData_(ini) + ' a ' + formatarData_(fim) + ' (competência ' + mesNovo +
              '). Os relatórios serão recalculados.', 'Período alterado', 8);
          } catch (err) {}
        }
      }
      if (r === LINHA_PARAM_INICIAL + 3) {
        const corteAtual = Math.floor(Number(sheet.getRange(LINHA_PARAM_INICIAL + 4, 2).getValue())) || DIA_CORTE_PADRAO_;
        e.range.setValue(corteAtual >= DIA_CORTE_MES_CIVIL_ ? 1 : corteAtual + 1);
      }
      if (r === LINHA_PARAM_INICIAL) {
        // V4.8: o ADMIN pode trocar o período aberto direto na célula (a aba Parâmetros
        // só é editável por ADMIN). Valor inválido volta ao anterior.
        let novoMes = '';
        try { novoMes = normalizarMesReferencia_(e.range.getValue()); } catch (err) { novoMes = ''; }
        if (!novoMes) {
          restaurarParametro_(mesReferenciaSugeridoHoje_(), 'Período inválido. Use AAAA-MM, por exemplo 2026-09.');
        } else {
          e.range.setNumberFormat('@').setValue(novoMes);
          PARAM_EXEC_CACHE_ = null;
          aplicarPeriodoNaPlanilha_();
          marcarResumoDesatualizado_();
          try { ss_().toast('Período aberto alterado para ' + novoMes + '. Os relatórios serão recalculados.', 'Parâmetros', 8); } catch (err) {}
        }
      }
      if (r === LINHA_PARAM_INICIAL + 1 && !String(e.range.getDisplayValue() || '').trim()) {
        restaurarParametro_('GIASSI & CIA. LTDA.', 'O nome da empresa não pode ficar vazio.');
      }
      if (r === LINHA_PARAM_INICIAL + 2) {
        const n = Number(String(e.range.getDisplayValue() || '').replace(',', '.'));
        if (!isFinite(n) || n < 0 || n > 1000000) restaurarParametro_(12.65, 'CUSTO_HORA_MOTORISTA inválido; alteração revertida.');
      }
      if (r === LINHA_PARAM_INICIAL + 5 && !String(e.range.getDisplayValue() || '').trim()) {
        restaurarParametro_('DEPÓSITO,EMPILHADEIRAS', 'BASE_RATEIO não pode ficar vazia.');
      }
      if (r === LINHA_PARAM_INICIAL + 6) {
        const normalizado = normalizarDominiosLogin_(e.range.getDisplayValue());
        if (!normalizado.dominios.length || normalizado.invalidos.length) restaurarParametro_('giassi.com.br', 'DOMINIOS_LOGIN inválido; alteração revertida para preservar o acesso.');
        else e.range.setValue(normalizado.valor);
      }
      PARAM_EXEC_CACHE_ = null;
    }
    if (nomeAba === ABAS.USUARIOS && e.range.getRow() >= 2) {
      const primeira = e.range.getRow();
      const qtd = e.range.getNumRows();
      const emails = sheet.getRange(primeira, 1, qtd, 1).getDisplayValues();
      emails.forEach(function(l){ const email=String(l[0]||'').trim().toLowerCase(); if(email) incrementarVersaoSessaoUsuario_(email); });
      // Se o próprio e-mail foi substituído numa edição simples, revoga também a identidade antiga.
      if (e.range.getColumn() === 1 && e.range.getNumRows() === 1 && e.oldValue) {
        const antigo = String(e.oldValue || '').trim().toLowerCase();
        if (antigo) incrementarVersaoSessaoUsuario_(antigo);
      }
      // Proteção adicional para edição direta: uma alteração simples de Perfil/Ativo
      // não pode reduzir o sistema para menos de 2 ADMINs ativos.
      if (e.range.getNumRows() === 1 && e.range.getNumColumns() === 1 &&
          [3,6].indexOf(e.range.getColumn()) !== -1 && listarAdminsAtivos_().length < 2 &&
          e.oldValue !== undefined) {
        e.range.setValue(e.oldValue);
        try { ss_().toast('Alteração revertida: o sistema exige pelo menos 2 ADMINs ativos.', 'Proteção de continuidade', 8); } catch(err) {}
      }
      invalidarCacheSaude_();
    }
    if (nomeAba === ABAS.CENTRAL_OPERACIONAL) {
      if (e.range.getA1Notation() === CENTRAL_CEL_.PLACA && String(e.range.getDisplayValue() || '').trim()) {
        const rv=resolverVeiculo_(e.range.getDisplayValue(),true);
        if(rv.ok){e.range.setValue(rv.veiculo.placa);centralStatus_('Veículo identificado: '+rv.veiculo.placa+(rv.veiculo.patrimonio?' • patrimônio '+rv.veiculo.patrimonio:''),false);return;}
        centralStatus_(rv.mensagem,true); return;
      }
      if (e.range.getA1Notation() === CENTRAL_CEL_.TIPO) {
        const tipoCentral=String(e.range.getDisplayValue()||'');
        if (TIPOS_OFICINA.indexOf(tipoCentral)!==-1) centralStatus_('Despesa de oficina: informe Natureza, Peça/serviço realizado e NF/OS/documento.',false);
        else {
          try { sheet.getRange(CENTRAL_CEL_.NATUREZA_OFICINA).clearContent(); sheet.getRange(CENTRAL_CEL_.DETALHE_OFICINA).clearContent(); } catch(err) {}
        }
      }
      executarAcaoCentral_(e);
      return;
    }
    if (nomeAba !== ABAS.RELATORIOS) return;
    const celula = e.range.getA1Notation();
    if ([CEL_TIPO, CEL_CENTRO, CEL_CATEGORIA, CEL_VEICULO].indexOf(celula) === -1) return;
    aplicarRelatorio_();
  } catch (erro) {
    // um gatilho simples não pode quebrar a edição do usuário
    console.error('onEdit: ' + erro.message);
  }
}

function irParaRelatorios() {
  const planilha = ss_();
  planilha.setActiveSheet(aba_(ABAS.RELATORIOS, true));
}

/** Abre a central de relatórios já num relatório específico. */
function abrirRelatorio_(tipo) {
  exigirExecucaoLeitura_();
  if (!execucaoTemPlanilhaAtiva_()) throw new Error('Relatório interativo disponível somente pela planilha vinculada.');
  const sheet = aba_(ABAS.RELATORIOS, true);
  if (tipo && CATALOGO_RELATORIOS[tipo]) {
    sheet.getRange(CEL_TIPO).setValue(tipo);
    aplicarRelatorio_();
  }
  ss_().setActiveSheet(sheet);
  return true;
}

// ==========================================================================
// 11_Central.gs
// ==========================================================================

/**
 * Central de Controle: a janela que abre no menu e concentra indicadores,
 * atalhos e o estado do sistema. E o "menu interativo" do sistema.
 */

function abrirCentral() {
  if (!execucaoTemPlanilhaAtiva_()) throw new Error('Esta ação só funciona com a planilha aberta: use o menu 🚚 Sistema de Frota dentro da planilha (o botão Executar do editor não abre telas).');
  const html = HtmlService.createTemplateFromFile('Central')
    .evaluate()
    .setWidth(920)
    .setHeight(640);
  SpreadsheetApp.getUi().showModalDialog(html, 'Central de Controle');
}

/** Tudo que a Central mostra ao abrir. */
function dadosCentral() {
  exigirExecucaoLeitura_();
  garantirResumoAtualizado_();
  const periodo = periodoAtual_();
  const resumo = ss_().getSheetByName(ABAS.RESUMO);
  const indicadores = { total: 0, custoKm: 0, km: 0, litros: 0, veiculos: 0, variacao: null };

  if (resumo && resumo.getLastRow() >= 3) {
    const totais = resumo.getRange(3, 1, 1, TOTAL_COL_RESUMO).getValues()[0];
    indicadores.total = Number(totais[R_.TOTAL]) || 0;
    indicadores.custoKm = Number(totais[R_.RS_KM]) || 0;
    indicadores.km = Number(totais[R_.KM]) || 0;
    indicadores.litros = Number(totais[R_.LITROS]) || 0;
  }
  indicadores.veiculos = listaPlacas_(true).length;

  const historico = aba_(ABAS.HISTORICO);
  if (historico.getLastRow() >= 2 && indicadores.total > 0) {
    const ultimo = Number(historico.getRange(historico.getLastRow(), 2).getValue()) || 0;
    if (ultimo > 0) indicadores.variacao = indicadores.total / ultimo - 1;
  }

  const conferencia = ss_().getSheetByName(ABAS.CONFERENCIA);
  const pendencias = contarPendenciasConferencia_();

  return {
    empresa: String(param_('EMPRESA')),
    mes: normalizarMesReferencia_(param_('MES_REFERENCIA')),
    mesExtenso: nomeDoMes_(param_('MES_REFERENCIA')),
    periodo: formatarData_(periodo.inicio) + ' a ' + formatarData_(periodo.fim),
    indicadores: indicadores,
    lancamentos: quantidadeLancamentosReais_(),
    lancamentosPeriodo: contarLancamentosNoPeriodo_(periodo),
    pendencias: pendencias,
    relatorios: TIPOS_RELATORIO_PLANILHA.map(function (tipo) {
      return { nome: tipo, descricao: CATALOGO_RELATORIOS[tipo].descricao };
    }),
    ultimos: ultimosLancamentos_(6),
    usuario: Session.getActiveUser().getEmail() || '',
  };
}

// ----------------------------------------------------------------- ações

/** Gateways públicos usados somente pela Central HTML vinculada à planilha. */
function acaoAtualizar() {
  if (!execucaoTemPlanilhaAtiva_()) throw new Error('Esta ação só funciona com a planilha aberta: use o menu 🚚 Sistema de Frota dentro da planilha (o botão Executar do editor não abre telas).');
  return acaoAtualizar_();
}

function acaoValidar() {
  if (!execucaoTemPlanilhaAtiva_()) throw new Error('Esta ação só funciona com a planilha aberta: use o menu 🚚 Sistema de Frota dentro da planilha (o botão Executar do editor não abre telas).');
  return acaoValidar_();
}

function acaoAtualizar_() {
  exigirExecucaoMutacao_();
  reconstruirRelatorios_();
  registrarLog_('Atualizar relatórios', 'reconstrução completa');
  return 'Relatórios reconstruídos.';
}

function acaoValidar_() {
  exigirExecucaoMutacao_();
  const problemas = coletarProblemas_({ fechamento: true });
  escreverConferencia_(problemas);
  registrarLog_('Validar dados', problemas.length + ' ponto(s)');
  ss_().setActiveSheet(aba_(ABAS.CONFERENCIA));
  return problemas.length
    ? problemas.length + ' ponto(s) para conferir — veja a aba de conferência.'
    : 'Nenhum problema encontrado.';
}

function acaoAbrirRelatorio(tipo) {
  if (!execucaoTemPlanilhaAtiva_()) throw new Error('Esta ação só funciona com a planilha aberta: use o menu 🚚 Sistema de Frota dentro da planilha (o botão Executar do editor não abre telas).');
  abrirRelatorio_(tipo);
  return 'Relatório aberto: ' + tipo;
}

function acaoIrPara(nomeAba) {
  if (!execucaoTemPlanilhaAtiva_()) throw new Error('Esta ação só funciona com a planilha aberta: use o menu 🚚 Sistema de Frota dentro da planilha (o botão Executar do editor não abre telas).');
  const sheet = ss_().getSheetByName(nomeAba);
  if (!sheet) return 'Aba não encontrada: ' + nomeAba;
  ss_().setActiveSheet(sheet);
  return 'Abrindo ' + nomeAba;
}

function acaoExportarPdf(nomeAba) {
  exigirExecucaoMutacao_();
  const arquivo = exportarAbaComoPdf_(nomeAba || ABAS.RESUMO);
  registrarLog_('Exportar PDF', nomeAba + ' → ' + arquivo.getName());
  return { mensagem: 'PDF gerado: ' + arquivo.getName(), url: arquivo.getUrl() };
}

function acaoEnviarEmail(destinatarios, nomeAba) {
  exigirExecucaoMutacao_();
  const retorno = enviarRelatorioPorEmail_(destinatarios, nomeAba || ABAS.RESUMO);
  registrarLog_('Enviar por e-mail', destinatarios);
  return retorno;
}

// ==========================================================================
// 12_Exportacao.gs
// ==========================================================================

/**
 * Exportacao em PDF e envio por e-mail.
 * Usa a URL de export da propria planilha, autenticada com o token do script.
 */


// ========================================================================
// 12B_ExportacaoPeriodo.gs — fotografia independente da competência
// ========================================================================

const PASTA_EXPORTACOES_PERIODO_ = 'Exportações de Períodos - Frota';
const PREFIXO_EXPORTACAO_PERIODO_ = 'Frota_Periodo_';

function pastaExportacoesPeriodo_() {
  exigirExecucaoMutacao_();
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('PASTA_EXPORTACOES_PERIODO_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch(e) {} }
  const arquivo = DriveApp.getFileById(ss_().getId());
  let pai = null;
  try { const pais = arquivo.getParents(); if (pais.hasNext()) pai = pais.next(); } catch(e) {}
  let pasta = null;
  try {
    const existentes = pai ? pai.getFoldersByName(PASTA_EXPORTACOES_PERIODO_) : DriveApp.getFoldersByName(PASTA_EXPORTACOES_PERIODO_);
    if (existentes.hasNext()) pasta = existentes.next();
  } catch(e) {}
  if (!pasta) pasta = pai ? pai.createFolder(PASTA_EXPORTACOES_PERIODO_) : DriveApp.createFolder(PASTA_EXPORTACOES_PERIODO_);
  props.setProperty('PASTA_EXPORTACOES_PERIODO_ID', pasta.getId());
  return pasta;
}

function valoresAbaSnapshot_(sheet) {
  if (!sheet || sheet.getLastRow() < 1 || sheet.getLastColumn() < 1) return [['Sem dados.']];
  return sheet.getRange(1,1,sheet.getLastRow(),sheet.getLastColumn()).getValues();
}

function prepararAbaExportacao_(sheet, valores, cabecalhoLinha) {
  valores = valores && valores.length ? valores : [['Sem dados.']];
  const colunas = Math.max.apply(null, valores.map(function(l){return Math.max(1,l.length);}).concat([1]));
  const norm = valores.map(function(l){ const x=l.slice(); while(x.length<colunas)x.push(''); return x; });
  if (sheet.getMaxRows() < norm.length) sheet.insertRowsAfter(sheet.getMaxRows(), norm.length-sheet.getMaxRows());
  if (sheet.getMaxColumns() < colunas) sheet.insertColumnsAfter(sheet.getMaxColumns(), colunas-sheet.getMaxColumns());
  sheet.clear();
  sheet.getRange(1,1,norm.length,colunas).setValues(norm);
  sheet.setHiddenGridlines(true);
  if (cabecalhoLinha && norm.length >= cabecalhoLinha) {
    sheet.getRange(cabecalhoLinha,1,1,colunas).setBackground(CORES.LARANJA).setFontColor(CORES.PRETO).setFontWeight('bold').setWrap(true);
    sheet.setFrozenRows(cabecalhoLinha);
  }
  try { sheet.getDataRange().setVerticalAlignment('middle'); } catch(e) {}
  try { sheet.autoResizeColumns(1, Math.min(colunas, 20)); } catch(e) {}
  for (let c=1;c<=Math.min(colunas,20);c++) {
    try { if (sheet.getColumnWidth(c) > 360) sheet.setColumnWidth(c,360); } catch(e) {}
  }
}

function linhasLancamentosPeriodo_(periodo) {
  const sheet = aba_(ABAS.LANCAMENTOS);
  const n = quantidadeLancamentosReais_();
  if (!n) return [];
  return sheet.getRange(2,1,n,TOTAL_COL_LANC).getValues().filter(function(l) {
    const d=l[COL_LANC.DATA-1];
    return d instanceof Date && !isNaN(d.getTime()) && d>=periodo.inicio && d<=periodo.fim;
  });
}

function linhasOdometroPeriodo_(periodo) {
  return lerOdometro_().filter(function(l) {
    const d=l[0]; return d instanceof Date && !isNaN(d.getTime()) && d>=periodo.inicio && d<=periodo.fim;
  });
}

function historicoAtePeriodo_(mesRef) {
  const sheet=aba_(ABAS.HISTORICO);
  if(sheet.getLastRow()<2) return [];
  return sheet.getRange(2,1,sheet.getLastRow()-1,6).getValues().filter(function(l){
    const m=String(l[0]||'').trim(); return m && m<=mesRef;
  });
}

/**
 * Na exportação, o Gás entra na coluna COMBUSTÍVEL do veículo que o lançou.
 *
 * No Resumo do sistema o gás tem coluna própria (Gás R$), mas na planilha que vai
 * para fora ele é lido como combustível. Soma-se a coluna "Gás R$" à "Combustível R$"
 * em cada veículo e na linha TOTAL GERAL. O TOTAL R$ NÃO muda: ele já inclui o gás,
 * então o valor total do arquivo continua igual ao do Resumo.
 *
 * As colunas são achadas pelo ROTULO do cabeçalho, não por posição: fotografia
 * antiga (aba "Fechado" de antes do gás) não tem a coluna e passa sem alteração.
 * "Gás R$" e "Gás (kg)" ficam, só com o rótulo dizendo que já está somado, para a
 * informação não se perder nem ser somada duas vezes por quem soma colunas.
 */
function resumoComGasNoCombustivel_(valores) {
  if (!valores || valores.length < 3) return valores;
  const cab = valores[1] || [];
  const iComb = cab.indexOf('Combustível R$');
  const iGas = cab.indexOf('Gás R$');
  if (iComb === -1 || iGas === -1) return valores;
  const saida = valores.map(function (l) { return l.slice(); });
  for (let i = 2; i < saida.length; i++) {
    const bruto = saida[i][iGas];
    const gas = Number(bruto);
    if (bruto === '' || bruto === null || !isFinite(gas) || gas === 0) continue;
    saida[i][iComb] = Math.round(((Number(saida[i][iComb]) || 0) + gas) * 100) / 100;
  }
  saida[1][iComb] = 'Combustível + Gás R$';
  saida[1][iGas] = 'Gás R$ (já somado em Combustível)';
  return saida;
}

function resumoExportacaoPeriodo_(mesRef) {
  const atual=normalizarMesReferencia_(param_('MES_REFERENCIA'));
  if (mesRef===atual) return { valores:resumoComGasNoCombustivel_(valoresAbaSnapshot_(aba_(ABAS.RESUMO))), origem:'Resumo calculado da competência aberta (gás somado em Combustível)' };
  const fechado=ss_().getSheetByName('Fechado '+mesRef);
  if (fechado) return { valores:resumoComGasNoCombustivel_(valoresAbaSnapshot_(fechado)), origem:'Fotografia congelada Fechado '+mesRef };
  return { valores:[['Resumo indisponível'],['Não existe aba "Fechado '+mesRef+'". Os lançamentos brutos do período permanecem incluídos nesta exportação.']], origem:'Sem fotografia de Resumo' };
}

function rateioExportacaoPeriodo_(mesRef, lancamentos) {
  const atual=normalizarMesReferencia_(param_('MES_REFERENCIA'));
  if (mesRef===atual) return valoresAbaSnapshot_(aba_(ABAS.RATEIO));
  const totais={};
  lancamentos.forEach(function(l){
    const centro=String(l[COL_LANC.CENTRO-1]||'(sem centro)').trim()||'(sem centro)';
    const tipo=String(l[COL_LANC.TIPO-1]||'');
    // Oficina Ativo é controlado separadamente no Resumo e não compõe TOTAL operacional.
    if (tipo==='Oficina Ativo') return;
    totais[centro]=(totais[centro]||0)+(Number(l[COL_LANC.VALOR-1])||0);
  });
  const linhas=[['Centro de Custo','Soma de lançamentos R$','Observação']];
  Object.keys(totais).sort().forEach(function(c){linhas.push([c,totais[c],'Reconstruído dos snapshots gravados nos lançamentos; não inclui valores cadastrais fixos que não geraram lançamento']);});
  linhas.push(['','','Rateio percentual histórico exato só existe quando a exportação é criada durante a competência/fechamento.']);
  return linhas;
}

/**
 * Cria uma NOVA Planilha Google independente com uma fotografia em valores do período.
 * O arquivo não contém fórmulas ligadas à base principal e pode ser guardado como arquivo mensal.
 */
function exportarPeriodoPlanilha_(mesRef, motivo) {
  exigirExecucaoMutacao_();
  mesRef=normalizarMesReferencia_(mesRef || param_('MES_REFERENCIA'));
  const periodo=periodoDoMes_(mesRef);
  const lancamentos=linhasLancamentosPeriodo_(periodo);
  const odometros=linhasOdometroPeriodo_(periodo);
  const resumo=resumoExportacaoPeriodo_(mesRef);
  const snap=snapshotIntegridadeBase_()[mesRef] || {hash:hashIntegridade_(''),qtdLancamentos:lancamentos.length};
  const agora=new Date();
  const carimbo=Utilities.formatDate(agora,timezone_(),'yyyy-MM-dd_HH-mm-ss');
  const nome=PREFIXO_EXPORTACAO_PERIODO_+mesRef+'_'+carimbo;
  const destino=SpreadsheetApp.create(nome);
  const arquivo=DriveApp.getFileById(destino.getId());
  arquivo.moveTo(pastaExportacoesPeriodo_());

  const info=destino.getSheets()[0];
  info.setName('00_Informacoes');
  const totalLanc=lancamentos.reduce(function(s,l){return s+(String(l[COL_LANC.TIPO-1])==='Oficina Ativo'?0:(Number(l[COL_LANC.VALOR-1])||0));},0);
  // Lia o índice 19 (coluna T), que desde a entrada de Arla/IPVA é o KM/Litro, e não o
  // TOTAL. O "Total apurado" e o Histórico do arquivo recebiam o número errado.
  const totalResumo = resumo.valores && resumo.valores.length >= 3 && resumo.valores[2].length > R_.TOTAL && isFinite(Number(resumo.valores[2][R_.TOTAL])) && Number(resumo.valores[2][R_.TOTAL]) > 0
    ? Number(resumo.valores[2][R_.TOTAL]) : totalLanc;
  const infoValores=[
    ['EXPORTAÇÃO INDEPENDENTE DO PERÍODO',''],
    ['Empresa',String(param_('EMPRESA'))],
    ['Competência',mesRef],
    ['Período',formatarData_(periodo.inicio)+' a '+formatarData_(periodo.fim)],
    ['Exportado em',Utilities.formatDate(agora,timezone_(),'dd/MM/yyyy HH:mm:ss')],
    ['Exportado por',emailContextoAtual_()],
    ['Versão do sistema',VERSAO_SISTEMA],
    ['Regra de competência','Dia 26 do mês anterior até dia 25 do mês de referência'],
    ['Base de rateio',String(param_('BASE_RATEIO'))],
    ['Custo hora motorista R$',Number(param_('CUSTO_HORA_MOTORISTA'))||0],
    ['Motivo',String(motivo||'manual')],
    ['Qtd. lançamentos',lancamentos.length],
    ['Qtd. leituras odômetro',odometros.length],
    ['Total apurado do Resumo R$',totalResumo],
    ['Soma bruta operacional dos lançamentos R$',totalLanc],
    ['Hash de integridade da competência',snap.hash||''],
    ['Origem do Resumo',resumo.origem],
    ['Arquivo de origem',ss_().getName()],
    ['ID da planilha de origem',ss_().getId()],
    ['Aviso','Arquivo-snapshot em valores. Não depende de fórmulas ou vínculos com a planilha original.']
  ];
  prepararAbaExportacao_(info,infoValores,1);
  info.getRange('A1:B1').setBackground(CORES.PRETO).setFontColor(CORES.BRANCO).setFontWeight('bold');
  info.getRange('A2:A20').setFontWeight('bold');
  info.setColumnWidth(1,270); info.setColumnWidth(2,560);
  info.getRange('B10').setNumberFormat('R$ #,##0.00');
  info.getRange('B14:B15').setNumberFormat('R$ #,##0.00');

  function nova(nomeAba,valores,cab){const s=destino.insertSheet(nomeAba);prepararAbaExportacao_(s,valores,cab);return s;}
  const sResumo=nova('01_Resumo',resumo.valores,2);
  const cabLanc=CABECALHOS[ABAS.LANCAMENTOS].slice();   // fonte unica: nao duplica o schema
  const sLanc=nova('02_Lancamentos',[cabLanc].concat(lancamentos),1);
  if(lancamentos.length){sLanc.getRange(2,1,lancamentos.length,1).setNumberFormat('dd/mm/yyyy');sLanc.getRange(2,4,lancamentos.length,1).setNumberFormat('#,##0.000');sLanc.getRange(2,5,lancamentos.length,1).setNumberFormat('R$ #,##0.00');}
  const sOdo=nova('03_Odometro',[['Data','Placa / ID','KM / Horímetro']].concat(odometros),1);
  if(odometros.length){sOdo.getRange(2,1,odometros.length,1).setNumberFormat('dd/mm/yyyy');sOdo.getRange(2,3,odometros.length,1).setNumberFormat('#,##0');}
  nova('04_RateioCentro',rateioExportacaoPeriodo_(mesRef,lancamentos), mesRef===normalizarMesReferencia_(param_('MES_REFERENCIA'))?2:1);

  const placas={}; lancamentos.forEach(function(l){if(l[1])placas[normalizaPlaca_(l[1])]=true;}); odometros.forEach(function(l){if(l[1])placas[normalizaPlaca_(l[1])]=true;});
  const veiculos=dadosVeiculosExecucao_().filter(function(l){return placas[normalizaPlaca_(l[0])]===true;});
  nova('05_Veiculos',[['Placa / ID','Descrição','Categoria','Centro de Custo','Código Patrimônio','Depreciação Mensal','Emplacamento/IPVA','Seguro','Bônus','Preço Comb. Próprio','Ativo','Aba de Origem']].concat(veiculos),1);
  const centros=aba_(ABAS.CENTROS); const centrosVal=centros.getLastRow()>=1?centros.getRange(1,1,centros.getLastRow(),Math.min(TOTAL_COL_CENTRO,centros.getMaxColumns())).getValues():[CABECALHOS[ABAS.CENTROS]];
  nova('06_Centros',centrosVal,1);

  const atual=normalizarMesReferencia_(param_('MES_REFERENCIA'));
  let pend=[['Origem','Placa / ID','Problema','Detalhe','Status','Observação','Validado em']];
  if(mesRef===atual){const conf=ss_().getSheetByName(ABAS.CONFERENCIA);if(conf&&conf.getLastRow()>=3)pend=pend.concat(conf.getRange(3,1,conf.getLastRow()-2,7).getValues());}
  else pend.push(['','','Snapshot de pendências não disponível retroativamente','','','','']);
  nova('07_Pendencias',pend,1);

  const hist=historicoAtePeriodo_(mesRef);
  const existeMesHist=hist.some(function(l){return String(l[0]||'').trim()===mesRef;});
  if(!existeMesHist) hist.push([mesRef,totalResumo,lancamentos.length,snap.hash||'',agora,'SNAPSHOT V'+VERSAO_SISTEMA+' — exportação do período']);
  hist.sort(function(a,b){return String(a[0]||'').localeCompare(String(b[0]||''));});
  const sHist=nova('08_Historico',[['Período','Total Geral R$','Qtd. Lançamentos','Hash Integridade','Fechado / Baseline em','Responsável / Origem']].concat(hist),1);
  if(hist.length){sHist.getRange(2,2,hist.length,1).setNumberFormat('R$ #,##0.00');sHist.getRange(2,5,hist.length,1).setNumberFormat('dd/mm/yyyy hh:mm:ss');}

  destino.setActiveSheet(info);
  SpreadsheetApp.flush();
  const props=PropertiesService.getScriptProperties();
  props.setProperties({ULTIMA_EXPORTACAO_PERIODO_ID:destino.getId(),ULTIMA_EXPORTACAO_PERIODO_MES:mesRef,ULTIMA_EXPORTACAO_PERIODO_EM:String(agora.getTime())},false);
  registrarLog_('Exportar período',mesRef+' • '+nome+' • '+String(motivo||'manual'));
  return {ok:true,id:destino.getId(),nome:nome,url:arquivo.getUrl(),mes:mesRef,periodo:formatarData_(periodo.inicio)+' a '+formatarData_(periodo.fim),lancamentos:lancamentos.length,hash:snap.hash||''};
}

function exportarPeriodoComAviso() {
  exigirExecucaoMutacao_();
  const ui=SpreadsheetApp.getUi();
  const atual=normalizarMesReferencia_(param_('MES_REFERENCIA'));
  const r=ui.prompt('Exportar período em planilha','Informe a competência no formato AAAA-MM.\n\nCompetência aberta: '+atual+'\nO arquivo será uma fotografia independente, somente com valores.',ui.ButtonSet.OK_CANCEL);
  if(r.getSelectedButton()!==ui.Button.OK)return;
  let exp;
  try { exp=exportarPeriodoPlanilha_(r.getResponseText().trim()||atual,'manual pela planilha'); }
  catch(e){alerta_('Exportação não realizada',e.message);return;}
  alerta_('Período exportado','Arquivo: '+exp.nome+'\nPeríodo: '+exp.periodo+'\nLançamentos: '+exp.lancamentos+'\n\n'+exp.url);
}

const PASTA_RELATORIOS = 'Relatórios Frota';
const ABAS_EXPORTAVEIS_ = [ABAS.RESUMO, ABAS.DASHBOARD, ABAS.RATEIO, ABAS.RELATORIOS, ABAS.CONSULTA];

/** Gera o PDF de uma aba e devolve o arquivo criado no Drive. */
function exportarAbaComoPdf_(nomeAba) {
  exigirExecucaoMutacao_();
  nomeAba = String(nomeAba || '').trim();
  if (ABAS_EXPORTAVEIS_.indexOf(nomeAba) === -1) {
    throw new Error('Exportação bloqueada para a aba "' + nomeAba + '". Use somente relatórios autorizados do sistema.');
  }
  const sheet = aba_(nomeAba);
  const planilha = ss_();

  const parametros = [
    'format=pdf',
    'gid=' + sheet.getSheetId(),
    'portrait=false',          // paisagem: os relatórios são largos
    'size=A4',
    'fitw=true',               // encaixa a largura na página
    'scale=4',                 // "ajustar à largura"
    'gridlines=false',
    'printtitle=false',
    'sheetnames=false',
    'pagenumbers=true',
    'attachment=true',
    'top_margin=0.40', 'bottom_margin=0.40',
    'left_margin=0.30', 'right_margin=0.30',
    'horizontal_alignment=CENTER',
  ].join('&');

  const url = 'https://docs.google.com/spreadsheets/d/' + planilha.getId() +
    '/export?' + parametros;

  const resposta = UrlFetchApp.fetch(url, {
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    muteHttpExceptions: true,
  });
  if (resposta.getResponseCode() !== 200) {
    throw new Error('Não consegui gerar o PDF (HTTP ' + resposta.getResponseCode() + ').');
  }

  const nomeArquivo = nomeDoArquivo_(nomeAba);
  const blob = resposta.getBlob().setName(nomeArquivo);
  return pastaDeRelatorios_().createFile(blob);
}

function nomeDoArquivo_(nomeAba) {
  const mes = normalizarMesReferencia_(param_('MES_REFERENCIA'));
  const semAcento = nomeAba.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return 'Frota_' + semAcento.replace(/\s+/g, '_') + '_' + mes + '.pdf';
}

/** Pasta no Drive onde os PDFs ficam guardados (criada na primeira vez). */
function pastaDeRelatorios_() {
  exigirExecucaoMutacao_();
  const props=PropertiesService.getScriptProperties();
  const id=props.getProperty('PASTA_RELATORIOS_FROTA_ID');
  if(id){ try{return DriveApp.getFolderById(id);}catch(e){} }
  const arquivo=DriveApp.getFileById(ss_().getId());
  let pai=null;
  try{const pais=arquivo.getParents(); if(pais.hasNext()) pai=pais.next();}catch(e){}
  let pasta=null;
  try{const existentes=pai?pai.getFoldersByName(PASTA_RELATORIOS):DriveApp.getFoldersByName(PASTA_RELATORIOS); if(existentes.hasNext())pasta=existentes.next();}catch(e){}
  if(!pasta)pasta=pai?pai.createFolder(PASTA_RELATORIOS):DriveApp.createFolder(PASTA_RELATORIOS);
  props.setProperty('PASTA_RELATORIOS_FROTA_ID',pasta.getId());
  return pasta;
}

// --------------------------------------------- PDF do rateio por centro
//
// V4.22: `exportarAbaComoPdf_` fotografa a aba — o PDF sai com a cara da
// planilha, grade e tudo. Aqui o documento e MONTADO, entao ele pode ter
// cabecalho institucional, faixa de indicadores, tipografia propria e as
// ressalvas por escrito. Sao coisas diferentes e as duas continuam existindo.

/** Texto seguro dentro do HTML. */
function escHtml_(valor) {
  return String(valor == null ? '' : valor)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** R$ 1.234,56 — sempre por numBR_, nunca toFixed (ver a armadilha do ponto). */
function brlPdf_(valor) { return 'R$ ' + numBR_(valor, 2); }

/**
 * Compara nomes de centro em ordem NUMERICA, nao alfabetica.
 *
 * "Loja 10" vem depois de "Loja 2" para uma pessoa e ANTES para o
 * `localeCompare`, que compara caractere a caractere: '1' < '2'. Com os nomes
 * zerados a esquerda ("Loja 02") o alfabetico até acerta, mas basta um centro
 * cadastrado sem o zero para a lista sair fora de ordem — e ninguem
 * desconfia de uma lista, so procura e nao acha.
 *
 * Quebra o nome em pedacos de texto e de numero e compara numero com numero.
 */
function compararCentroNatural_(a, b) {
  const pa = String(a == null ? '' : a).toUpperCase().match(/\d+|\D+/g) || [];
  const pb = String(b == null ? '' : b).toUpperCase().match(/\d+|\D+/g) || [];
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i], y = pb[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    const nx = /^\d/.test(x), ny = /^\d/.test(y);
    if (nx && ny) {
      const d = Number(x) - Number(y);
      if (d) return d;
    } else {
      const d = x.localeCompare(y, 'pt-BR');
      if (d) return d;
    }
  }
  return 0;
}

/** Folha de estilo dos PDFs montados. Uma so, para os documentos combinarem. */
function estiloPdf_() {
  return '@page { size: A4 landscape; margin: 12mm 10mm; }' +
    'body { font-family: Arial, Helvetica, sans-serif; color: ' + CORES.PRETO + '; font-size: 9pt; margin:0; }' +
    '.faixa { border-bottom: 3px solid ' + CORES.LARANJA + '; padding-bottom: 7px; margin-bottom: 12px; }' +
    '.empresa { font-size: 8pt; letter-spacing: 1.4px; text-transform: uppercase; color: ' + CORES.GRAFITE + '; }' +
    'h1 { font-size: 17pt; margin: 3px 0 2px; font-weight: bold; }' +
    'h2 { font-size: 12pt; margin: 0 0 8px; padding-bottom: 4px; ' +
      'border-bottom: 2px solid ' + CORES.LARANJA + '; }' +
    '.sub { font-size: 9pt; color: ' + CORES.GRAFITE + '; }' +
    '.secao { margin-top: 18px; }' +
    '.quebra { page-break-before: always; }' +
    '.kpis { border-collapse: separate; border-spacing: 0; margin: 0 0 12px 0; table-layout: auto; }' +
    '.kpis td { background: ' + CORES.CINZA + '; padding: 9px 22px 9px 13px; ' +
      'border-left: 3px solid ' + CORES.LARANJA + '; white-space: nowrap; }' +
    '.kpis .rot { font-size: 7.5pt; text-transform: uppercase; letter-spacing: .7px; color: ' + CORES.GRAFITE + '; }' +
    '.kpis .val { font-size: 14pt; font-weight: bold; padding-top: 2px; line-height: 1.15; }' +
    '.kpis .val + .rot { padding-top: 2px; }' +
    'table.dados { width: 100%; border-collapse: collapse; }' +
    'table.dados th { background: ' + CORES.PRETO + '; color: #fff; font-size: 7.5pt; ' +
      'text-transform: uppercase; letter-spacing: .5px; padding: 7px 8px; text-align: left; }' +
    'table.dados th.n, table.dados td.n { text-align: right; }' +
    'table.dados td { padding: 5px 8px; border-bottom: 1px solid #e3e0de; }' +
    'table.dados tbody tr:nth-child(even) td { background: #faf9f8; }' +
    'tr.orfao td { background: ' + CORES.VERMELHO + ' !important; }' +
    'tr.loja td { background: ' + CORES.LARANJA_CLARO + ' !important; font-weight: bold; }' +
    // 23 colunas numa folha A4 deitada: sem isto a tabela estoura a margem e
    // o navegador corta a direita sem avisar.
    'table.compacta th { font-size: 5.6pt; padding: 5px 3px; letter-spacing: 0; }' +
    'table.compacta td { font-size: 6.4pt; padding: 3px 3px; }' +
    'table.compacta tr.total td { font-size: 7pt; padding-top: 5px; }' +
    // Sem isto o navegador quebra "R$ 1.234,00" em duas linhas dentro da
    // celula estreita, e a tabela fica ilegivel sem dar erro nenhum.
    'table.compacta td.n, table.compacta th.n { white-space: nowrap; }' +
    '.centro { font-weight: bold; }' +
    '.tag { font-size: 6.5pt; font-weight: normal; text-transform: uppercase; letter-spacing: .5px; ' +
      'background: ' + CORES.VERMELHO + '; color: #8a1c1c; padding: 1px 5px; margin-left: 6px; border-radius: 2px; }' +
    '.neg { color: #8a1c1c; }' +
    '.forte { font-weight: bold; }' +
    'tr.total td { border-top: 2.5px solid ' + CORES.PRETO + '; border-bottom: none; ' +
      'font-weight: bold; font-size: 10pt; padding-top: 8px; background: #fff !important; }' +
    '.notas { margin-top: 14px; border-left: 3px solid ' + CORES.LARANJA + '; ' +
      'background: ' + CORES.CINZA + '; padding: 9px 12px; font-size: 8pt; }' +
    '.notas b { text-transform: uppercase; font-size: 7.5pt; letter-spacing: .7px; }' +
    '.notas li { margin: 4px 0; }' +
    '.fora { margin-top: 8px; background: ' + CORES.AMARELO + '; padding: 7px 11px; font-size: 8pt; }' +
    '.rodape { margin-top: 14px; border-top: 1px solid #ddd; padding-top: 6px; ' +
      'font-size: 7.5pt; color: ' + CORES.GRAFITE + '; }';
}

/** Faixa de topo: empresa, titulo e a linha de contexto. */
function cabecalhoPdf_(titulo, competencia, periodo, contextoExtra) {
  return '<div class="faixa">' +
    '<div class="empresa">' + escHtml_(String(param_('EMPRESA'))) + '</div>' +
    '<h1>' + escHtml_(titulo) + '</h1>' +
    '<div class="sub">Competência <b>' + escHtml_(nomeDoMes_(competencia)) + '</b> (' +
      escHtml_(competencia) + ') &nbsp;•&nbsp; período de ' +
      escHtml_(formatarData_(periodo.inicio)) + ' a ' + escHtml_(formatarData_(periodo.fim)) +
      (contextoExtra ? ' &nbsp;•&nbsp; ' + contextoExtra : '') + '</div></div>';
}

function rodapePdf_(complemento) {
  return '<div class="rodape">Gerado em ' +
    escHtml_(Utilities.formatDate(new Date(), timezone_(), 'dd/MM/yyyy HH:mm')) +
    ' por ' + escHtml_(String(emailContextoAtual_() || 'sistema')) +
    ' &nbsp;•&nbsp; Sistema de Controle de Custos de Frota v' + escHtml_(VERSAO_SISTEMA) +
    (complemento ? ' &nbsp;•&nbsp; ' + complemento : '') + '</div>';
}

function notasPdf_(notas) {
  if (!notas.length) return '';
  return '<div class="notas"><b>Observações desta apuração</b><ul>' +
    notas.map(function (n) { return '<li>' + escHtml_(n) + '</li>'; }).join('') +
    '</ul></div>';
}

/** As ressalvas da apuracao do rateio, em texto. */
function notasRateio_(a) {
  const notas = [];
  if (Math.abs(a.somaPercentual - 1) > 0.0001) {
    notas.push('Os percentuais cadastrados somam ' + numBR_(a.somaPercentual * 100, 3) +
      '%. O sistema normaliza para 100% antes de ratear, senão distribuiria mais ' +
      'do que existe e o rateio não fecharia com o Resumo.');
  }
  if (!a.proprio) {
    notas.push(a.origemPercentuais === 'cadastro'
      ? 'Esta competência ainda não tem percentuais próprios: usou os do cadastro de centros.'
      : 'Percentuais herdados da competência ' + a.origemPercentuais + '.');
  }
  if (a.aproximado) {
    notas.push('Competência encerrada, ' +
      (a.cacheHit ? 'lida do cache de apuração' : 'recalculada a partir dos lançamentos') +
      '. O seguro usa o cadastro atual do veículo.');
  }
  if (a.orfaos.length) {
    notas.push('Centros que aparecem nos veículos mas não estão cadastrados, e por isso ' +
      'não recebem rateio: ' + a.orfaos.join(', ') + '.');
  }
  return notas;
}

/**
 * A secao do rateio: indicador, tabela e a linha de conferencia.
 *
 * Devolve o HTML e os numeros, porque o documento unificado precisa dos
 * totais na capa sem reapurar.
 */
function secaoRateioPdf_(a) {
  const totalGeral = a.linhas.reduce(function (t, l) { return t + l.total; }, 0);
  const totalRateio = a.linhas.reduce(function (t, l) { return t + l.rateio; }, 0);
  const naoAlocado = a.linhas
    .filter(function (l) { return !l.recebe && l.total > 0; })
    .reduce(function (t, l) { return t + l.total; }, 0);

  const recebedores = a.linhas
    .filter(function (l) { return l.recebe; })
    .slice()
    .sort(function (x, y) { return compararCentroNatural_(x.centro, y.centro); });
  const totalLojas = recebedores.reduce(function (t, l) { return t + l.total; }, 0);

  const linhas = recebedores.map(function (l) {
    const fatia = totalLojas > 0 ? (l.total / totalLojas) * 100 : 0;
    return '<tr' + (l.orfao ? ' class="orfao"' : '') + '>' +
      '<td class="centro">' + escHtml_(l.centro) +
        (l.orfao ? '<span class="tag">não cadastrado</span>' : '') + '</td>' +
      '<td class="n">' + brlPdf_(l.direto) + '</td>' +
      '<td class="n">' + (l.recebe ? numBR_(l.percentual * 100, 2) + '%' : '—') + '</td>' +
      '<td class="n">' + (l.rateio ? brlPdf_(l.rateio) : '—') + '</td>' +
      '<td class="n forte">' + brlPdf_(l.total) + '</td>' +
      '<td class="n">' + numBR_(fatia, 2) + '%</td></tr>';
  }).join('');

  // O indicador vai SEPARADO da tabela: no documento de uma seção só ele
  // encabeça a página, no unificado ele já está na capa e repeti-lo logo
  // abaixo do título da seção fica redundante.
  const kpi = '<td><div class="rot">Custo total da frota</div>' +
    '<div class="val">' + brlPdf_(totalGeral) + '</div>' +
    '<div class="rot">sendo ' + brlPdf_(totalRateio) + ' redistribuídos</div></td>';

  const html =
    '<table class="dados"><thead><tr>' +
      '<th>Centro de Custo</th><th class="n">Custo Direto</th><th class="n">% Rateio</th>' +
      '<th class="n">Rateio Recebido</th><th class="n">Total</th><th class="n">% do Total</th>' +
    '</tr></thead><tbody>' + linhas +
    '<tr class="total"><td>TOTAL</td>' +
      '<td class="n">' + brlPdf_(recebedores.reduce(function (t, l) { return t + l.direto; }, 0)) + '</td>' +
      '<td class="n">—</td>' +
      '<td class="n">' + brlPdf_(totalRateio) + '</td>' +
      '<td class="n">' + brlPdf_(totalLojas) + '</td>' +
      '<td class="n">100,00%</td></tr></tbody></table>' +
    (naoAlocado > 0
      ? '<div class="fora">Além desta lista, <b>' + brlPdf_(naoAlocado) + '</b> ficaram em ' +
        'centros que não recebem rateio (aparecem nos veículos mas não estão cadastrados). ' +
        'Custo total da frota na competência: <b>' + brlPdf_(totalGeral) + '</b>.</div>'
      : '');

  return { html: html, kpi: kpi, totalGeral: totalGeral, totalRateio: totalRateio,
    totalLojas: totalLojas, naoAlocado: naoAlocado, lojas: recebedores.length };
}

function htmlRateioPdf_(mesRef) {
  const a = apurarRateio_(mesRef);
  const periodo = periodoDoMes_(a.competencia);
  const baseNomes = String(param_('BASE_RATEIO')).split(',')
    .map(function (n) { return normalizarCentroCusto_(n.trim()); })
    .filter(function (n) { return n; });
  const secao = secaoRateioPdf_(a);

  return '<!doctype html><html><head><meta charset="utf-8"><style>' + estiloPdf_() +
    '</style></head><body>' +
    cabecalhoPdf_('Rateio por Centro de Custo', a.competencia, periodo,
      'base do rateio: ' + escHtml_(baseNomes.join(', ') || '—')) +
    '<table class="kpis"><tr>' + secao.kpi + '</tr></table>' +
    secao.html +
    notasPdf_(notasRateio_(a)) +
    rodapePdf_('O rateio distribui o custo dos centros-base entre os que recebem; ' +
      'o total geral é igual ao do Resumo da competência.') +
    '</body></html>';
}

/** Gera o PDF do rateio e devolve o arquivo no Drive. */
/**
 * Desenha qualquer relatorio {colunas, linhas, totais} como tabela do PDF.
 *
 * Generico de proposito: assim o PDF e a tela leem a MESMA funcao de
 * relatorio, e um numero diferente no papel e no app deixa de ser possivel.
 * Formata pelo tipo declarado na coluna, para nao haver um formatador no
 * servidor e outro no cliente.
 */
// V4.37: 'litros' e 'media' FALTAVAM aqui, e isso tinha tres efeitos, todos
// silenciosos: no PDF a celula caia no ramo de texto e saia como numero cru
// ("248.065"), que em pt-BR se le como MILHAR; a coluna saia alinhada a
// esquerda, como texto; e o rodape nao somava os litros, porque o somador
// pergunta a esta mesma lista quem e numero.
/**
 * Tipos de coluna numerica. Lista unica, lida por TRES formatadores: a tela, o
 * PDF e a planilha.
 *
 * 'litros' sao 3 casas, que e a precisao de UM abastecimento. 'volume' e 1
 * casa, para soma de milhares de litros: "14.902,100" num total de mes nao
 * acrescenta informacao nenhuma e atrapalha a leitura — foi exatamente a
 * queixa que criou este tipo.
 */
const TIPOS_NUMERICOS_RELATORIO_ = ['moeda', 'moeda3', 'numero', 'decimal',
  'litros', 'volume', 'media'];

/** O tipo declarado na coluna do relatorio e numerico? Dono unico da lista. */
function tipoEhNumerico_(tipo) {
  return TIPOS_NUMERICOS_RELATORIO_.indexOf(tipo) !== -1;
}

function tabelaRelatorioPdf_(rel, opcoes) {
  function celula(valor, tipo, forte) {
    const numerico = tipoEhNumerico_(tipo);
    let texto;
    if (valor === null || valor === undefined || valor === '') texto = numerico ? '—' : '';
    else if (tipo === 'moeda') texto = brlPdf_(valor);
    else if (tipo === 'moeda3') texto = 'R$ ' + numBR_(valor, 3);
    else if (tipo === 'numero') texto = numBR_(valor, 0);
    else if (tipo === 'decimal') texto = numBR_(valor, 2) + '%';
    else if (tipo === 'litros') texto = numBR_(valor, 3);
    else if (tipo === 'volume') texto = numBR_(valor, 1);
    else if (tipo === 'media') texto = numBR_(valor, 2);
    else texto = escHtml_(valor);
    return '<td class="' + (numerico ? 'n' : '') + (forte ? ' forte' : '') + '">' + texto + '</td>';
  }

  const cabecalho = rel.colunas.map(function (c) {
    const n = tipoEhNumerico_(c.tipo);
    return '<th' + (n ? ' class="n"' : '') + '>' + escHtml_(c.titulo) + '</th>';
  }).join('');

  // A primeira coluna de texto sai em negrito, como na seção do rateio: é o
  // identificador da linha, e o olho procura por ela.
  const corpo = rel.linhas.map(function (linha) {
    return '<tr>' + linha.map(function (v, i) {
      const tipo = rel.colunas[i] ? rel.colunas[i].tipo : 'texto';
      const td = celula(v, tipo, false);
      return (i === 0 && tipo === 'texto') ? td.replace('<td class="', '<td class="centro ') : td;
    }).join('') + '</tr>';
  }).join('');

  // TOTAL de uma tabela com UMA linha so repete a linha. Era o que fazia o
  // relatorio parecer duplicado: o mesmo numero duas vezes, em negrito.
  const totais = (rel.totais && rel.totais.length && rel.linhas.length > 1)
    ? '<tr class="total">' + rel.totais.map(function (v, i) {
        if (i === 0 && (v === null || v === undefined)) return '<td>TOTAL</td>';
        return celula(v, rel.colunas[i] ? rel.colunas[i].tipo : 'texto', true);
      }).join('') + '</tr>'
    : '';

  const classe = 'dados' + (opcoes && opcoes.compacta ? ' compacta' : '');
  return '<table class="' + classe + '"><thead><tr>' + cabecalho + '</tr></thead><tbody>' +
    (corpo || '<tr><td colspan="' + rel.colunas.length + '">Nenhum lançamento no período.</td></tr>') +
    totais + '</tbody></table>';
}

/**
 * Os dois relatorios do fechamento, com a mesma regra de competencia.
 *
 * O PDF e a planilha leem daqui. Sao o mesmo documento em dois formatos: uma
 * regra de competencia em cada um seria a chance de o XLSX aceitar um mes que
 * o PDF recusa, e o erro so apareceria no que ja saiu da empresa.
 *
 * SO a competencia aberta: os dois numeros vem do RESUMO, que tem apenas o
 * periodo corrente. Deixar escolher outro mes produziria um documento com o
 * cabecalho de um mes e os valores de outro — e esse erro vai assinado para
 * fora. Melhor recusar e dizer por que.
 *
 * O total e sempre a ULTIMA coluna, nao um indice fixo: quando a Loja entrou
 * na frente (V4.24.2) o indice do total andou uma casa, e um numero trocado
 * em silencio no rodape e exatamente o defeito que nao da erro.
 */
function dadosFechamento_(mesRef) {
  const aberta = normalizarMesReferencia_(param_('MES_REFERENCIA'));
  const alvo = normalizarMesReferencia_(mesRef || aberta);
  // V4.53: competencia anterior passou a sair, da FOTOGRAFIA do fechamento.
  // Antes era recusada porque o Resumo so tem o periodo corrente — a recusa
  // estava certa para a fonte errada, nao para a pergunta.
  const op = relatorioOperacionalVeiculos_(null, null, null, alvo);
  const fechado = alvo !== aberta;
  const iTotal = op.colunas.length - 2;      // a ultima coluna e o Setor
  const iDep = op.colunas.length - 6;
  return {
    competencia: alvo,
    periodo: periodoDoMes_(alvo),
    op: op,
    fechado: fechado,
    // O documento tem de dizer de ONDE vieram os numeros. Um PDF de um mes
    // fechado e um do mes corrente sao documentos diferentes, e so o rodape
    // distingue os dois depois de impressos.
    fonte: fechado
      ? 'Valores da fotografia do fechamento de ' + alvo + ' — exatamente como foram ' +
        'assinados naquela data.'
      : 'Valores do Resumo corrente, ainda em aberto.',
    total: Number(op.totais[iTotal]) || 0,
    totalDep: Number(op.totais[iDep]) || 0,
    veiculos: op.linhas.length,
  };
}

const SUB_FECHAMENTO_ = 'Uma linha por veículo, com todas as rubricas da competência. ' +
  'Ordenado por setor e, dentro dele, pela placa.';
const NOTA_IPVA_FECHAMENTO_ = 'O IPVA não tem coluna: já vem embutido no valor da ' +
  'depreciação que a contabilidade envia. O TOTAL é a soma das colunas de valor deste ' +
  'relatório, inclusive multa e depreciação; "Veículo novo" é imobilizado e fica fora.';

/**
 * Documento unico do fechamento em PDF, para a contabilidade.
 */
function htmlFechamentoPdf_(mesRef) {
  const d = dadosFechamento_(mesRef);

  return '<!doctype html><html><head><meta charset="utf-8"><style>' + estiloPdf_() +
    '</style></head><body>' +
    cabecalhoPdf_('Relatório Operacional dos Veículos', d.competencia, d.periodo) +

    '<table class="kpis"><tr>' +
      '<td><div class="rot">Total da frota</div><div class="val">' + brlPdf_(d.total) + '</div>' +
        '<div class="rot">' + numBR_(d.veiculos, 0) + ' veículos</div></td>' +
      '<td><div class="rot">Depreciação no total</div><div class="val">' + brlPdf_(d.totalDep) + '</div>' +
        '<div class="rot">IPVA embutido</div></td>' +
    '</tr></table>' +

    '<p class="sub" style="margin:0 0 8px">' + escHtml_(SUB_FECHAMENTO_) + '</p>' +
    tabelaRelatorioPdf_(d.op, { compacta: true }) +

    rodapePdf_(escHtml_(d.fonte) + ' Cada veículo é vinculado ao setor pelo centro de ' +
      'custo do cadastro. ' + escHtml_(NOTA_IPVA_FECHAMENTO_)) +
    '</body></html>';
}

/**
 * Formato de exibicao da planilha para o tipo declarado na coluna.
 *
 * O tipo e declarado uma vez, na funcao do relatorio, e serve a tela, ao PDF
 * e a planilha. Um formatador por destino era o caminho curto para o PDF
 * dizer R$ 1.234,00 e a planilha entregar texto.
 */
function formatoPlanilha_(tipo) {
  if (tipo === 'moeda') return 'R$ #,##0.00';
  if (tipo === 'moeda3') return 'R$ #,##0.000';
  if (tipo === 'numero') return '#,##0';
  if (tipo === 'decimal') return '#,##0.00"%"';
  if (tipo === 'litros') return '#,##0.000';
  if (tipo === 'volume') return '#,##0.0';
  if (tipo === 'media') return '#,##0.00';
  return '@';
}

/**
 * Escreve um relatorio {colunas, linhas, totais} numa aba da planilha.
 *
 * Numero vai como NUMERO, com formato de exibicao — nunca como texto ja
 * formatado. Quem recebe a planilha vai somar, filtrar e conferir, e uma
 * coluna de texto que parece dinheiro quebra tudo isso sem dar erro. Em
 * pt-BR ainda corre o risco de o ponto do milhar virar decimal na abertura.
 *
 * Generico de proposito: a mesma funcao desenha as duas secoes, entao elas
 * nao tem como divergir de formatacao.
 */
function escreverRelatorioNaAba_(aba, rel, titulo, subtitulo, larguras) {
  const nCols = rel.colunas.length;
  const LINHA_CAB = 4;
  const necessarias = LINHA_CAB + rel.linhas.length + 2;
  if (aba.getMaxRows() < necessarias) aba.insertRowsAfter(aba.getMaxRows(), necessarias - aba.getMaxRows());
  if (aba.getMaxColumns() < nCols) aba.insertColumnsAfter(aba.getMaxColumns(), nCols - aba.getMaxColumns());

  // Titulo e contexto SEM mesclar e SEM quebra de linha. Mesclar a primeira
  // linha nas 23 colunas e depois pedir autoResize fazia o Sheets alargar a
  // coluna A ate caber o titulo inteiro: a planilha abria com uma coluna de
  // meia tela. O texto transborda visualmente, que e o comportamento normal
  // de uma celula de titulo.
  aba.getRange(1, 1).setValue(titulo).setFontWeight('bold').setFontSize(13);
  aba.getRange(2, 1).setValue(subtitulo).setFontColor(CORES.GRAFITE);

  // Faixa de grupo sobre as colunas que o modelo da contabilidade agrupa
  // ("Combustível" por cima de litros e R$). Vai na linha de cima do
  // cabecalho, que ate aqui ficava vazia.
  const grupos = (rel.grupos || []).filter(function (g) {
    return g.ate >= g.de && g.ate <= nCols;
  });
  if (grupos.length) {
    // A linha inteira numa escrita so, e depois so as junções: escrita de
    // planilha dentro de laco e o custo mais caro do Apps Script.
    const faixaGrupo = new Array(nCols).fill('');
    grupos.forEach(function (g) { faixaGrupo[g.de - 1] = g.titulo; });
    aba.getRange(LINHA_CAB - 1, 1, 1, nCols).setValues([faixaGrupo])
      .setHorizontalAlignment('center').setFontWeight('bold')
      .setBackground(CORES.LARANJA_CLARO);
    grupos.forEach(function (g) {
      if (g.ate > g.de) aba.getRange(LINHA_CAB - 1, g.de, 1, g.ate - g.de + 1).merge();
    });
  }

  aba.getRange(LINHA_CAB, 1, 1, nCols)
    .setValues([rel.colunas.map(function (c) { return c.titulo; })])
    .setBackground(CORES.LARANJA).setFontColor(CORES.PRETO).setFontWeight('bold').setWrap(true);

  if (rel.linhas.length) {
    aba.getRange(LINHA_CAB + 1, 1, rel.linhas.length, nCols).setValues(rel.linhas);
  }

  const linhaTotal = LINHA_CAB + rel.linhas.length + 1;
  if (rel.totais && rel.totais.length && rel.linhas.length > 1) {
    const total = rel.totais.map(function (v, i) {
      if (v === null || v === undefined) return i === 0 ? 'TOTAL' : '';
      return v;
    });
    aba.getRange(linhaTotal, 1, 1, nCols).setValues([total])
      .setFontWeight('bold').setBackground(CORES.CINZA);
  }

  // Formato e alinhamento do bloco inteiro em duas chamadas, nao uma por
  // coluna: escrita de planilha dentro de laco e o custo mais caro do Apps
  // Script, e `conferir_desempenho.js` reprova quem volta a fazer isso.
  // O bloco inclui a linha de total — ela tambem e numero.
  const modeloFormato = rel.colunas.map(function (c) { return formatoPlanilha_(c.tipo); });
  const modeloAlinho = rel.colunas.map(function (c) {
    return tipoEhNumerico_(c.tipo) ? 'right' : 'left';
  });
  const nLinhasFormato = rel.linhas.length + 1;
  const formatos = [], alinhos = [];
  for (let i = 0; i < nLinhasFormato; i++) { formatos.push(modeloFormato); alinhos.push(modeloAlinho); }
  const bloco = aba.getRange(LINHA_CAB + 1, 1, nLinhasFormato, nCols);
  bloco.setNumberFormats(formatos);
  bloco.setHorizontalAlignments(alinhos);

  aba.setFrozenRows(LINHA_CAB);

  // Largura declarada, nao autoResize. Alem do problema do titulo, o
  // autoResize mede o conteudo: um mes com um veiculo de descricao longa
  // sairia com a planilha em outra largura que o mes anterior.
  const padrao = rel.colunas.map(function (c) {
    if (c.tipo === 'texto') return 150;
    if (c.tipo === 'numero') return 90;
    return 110;
  });
  for (let i = 0; i < nCols; i++) {
    const l = Number(larguras && larguras[i]) || padrao[i];
    aba.setColumnWidth(i + 1, Math.max(60, Math.min(l, 320)));
  }
  // Os blocos extras saem LOGO ABAIXO do total, um depois do outro — o mesmo
  // que o PDF faz, pela mesma lista. Antes so ia para a tela, e o catalogo
  // precisava avisar "a versao da planilha nao traz o consolidado": o arquivo
  // que ia para a contabilidade era menor que o que estava na tela.
  let proxima = linhaTotal + 2;
  blocosDoRelatorio_(rel, 'antes').concat(blocosDoRelatorio_(rel, 'depois'))
    .forEach(function (bloco) {
    const nColsB = bloco.colunas.length;
    const temTotal = !!(bloco.totais && bloco.totais.length && bloco.linhas.length > 1);
    const altura = 2 + bloco.linhas.length + (temTotal ? 1 : 0) + 1;
    if (aba.getMaxRows() < proxima + altura) {
      aba.insertRowsAfter(aba.getMaxRows(), proxima + altura - aba.getMaxRows());
    }
    if (aba.getMaxColumns() < nColsB) {
      aba.insertColumnsAfter(aba.getMaxColumns(), nColsB - aba.getMaxColumns());
    }
    // Titulo e subtitulo numa escrita so: escrita por celula e o custo mais
    // caro do Apps Script, e com varios blocos isso vira uma por bloco.
    aba.getRange(proxima, 1, 1, Math.min(2, nColsB))
      .setValues([[bloco.titulo || 'Consolidado', bloco.subtitulo || ''].slice(0, Math.min(2, nColsB))]);
    aba.getRange(proxima, 1).setFontWeight('bold').setFontSize(12);
    aba.getRange(proxima + 1, 1, 1, nColsB)
      .setValues([bloco.colunas.map(function (c) { return c.titulo; })])
      .setBackground(CORES.LARANJA).setFontColor(CORES.PRETO).setFontWeight('bold').setWrap(true);
    if (bloco.linhas.length) {
      aba.getRange(proxima + 2, 1, bloco.linhas.length, nColsB).setValues(bloco.linhas);
    }
    let nLinhasB = bloco.linhas.length;
    if (temTotal) {
      const totalB = bloco.totais.map(function (v, i) {
        if (v === null || v === undefined) return i === 0 ? 'TOTAL' : '';
        return v;
      });
      aba.getRange(proxima + 2 + nLinhasB, 1, 1, nColsB).setValues([totalB])
        .setFontWeight('bold').setBackground(CORES.CINZA);
      nLinhasB++;
    }
    const formatoB = bloco.colunas.map(function (c) { return formatoPlanilha_(c.tipo); });
    const alinhoB = bloco.colunas.map(function (c) {
      return tipoEhNumerico_(c.tipo) ? 'right' : 'left';
    });
    const formatosB = [], alinhosB = [];
    for (let i = 0; i < nLinhasB; i++) { formatosB.push(formatoB); alinhosB.push(alinhoB); }
    const faixa = aba.getRange(proxima + 2, 1, nLinhasB, nColsB);
    faixa.setNumberFormats(formatosB);
    faixa.setHorizontalAlignments(alinhosB);
    proxima += altura + 1;
  });
  return linhaTotal;
}

/** Larguras declaradas no catalogo do relatorio, quando ele tem. */
function largurasDoCatalogo_(nome) {
  const cfg = CATALOGO_RELATORIOS[nome];
  if (!cfg || !cfg.colunas || !cfg.colunas.length) return null;
  return cfg.colunas.map(function (c) { return Number(c[2]) || 0; });
}

/**
 * A linha de contexto do relatorio: empresa, periodo, quem gerou e as duas
 * ressalvas que o papel precisa carregar (o IPVA e o que o TOTAL soma).
 */
function contextoDoFechamento_(d) {
  return String(param_('EMPRESA')) + '  •  competência ' + d.competencia +
    '  •  período de ' + formatarData_(d.periodo.inicio) + ' a ' + formatarData_(d.periodo.fim) +
    '  •  gerado em ' + Utilities.formatDate(new Date(), timezone_(), 'dd/MM/yyyy HH:mm') +
    ' por ' + emailContextoAtual_() +
    '  •  ' + d.fonte +
    '  •  ' + SUB_FECHAMENTO_ + ' ' + NOTA_IPVA_FECHAMENTO_;
}

/**
 * O fechamento em planilha (.xlsx), para a contabilidade trabalhar em cima.
 *
 * O Apps Script nao escreve xlsx: monta-se uma Planilha Google temporaria e
 * pede-se a ela a exportacao. A temporaria vai para a lixeira no `finally` —
 * sem isso, cada tentativa frustrada deixaria um arquivo solto no Drive.
 */
function gerarXlsxFechamento_(mesRef) {
  exigirExecucaoMutacao_();
  const d = dadosFechamento_(mesRef);
  const nome = 'Frota_Fechamento_' + d.competencia + '.xlsx';
  const temp = SpreadsheetApp.create('~temp_fechamento_' + d.competencia + '_' + Utilities.getUuid().slice(0, 8));
  let arquivo = null;
  try {
    // Uma aba so. A capa separada virou linha de contexto: quem recebe abre
    // o arquivo, ve o relatorio, e o de-onde-veio esta na mesma tela.
    const aba = temp.getSheets()[0];
    aba.setName('Relatorio');
    escreverRelatorioNaAba_(aba, d.op,
      'Relatório Operacional dos Veículos — ' + d.competencia,
      contextoDoFechamento_(d),
      largurasDoCatalogo_('Relatório Operacional dos Veículos'));
    SpreadsheetApp.flush();

    const url = 'https://docs.google.com/spreadsheets/d/' + temp.getId() + '/export?format=xlsx';
    const resposta = UrlFetchApp.fetch(url, {
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
      muteHttpExceptions: true,
    });
    if (resposta.getResponseCode() !== 200) {
      throw new Error('Não consegui gerar a planilha (HTTP ' + resposta.getResponseCode() + ').');
    }
    arquivo = pastaDeRelatorios_().createFile(resposta.getBlob().setName(nome));
  } finally {
    try { DriveApp.getFileById(temp.getId()).setTrashed(true); } catch (e) {}
  }
  registrarLog_('Planilha do fechamento', d.competencia + ' • ' + arquivo.getName());
  return arquivo;
}

/**
 * Qualquer relatorio da tela em .xlsx, com a mesma formatacao do fechamento.
 *
 * Reaproveita `escreverRelatorioNaAba_`: numero sai como numero, com formato
 * de exibicao. Um exportador proprio aqui seria o caminho curto para a
 * planilha do fechamento sair formatada e a dos outros relatorios sair como
 * texto, sem ninguem notar ate a contabilidade tentar somar.
 */
function gerarXlsxRelatorio_(tipo, filtros) {
  exigirExecucaoMutacao_();
  const nome = String(tipo || '').trim();
  if (!CATALOGO_RELATORIOS[nome]) throw new Error('Relatório desconhecido: ' + nome + '.');
  const f = filtros || {};
  const rel = relatorioPorTipo_(nome,
    f.centro && f.centro !== 'TODOS' ? f.centro : null,
    f.categoria && f.categoria !== 'TODAS' ? f.categoria : null,
    f.veiculo && f.veiculo !== 'TODOS' ? f.veiculo : null,
    f.termo || '',
    relatorioAceitaPeriodo_(nome) ? f.periodo : null);
  if (!rel || !rel.colunas || !rel.colunas.length) {
    throw new Error('O relatório "' + nome + '" não devolveu colunas para exportar.');
  }

  const mes = normalizarMesReferencia_(param_('MES_REFERENCIA'));
  const semAcento = nome.normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const arquivoNome = 'Frota_' + semAcento + '_' + mes + '.xlsx';
  const temp = SpreadsheetApp.create('~temp_' + semAcento + '_' + Utilities.getUuid().slice(0, 8));
  let arquivo = null;
  try {
    const aba = temp.getSheets()[0];
    aba.setName('Relatorio');
    const filtrosTexto = textoDosFiltros_(nome, f);
    escreverRelatorioNaAba_(aba, rel, nome + ' — ' + mes,
      String(param_('EMPRESA')) + '  •  ' + (rel.mensagem || '') +
      (filtrosTexto ? '  •  filtros: ' + filtrosTexto : ''),
      largurasDoCatalogo_(nome));
    SpreadsheetApp.flush();

    const resposta = UrlFetchApp.fetch(
      'https://docs.google.com/spreadsheets/d/' + temp.getId() + '/export?format=xlsx',
      { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
    if (resposta.getResponseCode() !== 200) {
      throw new Error('Não consegui gerar a planilha (HTTP ' + resposta.getResponseCode() + ').');
    }
    arquivo = pastaDeRelatorios_().createFile(resposta.getBlob().setName(arquivoNome));
  } finally {
    try { DriveApp.getFileById(temp.getId()).setTrashed(true); } catch (e) {}
  }
  registrarLog_('Planilha de relatório', nome + ' • ' + arquivo.getName());
  return arquivo;
}

function webRelatorioXlsx(token, tipo, filtros, emails) {
  autorizarContextoWeb_(token, PERFIS_ACESSO);
  const destinos = listaDeEmails_(emails, { permiteVazio: true });
  const arquivo = gerarXlsxRelatorio_(tipo, filtros);
  let enviados = [];
  if (destinos.length) {
    enviados = enviarArquivoPorEmail_(arquivo, destinos.join(','),
      '[Frota] ' + String(tipo || '') + ' — ' + normalizarMesReferencia_(param_('MES_REFERENCIA')),
      '<p>Segue o relatório <b>' + escHtml_(String(tipo || '')) + '</b>, em planilha.</p>');
  }
  return {
    ok: true,
    nome: arquivo.getName(),
    url: arquivo.getUrl(),
    pasta: PASTA_RELATORIOS,
    enviados: enviados,
    mensagem: 'Planilha gerada na pasta "' + PASTA_RELATORIOS + '" do Drive.' +
      (enviados.length ? ' Enviada para ' + enviados.join(', ') + '.' : ''),
  };
}

/**
 * Qualquer relatorio {colunas, linhas, totais} em PDF.
 *
 * Reaproveita `tabelaRelatorioPdf_`, que e o mesmo renderizador do PDF do
 * fechamento: um gerador proprio aqui seria o caminho curto para o fechamento
 * sair formatado e os outros relatorios sairem com numero cru — foi
 * exatamente o que aconteceu com os tipos 'litros' e 'media'.
 *
 * O bloco `consolidado`, quando existe, sai LOGO ABAIXO. Ele ja ia para a
 * tela e ficava de fora do arquivo: o relatorio de diesel, que o usuario
 * pediu "semanal mensal", perderia justamente a metade mensal.
 */
/**
 * Os blocos extras de um relatorio, em ordem.
 *
 * `consolidado` (V4.31) era UM bloco; o extrato do tanque precisa de varios —
 * dia a dia, cargas, afericoes. Em vez de um segundo campo com outra regra,
 * `blocos` e a forma geral e `consolidado` continua valendo como o ultimo
 * bloco. Dono unico para os tres renderizadores: tela, PDF e planilha lendo
 * listas diferentes era a chance de o arquivo sair com menos coisa que a tela
 * — que ja aconteceu uma vez neste projeto.
 */
function blocosDoRelatorio_(rel, quando) {
  const alvo = quando === 'antes' ? 'antes' : 'depois';
  const lista = [];
  (rel && rel.blocos ? rel.blocos : []).forEach(function (b) {
    if (b && b.colunas && b.colunas.length) lista.push(b);
  });
  if (rel && rel.consolidado && rel.consolidado.colunas && rel.consolidado.colunas.length) {
    lista.push(rel.consolidado);
  }
  return lista.filter(function (b) {
    // 'depois' e o padrao. Um bloco que diz "a tabela acima" tem de sair
    // DEPOIS dela — e era o que nao acontecia: a tela desenhava o bloco antes
    // e o PDF depois, com o mesmo subtitulo nos dois.
    const posicao = b.posicao === 'antes' ? 'antes' : 'depois';
    return posicao === alvo && b.linhas && b.linhas.length;
  });
}

function htmlRelatorioPdf_(tipo, rel, filtrosTexto) {
  const mes = normalizarMesReferencia_(param_('MES_REFERENCIA'));
  const blocosAntes = blocosDoRelatorio_(rel, 'antes');
  const blocos = blocosDoRelatorio_(rel, 'depois');
  function blocoHtml(b) {
    return '<h2 style="margin:16px 0 6px;font-size:13px">' +
      escHtml_(b.titulo || 'Consolidado') + '</h2>' +
      (b.subtitulo
        ? '<p class="sub" style="margin:0 0 6px">' + escHtml_(b.subtitulo) + '</p>'
        : '') +
      tabelaRelatorioPdf_(b, { compacta: b.colunas.length > 10 });
  }
  return '<!doctype html><html><head><meta charset="utf-8"><style>' + estiloPdf_() +
    '</style></head><body>' +
    cabecalhoPdf_(String(tipo || ''), mes, periodoDoMes_(mes),
      filtrosTexto ? escHtml_(filtrosTexto) : '') +
    (rel.mensagem ? '<p class="sub" style="margin:0 0 8px">' + escHtml_(rel.mensagem) + '</p>' : '') +
    blocosAntes.map(blocoHtml).join('') +
    (rel.titulo ? '<h2 style="margin:10px 0 6px;font-size:13px">' +
      escHtml_(rel.titulo) + '</h2>' : '') +
    tabelaRelatorioPdf_(rel, { compacta: rel.colunas.length > 10 }) +
    blocos.map(blocoHtml).join('') +
    rodapePdf_('') +
    '</body></html>';
}

function gerarPdfRelatorio_(tipo, filtros) {
  exigirExecucaoMutacao_();
  const nome = String(tipo || '').trim();
  if (!CATALOGO_RELATORIOS[nome]) throw new Error('Relatório desconhecido: ' + nome + '.');
  const f = filtros || {};
  const rel = relatorioPorTipo_(nome,
    f.centro && f.centro !== 'TODOS' ? f.centro : null,
    f.categoria && f.categoria !== 'TODAS' ? f.categoria : null,
    f.veiculo && f.veiculo !== 'TODOS' ? f.veiculo : null,
    f.termo || '',
    relatorioAceitaPeriodo_(nome) ? f.periodo : null);
  if (!rel || !rel.colunas || !rel.colunas.length) {
    throw new Error('O relatório "' + nome + '" não devolveu colunas para exportar.');
  }
  const filtrosTexto = textoDosFiltros_(nome, f);

  const mes = normalizarMesReferencia_(param_('MES_REFERENCIA'));
  const semAcento = nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const arquivoNome = 'Frota_' + semAcento + '_' + mes + '.pdf';
  const html = htmlRelatorioPdf_(nome, rel, filtrosTexto);
  const pdf = Utilities.newBlob(html, MimeType.HTML, arquivoNome)
    .getAs(MimeType.PDF).setName(arquivoNome);
  const arquivo = pastaDeRelatorios_().createFile(pdf);
  registrarLog_('PDF de relatório', nome + ' • ' + arquivo.getName());
  return arquivo;
}

function webRelatorioPdf(token, tipo, filtros, emails) {
  autorizarContextoWeb_(token, PERFIS_ACESSO);
  // O e-mail e validado ANTES de montar o arquivo: montar e depois recusar o
  // destinatario gastaria a cota e deixaria PDF orfao no Drive.
  const destinos = listaDeEmails_(emails, { permiteVazio: true });
  const arquivo = gerarPdfRelatorio_(tipo, filtros);
  let enviados = [];
  if (destinos.length) {
    enviados = enviarArquivoPorEmail_(arquivo, destinos,
      'Relatório de frota — ' + String(tipo || ''),
      '<p>Segue o relatório <b>' + escHtml_(String(tipo || '')) + '</b>, em PDF.</p>');
  }
  return {
    ok: true,
    nome: arquivo.getName(),
    url: arquivo.getUrl(),
    pasta: PASTA_RELATORIOS,
    enviados: enviados,
    mensagem: 'PDF gerado na pasta "' + PASTA_RELATORIOS + '" do Drive.' +
      (enviados.length ? ' Enviado para ' + enviados.join(', ') + '.' : ''),
  };
}

function gerarPdfFechamento_(mesRef) {
  exigirExecucaoMutacao_();
  const alvo = normalizarMesReferencia_(mesRef || param_('MES_REFERENCIA'));
  const html = htmlFechamentoPdf_(alvo);
  const nome = 'Frota_Fechamento_' + alvo + '.pdf';
  const pdf = Utilities.newBlob(html, MimeType.HTML, nome).getAs(MimeType.PDF).setName(nome);
  const arquivo = pastaDeRelatorios_().createFile(pdf);
  registrarLog_('PDF do fechamento', alvo + ' • ' + arquivo.getName());
  return arquivo;
}

function webCompetenciasFechamento(token) {
  exigirPerfilToken_(token, PERFIS_ACESSO);
  return {
    aberta: normalizarMesReferencia_(param_('MES_REFERENCIA')),
    competencias: competenciasComDocumentoFechamento_(),
  };
}

function webFechamentoPdf(token, mesRef) {
  autorizarContextoWeb_(token, PERFIS_ACESSO);
  const arquivo = gerarPdfFechamento_(mesRef);
  return {
    ok: true,
    nome: arquivo.getName(),
    url: arquivo.getUrl(),
    pasta: PASTA_RELATORIOS,
    mensagem: 'Documento do fechamento gerado na pasta "' + PASTA_RELATORIOS + '" do Drive.',
  };
}

function webFechamentoXlsx(token, mesRef, emails) {
  autorizarContextoWeb_(token, PERFIS_ACESSO);
  // Valida os e-mails ANTES de montar a planilha: errar o endereco depois de
  // dois minutos de geracao obrigaria a refazer tudo.
  const destinos = listaDeEmails_(emails, { permiteVazio: true });
  const arquivo = gerarXlsxFechamento_(mesRef);
  const mes = normalizarMesReferencia_(mesRef || param_('MES_REFERENCIA'));
  let enviados = [];
  if (destinos.length) {
    enviados = enviarArquivoPorEmail_(arquivo, destinos.join(','),
      '[Frota] Relatório Operacional dos Veículos — ' + mes,
      '<p>Segue o <b>Relatório Operacional dos Veículos</b> da competência <b>' + mes +
      '</b>, em planilha.</p>');
  }
  return {
    ok: true,
    nome: arquivo.getName(),
    url: arquivo.getUrl(),
    pasta: PASTA_RELATORIOS,
    enviados: enviados,
    mensagem: 'Planilha do fechamento gerada na pasta "' + PASTA_RELATORIOS + '" do Drive.' +
      (enviados.length ? ' Enviada para ' + enviados.join(', ') + '.' : ''),
  };
}

function gerarPdfRateio_(mesRef) {
  exigirExecucaoMutacao_();
  const alvo = normalizarMesReferencia_(mesRef || param_('MES_REFERENCIA'));
  const html = htmlRateioPdf_(alvo);
  const nome = 'Frota_Rateio_Centro_' + alvo + '.pdf';
  const pdf = Utilities.newBlob(html, MimeType.HTML, nome).getAs(MimeType.PDF).setName(nome);
  const arquivo = pastaDeRelatorios_().createFile(pdf);
  registrarLog_('PDF do rateio', alvo + ' • ' + arquivo.getName());
  return arquivo;
}

function webRateioPdf(token, mesRef) {
  autorizarContextoWeb_(token, PERFIS_ACESSO);
  const arquivo = gerarPdfRateio_(mesRef);
  return {
    ok: true,
    nome: arquivo.getName(),
    url: arquivo.getUrl(),
    pasta: PASTA_RELATORIOS,
    mensagem: 'PDF gerado e salvo na pasta "' + PASTA_RELATORIOS + '" do Drive.',
  };
}

/** Gera o PDF e manda por e-mail. Devolve a mensagem de confirmação. */
/**
 * Transforma "a@x.com; b@y.com" na lista de destinatarios, ou explode.
 *
 * Dono unico da regra. A mesma validacao estava escrita em dois lugares (o
 * envio de relatorio e o parametro EMAIL_ALERTAS) — duas copias de uma regra
 * de validacao e duas chances de uma delas ficar mais frouxa que a outra sem
 * ninguem notar.
 */
function listaDeEmails_(texto, opcoes) {
  const lista = String(texto || '')
    .split(/[,;]/)
    .map(function (e) { return e.trim().toLowerCase(); })
    .filter(function (e, i, a) { return e && a.indexOf(e) === i; });
  const permiteVazio = opcoes && opcoes.permiteVazio === true;
  // `ignorarInvalidos` e para o alerta diario: um endereco errado no
  // parametro nao pode derrubar o envio dos outros. Quem digita na tela
  // recebe o erro na cara, que e o certo ali.
  const ignorar = opcoes && opcoes.ignorarInvalidos === true;
  const bom = function (e) {
    return e.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);
  };
  if (ignorar) return lista.filter(bom).slice(0, 20);
  if (!lista.length) {
    if (permiteVazio) return [];
    throw new Error('Informe pelo menos um e-mail.');
  }
  if (lista.length > 20) {
    throw new Error('Por segurança, envie para no máximo 20 destinatários por operação.');
  }
  const invalidos = lista.filter(function (e) { return !bom(e); });
  if (invalidos.length) throw new Error('E-mail inválido: ' + invalidos.join(', '));
  return lista;
}

/** Recusa cedo quando a cota diaria do Gmail nao cobre o envio. */
function exigirCotaDeEmail_(quantos) {
  const restante = MailApp.getRemainingDailyQuota();
  if (restante < quantos) {
    throw new Error('Cota diária de e-mail insuficiente (restam ' + restante + ').');
  }
}

/**
 * Manda um arquivo do Drive por e-mail, como anexo.
 *
 * O arquivo continua salvo na pasta do Drive: o e-mail e uma copia, nao o
 * unico lugar onde o documento existe. Quem conferir daqui a seis meses
 * procura na pasta, nao na caixa de entrada de alguem.
 */
function enviarArquivoPorEmail_(arquivo, destinatarios, assunto, corpoHtml) {
  const lista = listaDeEmails_(destinatarios);
  exigirCotaDeEmail_(lista.length);
  MailApp.sendEmail({
    to: lista.join(','),
    subject: assunto,
    htmlBody: corpoHtml +
      '<p style="color:#666;font-size:12px">Enviado pelo Sistema de Controle de Custos de Frota. ' +
      'O arquivo também está na pasta "' + PASTA_RELATORIOS + '" do Drive.</p>',
    attachments: [arquivo.getBlob()],
  });
  registrarLog_('Planilha por e-mail', arquivo.getName() + ' → ' + lista.join(', '));
  return lista;
}

function enviarRelatorioPorEmail_(destinatarios, nomeAba) {
  exigirExecucaoMutacao_();
  const lista = listaDeEmails_(destinatarios);
  exigirCotaDeEmail_(lista.length);

  const arquivo = exportarAbaComoPdf_(nomeAba);
  const periodo = periodoAtual_();
  const mes = nomeDoMes_(param_('MES_REFERENCIA'));
  const total = totalGeralResumo_();

  MailApp.sendEmail({
    to: lista.join(','),
    subject: '[Frota] ' + nomeAba + ' — ' + mes,
    htmlBody:
      '<p>Segue o relatório <b>' + nomeAba + '</b> referente a <b>' + mes + '</b>.</p>' +
      '<p>Período: ' + formatarData_(periodo.inicio) + ' a ' + formatarData_(periodo.fim) + '<br>' +
      'Custo total apurado: <b>R$ ' +
      Number(total).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) + '</b></p>' +
      '<p style="color:#666;font-size:12px">Enviado pelo Sistema de Controle de Custos de Frota.</p>',
    attachments: [arquivo.getAs(MimeType.PDF)],
    name: String(param_('EMPRESA')),
  });

  return 'Enviado para ' + lista.join(', ') + '.';
}

// ------------------------------------------------------------- pelo menu

function exportarAbaAtualPdf() {
  exigirExecucaoMutacao_();
  const nome = ss_().getActiveSheet().getName();
  const arquivo = exportarAbaComoPdf_(nome);
  registrarLog_('Exportar PDF', nome);
  alerta_('PDF gerado',
    arquivo.getName() + '\n\nSalvo na pasta "' + PASTA_RELATORIOS + '" do seu Drive:\n' +
    arquivo.getUrl());
}

function enviarResumoPorEmail() {
  exigirExecucaoMutacao_();
  const ui = SpreadsheetApp.getUi();
  const nome = ss_().getActiveSheet().getName();
  const resposta = ui.prompt(
    'Enviar por e-mail',
    'A aba "' + nome + '" será enviada em PDF.\n\n' +
    'Para quais e-mails? (separe por vírgula)',
    ui.ButtonSet.OK_CANCEL);
  if (resposta.getSelectedButton() !== ui.Button.OK) return;

  const mensagem = enviarRelatorioPorEmail_(resposta.getResponseText(), nome);
  registrarLog_('Enviar por e-mail', nome + ' → ' + resposta.getResponseText());
  alerta_('Relatório enviado', mensagem);
}

// ==========================================================================
// 13_Auditoria.gs
// ==========================================================================

/**
 * Rastro de quem fez o que, e protecao das abas que ninguem deve digitar.
 */

const LIMITE_LOG = 5000;

function prepararLogArquivo_(ano) {
  const nome = 'Log Arquivo ' + ano;
  const sheet = aba_(nome, true);
  if (sheet.getLastRow() < 1 || !sheet.getRange(1, 1).getValue()) {
    sheet.getRange(1, 1, 1, 4).setValues([['Quando', 'Quem', 'Ação', 'Detalhe']]);
    estilizarCabecalho_(sheet.getRange(1, 1, 1, 4));
    sheet.setFrozenRows(1);
    sheet.getRange('A2:A').setNumberFormat('dd/mm/yyyy hh:mm:ss');
  }
  try {
    const ja = sheet.getProtections(SpreadsheetApp.ProtectionType.SHEET).some(function(p){
      return String(p.getDescription()||'').indexOf('Sistema de Frota — perfil —')===0;
    });
    const admins = emailsUsuariosAtivosPorPerfil_(['ADMIN']);
    if (!ja && admins.length) protegerFolhaPerfil_(sheet, nome, admins, []);
  } catch(e) {}
  return sheet;
}

/** Move o excesso para arquivos anuais antes de remover do log operacional. */
function arquivarExcedenteLog_() {
  const sheet = ss_().getSheetByName(ABAS.LOG);
  if (!sheet) return 0;
  const excedente = sheet.getLastRow() - 1 - LIMITE_LOG;
  if (excedente <= 0) return 0;
  const dados = sheet.getRange(2, 1, excedente, 4).getValues();
  const grupos = {};
  dados.forEach(function(l) {
    const d = l[0] instanceof Date ? l[0] : new Date(l[0]);
    const ano = !isNaN(d.getTime()) ? Utilities.formatDate(d, timezone_(), 'yyyy') : 'SemData';
    if (!grupos[ano]) grupos[ano] = [];
    grupos[ano].push(l);
  });
  Object.keys(grupos).forEach(function(ano) {
    const destino = prepararLogArquivo_(ano);
    destino.getRange(destino.getLastRow() + 1, 1, grupos[ano].length, 4).setValues(grupos[ano]);
  });
  sheet.deleteRows(2, excedente);
  return excedente;
}

function registrarLogComUsuario_(quem, acao, detalhe) {
  try {
    const sheet = ss_().getSheetByName(ABAS.LOG);
    if (!sheet) return;
    const linha = sheet.getLastRow() + 1;
    sheet.getRange(linha, 1, 1, 4).setValues([[
      new Date(), String(quem || '(desconhecido)').slice(0, 220),
      String(acao || '').slice(0, 190), String(detalhe == null ? '' : detalhe).slice(0, 500)
    ]]);
    sheet.getRange(linha, 1).setNumberFormat('dd/mm/yyyy hh:mm:ss');
    arquivarExcedenteLog_();
  } catch (erro) { console.error('registrarLogComUsuario_: ' + erro.message); }
}

/** Grava uma linha no log. Nunca deixa o log quebrar a operação principal. */
function registrarLog_(acao, detalhe) {
  try {
    // Logins são bufferizados para não atrasar a autenticação; qualquer ação seguinte
    // descarrega os eventos pendentes antes de registrar a nova linha.
    descarregarLoginsPendentes_();
    registrarLogComUsuario_(emailContextoAtual_(), acao, detalhe);
  } catch (erro) {
    console.error('registrarLog: ' + erro.message);
  }
}

function montarLog_() {
  const sheet = aba_(ABAS.LOG, true);
  const cabecalho = ['Quando', 'Quem', 'Ação', 'Detalhe'];
  const atual = sheet.getRange(1, 1, 1, 4).getValues()[0];
  if (atual.every(function (c) { return c === '' || c === null; })) {
    sheet.getRange(1, 1, 1, 4).setValues([cabecalho]);
  }
  estilizarCabecalho_(sheet.getRange(1, 1, 1, 4));
  sheet.setFrozenRows(1);
  [155, 220, 190, 420].forEach(function (largura, i) {
    sheet.setColumnWidth(i + 1, largura);
  });
  sheet.getRange('A2:A').setNumberFormat('dd/mm/yyyy hh:mm:ss');
  return sheet;
}

/**
 * Proteção real por perfil.
 *
 * Regra:
 * - ADMIN: pode administrar as folhas protegidas e reconstruir o sistema;
 * - OPERADOR: recebe somente os pontos operacionais necessários;
 * - CONSULTA: recebe somente filtros/navegação de consulta;
 * - editores do arquivo que não estão em "Usuários" não recebem exceções.
 *
 * Observação importante: Lançamentos e Odômetro precisam aceitar OPERADOR porque
 * a Central Operacional funciona como contingência sem depender do Web App e o
 * script executado pela planilha respeita a permissão do usuário que o acionou.
 */
function emailsUsuariosAtivosPorPerfil_(perfis) {
  const permitidos = Array.isArray(perfis) ? perfis : [perfis];
  const sheet = ss_().getSheetByName(ABAS.USUARIOS);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const vistos = {};
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, 6).getValues()
    .filter(function(l) {
      const email = String(l[0] || '').trim().toLowerCase();
      const perfil = String(l[2] || '').trim().toUpperCase();
      const ativo = String(l[5] || '').trim().toUpperCase() === 'SIM';
      if (!email || !ativo || permitidos.indexOf(perfil) === -1 || vistos[email]) return false;
      vistos[email] = true;
      return true;
    })
    .map(function(l) { return String(l[0] || '').trim().toLowerCase(); });
}

function emailsTecnicosProtecao_() {
  const lista = [];
  function adicionar(email) {
    email = String(email || '').trim().toLowerCase();
    if (email && lista.indexOf(email) === -1) lista.push(email);
  }
  try { adicionar(Session.getEffectiveUser().getEmail()); } catch (e) {}
  try { adicionar(Session.getActiveUser().getEmail()); } catch (e) {}
  try {
    const dono = ss_().getOwner();
    if (dono) adicionar(dono.getEmail());
  } catch (e) {}
  return lista;
}

function normalizarEmailsProtecao_(emails) {
  const lista = [];
  (emails || []).concat(emailsTecnicosProtecao_()).forEach(function(email) {
    email = String(email || '').trim().toLowerCase();
    if (email && lista.indexOf(email) === -1) lista.push(email);
  });
  return lista;
}

/** Define a lista efetiva de quem pode ultrapassar uma proteção. */
function configurarEditoresProtecao_(protecao, emails) {
  const permitidos = normalizarEmailsProtecao_(emails);
  protecao.setWarningOnly(false);
  try { if (protecao.canDomainEdit()) protecao.setDomainEdit(false); } catch (e) {}

  // Adiciona antes de remover: evita deixar o executor sem acesso durante a troca.
  permitidos.forEach(function(email) {
    try { protecao.addEditor(email); } catch (e) {
      console.error('Não foi possível adicionar ' + email + ' à proteção: ' + e.message);
    }
  });

  try {
    protecao.getEditors().forEach(function(usuario) {
      const email = String(usuario.getEmail() || '').trim().toLowerCase();
      if (email && permitidos.indexOf(email) === -1) {
        try { protecao.removeEditor(email); } catch (e) {}
      }
    });
  } catch (e) {}
  return protecao;
}

function removerProtecoesSistema_() {
  const planilha = ss_();
  [SpreadsheetApp.ProtectionType.SHEET, SpreadsheetApp.ProtectionType.RANGE]
    .forEach(function(tipo) {
      planilha.getProtections(tipo).forEach(function(p) {
        if (String(p.getDescription() || '').indexOf('Sistema de Frota') === 0) {
          try { p.remove(); } catch (e) {
            throw new Error('Não foi possível substituir uma proteção antiga. ' +
              'Confirme que sua conta é ADMIN e tem permissão de edição. Detalhe: ' + e.message);
          }
        }
      });
    });
}

function protegerFolhaPerfil_(sheet, descricao, editores, faixasLiberadas) {
  const p = sheet.protect().setDescription('Sistema de Frota — perfil — ' + descricao);
  configurarEditoresProtecao_(p, editores);
  if (faixasLiberadas && faixasLiberadas.length) p.setUnprotectedRanges(faixasLiberadas);
  return p;
}

/**
 * Uma faixa liberada pela proteção da folha pode receber outra proteção com uma
 * lista menor de perfis. Isso permite, por exemplo, deixar B3 da Consulta para
 * todos os usuários ativos e a Central Operacional somente para OPERADOR/ADMIN.
 */
function protegerFaixaPerfil_(sheet, a1, descricao, editores) {
  const p = sheet.getRange(a1).protect()
    .setDescription('Sistema de Frota — perfil — ' + descricao + ' — ' + a1);
  configurarEditoresProtecao_(p, editores);
  return p;
}

function protegerFaixaPerfilRange_(range, descricao, editores) {
  const p = range.protect()
    .setDescription('Sistema de Frota — perfil — ' + descricao + ' — ' + range.getA1Notation());
  configurarEditoresProtecao_(p, editores);
  return p;
}

function protegerAbasCalculadas_() {
  exigirExecucaoMutacao_();
  const planilha = ss_();
  const admins = emailsUsuariosAtivosPorPerfil_(['ADMIN']);
  const operacionais = emailsUsuariosAtivosPorPerfil_(['OPERADOR', 'ADMIN']);
  const todos = emailsUsuariosAtivosPorPerfil_(['CONSULTA', 'OPERADOR', 'ADMIN']);

  removerProtecoesSistema_();

  // -------------------- folhas integralmente administrativas / calculadas
  [ABAS.RATEIO, ABAS.DASHBOARD, ABAS.LOG,
   ABAS.PARAMETROS, ABAS.USUARIOS, ABAS.VEICULOS, ABAS.CENTROS, ABAS.HISTORICO, ABAS.EXCLUIDOS,
   ABAS.RATEIO_MENSAL, ABAS.ORCAMENTO]
    .forEach(function(nome) {
      const sheet = planilha.getSheetByName(nome);
      if (sheet) protegerFolhaPerfil_(sheet, nome, admins, []);
    });
  // V4.8: o Resumo é gravado pelo script a cada lançamento. Quando o OPERADOR lança
  // pela planilha (formulário lateral / Central Operacional) o script roda com a conta
  // dele, então ele precisa poder gravar no Resumo — senão o Resumo ficaria atrasado.
  const resumoProt = planilha.getSheetByName(ABAS.RESUMO);
  if (resumoProt) protegerFolhaPerfil_(resumoProt, ABAS.RESUMO, operacionais, []);

  // Fechamentos congelados e arquivos de auditoria ficam sob controle administrativo.
  planilha.getSheets().forEach(function(sheet) {
    if (/^Fechado\s+\d{4}-\d{2}$/i.test(sheet.getName()) || /^Log Arquivo\s+/i.test(sheet.getName())) {
      protegerFolhaPerfil_(sheet, sheet.getName(), admins, []);
    }
  });

  // -------------------- Consulta Veículo: somente B3 para usuários ativos
  const consulta = planilha.getSheetByName(ABAS.CONSULTA);
  if (consulta) {
    protegerFolhaPerfil_(consulta, ABAS.CONSULTA, admins, [consulta.getRange('B3')]);
    protegerFaixaPerfil_(consulta, 'B3', 'Consulta Veículo — filtro', todos);
  }

  // -------------------- Relatórios: somente as três células de filtro
  const relatorios = planilha.getSheetByName(ABAS.RELATORIOS);
  if (relatorios) {
    const filtros = [relatorios.getRange(CEL_TIPO), relatorios.getRange(CEL_CENTRO),
      relatorios.getRange(CEL_CATEGORIA), relatorios.getRange(CEL_VEICULO)];
    protegerFolhaPerfil_(relatorios, ABAS.RELATORIOS, admins, filtros);
    protegerFaixaPerfil_(relatorios, CEL_TIPO, 'Relatórios — tipo', todos);
    protegerFaixaPerfil_(relatorios, CEL_CENTRO, 'Relatórios — centro', todos);
    protegerFaixaPerfil_(relatorios, CEL_CATEGORIA, 'Relatórios — categoria', todos);
    protegerFaixaPerfil_(relatorios, CEL_VEICULO, 'Relatórios — veículo/patrimônio', todos);
  }

  // -------------------- Pendências: OPERADOR/ADMIN pode alterar Status e Observação
  const conferencia = planilha.getSheetByName(ABAS.CONFERENCIA);
  if (conferencia) {
    const qtd = Math.max(conferencia.getMaxRows() - 2, 1);
    const faixaPend = conferencia.getRange(3, 5, qtd, 2); // E:F
    protegerFolhaPerfil_(conferencia, ABAS.CONFERENCIA, admins, [faixaPend]);
    protegerFaixaPerfilRange_(faixaPend, 'Pendências — status/observação', operacionais);
  }

  // -------------------- Central Operacional
  const central = planilha.getSheetByName(ABAS.CENTRAL_OPERACIONAL);
  if (central) {
    const a1Operacao = ['B8','E8','H8','B10','E10','H10','B12','E12','H12','B14:D14','F14:J14','B16:J16','B19','E19'];
    const a1Admin = ['B25','E25','H25'];
    const a1Nav = ['B29','E29','H29','J29'];
    const liberadas = a1Operacao.concat(a1Admin, a1Nav).map(function(a1) { return central.getRange(a1); });
    protegerFolhaPerfil_(central, ABAS.CENTRAL_OPERACIONAL, admins, liberadas);
    a1Operacao.forEach(function(a1) { protegerFaixaPerfil_(central, a1, 'Central — operação', operacionais); });
    a1Admin.forEach(function(a1) { protegerFaixaPerfil_(central, a1, 'Central — administração', admins); });
    a1Nav.forEach(function(a1) { protegerFaixaPerfil_(central, a1, 'Central — navegação', todos); });
  }

  // -------------------- Bases operacionais
  // OPERADOR precisa desta permissão para a contingência gravar sem Web App.
  const lanc = planilha.getSheetByName(ABAS.LANCAMENTOS);
  if (lanc) {
    protegerFolhaPerfil_(lanc, ABAS.LANCAMENTOS, operacionais, []);
    // V4.8: o Período é a coluna J (K é o ID, que o próprio formulário grava). A
    // proteção estava em K, deixando J aberta a colagens que derrubavam a fórmula.
    protegerFaixaPerfil_(lanc, 'A1:' + letraColuna_(TOTAL_COL_LANC) + '1', 'Lançamentos — cabeçalho', admins);
    protegerFaixaPerfil_(lanc, letraColuna_(COL_LANC.PERIODO) + ':' + letraColuna_(COL_LANC.PERIODO),
      'Lançamentos — período calculado', admins);
  }

  const odo = planilha.getSheetByName(ABAS.ODOMETRO);
  if (odo) {
    protegerFolhaPerfil_(odo, ABAS.ODOMETRO, operacionais, []);
    protegerFaixaPerfil_(odo, 'A1:C1', 'Odômetro — cabeçalho', admins);
  }

  registrarLog_('Proteção por perfil',
    todos.length + ' usuário(s) ativo(s) • ' + operacionais.length + ' operacional(is) • ' + admins.length + ' ADMIN(s)');
  return { todos: todos.length, operacionais: operacionais.length, admins: admins.length };
}

function irParaLog() { irPara_(ABAS.LOG); }

// ==========================================================================
// 14_WebApi.gs
// ==========================================================================

/**
 * API do app da web.
 *
 * Regra desta camada: NADA aqui escreve numa aba calculada. Os relatorios sao
 * calculados em memoria a partir do Resumo e dos Lancamentos e devolvidos como
 * JSON. Sem isso, dois usuarios no celular ao mesmo tempo brigariam pela aba
 * "Relatorios" - um trocaria o filtro do outro no meio da consulta.
 *
 * Formato de tabela devolvido para a tela:
 *   { colunas: [{titulo, tipo}], linhas: [[...]], totais: [...], mensagem }
 *   tipo: 'texto' | 'moeda' | 'moeda3' | 'numero' | 'decimal' | 'data'
 */

// índices (base 0) das colunas do Resumo, lidas a partir da linha 4
const R_ = {
  PLACA: 0, DESCRICAO: 1, CATEGORIA: 2, CENTRO: 3, LITROS: 4, COMBUSTIVEL: 5,
  LUBRIFICANTE: 6, ARLA: 7, LAVACAO: 8, OFICINA: 9, OFICINA_ATIVO: 10, PNEUS: 11,
  MULTA: 12, EMPLACAMENTO: 13, IPVA: 14, SEGURO: 15, PEDAGIO: 16, DEPRECIACAO: 17,
  KM: 18, KM_LITRO: 19, RS_KM: 20, TOTAL: 21, GAS_KG: 22, GAS: 23,
  // V4.21: custo de rodagem por km e o limite da categoria. RS_KM (coluna U)
  // continua sendo TOTAL / km; e o numero gerencial. Quem e julgado como
  // "fora da curva" e a RODAGEM, porque manutencao e gasto por evento.
  RS_KM_RODAGEM: 24, LIMITE_CATEGORIA: 25,
};

/** Largura do Resumo, derivada do cabecalho — nao mais o literal 20 espalhado. */
const TOTAL_COL_RESUMO = RESUMO_COLUNAS.length;

// índices (base 0) das colunas de Lançamentos
/**
 * Espelho 0-based de COL_LANC, para indexar as linhas lidas com getValues().
 *
 * V4.7.2: passou a ser DERIVADO. Manter as duas listas à mão foi a origem provável
 * de qualquer divergência futura — bastava alguém acrescentar uma coluna num lugar
 * e esquecer do outro para os relatórios lerem o campo errado, sem erro nenhum.
 */
const L_ = (function () {
  const mapa = {};
  Object.keys(COL_LANC).forEach(function (chave) { mapa[chave] = COL_LANC[chave] - 1; });
  return mapa;
})();

function col_(titulo, tipo) {
  return { titulo: titulo, tipo: tipo || 'texto' };
}

/**
 * Confere se a aba Resumo tem o schema que este codigo espera.
 *
 * Existe por causa de uma falha silenciosa real: colar o .gs novo sem rodar
 * "Instalar / atualizar sistema" deixa o codigo esperando 21 colunas e a aba
 * ainda com 20. Ai R_.TOTAL cai FORA da faixa lida, e o Resumo aparece com
 * placa e descricao normais e todos os valores vazios — sem erro nenhum.
 *
 * Zero silencioso e o pior defeito possivel num sistema de custo: parece que a
 * frota nao gastou nada. Melhor parar e dizer o que fazer.
 */
let SCHEMA_RESUMO_OK_ = false;

function conferirSchemaResumo_(sheet) {
  if (SCHEMA_RESUMO_OK_) return;
  const largura = Math.max(sheet.getLastColumn(), 1);

  function recusar(motivo) {
    throw new Error(
      'A aba "' + ABAS.RESUMO + '" está no layout de uma versão anterior (' + motivo +
      '). Os valores apareceriam zerados. Rode "🚚 Sistema de Frota → ' +
      'Instalar / atualizar sistema" uma vez para reconstruir os relatórios no schema novo.');
  }

  // Sinal principal: a aba estreita demais. E o que acontece ao colar o .gs novo
  // sem reinstalar — R_.TOTAL cai fora da faixa lida e tudo vem vazio.
  if (largura < TOTAL_COL_RESUMO) {
    // V4.8: o Resumo é calculado pelo script, então basta recalcular no layout novo.
    atualizarResumoSeguro_();
    if (Math.max(sheet.getLastColumn(), 1) < TOTAL_COL_RESUMO) {
      recusar(largura + ' colunas; esperado ' + TOTAL_COL_RESUMO);
    }
  }

  // Confirmacao: mesma largura, ordem diferente. Cabecalho em branco NAO bloqueia —
  // nao da para afirmar que o layout esta errado sem conseguir ler o rotulo, e
  // travar por falta de prova deixaria o sistema inutilizavel por um detalhe visual.
  const rotuloTotal = String(
    sheet.getRange(2, 1, 1, largura).getDisplayValues()[0][R_.TOTAL] || '').trim();
  if (rotuloTotal && rotuloTotal !== RESUMO_COLUNAS[R_.TOTAL]) {
    recusar('a coluna ' + letraColuna_(R_.TOTAL + 1) + ' diz "' + rotuloTotal +
      '" onde deveria dizer "' + RESUMO_COLUNAS[R_.TOTAL] + '"');
  }
  SCHEMA_RESUMO_OK_ = true;
}

/** O nome da aba-fotografia de uma competencia fechada. */
function nomeAbaFechada_(mesRef) { return 'Fechado ' + mesRef; }

/**
 * Confere o schema da FOTOGRAFIA do fechamento, sem mexer nela.
 *
 * conferirSchemaResumo_ nao serve aqui: ele RECALCULA o Resumo quando acha a
 * aba estreita, e recalcular uma fotografia assinada e justamente o que nao se
 * pode fazer.
 *
 * A recusa e proposital. Uma aba gravada por uma versao com menos colunas tem
 * as rubricas em posicoes diferentes, e ler R_.OFICINA de onde mora outra coisa
 * produz um documento contabil com numeros errados e cara de certo. Melhor nao
 * emitir.
 */
function conferirSchemaFechado_(sheet, mesRef) {
  const largura = Math.max(sheet.getLastColumn(), 1);
  if (largura < TOTAL_COL_RESUMO) {
    throw new Error('A fotografia de ' + mesRef + ' foi gravada por uma versão anterior (' +
      largura + ' colunas; esperado ' + TOTAL_COL_RESUMO + '). As rubricas estão em outras ' +
      'posições, e emitir assim daria um documento com números errados e cara de certo. ' +
      'Use a exportação independente daquele período, na pasta de exportações do Drive.');
  }
  const rotulo = String(
    sheet.getRange(2, 1, 1, largura).getDisplayValues()[0][R_.TOTAL] || '').trim();
  if (rotulo && rotulo !== RESUMO_COLUNAS[R_.TOTAL]) {
    throw new Error('A fotografia de ' + mesRef + ' tem a coluna ' +
      letraColuna_(R_.TOTAL + 1) + ' escrita como "' + rotulo + '", onde deveria dizer "' +
      RESUMO_COLUNAS[R_.TOTAL] + '". O layout não confere e os valores sairiam trocados.');
  }
}

/**
 * O Resumo de uma competencia: o vivo, ou a fotografia do fechamento.
 *
 * Para a competencia ABERTA, o Resumo corrente. Para uma anterior, a aba
 * "Fechado AAAA-MM" que congelarResumo_ grava no fechamento — copia em VALORES,
 * mesmas colunas, protegida.
 *
 * Reconstruir dos lancamentos seria o caminho obvio e esta errado: o seguro vem
 * do CADASTRO, nao de lancamento, e o cadastro muda. Ja medimos isso na planilha
 * do usuario — um veiculo tinha R$ 2,00 de seguro quando outubro fechou e tem
 * R$ 1,00 hoje. Reconstruir emitiria um documento diferente do que foi assinado,
 * sem avisar. A fotografia reproduz o que foi assinado, que e o que a
 * contabilidade precisa.
 */
function lerResumoDaCompetencia_(mesRef) {
  const aberta = normalizarMesReferencia_(param_('MES_REFERENCIA'));
  const alvo = normalizarMesReferencia_(mesRef || aberta);
  if (alvo === aberta) return { competencia: alvo, origem: 'corrente', linhas: lerResumo_() };
  if (alvo > aberta) {
    throw new Error('A competência ' + alvo + ' é futura. A aberta é ' + aberta + '.');
  }
  const sheet = ss_().getSheetByName(nomeAbaFechada_(alvo));
  if (!sheet) {
    throw new Error('Não existe a fotografia do fechamento de ' + alvo + ' (aba "' +
      nomeAbaFechada_(alvo) + '"). Ela é criada quando o período é fechado. Se ' + alvo +
      ' foi fechado por uma versão antiga, use a exportação independente daquele período, ' +
      'na pasta de exportações do Drive.');
  }
  conferirSchemaFechado_(sheet, alvo);
  if (sheet.getLastRow() < 4) return { competencia: alvo, origem: 'fechado', linhas: [] };
  const linhas = sheet.getRange(4, 1, sheet.getLastRow() - 3, TOTAL_COL_RESUMO).getValues()
    .filter(function (linha) { return linha[R_.PLACA]; });
  return { competencia: alvo, origem: 'fechado', linhas: linhas };
}

function lerResumo_() {
  exigirExecucaoLeitura_();
  garantirResumoAtualizado_();
  const sheet = ss_().getSheetByName(ABAS.RESUMO);
  if (!sheet) return [];
  if (sheet.getLastRow() < 4) {
    // Ocupado = outro processo esta gravando agora. Esperar a vez dele e reler
    // e diferente de "falhou": tratar os dois igual acusaria erro grave numa
    // condicao que se resolve sozinha em segundos.
    if (atualizarResumoSeguro_() === RESUMO_OCUPADO_) aguardarResumoLivre_();
    if (sheet.getLastRow() < 4) {
      const temVeiculo = dadosVeiculosExecucao_().some(function (v) { return String(v[COL_VEIC.PLACA - 1] || '').trim(); });
      if (temVeiculo) {
        throw new Error('Não foi possível calcular o Resumo' + (ULTIMO_ERRO_RESUMO_ ? ': ' + ULTIMO_ERRO_RESUMO_ : '.') +
          ' Rode "Instalar / atualizar sistema" na planilha.');
      }
      return [];
    }
  }
  conferirSchemaResumo_(sheet);
  let linhas = sheet.getRange(4, 1, sheet.getLastRow() - 3, TOTAL_COL_RESUMO).getValues()
    .filter(function (linha) { return linha[R_.PLACA]; });
  // V4.8: Resumo vazio com veículos no cadastro = cálculo pendente ou interrompido.
  // Recalcula na hora em vez de devolver relatório vazio.
  if (!linhas.length && dadosVeiculosExecucao_().some(function (v) { return String(v[COL_VEIC.PLACA - 1] || '').trim(); })) {
    const resultado = atualizarResumoSeguro_();
    if (resultado === RESUMO_OCUPADO_) aguardarResumoLivre_();
    if (resultado > 0 || resultado === RESUMO_OCUPADO_) {
      linhas = sheet.getRange(4, 1, Math.max(sheet.getLastRow() - 3, 1), TOTAL_COL_RESUMO).getValues()
        .filter(function (linha) { return linha[R_.PLACA]; });
    }
    // Ainda vazio com veículos cadastrados: mostra o erro real em vez de uma tela vazia.
    if (!linhas.length) {
      throw new Error('Não foi possível calcular o Resumo' +
        (ULTIMO_ERRO_RESUMO_ ? ': ' + ULTIMO_ERRO_RESUMO_ : '.') +
        ' Rode "🚚 Sistema de Frota → Administração → Instalar / atualizar sistema" na planilha.');
    }
  }
  return linhas;
}

/**
 * Base de lançamentos do período, com cache de EXECUÇÃO (V4.7.2).
 *
 * Cinco pontos do sistema chamavam esta função e cada um relia a base inteira.
 * Numa mesma execução — um relatório que também monta o cabeçalho, a consulta de
 * veículo, a tela inicial — isso era a maior leitura do sistema, repetida.
 *
 * O cache é só de execução (uma variável, como VEICULOS_EXEC_CACHE_), NÃO
 * CacheService: a base passa de 100 KB serializada e, pior, um cache entre
 * execuções serviria lançamento velho logo após a gravação. Aqui o cache nasce
 * e morre dentro da mesma chamada, então não existe leitura desatualizada.
 *
 * Quem grava zera o cache por garantia (ver invalidarCacheLancamentos_).
 */
/**
 * Leituras de odometro, com cache de EXECUCAO (mesmo padrao de veiculos e
 * lancamentos).
 *
 * Existia um cache aqui, mas privado do kmDoDia_: os outros seis pontos que
 * precisavam das leituras varriam a aba inteira cada um. Numa requisicao que
 * toque mais de um deles, a mesma aba era lida varias vezes.
 *
 * Devolve as linhas CRUAS [data, placa, km], sem filtrar: cada chamador tem um
 * criterio diferente, e filtrar aqui obrigaria a reler para o proximo.
 */
let ODOMETRO_EXEC_CACHE_ = null;

function lerOdometro_() {
  if (ODOMETRO_EXEC_CACHE_) return ODOMETRO_EXEC_CACHE_;
  const odo = ss_().getSheetByName(ABAS.ODOMETRO);
  ODOMETRO_EXEC_CACHE_ = (odo && odo.getLastRow() >= 2)
    ? odo.getRange(2, 1, odo.getLastRow() - 1, 3).getValues()
    : [];
  return ODOMETRO_EXEC_CACHE_;
}

function invalidarCacheOdometro_() {
  ODOMETRO_EXEC_CACHE_ = null;
}

let LANCAMENTOS_EXEC_CACHE_ = null;

function invalidarCacheLancamentos_() {
  LANCAMENTOS_EXEC_CACHE_ = null;
}

function lerLancamentos_() {
  exigirExecucaoLeitura_();
  if (LANCAMENTOS_EXEC_CACHE_) return LANCAMENTOS_EXEC_CACHE_;
  const sheet = aba_(ABAS.LANCAMENTOS);
  const n = quantidadeLancamentosReais_();
  if (n < 1) {
    LANCAMENTOS_EXEC_CACHE_ = [];
    return LANCAMENTOS_EXEC_CACHE_;
  }
  LANCAMENTOS_EXEC_CACHE_ = sheet.getRange(2, 1, n, TOTAL_COL_LANC).getValues()
    .map(function (linha, i) { linha.linhaPlanilha = i + 2; return linha; })
    .filter(function (linha) { return linha[L_.PLACA]; });
  // V4.8: a competência é calculada aqui, não lida da coluna J. Se a fórmula de J
  // quebrar (#REF! por um valor colado), os relatórios em memória continuam certos.
  LANCAMENTOS_EXEC_CACHE_.forEach(function (linha) {
    linha[L_.PERIODO] = mesCompetenciaDaData_(linha[L_.DATA]);
  });
  return LANCAMENTOS_EXEC_CACHE_;
}

// ------------------------------------------------------------------ início

/** Estado geral do sistema, para a tela inicial do app. */
const CACHE_INICIO_SEGUNDOS_ = 600;   // 10 min (gatilho reaquece a cada 5)
const CACHE_INICIO_PREFIXO_ = 'DASH_INICIO_V46_';
const CACHE_INICIO_ATUAL_ = 'DASH_INICIO_ATUAL_V46';

function invalidarCacheSaude_() {
  try { CacheService.getScriptCache().remove(CACHE_SAUDE_RAPIDA_); } catch (e) {}
}

function invalidarCacheInicio_() {
  try { CacheService.getScriptCache().remove(CACHE_INICIO_ATUAL_); } catch (e) {}
  invalidarCacheBootstrap_();
  invalidarCacheSaude_();
  // Ponto único já chamado por todos os 25 caminhos que alteram dados: é aqui que
  // o cache de execução da base de lançamentos também precisa cair.
  // E é aqui que a geração avança, invalidando de uma vez toda apuração de
  // competência guardada — inclusive a de edições manuais, que passam por
  // onEdit e chegam até aqui.
  avancarGeracaoBase_();
  invalidarCacheLancamentos_();
  invalidarCacheFornecedores_();
  invalidarCacheOdometro_();
}

function construirDadosInicio_(mesRef) {
  const periodo = periodoDoMes_(mesRef);
  const resumo = lerResumo_();
  const totais = {
    total: 0, km: 0, litros: 0, combustivel: 0, lubrificante: 0, lavacao: 0,
    oficina: 0, oficinaAtivo: 0, pneus: 0, multa: 0, emplacamento: 0,
    ipva: 0, seguro: 0, pedagio: 0, depreciacao: 0, gas: 0,
    // KM apenas dos veiculos que podem abastecer pelo sistema. Ver acumularGrupo.
    kmCombustivel: 0
  };
  const centros = {};
  let veiculosComCusto = 0;

  // Os grupos saem da MESMA varredura do total: calcular depois custaria outra
  // passada e, pior, abriria espaco para os dois divergirem.
  const mapaGrupos = gruposFrota_();
  const porGrupo = {};
  function acumularGrupo(nome, linha, totalLinha) {
    const g = porGrupo[nome] || (porGrupo[nome] = {
      nome: nome, total: 0, km: 0, kmCombustivel: 0, litros: 0, combustivel: 0,
      oficina: 0, depreciacao: 0, veiculos: 0, veiculosComCusto: 0 });
    g.total += totalLinha;
    g.km += Number(linha[R_.KM]) || 0;
    // KM de loja sem combustivel NAO entra no divisor do km/l. O veiculo roda
    // e o abastecimento acontece por fora do sistema: contar o KM com zero
    // litro faz o km/l do grupo subir sozinho e descrever uma frota que nao
    // existe. O KM continua no `km` e no R$/km, que sao contas de outra coisa.
    if (centroPermiteCombustivel_(linha[R_.CENTRO])) g.kmCombustivel += Number(linha[R_.KM]) || 0;
    g.litros += Number(linha[R_.LITROS]) || 0;
    g.combustivel += Number(linha[R_.COMBUSTIVEL]) || 0;
    g.oficina += (Number(linha[R_.OFICINA]) || 0) + (Number(linha[R_.OFICINA_ATIVO]) || 0);
    g.depreciacao += Number(linha[R_.DEPRECIACAO]) || 0;
    g.veiculos++;
    if (totalLinha > 0) g.veiculosComCusto++;
  }

  resumo.forEach(function (linha) {
    const totalLinha = Number(linha[R_.TOTAL]) || 0;
    acumularGrupo(grupoDaCategoria_(linha[R_.CATEGORIA], mapaGrupos), linha, totalLinha);
    totais.total += totalLinha;
    totais.km += Number(linha[R_.KM]) || 0;
    if (centroPermiteCombustivel_(linha[R_.CENTRO])) {
      totais.kmCombustivel += Number(linha[R_.KM]) || 0;
    }
    totais.litros += Number(linha[R_.LITROS]) || 0;
    totais.combustivel += Number(linha[R_.COMBUSTIVEL]) || 0;
    totais.lubrificante += Number(linha[R_.LUBRIFICANTE]) || 0;
    totais.lavacao += Number(linha[R_.LAVACAO]) || 0;
    totais.oficina += Number(linha[R_.OFICINA]) || 0;
    totais.oficinaAtivo += Number(linha[R_.OFICINA_ATIVO]) || 0;
    totais.pneus += Number(linha[R_.PNEUS]) || 0;
    totais.multa += Number(linha[R_.MULTA]) || 0;
    totais.emplacamento += Number(linha[R_.EMPLACAMENTO]) || 0;
    totais.ipva += Number(linha[R_.IPVA]) || 0;
    totais.seguro += Number(linha[R_.SEGURO]) || 0;
    totais.pedagio += Number(linha[R_.PEDAGIO]) || 0;
    totais.depreciacao += Number(linha[R_.DEPRECIACAO]) || 0;
    totais.gas += Number(linha[R_.GAS]) || 0;
    if (totalLinha > 0) veiculosComCusto++;
    const centro = String(linha[R_.CENTRO] || 'Sem centro').trim() || 'Sem centro';
    centros[centro] = (centros[centro] || 0) + totalLinha;
  });

  const historicoCompleto = lerHistoricoWeb_();
  let variacao = null;
  if (historicoCompleto.length && totais.total > 0) {
    const anterior = Number(historicoCompleto[historicoCompleto.length - 1].total) || 0;
    if (anterior > 0) variacao = totais.total / anterior - 1;
  }

  const top = resumo
    .filter(function (l) { return Number(l[R_.TOTAL]) > 0; })
    .sort(function (a, b) { return Number(b[R_.TOTAL]) - Number(a[R_.TOTAL]); })
    .slice(0, 8)
    .map(function (l) {
      return {
        placa: String(l[R_.PLACA]), descricao: String(l[R_.DESCRICAO] || ''),
        centro: String(l[R_.CENTRO] || ''), total: Number(l[R_.TOTAL]) || 0,
      };
    });

  const manutencao = totais.oficina + totais.oficinaAtivo;
  // IPVA entra aqui: e encargo de licenciamento, so que diluido em 12.
  const licencasSeguros = totais.seguro + totais.emplacamento + totais.ipva;
  const principais = totais.combustivel + manutencao + totais.depreciacao +
    totais.pneus + totais.pedagio + licencasSeguros + totais.gas;
  const outros = Math.max(0, totais.total - principais);
  const composicao = [
    { nome: 'Combustível', valor: totais.combustivel },
    { nome: 'Gás', valor: totais.gas },
    { nome: 'Oficina / manutenção', valor: manutencao },
    { nome: 'Depreciação', valor: totais.depreciacao },
    { nome: 'Pneus', valor: totais.pneus },
    { nome: 'Pedágio', valor: totais.pedagio },
    { nome: 'Seguro / licenciamento / IPVA', valor: licencasSeguros },
    { nome: 'Outros', valor: outros },
  ].filter(function (x) { return x.valor > 0; })
   .sort(function (a, b) { return b.valor - a.valor; });

  const centrosRanking = Object.keys(centros).map(function (nome) {
    return { nome: nome, valor: centros[nome] };
  }).filter(function (x) { return x.valor > 0; })
    .sort(function (a, b) { return b.valor - a.valor; })
    .slice(0, 8);

  // Ordem do parametro primeiro; o que sobrou (categoria nao mapeada) vai para o
  // fim, visivel — some-lo em silencio faria os grupos nao fecharem com o total
  // e ninguem saberia onde foi parar a diferenca.
  const nomesGrupo = mapaGrupos.ordem.filter(function (n) { return porGrupo[n]; })
    .concat(Object.keys(porGrupo).filter(function (n) {
      return mapaGrupos.ordem.indexOf(n) === -1;
    }).sort());
  const grupos = nomesGrupo.map(function (nome) {
    const g = porGrupo[nome];
    return {
      nome: nome, total: g.total, km: g.km, litros: g.litros,
      combustivel: g.combustivel, oficina: g.oficina, depreciacao: g.depreciacao,
      veiculos: g.veiculos, veiculosComCusto: g.veiculosComCusto,
      custoKm: g.km > 0 ? g.total / g.km : 0,
      kmLitro: g.litros > 0 ? g.kmCombustivel / g.litros : 0,
      precoLitro: g.litros > 0 ? g.combustivel / g.litros : 0,
      custoMedioVeiculo: g.veiculosComCusto > 0 ? g.total / g.veiculosComCusto : 0,
    };
  });

  const ativos = listaPlacas_(true).length;
  const lancamentosPeriodo = contarLancamentosCompetencia_(mesRef);
  const lancamentosTotal = quantidadeLancamentosReais_();

  return {
    empresa: String(param_('EMPRESA')),
    mes: mesRef,
    mesExtenso: nomeDoMes_(mesRef),
    periodo: formatarData_(periodo.inicio) + ' a ' + formatarData_(periodo.fim),
    total: totais.total,
    custoKm: totais.km > 0 ? totais.total / totais.km : 0,
    km: totais.km,
    litros: totais.litros,
    kmLitro: totais.litros > 0 ? totais.kmCombustivel / totais.litros : 0,
    precoLitro: totais.litros > 0 ? totais.combustivel / totais.litros : 0,
    kmCombustivel: totais.kmCombustivel,
    oficina: manutencao,
    combustivel: totais.combustivel,
    depreciacao: totais.depreciacao,
    variacao: variacao,
    veiculos: ativos,
    veiculosComCusto: veiculosComCusto,
    custoMedioVeiculo: veiculosComCusto > 0 ? totais.total / veiculosComCusto : 0,
    lancamentos: lancamentosTotal,
    lancamentosPeriodo: lancamentosPeriodo,
    pendencias: contarPendenciasConferencia_(),
    top: top,
    grupos: grupos,
    centros: centrosRanking,
    composicao: composicao,
    evolucao: historicoCompleto.slice(-12),
    // Versao no rodape do painel: sem isto nao ha como o usuario — nem eu —
    // saber qual codigo esta rodando, e metade do diagnostico vira adivinhacao.
    versao: VERSAO_SISTEMA,
    geradoEm: Utilities.formatDate(new Date(), timezone_(), 'dd/MM/yyyy HH:mm:ss'),
  };
}

function dadosInicioComCache_(forcarAtualizacao) {
  const cache = CacheService.getScriptCache();
  // Caminho quente: retorna o dashboard antes de abrir a planilha. Mudanças
  // estruturais invalidam este cache; o TTL é curto como proteção adicional.
  if (!forcarAtualizacao) {
    const bruto = cache.get(CACHE_INICIO_ATUAL_);
    if (bruto) {
      try {
        const salvo = JSON.parse(bruto);
        if (salvo && salvo.mes) { salvo.cacheHit = true; return salvo; }
      } catch (e) {}
    }
  }
  const mesRef = normalizarMesReferencia_(param_('MES_REFERENCIA'));
  const dados = construirDadosInicio_(mesRef);
  dados.cacheHit = false;
  guardarNoCache_(CACHE_INICIO_ATUAL_, dados, CACHE_INICIO_SEGUNDOS_, 'painel inicial');
  return dados;
}

function webInicio(token, forcarAtualizacao) {
  const t0 = Date.now();
  exigirPerfilToken_(token, PERFIS_ACESSO);
  const dados = dadosInicioComCache_(forcarAtualizacao === true);
  dados.tempoServidorMs = Date.now() - t0;
  return dados;
}

function somaCombustivel_(resumo) {
  return resumo.reduce(function (soma, l) {
    return soma + (Number(l[R_.COMBUSTIVEL]) || 0);
  }, 0);
}

function lerHistoricoWeb_() {
  exigirExecucaoLeitura_();
  const sheet = aba_(ABAS.HISTORICO);
  if (sheet.getLastRow() < 2) return [];
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues()
    .filter(function (l) { return l[0]; })
    .map(function (l) {
      let periodo = '';
      if (l[0] instanceof Date && !isNaN(l[0].getTime())) {
        periodo = Utilities.formatDate(l[0], timezone_(), 'yyyy-MM');
      } else {
        const texto = String(l[0]).trim();
        try { periodo = normalizarMesReferencia_(texto); } catch (e) { periodo = texto; }
      }
      return { periodo: periodo, total: Number(l[1]) || 0 };
    });
}

// -------------------------------------------------------------- relatórios

/**
 * O relatorio aceita recorte de datas?
 *
 * Deriva da FONTE em vez de uma lista a parte: quem le a base de lancamentos
 * aceita; quem le o Resumo e a competencia aberta por construcao — o Resumo e
 * recalculado para o mes aberto, e nao ha onde aplicar um intervalo. Uma
 * lista a parte seria mais um lugar para esquecer de atualizar ao criar
 * relatorio novo, e o sintoma seria um filtro que a tela oferece e o servidor
 * ignora em silencio.
 */
/**
 * Os filtros em uma linha, para o cabecalho do arquivo.
 *
 * Dono unico, para o PDF e a planilha dizerem a MESMA coisa. Um arquivo que
 * nao diz o periodo que o gerou e indefensavel na mao da contabilidade: dois
 * PDFs do mesmo relatorio, com numeros diferentes, e nada escrito que
 * explique a diferenca.
 */
function textoDosFiltros_(tipo, f) {
  const partes = ['centro', 'categoria', 'veiculo', 'termo']
    .filter(function (k) { return f[k] && ['TODOS', 'TODAS'].indexOf(f[k]) === -1; })
    .map(function (k) { return k + ': ' + f[k]; });
  if (relatorioAceitaPeriodo_(tipo)) {
    const janela = intervaloDeDatas_(f.periodo);
    if (janela.ativo) partes.push('período: ' + janela.rotulo);
  }
  return partes.join(' • ');
}

function relatorioAceitaPeriodo_(tipo) {
  const c = CATALOGO_RELATORIOS[tipo];
  return !!c && c.fonte === 'lancamentos';
}

function webListaRelatorios(token) {
  exigirPerfilToken_(token, PERFIS_ACESSO);
  // filtros vai junto para o app so mostrar o campo de busca em quem usa.
  return TIPOS_RELATORIO.map(function (tipo) {
    return {
      nome: tipo,
      descricao: CATALOGO_RELATORIOS[tipo].descricao,
      filtros: CATALOGO_RELATORIOS[tipo].filtros || [],
      aceitaPeriodo: relatorioAceitaPeriodo_(tipo),
    };
  });
}

function webFiltros(token) {
  exigirPerfilToken_(token, PERFIS_ACESSO);
  return { centros: listaCentros_(), categorias: listaCategorias_(),
    grupos: gruposFrota_().ordem };
}

/** Calcula um relatório em memória e devolve a tabela pronta. */
function webRelatorio(token, tipo, filtros) {
  exigirPerfilToken_(token, PERFIS_ACESSO);
  filtros = filtros || {};
  const centro = filtros.centro && filtros.centro !== 'TODOS' ? filtros.centro : null;
  const categoria = filtros.categoria && filtros.categoria !== 'TODAS' ? filtros.categoria : null;
  const termo = String(filtros.termo || '').trim().slice(0, 120);
  let placa = null;
  if (filtros.veiculo && String(filtros.veiculo).trim() && String(filtros.veiculo).trim() !== 'TODOS') {
    const rv = resolverVeiculo_(filtros.veiculo, false);
    if (!rv.ok) return { colunas: [], linhas: [], mensagem: rv.mensagem || 'Veículo não encontrado.' };
    placa = normalizaPlaca_(rv.veiculo.placa);
  }

  // O periodo so vai adiante para quem o aceita: mandar a quem le o Resumo
  // seria oferecer um filtro que nao age, e o numero sairia igual com o
  // usuario achando que filtrou.
  const r = relatorioPorTipo_(tipo, centro, categoria, placa, termo,
    relatorioAceitaPeriodo_(tipo) ? filtros.periodo : null);
  if (r && r.linhas && !r.linhas.length && !r.mensagem) {
    const veiculos = dadosVeiculosExecucao_().filter(function (v) { return String(v[COL_VEIC.PLACA - 1] || '').trim(); }).length;
    const p = periodoAtual_();
    r.mensagem = !veiculos ? 'Nenhum veículo cadastrado.'
      : 'Nenhum dado no período ' + formatarData_(p.inicio) + ' a ' + formatarData_(p.fim) +
        (placa ? ' para ' + placa : '') + (centro ? ' no centro ' + centro : '') + (categoria ? ' ' + rotuloFiltroCategoria_(categoria) : '') + '.';
  }
  return r;
}

/**
 * Dono UNICO do recorte de datas escolhido pelo usuario.
 *
 * Nasceu no filtro do historico de abastecimentos (V4.36) e agora serve
 * tambem aos relatorios. Uma segunda implementacao aqui seria a chance de o
 * relatorio cortar o dia ao meio-dia e o historico a meia-noite, com os dois
 * mostrando numeros diferentes do mesmo periodo.
 *
 * Tres regras, todas aprendidas na marra:
 *  - data invalida e IGNORADA, nao vira erro: quem digita "10/11/2026" passa
 *    por "10/11/20" no caminho, e recusar ali seria recusar a digitacao;
 *  - o dia escolhido entra INTEIRO nas duas pontas. `parseDataIsoEstrita_`
 *    devolve meio-dia; usar isso como corte engoliria a manha do dia inicial
 *    e a noite do dia final — e lancamento sumido do filtro nao parece
 *    defeito, parece que nao existe;
 *  - sem escolha do usuario vale o `padrao` (normalmente a competencia
 *    aberta), e `ativo` diz qual dos dois esta valendo.
 */
function intervaloDeDatas_(periodo, padrao) {
  const deBruto = parseDataIsoEstrita_(periodo && periodo.de);
  const ateBruto = parseDataIsoEstrita_(periodo && periodo.ate);
  const de = deBruto
    ? new Date(deBruto.getFullYear(), deBruto.getMonth(), deBruto.getDate(), 0, 0, 0, 0)
    : null;
  const ate = ateBruto
    ? new Date(ateBruto.getFullYear(), ateBruto.getMonth(), ateBruto.getDate(), 23, 59, 59, 999)
    : null;
  const escolheu = !!(de || ate);
  const inicio = escolheu ? de : (padrao ? padrao.inicio : null);
  const fim = escolheu ? ate : (padrao ? padrao.fim : null);
  return {
    ativo: escolheu,
    inicio: inicio,
    fim: fim,
    contem: function (data) {
      if (Object.prototype.toString.call(data) !== '[object Date]' || isNaN(data.getTime())) return false;
      if (inicio && data < inicio) return false;
      if (fim && data > fim) return false;
      return true;
    },
    rotulo: (function () {
      if (!inicio && !fim) return '';
      if (inicio && fim) return 'de ' + formatarData_(inicio) + ' a ' + formatarData_(fim);
      if (inicio) return 'a partir de ' + formatarData_(inicio);
      return 'até ' + formatarData_(fim);
    })(),
  };
}

function relatorioPorTipo_(tipo, centro, categoria, placa, termo, periodo) {
  switch (tipo) {
    case 'Gerencial por Centro de Custo': return relatorioGerencial_(centro, categoria, placa);
    case 'Depreciação por veículo': return relatorioDepreciacaoPorBem_(centro, categoria, placa);
    case 'Relatório Operacional dos Veículos': return relatorioOperacionalVeiculos_(centro, categoria, placa);
    case 'Despesas por veículo (exceto depreciação)': return relatorioDespesasPorVeiculo_(centro, categoria, placa);
    case 'Manutenção por veículo': return relatorioManutencaoPorVeiculo_(centro, categoria, placa);
    case 'Depreciação por loja': return relatorioDepreciacaoPorLoja_(centro, categoria, placa);
    case 'Custo por palete': return relatorioCustoPorPalete_(centro, categoria, placa);
    case 'Manutenção por loja': return relatorioManutencaoPorLoja_(centro, categoria, placa);
    case 'Manutenção — oficina e pneus': return relatorioManutencao_(centro, categoria, placa);
    case 'Detalhamento de oficina por veículo': return relatorioDetalhamentoOficina_(centro, categoria, placa, periodo);
    case 'Combustível lançado por veículo': return relatorioCombustivelLancado_(centro, categoria, placa, periodo);
    case 'Diesel por mês e por semana': return relatorioDieselPeriodo_(centro, categoria, placa, periodo);
    case 'Frota de transporte (fixo x variável)': return relatorioFrotaTransporte_(centro, categoria, placa, periodo);
    case 'Veículos sem lançamento no período': return relatorioSemLancamento_(centro, categoria, placa, periodo);
    case 'Extrato do tanque': return relatorioExtratoTanque_(periodo);
    case 'Aferições de estoque do tanque': return relatorioAfericoes_(periodo);
    case 'Abastecimento e consumo': return relatorioAbastecimento_(centro, categoria, placa);
    case 'Ranking de custo por KM': return relatorioRanking_(centro, categoria, placa);
    case 'IPVA por veículo': return relatorioIpva_(centro, categoria, placa);
    case 'Histórico de KM por veículo': return relatorioHistoricoKm_(centro, categoria, placa, periodo);
    case 'Manutenção realizada por veículo': return relatorioManutencaoVeiculo_(centro, categoria, placa, true, periodo);
    case 'Manutenção em oficina por veículo': return relatorioManutencaoVeiculo_(centro, categoria, placa, false, periodo);
    case 'Buscar peça ou serviço (garantia)': return relatorioGarantia_(centro, categoria, placa, termo, periodo);
    case 'Evolução mensal por natureza': return relatorioEvolucao_(L_.TIPO, placa, periodo);
    case 'Evolução mensal por centro de custo': return relatorioEvolucao_(L_.CENTRO, placa, periodo);
    case 'Extrato de lançamentos do período': return relatorioExtrato_(centro, categoria, placa, periodo);
    case 'Ativos do período (Oficina Ativo e Plotagem)': return relatorioAtivos_(centro, categoria, placa, periodo);
    default: return { colunas: [], linhas: [], mensagem: 'Relatório desconhecido.' };
  }
}

function filtrarResumo_(centro, categoria, placa, linhasBase) {
  return (linhasBase || lerResumo_()).filter(function (l) {
    if (centro && String(l[R_.CENTRO]) !== centro) return false;
    if (categoria && !categoriaCasa_(l[R_.CATEGORIA], categoria)) return false;
    if (placa && normalizaPlaca_(l[R_.PLACA]) !== placa) return false;
    return true;
  });
}

function somarColunas_(linhas, indices) {
  const totais = [];
  indices.forEach(function (indice) {
    totais.push(indice === null ? null : linhas.reduce(function (soma, l) {
      return soma + (Number(l[indice]) || 0);
    }, 0));
  });
  return totais;
}

function relatorioGerencial_(centro, categoria, placa) {
  const dados = filtrarResumo_(centro, categoria, placa).sort(function (a, b) {
    const ca = String(a[R_.CENTRO]), cb = String(b[R_.CENTRO]);
    if (ca !== cb) return ca < cb ? -1 : 1;
    return Number(b[R_.TOTAL]) - Number(a[R_.TOTAL]);
  });
  return {
    colunas: [col_('Centro de Custo'), col_('Placa'), col_('Veículo'), col_('Categoria'),
      col_('Combustível', 'moeda'), col_('Oficina', 'moeda'), col_('Pneus', 'moeda'),
      col_('Arla', 'moeda'), col_('Gás', 'moeda'), col_('Diária/Pedágio', 'moeda'), col_('IPVA (1/12)', 'moeda'),
      col_('Depreciação', 'moeda'),
      col_('KM', 'numero'), col_('TOTAL', 'moeda')],
    linhas: dados.map(function (l) {
      return [l[R_.CENTRO], l[R_.PLACA], l[R_.DESCRICAO], l[R_.CATEGORIA],
        l[R_.COMBUSTIVEL], l[R_.OFICINA], l[R_.PNEUS], l[R_.ARLA], l[R_.GAS] || 0, l[R_.PEDAGIO],
        l[R_.IPVA], l[R_.DEPRECIACAO], l[R_.KM], l[R_.TOTAL]];
    }),
    totais: [null, null, null, null].concat(
      somarColunas_(dados, [R_.COMBUSTIVEL, R_.OFICINA, R_.PNEUS, R_.ARLA, R_.GAS, R_.PEDAGIO,
        R_.IPVA, R_.DEPRECIACAO, R_.KM, R_.TOTAL])),
  };
}

const SEM_LOJA_ = '⚠ sem loja';

/** Loja da linha do Resumo. Veiculo sem centro nao vira celula vazia. */
function lojaDaLinhaResumo_(l) {
  return String(l[R_.CENTRO] || '').trim() || SEM_LOJA_;
}

/**
 * Ordena lojas, com os veiculos sem cadastro no fim.
 *
 * Por ordem alfabetica o aviso iria para a FRENTE, e o documento que vai
 * para a contabilidade abriria com uma linha de problema. O aviso precisa
 * aparecer — por isso nao e celula vazia — mas depois do que esta certo.
 *
 * Dono unico da regra: a depreciacao e a manutencao chamam esta funcao, e
 * nao ha como uma ordenar de um jeito e a outra de outro.
 */
function compararLojaResumo_(a, b) {
  const fa = a === SEM_LOJA_ ? 1 : 0;
  const fb = b === SEM_LOJA_ ? 1 : 0;
  if (fa !== fb) return fa - fb;
  return compararCentroNatural_(a, b);
}

/**
 * Deprecia um veiculo por linha, com a loja.
 *
 * Sai do RESUMO, nao da aba de importacao: o Resumo e o que foi de fato
 * lancado no mes. A aba Depreciacao Mensal e o que o contabil MANDOU — se os
 * dois divergirem, num documento contabil quem manda e o lancamento. A tela
 * de divergencias existe para acertar isso antes de enviar.
 *
 * Ordenado por LOJA: ela e a primeira coluna, e coluna que pula de valor a
 * cada linha nao se percorre com o dedo.
 */
function relatorioDepreciacaoPorBem_(centro, categoria, placa) {
  const itens = filtrarResumo_(centro, categoria, placa)
    .filter(function (l) { return (Number(l[R_.DEPRECIACAO]) || 0) > 0; })
    .map(function (l) {
      return { loja: lojaDaLinhaResumo_(l), placa: String(l[R_.PLACA] || ''),
        descricao: String(l[R_.DESCRICAO] || ''), valor: Number(l[R_.DEPRECIACAO]) || 0 };
    })
    .sort(function (a, b) {
      const porLoja = compararLojaResumo_(a.loja, b.loja);
      return porLoja !== 0 ? porLoja : compararCentroNatural_(a.placa, b.placa);
    });

  return {
    colunas: [col_('Loja'), col_('Placa / ID'), col_('Veículo'), col_('Depreciação', 'moeda')],
    linhas: itens.map(function (i) { return [i.loja, i.placa, i.descricao, i.valor]; }),
    totais: [null, null, null, itens.reduce(function (t, i) { return t + i.valor; }, 0)],
  };
}

/** Oficina e pneus de cada veiculo, com a loja. */
function relatorioManutencaoPorVeiculo_(centro, categoria, placa) {
  const itens = filtrarResumo_(centro, categoria, placa)
    .map(function (l) {
      return { linha: l, loja: lojaDaLinhaResumo_(l),
        manutencao: (Number(l[R_.OFICINA]) || 0) + (Number(l[R_.PNEUS]) || 0) };
    })
    .filter(function (i) { return i.manutencao > 0; })
    // Loja em ordem numerica; dentro dela, o maior gasto primeiro — e ali que
    // esta a resposta de "o que aconteceu nesta loja".
    .sort(function (a, b) {
      const porLoja = compararLojaResumo_(a.loja, b.loja);
      return porLoja !== 0 ? porLoja : b.manutencao - a.manutencao;
    });

  return {
    colunas: [col_('Loja'), col_('Placa / ID'), col_('Veículo'), col_('Categoria'),
      col_('Oficina', 'moeda'), col_('Pneus', 'moeda'), col_('Manutenção', 'moeda')],
    linhas: itens.map(function (i) {
      const l = i.linha;
      return [i.loja, l[R_.PLACA], l[R_.DESCRICAO], l[R_.CATEGORIA],
        l[R_.OFICINA], l[R_.PNEUS], i.manutencao];
    }),
    totais: [null, null, null, null,
      itens.reduce(function (t, i) { return t + (Number(i.linha[R_.OFICINA]) || 0); }, 0),
      itens.reduce(function (t, i) { return t + (Number(i.linha[R_.PNEUS]) || 0); }, 0),
      itens.reduce(function (t, i) { return t + i.manutencao; }, 0)],
  };
}

/**
 * Rubricas que entram no documento do fechamento como DESPESA.
 *
 * Derivadas de `R_COMPOEM_TOTAL_`, nao escritas a mao: coluna de custo nova
 * entra sozinha no documento. Uma segunda lista manual seria a maneira curta
 * de uma rubrica nova ficar de fora do que vai para a contabilidade — sem
 * erro nenhum, so um total menor.
 *
 * Fora ficam duas:
 * - DEPRECIACAO, que e a secao 1 do documento;
 * - IPVA, que o contabil ja embute no valor da depreciacao que manda. Soma-lo
 *   aqui cobraria o mesmo imposto duas vezes no mesmo papel.
 */
const R_FORA_DA_DESPESA_ = ['DEPRECIACAO', 'IPVA'];
const R_DESPESA_FECHAMENTO_ = R_COMPOEM_TOTAL_.filter(function (n) {
  return R_FORA_DA_DESPESA_.indexOf(n) === -1;
});

/** As tres rubricas que ganham coluna propria; o resto vai em "Outros". */
const R_DESPESA_EM_COLUNA_ = ['COMBUSTIVEL', 'OFICINA', 'PNEUS'];
const R_DESPESA_EM_OUTROS_ = R_DESPESA_FECHAMENTO_.filter(function (n) {
  return R_DESPESA_EM_COLUNA_.indexOf(n) === -1;
});

/** Rotulo de "Outros" por extenso, para o rodape do documento nao esconder nada. */
function rubricasDeOutros_() {
  const nomes = { LUBRIFICANTE: 'lubrificante', ARLA: 'Arla 32', LAVACAO: 'lavação/graxa',
    MULTA: 'multas', EMPLACAMENTO: 'emplacamento', SEGURO: 'seguro',
    PEDAGIO: 'diária/pedágio', GAS: 'gás' };
  return R_DESPESA_EM_OUTROS_.map(function (n) { return nomes[n] || n.toLowerCase(); });
}

/**
 * Litros de lubrificante por placa na competencia.
 *
 * O Resumo soma o VALOR do lubrificante, nao os litros — litros so entram
 * para combustivel e gas. O modelo da contabilidade tem a coluna, entao ela
 * sai de Lancamentos, numa passagem so. Fica vazia quando o operador nao
 * preencheu os litros, que e a verdade: o sistema nao sabe.
 */
function litrosLubrificantePorPlaca_(periodo) {
  const p = periodo || periodoAtual_();
  const mapa = {};
  lerLancamentos_().forEach(function (l) {
    if (String(l[L_.TIPO] || '') !== 'Lubrificante') return;
    const data = l[L_.DATA];
    if (Object.prototype.toString.call(data) !== '[object Date]') return;
    if (data < p.inicio || data > p.fim) return;
    const chave = '#' + normalizaPlaca_(l[L_.PLACA]);
    mapa[chave] = (mapa[chave] || 0) + (Number(l[L_.LITROS]) || 0);
  });
  return mapa;
}

/** Letra do combustivel do cadastro: G, D, F... Vazio quando nao cadastrado. */
function letraCombustivelVeiculo_(placa) {
  const v = mapaVeiculosPorPlaca_()[normalizaPlaca_(placa)];
  const nome = v ? String(v.combustivel || '').trim() : '';
  return LETRA_COMBUSTIVEL_[nome] || (nome ? nome.charAt(0).toUpperCase() : '');
}

/**
 * Rubricas que o TOTAL do relatorio operacional soma.
 *
 * Derivadas de `R_COMPOEM_TOTAL_` menos o IPVA — que o contabil ja embute no
 * valor da depreciacao que manda. A DEPRECIACAO entra: neste relatorio ela e
 * uma coluna, nao uma secao a parte.
 *
 * O TOTAL e somado das colunas que aparecem no papel, nao copiado de
 * `R_.TOTAL`: a coluna do Resumo inclui o IPVA, e um TOTAL que nao fecha com
 * a soma das colunas visiveis e a pior coisa que um relatorio contabil pode
 * ter. Quem confere vai somar na calculadora.
 */
const R_TOTAL_OPERACIONAL_ = R_COMPOEM_TOTAL_.filter(function (n) { return n !== 'IPVA'; });

/**
 * Relatorio Operacional dos Veiculos — o formato que vai para a contabilidade.
 *
 * Reproduz o relatorio da planilha antiga: uma linha por veiculo, todas as
 * rubricas em colunas, o setor no fim. Duas diferencas, as duas de propósito:
 *
 * - entram ARLA 32 e GAS, que nao existiam quando o modelo foi feito. Deixar
 *   de fora seria perder dinheiro de vista no papel que vai assinado;
 * - a MULTA entra no TOTAL. No modelo a coluna aparecia e a formula nao a
 *   somava; decisao do usuario em 30/10/2026.
 */
function relatorioOperacionalVeiculos_(centro, categoria, placa, mesRef) {
  const fonte = lerResumoDaCompetencia_(mesRef);
  // O periodo acompanha a competencia pedida: litrosLubrificantePorPlaca_ le
  // LANCAMENTOS por data, e usar o periodo corrente num mes anterior somaria
  // litros do mes errado na linha de um documento ja assinado.
  const periodo = periodoDoMes_(fonte.competencia);
  const litrosLub = litrosLubrificantePorPlaca_(periodo);
  const linhas = filtrarResumo_(centro, categoria, placa, fonte.linhas).map(function (l) {
    const total = somarColunasDoResumo_(l, R_TOTAL_OPERACIONAL_);
    const km = Number(l[R_.KM]) || 0;
    return [
      String(l[R_.PLACA] || ''),
      String(l[R_.DESCRICAO] || ''),
      Number(l[R_.LITROS]) || 0,
      Number(l[R_.COMBUSTIVEL]) || 0,
      letraCombustivelVeiculo_(l[R_.PLACA]),
      litrosLub['#' + normalizaPlaca_(l[R_.PLACA])] || 0,
      Number(l[R_.LUBRIFICANTE]) || 0,
      Number(l[R_.LAVACAO]) || 0,
      Number(l[R_.OFICINA]) || 0,
      Number(l[R_.PNEUS]) || 0,
      Number(l[R_.ARLA]) || 0,
      Number(l[R_.GAS]) || 0,
      Number(l[R_.EMPLACAMENTO]) || 0,
      Number(l[R_.MULTA]) || 0,
      Number(l[R_.SEGURO]) || 0,
      Number(l[R_.PEDAGIO]) || 0,
      Number(l[R_.OFICINA_ATIVO]) || 0,
      Number(l[R_.DEPRECIACAO]) || 0,
      km,
      Number(l[R_.KM_LITRO]) || 0,
      km > 0 ? total / km : 0,
      total,
      lojaDaLinhaResumo_(l),
    ];
  }).sort(function (a, b) {
    const porLoja = compararLojaResumo_(a[22], b[22]);
    return porLoja !== 0 ? porLoja : compararCentroNatural_(a[0], b[0]);
  });

  const colunas = [
    col_('Placa'), col_('Tipo'),
    col_('Comb. litros', 'litros'), col_('Comb. R$', 'moeda'), col_('Tipo com.'),
    col_('Lubrif. litros', 'litros'), col_('Lubrif. R$', 'moeda'),
    col_('Lavação/graxa R$', 'moeda'), col_('Oficina R$', 'moeda'), col_('Pneus R$', 'moeda'),
    col_('Arla 32 R$', 'moeda'), col_('Gás R$', 'moeda'),
    col_('Emplacam. R$', 'moeda'), col_('Multa R$', 'moeda'), col_('Seguro R$', 'moeda'),
    col_('Pedágio R$', 'moeda'), col_('Veículo novo R$', 'moeda'),
    col_('Depreciação R$', 'moeda'),
    col_('KM rodado', 'numero'), col_('KM/litro', 'media'), col_('R$ por KM', 'moeda3'),
    col_('TOTAL R$', 'moeda'), col_('Setor'),
  ];

  // Soma coluna a coluna, sem lista paralela de indices: uma coluna nova no
  // meio deslocaria uma lista escrita a mao e o rodape passaria a somar a
  // rubrica vizinha, sem erro nenhum.
  const totais = colunas.map(function (c, i) {
    if (!tipoEhNumerico_(c.tipo)) return null;
    if (i === 19 || i === 20) return null;   // media por veiculo nao se soma
    return linhas.reduce(function (t, l) { return t + (Number(l[i]) || 0); }, 0);
  });

  return { colunas: colunas, linhas: linhas, totais: totais,
    grupos: [
      { titulo: 'Combustível', de: 3, ate: 5 },
      { titulo: 'Lubrificante', de: 6, ate: 7 },
    ] };
}

/**
 * Despesa de cada veiculo na competencia, EXCETO depreciacao.
 *
 * E a secao 2 do documento da contabilidade. Combustivel, oficina e pneus tem
 * coluna propria porque sao o grosso; o resto soma em "Outros", e o rodape
 * diz o que ha dentro. Treze colunas de rubrica num A4 nao se leem, e quase
 * todas sairiam zeradas.
 */
function relatorioDespesasPorVeiculo_(centro, categoria, placa) {
  const itens = filtrarResumo_(centro, categoria, placa)
    .map(function (l) {
      return {
        linha: l,
        loja: lojaDaLinhaResumo_(l),
        combustivel: Number(l[R_.COMBUSTIVEL]) || 0,
        oficina: Number(l[R_.OFICINA]) || 0,
        pneus: Number(l[R_.PNEUS]) || 0,
        outros: somarColunasDoResumo_(l, R_DESPESA_EM_OUTROS_),
        despesa: somarColunasDoResumo_(l, R_DESPESA_FECHAMENTO_),
      };
    })
    .filter(function (i) { return i.despesa > 0; })
    .sort(function (a, b) {
      const porLoja = compararLojaResumo_(a.loja, b.loja);
      return porLoja !== 0 ? porLoja : b.despesa - a.despesa;
    });

  function somar(campo) {
    return itens.reduce(function (t, i) { return t + i[campo]; }, 0);
  }

  return {
    colunas: [col_('Loja'), col_('Placa / ID'), col_('Veículo'), col_('Categoria'),
      col_('Combustível', 'moeda'), col_('Oficina', 'moeda'), col_('Pneus', 'moeda'),
      col_('Outros', 'moeda'), col_('Despesa', 'moeda')],
    linhas: itens.map(function (i) {
      return [i.loja, i.linha[R_.PLACA], i.linha[R_.DESCRICAO], i.linha[R_.CATEGORIA],
        i.combustivel, i.oficina, i.pneus, i.outros, i.despesa];
    }),
    totais: [null, null, null, null, somar('combustivel'), somar('oficina'),
      somar('pneus'), somar('outros'), somar('despesa')],
  };
}

/**
 * Depreciacao somada por loja.
 *
 * O veiculo ja e vinculado a loja pelo centro de custo do cadastro, entao
 * "por loja" e agrupar por R_.CENTRO. Uma linha por loja, nao por veiculo:
 * a depreciacao de cada bem e um valor fixo mensal, e o que se quer saber e
 * quanto cada loja carrega.
 *
 * Ordem NUMERICA de loja, nao por valor: e assim que se procura uma loja
 * numa lista. Ver compararCentroNatural_.
 */
/**
 * Paletes e custo da frota propria por loja, com o R$/palete.
 *
 * NAO recalcula o rateio do deposito. O rateio vive em formula na aba Rateio, e
 * reproduzi-lo aqui criaria uma segunda verdade que divergiria na primeira vez
 * que uma das duas mudasse. O que este relatorio soma e o custo da frota da
 * PROPRIA loja — o que o Resumo ja apura —, que e exatamente a base de
 * comparacao com o frete de terceiro da mesma loja.
 *
 * Loja sem palete informado aparece com R$/palete vazio, nao zero: zero diria
 * "custa nada por palete", e o que se sabe e que ninguem contou os paletes.
 */
function relatorioCustoPorPalete_(centro, categoria, placa) {
  const mes = normalizarMesReferencia_(param_('MES_REFERENCIA'));
  const paletes = paletesDaCompetencia_(mes);
  const porCentroPaletes = {};
  paletes.itens.forEach(function (i) { porCentroPaletes[i.centro] = i; });

  const porCentro = {};
  filtrarResumo_(centro, categoria, placa).forEach(function (l) {
    const nome = String(l[R_.CENTRO] || '').trim() || '(sem centro)';
    const g = porCentro['#' + nome] || (porCentro['#' + nome] = { centro: nome, custo: 0 });
    g.custo += Number(l[R_.TOTAL]) || 0;
  });
  // Loja que recebeu palete e nao tem veiculo proprio TAMBEM aparece: ela existe
  // na operacao, e a linha com custo vazio e a informacao de que o atendimento
  // dela e todo de terceiro ou do deposito.
  Object.keys(porCentroPaletes).forEach(function (nome) {
    if (!porCentro['#' + nome]) porCentro['#' + nome] = { centro: nome, custo: 0 };
  });

  const grupos = Object.keys(porCentro).map(function (k) { return porCentro[k]; })
    .sort(function (a, b) { return compararCentroNatural_(a.centro, b.centro); });
  function somaDe(campo) {
    return grupos.reduce(function (t, g) {
      return t + (Number((porCentroPaletes[g.centro] || {})[campo]) || 0);
    }, 0);
  }
  const totalPaletes = somaDe('paletes');
  const totalProprios = somaDe('proprios');
  const totalTerceiros = somaDe('terceiros');
  const totalCusto = grupos.reduce(function (t, g) { return t + g.custo; }, 0);

  return {
    titulo: 'Custo por palete — ' + mes,
    subtitulo: paletes.total
      ? numBR_(paletes.total, 0) + ' palete(s) na competência — ' + numBR_(paletes.proprios, 0) +
        ' da frota própria e ' + numBR_(paletes.terceiros, 0) + ' de terceiros. O custo é o da ' +
        'frota própria da loja; o rateio do depósito continua na aba Rateio.'
      : 'Nenhum palete informado em ' + mes + '. Informe a quantidade por loja na tela de Paletes.',
    colunas: [col_('Centro de Custo'), col_('Paletes', 'numero'),
      col_('Frota própria', 'numero'), col_('Terceiros', 'numero'),
      col_('Custo da frota própria', 'moeda'), col_('R$ / palete próprio', 'moeda3'),
      col_('% dos paletes', 'decimal')],
    linhas: grupos.map(function (g) {
      const d = porCentroPaletes[g.centro] || {};
      const qtd = Number(d.paletes) || 0;
      // O R$/palete divide pelos paletes PROPRIOS, nao pelo total: o custo da
      // linha e o da frota propria. Dividir pelo total faria a loja atendida
      // por terceiro parecer baratissima — justo a que o terceiro atende.
      const proprios = Number(d.proprios) || 0;
      return [g.centro, qtd || null, proprios || null, Number(d.terceiros) || null, g.custo,
        proprios > 0 ? g.custo / proprios : null,
        totalPaletes > 0 && qtd > 0 ? (qtd / totalPaletes) * 100 : null];
    }),
    totais: [null, totalPaletes || null, totalProprios || null, totalTerceiros || null, totalCusto,
      totalProprios > 0 ? totalCusto / totalProprios : null, null],
  };
}

function relatorioDepreciacaoPorLoja_(centro, categoria, placa) {
  const porCentro = {};
  filtrarResumo_(centro, categoria, placa).forEach(function (l) {
    const valor = Number(l[R_.DEPRECIACAO]) || 0;
    if (valor <= 0) return;
    const nome = String(l[R_.CENTRO] || '').trim() || '(sem centro)';
    const g = porCentro['#' + nome] || (porCentro['#' + nome] = { centro: nome, veiculos: 0, valor: 0 });
    g.veiculos++;
    g.valor += valor;
  });

  const grupos = Object.keys(porCentro).map(function (k) { return porCentro[k]; })
    .sort(function (a, b) { return compararCentroNatural_(a.centro, b.centro); });
  const total = grupos.reduce(function (t, g) { return t + g.valor; }, 0);

  return {
    colunas: [col_('Centro de Custo'), col_('Veículos', 'numero'),
      col_('Depreciação', 'moeda'), col_('% do total', 'decimal')],
    linhas: grupos.map(function (g) {
      return [g.centro, g.veiculos, g.valor, total > 0 ? (g.valor / total) * 100 : 0];
    }),
    totais: [null, grupos.reduce(function (t, g) { return t + g.veiculos; }, 0), total, null],
  };
}

/**
 * Manutencao por loja, com o veiculo.
 *
 * Uma linha por VEICULO — aqui o detalhe importa: manutencao varia, e saber
 * qual veiculo puxou a conta da loja e a pergunta seguinte. A coluna
 * "% da loja" responde isso sem precisar somar na mao.
 */
function relatorioManutencaoPorLoja_(centro, categoria, placa) {
  const itens = filtrarResumo_(centro, categoria, placa)
    .map(function (l) {
      return { linha: l,
        centro: String(l[R_.CENTRO] || '').trim() || '(sem centro)',
        manutencao: (Number(l[R_.OFICINA]) || 0) + (Number(l[R_.PNEUS]) || 0) };
    })
    .filter(function (i) { return i.manutencao > 0; });

  const totalPorCentro = {};
  itens.forEach(function (i) {
    totalPorCentro['#' + i.centro] = (totalPorCentro['#' + i.centro] || 0) + i.manutencao;
  });

  // Loja em ordem numerica; dentro da loja, o maior gasto primeiro — e ali
  // que esta a resposta de "o que aconteceu nesta loja".
  itens.sort(function (a, b) {
    const porNome = compararCentroNatural_(a.centro, b.centro);
    return porNome !== 0 ? porNome : b.manutencao - a.manutencao;
  });

  return {
    colunas: [col_('Centro de Custo'), col_('Placa / ID'), col_('Veículo'), col_('Categoria'),
      col_('Oficina', 'moeda'), col_('Pneus', 'moeda'), col_('Manutenção', 'moeda'),
      col_('% da loja', 'decimal')],
    linhas: itens.map(function (i) {
      const l = i.linha;
      const daLoja = totalPorCentro['#' + i.centro] || 0;
      return [i.centro, l[R_.PLACA], l[R_.DESCRICAO], l[R_.CATEGORIA],
        l[R_.OFICINA], l[R_.PNEUS], i.manutencao,
        daLoja > 0 ? (i.manutencao / daLoja) * 100 : 0];
    }),
    totais: [null, null, null, null,
      itens.reduce(function (t, i) { return t + (Number(i.linha[R_.OFICINA]) || 0); }, 0),
      itens.reduce(function (t, i) { return t + (Number(i.linha[R_.PNEUS]) || 0); }, 0),
      itens.reduce(function (t, i) { return t + i.manutencao; }, 0),
      null],
  };
}

function relatorioManutencao_(centro, categoria, placa) {
  const dados = filtrarResumo_(centro, categoria, placa)
    .map(function (l) {
      const manutencao = (Number(l[R_.OFICINA]) || 0) + (Number(l[R_.PNEUS]) || 0);
      return { linha: l, manutencao: manutencao };
    })
    .filter(function (item) { return item.manutencao > 0; })
    .sort(function (a, b) { return b.manutencao - a.manutencao; });

  const total = dados.reduce(function (soma, item) { return soma + item.manutencao; }, 0);
  return {
    colunas: [col_('Placa'), col_('Veículo'), col_('Categoria'), col_('Centro de Custo'),
      col_('Oficina', 'moeda'), col_('Pneus', 'moeda'), col_('Manutenção', 'moeda'),
      col_('IPVA (1/12)', 'moeda'), col_('KM', 'numero'), col_('% do custo', 'decimal')],
    linhas: dados.map(function (item) {
      const l = item.linha;
      const custo = Number(l[R_.TOTAL]) || 0;
      return [l[R_.PLACA], l[R_.DESCRICAO], l[R_.CATEGORIA], l[R_.CENTRO],
        l[R_.OFICINA], l[R_.PNEUS], item.manutencao, l[R_.IPVA], l[R_.KM],
        custo > 0 ? (item.manutencao / custo) * 100 : 0];
    }),
    totais: [null, null, null, null,
      somarColunas_(dados.map(function (i) { return i.linha; }), [R_.OFICINA])[0],
      somarColunas_(dados.map(function (i) { return i.linha; }), [R_.PNEUS])[0],
      total,
      somarColunas_(dados.map(function (i) { return i.linha; }), [R_.IPVA])[0],
      somarColunas_(dados.map(function (i) { return i.linha; }), [R_.KM])[0],
      null],
  };
}

/**
 * Consolidado por veiculo dos relatorios de oficina.
 *
 * Era montado na TELA, a partir de um `porVeiculo` de formato fixo. Isso
 * amarrava o consolidado de qualquer relatorio ao formato da oficina: um
 * consolidado de combustivel teria de sair com a coluna "Natureza que mais
 * pesou". Agora cada relatorio devolve um `consolidado` pronto, no mesmo
 * formato {colunas, linhas, totais} de todo o resto, e a tela so desenha.
 */
function consolidadoOficina_(itens) {
  const ordenados = itens.slice().sort(function (a, b) { return b.valor - a.valor; });
  return {
    // Vai no topo: responde "qual veiculo esta consumindo oficina" sem
    // obrigar a rolar a lista de servicos inteira.
    posicao: 'antes',
    colunas: [col_('Placa'), col_('Veículo'), col_('Serviços', 'numero'),
      col_('Natureza que mais pesou'), col_('Total', 'moeda')],
    linhas: ordenados.map(function (v) {
      const naturezas = v.naturezas || {};
      // A natureza que mais pesou no veiculo e o que orienta a proxima acao.
      const principal = Object.keys(naturezas).sort(function (x, y) {
        return naturezas[y] - naturezas[x];
      })[0] || '';
      return [v.placa, v.descricao, v.itens, principal, v.valor];
    }),
    totais: [null, null,
      ordenados.reduce(function (t, v) { return t + v.itens; }, 0), null,
      ordenados.reduce(function (t, v) { return t + v.valor; }, 0)],
    mensagem: 'Consolidado por veículo, do que mais consumiu para o que menos.',
  };
}

/**
 * Combustivel LANCADO, abastecimento a abastecimento.
 *
 * O relatorio "Abastecimento e consumo" ja da o total do mes por veiculo,
 * tirado do Resumo. Este da a origem desse total: cada lancamento, com data,
 * nota, litros, valor e o preco do litro daquele abastecimento.
 *
 * E o preco do litro que importa aqui: a media do mes esconde o
 * abastecimento caro. Um veiculo com 7 abastecimentos a R$ 6,10 e um a
 * R$ 9,40 fecha o mes numa media que parece normal.
 *
 * Usa TODA a base, nao so o periodo aberto, como os outros detalhamentos —
 * conferir consumo exige olhar para tras.
 */
/** Quantas semanas e quantos meses o relatorio de diesel olha para tras. */
const SEMANAS_DIESEL_ = 12;
const MESES_DIESEL_ = 12;

/**
 * O periodo cabe INTEIRO no que esta sendo contado?
 *
 * Tres jeitos de um periodo sair pela metade, e os tres davam variacao
 * mentirosa:
 *  1. ele ainda nao terminou (o mes em curso, a semana em curso);
 *  2. o recorte de datas do usuario cortou uma ponta dele;
 *  3. a BASE comeca no meio dele — foi o caso que apareceu: o mes mais antigo
 *     tinha 4 abastecimentos e 110 L porque era quando o sistema comecou, e o
 *     mes seguinte aparecia com "+14.079%". O numero estava certo; a base de
 *     comparacao e que nao existia.
 *
 * `primeiraData` nao e passada como "primeiro dia do recorte" de proposito: e
 * a primeira data da base inteira. O recorte ja e tratado no item 2.
 */
function periodoEstaInteiro_(inicio, fim, hoje, janela, primeiraData) {
  // `instanceof Date` NAO serve aqui: uma Date criada noutro realm (o caso de
  // qualquer prova que monte o fixture fora do vm) nao passa nele, e a
  // guarda seria pulada em silencio — o periodo apareceria completo e a
  // variacao mentiria. Ver a regra do CLAUDE.md.
  if (!ehDataReal_(inicio) || !ehDataReal_(fim)) return false;
  if (!(fim < hoje)) return false;
  if (janela && janela.inicio && inicio < janela.inicio) return false;
  if (janela && janela.fim && fim > janela.fim) return false;
  if (ehDataReal_(primeiraData) && inicio < primeiraData) return false;
  return true;
}

/** Date de verdade, de qualquer realm, e com valor valido. */
function ehDataReal_(valor) {
  return Object.prototype.toString.call(valor) === '[object Date]' && !isNaN(valor.getTime());
}

/** Segunda-feira da semana da data, a zero hora. Semana operacional seg-dom. */
function inicioDaSemana_(data) {
  const d = new Date(data.getFullYear(), data.getMonth(), data.getDate(), 0, 0, 0, 0);
  // getDay(): 0 = domingo. Domingo pertence a semana que comecou na segunda
  // ANTERIOR, por isso recua 6, nao 0 — senao o domingo abriria uma semana
  // sozinho e toda semana apareceria partida em duas.
  const recuo = d.getDay() === 0 ? 6 : d.getDay() - 1;
  d.setDate(d.getDate() - recuo);
  return d;
}

/**
 * Este abastecimento e diesel?
 *
 * O lancamento nao diz o combustivel — diz 'Combustivel Proprio/Terceiros'.
 * Quem sabe sao duas outras coisas:
 *   - abastecimento INTERNO sai do tanque, e o tanque e DIESEL S10. E diesel
 *     por construcao, qualquer que seja o cadastro;
 *   - abastecimento EXTERNO depende do campo Combustivel do veiculo.
 *
 * Campo VAZIO conta como diesel, e isso e uma escolha: o campo nasceu na V4.29
 * e a maioria da frota ainda nao o tem preenchido. Excluir o vazio devolveria
 * um relatorio quase zerado, que parece defeito; incluir devolve um numero
 * alto demais se houver gasolina escondida ali. Por isso o relatorio CONTA
 * quantos litros vieram de veiculo sem combustivel declarado e diz isso na
 * mensagem — o numero fica auditavel em vez de so otimista.
 */
function ehDieselDoVeiculo_(combustivelCadastro) {
  const c = String(combustivelCadastro == null ? '' : combustivelCadastro).trim().toUpperCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (c === '') return { diesel: true, declarado: false };
  return { diesel: c.indexOf('DIESEL') === 0, declarado: true };
}

/**
 * Litros e R$ de diesel por SEMANA (tabela principal) e por MES (consolidado).
 *
 * Pedido do usuario: "quantidade de litros e valores gastos de diesel semanal
 * mensal". Os dois recortes no mesmo relatorio, porque a pergunta e a mesma
 * vista de duas distancias — a semana mostra o pico, o mes mostra a conta.
 */
// ================================================== frota de transporte (V4.42)
/**
 * A frota de transporte: cavalo mecanico, carreta e truck.
 *
 * Reconhecida pelo NOME da categoria, pelo mesmo motivo de
 * `ehCategoriaCarreta_`: categoria e campo livre, e uma lista fixa deixaria a
 * categoria nova de fora em silencio. Quem quiser outro recorte usa o filtro
 * de grupo/categoria da tela — este e so o padrao quando nada e escolhido.
 */
const TERMOS_FROTA_TRANSPORTE_ = ['TRUCK', 'CAVALO', 'CARRETA'];

function ehCategoriaTransporte_(categoria) {
  const k = chaveCategoria_(categoria);
  return TERMOS_FROTA_TRANSPORTE_.some(function (t) { return k.indexOf(t) !== -1; });
}

/**
 * Conjuntos cavalo + carreta(s), montados do cadastro.
 *
 * O vinculo e FIXO e mora na carreta (coluna "Cavalo do Conjunto"): a carreta
 * aponta quem a puxa. Um cavalo pode ter mais de uma carreta — na vida real
 * ele puxa uma por vez, mas ao longo de um mes troca, e somar o mes inteiro do
 * conjunto e o que interessa no custo.
 *
 * Os casos tortos NAO sao corrigidos nem escondidos: saem em `avisos`, com
 * placa e motivo, e o relatorio imprime a lista. Vinculo errado consertado em
 * silencio volta no mes seguinte; vinculo errado escondido vira custo no
 * conjunto errado.
 */
function conjuntosDaFrota_() {
  const porPlaca = {};
  const ordem = [];
  dadosVeiculosExecucao_().forEach(function (v) {
    const placa = String(v[COL_VEIC.PLACA - 1] || '').trim();
    if (!placa) return;
    const chave = normalizaPlaca_(placa);
    if (porPlaca[chave]) return;   // placa repetida no cadastro: vale a primeira
    porPlaca[chave] = {
      placa: placa,
      chave: chave,
      descricao: String(v[COL_VEIC.DESCRICAO - 1] || ''),
      categoria: String(v[COL_VEIC.CATEGORIA - 1] || ''),
      centro: normalizarCentroCusto_(v[COL_VEIC.CENTRO - 1]),
      ativo: String(v[COL_VEIC.ATIVO - 1]).toUpperCase() !== 'NAO',
      cavaloCadastrado: normalizaPlaca_(v[COL_VEIC.CAVALO - 1] || ''),
      carretas: [],
      cavalo: null,
    };
    ordem.push(chave);
  });

  const avisos = [];
  ordem.forEach(function (chave) {
    const v = porPlaca[chave];
    if (!v.cavaloCadastrado) return;
    if (!ehCategoriaCarreta_(v.categoria)) {
      avisos.push({ placa: v.placa, problema: 'tem cavalo vinculado mas a categoria é "' +
        v.categoria + '", não carreta' });
      return;
    }
    if (v.cavaloCadastrado === v.chave) {
      avisos.push({ placa: v.placa, problema: 'está vinculada a si mesma' });
      return;
    }
    const cav = porPlaca[v.cavaloCadastrado];
    if (!cav) {
      avisos.push({ placa: v.placa, problema: 'aponta o cavalo ' + v.cavaloCadastrado +
        ', que não está no cadastro' });
      return;
    }
    if (ehCategoriaCarreta_(cav.categoria)) {
      avisos.push({ placa: v.placa, problema: 'aponta ' + cav.placa + ', que também é carreta' });
      return;
    }
    cav.carretas.push(v);
    v.cavalo = cav;
  });

  const lista = ordem.map(function (k) { return porPlaca[k]; });
  return {
    porPlaca: porPlaca,
    ordem: ordem,
    cavalos: lista.filter(function (v) {
      return ehCategoriaCavalo_(v.categoria) || v.carretas.length > 0;
    }),
    carretasSemCavalo: lista.filter(function (v) {
      return ehCategoriaCarreta_(v.categoria) && !v.cavalo && v.ativo;
    }),
    cavalosSemCarreta: lista.filter(function (v) {
      return ehCategoriaCavalo_(v.categoria) && !v.carretas.length && v.ativo;
    }),
    avisos: avisos,
  };
}

/**
 * Fixo, variavel ou imobilizado — derivado do Resumo, nao de lista nova.
 *
 * `R_CUSTO_VARIAVEL_` ja dizia quais colunas do Resumo andam com o uso do
 * veiculo, e `R_COMPOEM_TOTAL_` ja dizia quem e despesa (Oficina Ativo,
 * Plotagem e Carro Novo ficam fora: sao imobilizado). Uma segunda lista aqui
 * daria, em algum mes, um "% variavel" que nao fecha com o R$/km do Resumo.
 */
function classeDeCustoDoTipo_(tipo, mapaColuna) {
  const coluna = (mapaColuna || mapaTipoColunaResumo_())[chaveTipoDespesa_(tipo)];
  if (coluna === undefined) return null;
  const nome = Object.keys(R_).filter(function (n) { return R_[n] === coluna; })[0];
  if (!nome || R_COMPOEM_TOTAL_.indexOf(nome) === -1) return 'imobilizado';
  return R_CUSTO_VARIAVEL_.indexOf(nome) !== -1 ? 'variavel' : 'fixo';
}

const ROTULO_CLASSE_CUSTO_ = { variavel: 'Variável', fixo: 'Fixo', imobilizado: 'Imobilizado' };

/**
 * Painel da frota de transporte: fixo x variavel, por natureza, por conjunto.
 *
 * Nasceu do pedido de ver "so o que a frota de abastecimento gasta", com a
 * carreta vinculada ao seu cavalinho. Tres decisoes que mudam o que o numero
 * significa, e por isso ficam escritas:
 *
 *  - DIRETO x INDIRETO ficou de fora por honestidade: hoje todo lancamento tem
 *    placa, entao tudo e direto. Inventar um indireto (rateio, estrutura) daria
 *    um numero que nao vem de lancamento nenhum.
 *  - IMOBILIZADO (Oficina Ativo, Plotagem, Carro Novo) nao entra no custo, do
 *    mesmo jeito que nao entra no TOTAL do Resumo. Sai listado a parte, para
 *    quem procura o dinheiro gasto no mes nao achar que faltou.
 *  - O KM do CONJUNTO e o do cavalo. Carreta nao tem odometro, e somar a
 *    carreta ao km do cavalo contaria o mesmo percurso duas vezes.
 */
/**
 * Veiculos ATIVOS sem nenhum lancamento no periodo.
 *
 * Nasceu de uma queixa do usuario sobre a pendencia "Sem nenhum custo no
 * periodo": ela aparecia como erro, bloqueava o fechamento, e o proprio texto
 * dela dizia "nao e defeito". Ele mesmo apontou o caminho — isto e relatorio,
 * nao pendencia. A diferenca nao e de palavra: pendencia e algo que alguem tem
 * de resolver para o mes fechar; isto e uma lista para DECIDIR, e decidir pode
 * ser nao fazer nada.
 *
 * Duas leituras uteis na mesma lista:
 *  - o veiculo parado de verdade, candidato a inativacao (a coluna "dias sem
 *    lancar" e o que sustenta essa conversa);
 *  - o veiculo que ESTA rodando e ninguem esta lancando. Esse some da conta de
 *    custo sem fazer barulho, e e o caso em que o relatorio paga sozinho.
 *
 * O bloco de baixo mostra o contrario — inativo COM lancamento no periodo —,
 * que e inconsistencia de cadastro. Os dois lados do mesmo cadastro, juntos.
 */
function relatorioSemLancamento_(centro, categoria, placa, periodoEscolhido) {
  const janela = intervaloDeDatas_(periodoEscolhido, periodoAtual_());
  const hoje = hojeNoFuso_();
  const info = {};
  const ordem = [];
  dadosVeiculosExecucao_().forEach(function (v) {
    const p = String(v[COL_VEIC.PLACA - 1] || '').trim();
    if (!p) return;
    const chave = normalizaPlaca_(p);
    if (info[chave]) return;
    info[chave] = {
      placa: p,
      descricao: String(v[COL_VEIC.DESCRICAO - 1] || ''),
      categoria: String(v[COL_VEIC.CATEGORIA - 1] || ''),
      centro: normalizarCentroCusto_(v[COL_VEIC.CENTRO - 1]),
      ativo: String(v[COL_VEIC.ATIVO - 1]).toUpperCase() !== 'NAO',
      noPeriodo: 0,
      ultimaData: null,
      ultimoTipo: '',
    };
    ordem.push(chave);
  });

  // Uma passada so na base: diz quem teve lancamento no recorte E qual foi o
  // ultimo lancamento de cada veiculo, que e o que mede ha quanto tempo ele
  // esta parado. Sem a segunda informacao a lista nao ajuda a decidir nada.
  lerLancamentos_().forEach(function (l) {
    const chave = normalizaPlaca_(l[L_.PLACA]);
    const item = info[chave];
    if (!item) return;
    const data = l[L_.DATA];
    if (!ehDataReal_(data)) return;
    if (janela.contem(data)) item.noPeriodo++;
    if (!item.ultimaData || data > item.ultimaData) {
      item.ultimaData = data;
      item.ultimoTipo = String(l[L_.TIPO] || '');
    }
  });

  function passaNoFiltro(item) {
    if (centro && item.centro !== centro) return false;
    if (categoria && !categoriaCasa_(item.categoria, categoria)) return false;
    if (placa && normalizaPlaca_(item.placa) !== placa) return false;
    return true;
  }
  function diasParado(item) {
    if (!item.ultimaData) return null;
    return Math.max(0, Math.round((hoje - item.ultimaData) / 86400000));
  }

  const parados = ordem.map(function (k) { return info[k]; })
    .filter(function (i) { return i.ativo && i.noPeriodo === 0 && passaNoFiltro(i); });
  // Nunca lancado primeiro: e o cadastro que talvez nem devesse existir.
  parados.sort(function (a, b) {
    const da = diasParado(a), db = diasParado(b);
    if (da === null && db === null) return a.placa < b.placa ? -1 : 1;
    if (da === null) return -1;
    if (db === null) return 1;
    return db - da;
  });

  // Dois grupos, porque sao duas conversas diferentes. Na planilha do usuario,
  // 83 dos 166 veiculos ativos apareciam "sem lancamento" — e mais de 60 eram
  // leves de loja cujo ULTIMO lancamento foi a depreciacao automatica do mes
  // anterior. Eles nao estao abandonados: estao esperando a depreciacao deste
  // mes, que so e gerada no ultimo dia do periodo. Misturar os dois faz a lista
  // de decisao nascer com 60 linhas que nao pedem decisao nenhuma.
  function soDepreciacao(i) {
    return chaveTipoDespesa_(i.ultimoTipo) === chaveTipoDespesa_('Depreciação');
  }
  const semNadaProprio = parados.filter(function (i) { return !soDepreciacao(i); });
  const esperandoDepreciacao = parados.filter(soDepreciacao);
  function linhaDe(i) {
    return [i.placa, i.descricao, i.categoria, i.centro,
      i.ultimaData, diasParado(i), i.ultimoTipo || '— nunca teve lançamento'];
  }
  const linhas = semNadaProprio.map(linhaDe);

  const faixas = [
    { rotulo: 'Nunca tiveram lançamento', de: null, ate: null },
    { rotulo: 'Parados há até 30 dias', de: 0, ate: 30 },
    { rotulo: 'Parados de 31 a 90 dias', de: 31, ate: 90 },
    { rotulo: 'Parados há mais de 90 dias', de: 91, ate: 1000000 },
  ].map(function (f) {
    const quantos = semNadaProprio.filter(function (i) {
      const d = diasParado(i);
      if (f.de === null) return d === null;
      return d !== null && d >= f.de && d <= f.ate;
    }).length;
    return [f.rotulo, quantos];
  }).filter(function (l) { return l[1] > 0; });

  const inativosComLancamento = ordem.map(function (k) { return info[k]; })
    .filter(function (i) { return !i.ativo && i.noPeriodo > 0 && passaNoFiltro(i); })
    .map(function (i) {
      return [i.placa, i.descricao, i.centro, i.noPeriodo, i.ultimaData];
    });

  const recorte = janela.ativo ? janela.rotulo
    : 'competência aberta (' + formatarData_(janela.inicio) + ' a ' + formatarData_(janela.fim) + ')';
  const ativos = ordem.filter(function (k) { return info[k].ativo && passaNoFiltro(info[k]); }).length;
  return {
    titulo: 'Veículos sem lançamento — ' + recorte,
    subtitulo: 'Veículo parado não é defeito: é decisão. Quem está parado há meses provavelmente ' +
      'deve ser inativado no cadastro; quem está rodando e não aparece aqui por engano é ' +
      'custo que está ficando de fora da conta. Quem só espera a depreciação do mês está ' +
      'num bloco à parte, porque não pede decisão nenhuma.',
    colunas: [col_('Placa / ID'), col_('Veículo'), col_('Categoria'), col_('Loja'),
      col_('Último lançamento', 'data'), col_('Dias sem lançar', 'numero'), col_('Último tipo')],
    linhas: linhas,
    blocos: [
      { titulo: 'Há quanto tempo', posicao: 'antes',
        subtitulo: numBR_(linhas.length, 0) + ' de ' + numBR_(ativos, 0) +
          ' veículo(s) ativo(s) no recorte não tiveram despesa própria' +
          (esperandoDepreciacao.length
            ? ', e outros ' + numBR_(esperandoDepreciacao.length, 0) +
              ' só esperam a depreciação do mês (lista abaixo).' : '.'),
        colunas: [col_('Situação'), col_('Veículos', 'numero')], linhas: faixas },
      { titulo: 'Só esperam a depreciação do mês',
        subtitulo: 'O último lançamento deles foi a depreciação automática, que só é ' +
          'gerada no último dia do período. Não são veículos abandonados: vão entrar ' +
          'na conta assim que a depreciação rodar.',
        colunas: [col_('Placa / ID'), col_('Veículo'), col_('Categoria'), col_('Loja'),
          col_('Última depreciação', 'data'), col_('Dias', 'numero'), col_('Último tipo')],
        linhas: esperandoDepreciacao.map(linhaDe) },
      { titulo: 'O outro lado: inativo COM lançamento no período',
        subtitulo: 'Lançamento em veículo inativo é inconsistência de cadastro — ou o ' +
          'veículo voltou a rodar, ou o lançamento foi na placa errada.',
        colunas: [col_('Placa / ID'), col_('Veículo'), col_('Loja'),
          col_('Lançamentos', 'numero'), col_('Último lançamento', 'data')],
        linhas: inativosComLancamento },
    ],
    mensagem: (linhas.length || esperandoDepreciacao.length) ? '' :
      'Todos os veículos ativos do recorte tiveram lançamento no período.',
  };
}

function relatorioFrotaTransporte_(centro, categoria, placa, periodoEscolhido) {
  const janela = intervaloDeDatas_(periodoEscolhido, periodoAtual_());
  const conj = conjuntosDaFrota_();
  const mapaColuna = mapaTipoColunaResumo_();
  const classeMemo = {};
  const chavesCombustivel = TIPOS_COMBUSTIVEL.map(chaveTipoDespesa_);

  function daFrota(v) {
    if (!v) return false;
    if (categoria) return categoriaCasa_(v.categoria, categoria);
    return ehCategoriaTransporte_(v.categoria);
  }

  const alvo = {};
  conj.ordem.forEach(function (chave) {
    const v = conj.porPlaca[chave];
    if (!daFrota(v)) return;
    if (centro && v.centro !== centro) return;
    if (placa && chave !== placa) return;
    alvo[chave] = { veiculo: v, custo: {}, total: 0, variavel: 0, fixo: 0,
      imobilizado: 0, litros: 0, km: 0, ehCarreta: ehCategoriaCarreta_(v.categoria) };
  });

  const porNatureza = {};
  let semClasse = 0;
  lerLancamentos_().forEach(function (l) {
    const chave = normalizaPlaca_(l[L_.PLACA]);
    const item = alvo[chave];
    if (!item) return;
    if (!janela.contem(l[L_.DATA])) return;
    const tipo = String(l[L_.TIPO] || '').trim();
    const chaveTipo = chaveTipoDespesa_(tipo);
    const classe = classeMemo[chaveTipo] !== undefined
      ? classeMemo[chaveTipo]
      : (classeMemo[chaveTipo] = classeDeCustoDoTipo_(tipo, mapaColuna));
    const valor = Number(l[L_.VALOR]) || 0;
    if (classe === null) { semClasse += valor; return; }
    item.custo[tipo] = (item.custo[tipo] || 0) + valor;
    item[classe] += valor;
    if (classe !== 'imobilizado') item.total += valor;
    if (chavesCombustivel.indexOf(chaveTipo) !== -1) item.litros += Number(l[L_.LITROS]) || 0;
    const n = porNatureza[tipo] || (porNatureza[tipo] = { valor: 0, classe: classe, lancamentos: 0 });
    n.valor += valor;
    n.lancamentos++;
  });

  const kmPorPlaca = kmRodadoPorPlaca_(janela.inicio.getTime(), janela.fim.getTime(),
    function (chave) { return !!alvo[chave]; });
  Object.keys(kmPorPlaca).forEach(function (chave) {
    if (alvo[chave]) alvo[chave].km = kmPorPlaca[chave];
  });

  const chavesAlvo = Object.keys(alvo);
  function soma(campo) {
    return chavesAlvo.reduce(function (t, k) { return t + alvo[k][campo]; }, 0);
  }
  const totalGeral = soma('total');
  const variavelGeral = soma('variavel');
  const fixoGeral = soma('fixo');
  const imobilizadoGeral = soma('imobilizado');
  const litrosGeral = soma('litros');
  // KM da frota: carreta FICA FORA. Ela nao anda sozinha — o percurso e o do
  // cavalo que a puxa, e somar os dois contaria o mesmo quilometro duas vezes,
  // derrubando o R$/km pela metade. A leitura da carreta, se existir, continua
  // visivel no bloco por veiculo: esconder dado e pior do que explicar.
  const kmGeral = chavesAlvo.reduce(function (t, k) {
    return t + (alvo[k].ehCarreta ? 0 : alvo[k].km);
  }, 0);
  const rsKm = kmGeral > 0 ? totalGeral / kmGeral : 0;

  // ---- tabela principal: a resposta curta
  const linhas = [
    ['Variável (anda com o km)', variavelGeral, totalGeral > 0 ? variavelGeral / totalGeral * 100 : 0,
      kmGeral > 0 ? variavelGeral / kmGeral : 0],
    ['Fixo (corre com o veículo parado)', fixoGeral, totalGeral > 0 ? fixoGeral / totalGeral * 100 : 0,
      kmGeral > 0 ? fixoGeral / kmGeral : 0],
  ];

  // ---- bloco: indicadores da frota
  const veiculosAtivos = chavesAlvo.filter(function (k) { return alvo[k].veiculo.ativo; }).length;
  const conjuntosNoAlvo = conj.cavalos.filter(function (c) { return !!alvo[c.chave]; });
  const indicadores = [
    ['Veículos no recorte', numBR_(chavesAlvo.length, 0) +
      (veiculosAtivos !== chavesAlvo.length ? ' (' + numBR_(veiculosAtivos, 0) + ' ativos)' : '')],
    ['Conjuntos cavalo + carreta', numBR_(conjuntosNoAlvo.length, 0)],
    ['KM rodado', numBR_(kmGeral, 0) + ' km'],
    ['Litros de combustível', numBR_(litrosGeral, 1) + ' L'],
    ['Média de consumo', litrosGeral > 0 ? numBR_(kmGeral / litrosGeral, 2) + ' km/L' : '—'],
    ['Custo total do recorte', brlPdf_(totalGeral)],
    ['Custo por KM', kmGeral > 0 ? brlPdf_(rsKm) : '— (sem leitura de odômetro no período)'],
    ['Peso do variável', totalGeral > 0 ? numBR_(variavelGeral / totalGeral * 100, 1) + '%' : '—'],
  ];
  if (imobilizadoGeral > 0) {
    indicadores.push(['Imobilizado no período (fora do custo)', brlPdf_(imobilizadoGeral)]);
  }

  // ---- bloco: por natureza
  const naturezas = Object.keys(porNatureza).sort(function (a, b) {
    return porNatureza[b].valor - porNatureza[a].valor;
  }).map(function (tipo) {
    const n = porNatureza[tipo];
    return [tipo, ROTULO_CLASSE_CUSTO_[n.classe] || n.classe, n.valor,
      totalGeral > 0 && n.classe !== 'imobilizado' ? n.valor / totalGeral * 100 : null,
      kmGeral > 0 && n.classe !== 'imobilizado' ? n.valor / kmGeral : null, n.lancamentos];
  });

  // ---- bloco: conjuntos
  const linhasConjunto = conjuntosNoAlvo.map(function (cav) {
    const doCavalo = alvo[cav.chave];
    const carretasNoAlvo = cav.carretas.filter(function (c) { return !!alvo[c.chave]; });
    const custoCarretas = carretasNoAlvo.reduce(function (t, c) { return t + alvo[c.chave].total; }, 0);
    const total = doCavalo.total + custoCarretas;
    const km = doCavalo.km;
    const litros = doCavalo.litros + carretasNoAlvo.reduce(function (t, c) {
      return t + alvo[c.chave].litros;
    }, 0);
    // Sem KM, o R$/km e o km/L saem VAZIOS (travessao), nao zero. "R$ 0,000
    // por km" se le como "nao custa nada"; o certo e "nao da para dizer" —
    // falta a leitura do odometro, e e isso que a pessoa precisa ver.
    return [
      cav.placa,
      carretasNoAlvo.length
        ? carretasNoAlvo.map(function (c) { return c.placa; }).join(' + ')
        : '— sem carreta vinculada',
      cav.centro, km, litros, litros > 0 && km > 0 ? km / litros : null,
      doCavalo.total, custoCarretas, total, km > 0 ? total / km : null,
    ];
  }).sort(function (a, b) { return (b[8] || 0) - (a[8] || 0); });

  // ---- bloco: por veiculo
  const linhasVeiculo = chavesAlvo.map(function (k) {
    const i = alvo[k];
    const conjunto = ehCategoriaCarreta_(i.veiculo.categoria) && i.veiculo.cavalo
      ? 'carreta de ' + i.veiculo.cavalo.placa
      : (i.veiculo.carretas.length
        ? 'cavalo de ' + i.veiculo.carretas.map(function (c) { return c.placa; }).join(' + ')
        : '');
    return [i.veiculo.placa, i.veiculo.categoria, conjunto, i.veiculo.centro,
      i.km, i.litros, i.litros > 0 && i.km > 0 ? i.km / i.litros : null,
      i.variavel, i.fixo, i.total, i.km > 0 ? i.total / i.km : null];
  }).sort(function (a, b) { return (b[9] || 0) - (a[9] || 0); });

  // ---- bloco: cadastro pendente
  const pendencias = [];
  conj.carretasSemCavalo.forEach(function (v) {
    if (categoria && !categoriaCasa_(v.categoria, categoria)) return;
    pendencias.push([v.placa, v.categoria, 'sem cavalo vinculado — o custo dela não entra em ' +
      'nenhum conjunto']);
  });
  conj.cavalosSemCarreta.forEach(function (v) {
    if (categoria && !categoriaCasa_(v.categoria, categoria)) return;
    pendencias.push([v.placa, v.categoria, 'nenhuma carreta aponta para este cavalo']);
  });
  conj.avisos.forEach(function (a) {
    pendencias.push([a.placa, '', a.problema]);
  });

  const recorte = janela.ativo ? janela.rotulo
    : 'competência aberta (' + formatarData_(janela.inicio) + ' a ' + formatarData_(janela.fim) + ')';
  const blocos = [
    { titulo: 'Indicadores da frota', posicao: 'antes',
      subtitulo: 'Recorte: ' + recorte + '. A carreta entra no custo e NÃO no KM — nem no da ' +
        'frota, nem no do conjunto: ela não anda sozinha, e somar o KM dela ao do cavalo ' +
        'contaria o mesmo quilômetro duas vezes. Se houver leitura de odômetro em carreta, ' +
        'ela aparece no bloco por veículo, mas fora destas somas.',
      colunas: [col_('Indicador'), col_('Valor')], linhas: indicadores },
    { titulo: 'Custo por natureza', colunas: [col_('Natureza'), col_('Classificação'),
      col_('R$', 'moeda'), col_('% do custo', 'decimal'), col_('R$/km', 'moeda3'),
      col_('Lançamentos', 'numero')], linhas: naturezas,
      totais: [null, null, naturezas.reduce(function (t, l) {
        return t + (l[1] === ROTULO_CLASSE_CUSTO_.imobilizado ? 0 : l[2]);
      }, 0), null, null, null] },
    { titulo: 'Conjuntos cavalo + carreta',
      subtitulo: 'O KM e o km/L são do cavalo; o custo é do cavalo mais as carretas vinculadas a ele.',
      colunas: [col_('Cavalo'), col_('Carreta(s)'), col_('Loja'), col_('KM', 'numero'),
        col_('Litros', 'volume'), col_('KM/L', 'media'), col_('Custo do cavalo', 'moeda'),
        col_('Custo das carretas', 'moeda'), col_('Custo do conjunto', 'moeda'),
        col_('R$/km do conjunto', 'moeda3')],
      linhas: linhasConjunto },
    { titulo: 'Por veículo da frota',
      colunas: [col_('Placa'), col_('Categoria'), col_('No conjunto'), col_('Loja'),
        col_('KM', 'numero'), col_('Litros', 'volume'), col_('KM/L', 'media'),
        col_('Variável', 'moeda'), col_('Fixo', 'moeda'), col_('Total', 'moeda'),
        col_('R$/km', 'moeda3')],
      linhas: linhasVeiculo },
    { titulo: 'Cadastro do conjunto: o que falta',
      subtitulo: 'Enquanto estiver nesta lista, o custo existe no relatório por veículo e não ' +
        'aparece em nenhum conjunto.',
      colunas: [col_('Placa'), col_('Categoria'), col_('Problema')], linhas: pendencias },
  ];

  return {
    titulo: 'Frota de transporte — ' + recorte,
    subtitulo: 'Custo fixo e variável da frota de transporte (cavalo, carreta e truck), ' +
      'com o conjunto cavalo + carreta. Direto e indireto não são separados: hoje todo ' +
      'lançamento tem placa, então todo custo aqui é direto.',
    colunas: [col_('Classificação'), col_('R$', 'moeda'), col_('% do custo', 'decimal'),
      col_('R$/km', 'moeda3')],
    linhas: linhas,
    totais: ['TOTAL', totalGeral, totalGeral > 0 ? 100 : 0, rsKm],
    blocos: blocos,
    mensagem: chavesAlvo.length
      ? (semClasse > 0
        ? 'R$ ' + numBR_(semClasse) + ' em tipos de despesa que não entram em nenhuma coluna ' +
          'de custo do Resumo ficaram fora.'
        : '')
      : 'Nenhum veículo de transporte no recorte. A frota de transporte é reconhecida pela ' +
        'categoria (cavalo, carreta, truck); use o filtro de categoria/grupo para outro recorte.',
  };
}

function relatorioDieselPeriodo_(centro, categoria, placa, periodoEscolhido) {
  const combustivelPorPlaca = {};
  dadosVeiculosExecucao_().forEach(function (v) {
    const p = normalizaPlaca_(v[COL_VEIC.PLACA - 1]);
    if (p) combustivelPorPlaca[p] = String(v[COL_VEIC.COMBUSTIVEL - 1] || '');
  });

  const janela = intervaloDeDatas_(periodoEscolhido);
  const hoje = hojeNoFuso_();
  const mesCorrente = normalizarMesReferencia_(param_('MES_REFERENCIA'));
  // Sem periodo escolhido valem os tetos de sempre. Com periodo, quem manda e
  // o periodo: cortar em 12 semanas um intervalo de 6 meses devolveria menos
  // do que a pessoa pediu, sem dizer que cortou.
  const limiteSemana = inicioDaSemana_(hoje);
  limiteSemana.setDate(limiteSemana.getDate() - 7 * (SEMANAS_DIESEL_ - 1));
  const limiteMes = somarMesesCompetencia_(mesCorrente, -(MESES_DIESEL_ - 1));

  const semanas = {};
  const meses = {};
  let litrosSemDeclaracao = 0;
  const placasSemDeclaracao = {};
  // Primeira data com diesel na base INTEIRA, antes de qualquer recorte.
  // Serve para marcar como parcial o periodo em que a base COMECA: ele nao
  // tem um mes inteiro de operacao dentro, e comparar o periodo seguinte com
  // ele produz coisas como "+14.079%" — um numero certo sobre uma base que
  // nao existe.
  let primeiraData = null;

  function balde(mapa, chave) {
    if (!mapa[chave]) {
      mapa[chave] = { rotulo: '', ordem: chave, litros: 0, valor: 0,
        litrosInterno: 0, litrosExterno: 0, abastecimentos: 0,
        // As pontas do periodo ficam guardadas; se esta INTEIRO so se decide
        // depois do laco, quando `primeiraData` ja e a menor de todas.
        // Decidir aqui dentro usava um `primeiraData` provisorio — o da
        // primeira linha LIDA, nao a primeira da base — e o resultado mudava
        // com a ordem das linhas na planilha.
        inicioPeriodo: null, fimPeriodo: null };
    }
    return mapa[chave];
  }

  lerLancamentos_().forEach(function (l) {
    if (TIPOS_COMBUSTIVEL.indexOf(String(l[L_.TIPO])) === -1) return;
    if (centro && String(l[L_.CENTRO]) !== centro) return;
    if (categoria && !categoriaCasa_(l[L_.CATEGORIA], categoria)) return;
    const chavePlaca = normalizaPlaca_(l[L_.PLACA]);
    if (placa && chavePlaca !== placa) return;
    const data = l[L_.DATA];
    if (Object.prototype.toString.call(data) !== '[object Date]' || isNaN(data.getTime())) return;
    const foraDoRecorte = janela.ativo && !janela.contem(data);

    const interno = tipoAbastecimentoDe_(l[L_.TIPO], l[L_.TIPO_ABASTECIMENTO]) === ABASTECIMENTO_INTERNO;
    const veredito = ehDieselDoVeiculo_(combustivelPorPlaca[chavePlaca]);
    // Interno sai do tanque de DIESEL S10: e diesel mesmo que o cadastro diga
    // outra coisa. Divergencia assim e erro de cadastro, nao de combustivel —
    // e tirar esses litros faria o relatorio nao fechar com o saldo do tanque.
    if (!interno && !veredito.diesel) return;
    // Antes do recorte: a primeira data da BASE nao muda porque o usuario
    // escolheu um periodo.
    if (!primeiraData || data < primeiraData) primeiraData = data;
    if (foraDoRecorte) return;

    const litros = Number(l[L_.LITROS]) || 0;
    const valor = Number(l[L_.VALOR]) || 0;
    if (!interno && !veredito.declarado && litros > 0) {
      litrosSemDeclaracao += litros;
      placasSemDeclaracao[chavePlaca] = true;
    }

    const inicio = inicioDaSemana_(data);
    if (janela.ativo || inicio >= limiteSemana) {
      const b = balde(semanas, isoDoDia_(inicio));
      const fim = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + 6);
      b.rotulo = formatarData_(inicio) + ' a ' + formatarData_(fim);
      b.inicioPeriodo = inicio;
      b.fimPeriodo = new Date(fim.getFullYear(), fim.getMonth(), fim.getDate(), 23, 59, 59, 999);
      b.litros += litros; b.valor += valor; b.abastecimentos++;
      if (interno) b.litrosInterno += litros; else b.litrosExterno += litros;
    }

    const comp = String(l[L_.PERIODO] || '');
    if (comp && (janela.ativo || comp >= limiteMes)) {
      const bm = balde(meses, comp);
      bm.rotulo = nomeDoMes_(comp);
      if (!bm.inicioPeriodo) {
        const p = periodoDoMes_(comp);
        bm.inicioPeriodo = p.inicio;
        // A competencia ABERTA esta em curso por definicao, qualquer que seja
        // a data de hoje: ela ainda vai receber lancamento.
        bm.fimPeriodo = comp < mesCorrente ? p.fim : null;
      }
      bm.litros += litros; bm.valor += valor; bm.abastecimentos++;
      if (interno) bm.litrosInterno += litros; else bm.litrosExterno += litros;
    }
  });

  /**
   * Monta a tabela do mais recente para o mais antigo, com a variacao de
   * litros contra o periodo ANTERIOR.
   *
   * A variacao so sai quando os DOIS periodos estao completos. Sem essa
   * guarda, o mes em curso apareceria sempre despencando, e todo dia 2 alguem
   * perguntaria o que aconteceu com o consumo.
   */
  function tabela(mapa, tituloPrimeira) {
    const chaves = Object.keys(mapa).sort().reverse();
    // Agora sim: `primeiraData` ja e a menor data da base inteira.
    chaves.forEach(function (k) {
      const b = mapa[k];
      b.completo = periodoEstaInteiro_(b.inicioPeriodo, b.fimPeriodo, hoje, janela, primeiraData);
    });
    const linhas = chaves.map(function (k, i) {
      const b = mapa[k];
      const anterior = i + 1 < chaves.length ? mapa[chaves[i + 1]] : null;
      const comparavel = anterior && b.completo && anterior.completo && anterior.litros > 0;
      return [
        b.rotulo + (b.completo ? '' : ' (em curso)'),
        b.litros,
        b.valor,
        b.litros > 0 ? b.valor / b.litros : 0,
        comparavel ? (b.litros / anterior.litros - 1) * 100 : null,
        b.litrosInterno,
        b.litrosExterno,
        b.abastecimentos,
      ];
    });
    function soma(campo) {
      return chaves.reduce(function (t, k) { return t + mapa[k][campo]; }, 0);
    }
    const litros = soma('litros');
    const valor = soma('valor');
    return {
      // 'volume' e 1 casa: num total de mes, "14.902,100" nao acrescenta
      // informacao e atrapalha a leitura. A precisao de 3 casas e de UM
      // abastecimento, e esse relatorio nao mostra abastecimento nenhum.
      colunas: [col_(tituloPrimeira), col_('Litros', 'volume'), col_('Gasto R$', 'moeda'),
        col_('Preço médio R$/L', 'moeda3'), col_('Variação de litros', 'decimal'),
        col_('Do tanque (L)', 'volume'), col_('Comprado fora (L)', 'volume'),
        col_('Abastecimentos', 'numero')],
      linhas: linhas,
      // O preco medio do rodape e `gasto / litros`, nao a media das linhas:
      // media de medias faz o mes de 200 L pesar igual ao de 20.000.
      totais: [null, litros, valor, litros > 0 ? valor / litros : 0, null,
        soma('litrosInterno'), soma('litrosExterno'), soma('abastecimentos')],
    };
  }

  const mensal = tabela(meses, 'Mês');
  const semanal = tabela(semanas, 'Semana (segunda a domingo)');

  // Uma linha que se le sem percorrer a tabela. Vale para a tela e para o PDF,
  // que a imprime logo abaixo do cabecalho.
  const litrosTotal = mensal.totais[1];
  const valorTotal = mensal.totais[2];
  const resumo = litrosTotal > 0
    ? 'No período: ' + numBR_(litrosTotal, 3) + ' L de diesel, ' +
      'R$ ' + numBR_(valorTotal, 2) + ', preço médio R$ ' +
      numBR_(valorTotal / litrosTotal, 3) + '/L. ' +
      numBR_(mensal.totais[5], 3) + ' L saíram do tanque e ' +
      numBR_(mensal.totais[6], 3) + ' L foram comprados fora.'
    : 'Nenhum abastecimento de diesel no período.';

  const avisos = [resumo];
  avisos.push(janela.ativo
    ? 'Recorte: ' + janela.rotulo + '.'
    : 'Últimos ' + MESES_DIESEL_ + ' meses; a tabela de semanas traz as últimas ' +
      SEMANAS_DIESEL_ + '.');
  if (litrosSemDeclaracao > 0) {
    avisos.push(numBR_(litrosSemDeclaracao, 3) + ' L vieram de ' +
      Object.keys(placasSemDeclaracao).length + ' veículo(s) comprados fora e SEM ' +
      'combustível declarado no cadastro — contados como diesel. Preencha o campo ' +
      'Combustível para o número ficar exato.');
  }

  return {
    titulo: 'Mês a mês',
    colunas: mensal.colunas,
    linhas: mensal.linhas,
    totais: mensal.totais,
    // O subtitulo diz a relacao entre as duas tabelas. Sem isso elas sao dois
    // blocos com o MESMO total — o que esta certo, porque sao o mesmo
    // universo em dois recortes, mas parece numero repetido por engano.
    consolidado: {
      titulo: 'Semana a semana',
      subtitulo: 'O mesmo período da tabela acima, aberto por semana: ' +
        'os totais das duas fecham no mesmo número.',
      colunas: semanal.colunas, linhas: semanal.linhas, totais: semanal.totais,
    },
    mensagem: avisos.join(' '),
  };
}

/**
 * Movimentos do tanque num periodo, ja separados.
 *
 * Fonte unica das duas saidas (extrato e afericoes) e dos dois numeros que
 * precisam fechar entre si: o que ENTROU e o que foi dado BAIXA. Calcular
 * cada um no seu relatorio seria a chance classica de o extrato dizer um
 * total e a conferencia dizer outro.
 *
 * Carga com `AJUSTE-ESTOQUE` no documento NAO e compra: e afericao. Somar as
 * duas como "entrada" faria uma correcao para menos aparecer como compra
 * negativa no meio das notas fiscais.
 */
function movimentosDoTanque_(produto, janela) {
  const alvo = String(produto || '').trim().toUpperCase();
  const cargas = [];
  const ajustes = [];
  lerCargasBomba_().forEach(function (c) {
    if (String(c[COL_CARGA.PRODUTO - 1] || '').trim().toUpperCase() !== alvo) return;
    const data = c[COL_CARGA.DATA - 1];
    if (!janela.contem(data)) return;
    const item = {
      data: data,
      documento: String(c[COL_CARGA.DOCUMENTO - 1] || ''),
      litros: Number(c[COL_CARGA.QUANTIDADE - 1]) || 0,
      valor: Number(c[COL_CARGA.VALOR - 1]) || 0,
      observacao: String(c[COL_CARGA.OBSERVACAO - 1] || ''),
    };
    if (ehAjusteEstoque_(item.documento)) ajustes.push(item); else cargas.push(item);
  });

  // A BAIXA e o abastecimento interno do veiculo. Nao ha "lancamento de
  // saida" separado de proposito: a saida E o abastecimento, e e isso que
  // garante que o estoque e o custo por veiculo contem a mesma coisa.
  const baixas = [];
  lerLancamentos_().forEach(function (l) {
    if (produtoDoTipo_(l[L_.TIPO]) !== alvo) return;
    if (tipoAbastecimentoDe_(l[L_.TIPO], l[L_.TIPO_ABASTECIMENTO]) !== ABASTECIMENTO_INTERNO) return;
    const data = l[L_.DATA];
    if (!janela.contem(data)) return;
    const litros = Number(l[L_.LITROS]) || 0;
    if (litros <= 0) return;
    baixas.push({ data: data, placa: String(l[L_.PLACA] || ''), litros: litros,
      valor: Number(l[L_.VALOR]) || 0, id: String(l[L_.ID] || '') });
  });

  function soma(lista, campo) {
    return lista.reduce(function (t, i) { return t + i[campo]; }, 0);
  }
  return {
    produto: alvo,
    cargas: cargas, ajustes: ajustes, baixas: baixas,
    litrosEntrada: soma(cargas, 'litros'),
    valorEntrada: soma(cargas, 'valor'),
    litrosBaixa: soma(baixas, 'litros'),
    valorBaixa: soma(baixas, 'valor'),
    litrosAjuste: soma(ajustes, 'litros'),
    valorAjuste: soma(ajustes, 'valor'),
  };
}

/** Saldo do tanque no instante ANTERIOR ao inicio do periodo. */
function saldoAntesDe_(produto, inicio) {
  if (!inicio) return estadoTanque_(produto, null);
  return estadoTanque_(produto, new Date(inicio.getTime() - 1));
}

/**
 * Extrato do tanque: saldo inicial, o que entrou, o que foi dado BAIXA, as
 * afericoes e o saldo final.
 *
 * O numero que o usuario pediu em primeiro lugar — quantos litros sairam do
 * estoque — abre o relatorio e e coluna propria, nao uma conta que ele tenha
 * de fazer somando linhas.
 */
function relatorioExtratoTanque_(periodoEscolhido) {
  const janela = intervaloDeDatas_(periodoEscolhido, periodoAtual_());
  const porProduto = PRODUTOS_BOMBA.map(function (produto) {
    const m = movimentosDoTanque_(produto, janela);
    const inicial = saldoAntesDe_(produto, janela.inicio);
    const final = estadoTanque_(produto, janela.fim);
    return { produto: produto, m: m, inicial: inicial, final: final };
  });

  const resumo = porProduto.map(function (p) {
    return [p.produto, p.inicial.litros, p.m.litrosEntrada, p.m.litrosBaixa,
      p.m.litrosAjuste, p.final.litros, p.final.valor];
  });

  // Dia a dia do produto principal: e a ficha de estoque, a tabela que se
  // poe na frente de quem vai conferir. Saldo ao fim de CADA dia, para a
  // conferencia nao precisar refazer a conta.
  const principal = porProduto[0];
  const dias = {};
  function diaDe(data, campo, litros) {
    const chave = isoDoDia_(data);
    if (!chave) return;
    if (!dias[chave]) dias[chave] = { data: data, entrada: 0, baixa: 0, ajuste: 0 };
    dias[chave][campo] += litros;
  }
  principal.m.cargas.forEach(function (c) { diaDe(c.data, 'entrada', c.litros); });
  principal.m.baixas.forEach(function (b) { diaDe(b.data, 'baixa', b.litros); });
  principal.m.ajustes.forEach(function (a) { diaDe(a.data, 'ajuste', a.litros); });
  const chavesDia = Object.keys(dias).sort();
  let saldoCorrente = principal.inicial.litros;
  const linhasDia = chavesDia.map(function (k) {
    const d = dias[k];
    saldoCorrente += d.entrada + d.ajuste - d.baixa;
    return [formatarData_(d.data), d.entrada, d.baixa, d.ajuste, saldoCorrente];
  }).reverse();

  const blocos = [];
  if (linhasDia.length) {
    blocos.push({
      titulo: 'Dia a dia — ' + principal.produto,
      subtitulo: 'Saldo ao fim de cada dia. Entradas e ajustes somam, baixa subtrai.',
      colunas: [col_('Dia', 'data'), col_('Entrou (L)', 'volume'),
        col_('Baixa do estoque (L)', 'volume'), col_('Ajuste (L)', 'volume'),
        col_('Saldo no fim do dia (L)', 'volume')],
      linhas: linhasDia,
      totais: [null, principal.m.litrosEntrada, principal.m.litrosBaixa,
        principal.m.litrosAjuste, null],
    });
  }
  const cargasTodas = [];
  porProduto.forEach(function (p) {
    p.m.cargas.forEach(function (c) {
      cargasTodas.push([formatarData_(c.data), p.produto, c.documento, c.litros, c.valor,
        c.litros > 0 ? c.valor / c.litros : 0]);
    });
  });
  if (cargasTodas.length) {
    blocos.push({
      titulo: 'Cargas recebidas no período',
      colunas: [col_('Data', 'data'), col_('Produto'), col_('NF / Documento'),
        col_('Litros', 'volume'), col_('Valor', 'moeda'), col_('R$ / litro', 'moeda3')],
      linhas: cargasTodas.sort(function (a, b) { return a[0] < b[0] ? 1 : -1; }),
      totais: [null, null, null,
        porProduto.reduce(function (t, p) { return t + p.m.litrosEntrada; }, 0),
        porProduto.reduce(function (t, p) { return t + p.m.valorEntrada; }, 0), null],
    });
  }
  const afericoes = linhasDeAfericao_(porProduto);
  if (afericoes.length) {
    blocos.push({
      titulo: 'Aferições no período',
      subtitulo: 'Diferença entre o saldo medido no tanque e o saldo do sistema.',
      colunas: COLUNAS_AFERICAO_,
      linhas: afericoes,
      totais: [null, null,
        porProduto.reduce(function (t, p) { return t + p.m.litrosAjuste; }, 0), null, null],
    });
  }

  const baixaTotal = porProduto.reduce(function (t, p) { return t + p.m.litrosBaixa; }, 0);
  return {
    titulo: 'Resumo do período',
    colunas: [col_('Produto'), col_('Saldo inicial (L)', 'volume'),
      col_('Entrou (L)', 'volume'), col_('Baixa do estoque (L)', 'volume'),
      col_('Ajustes (L)', 'volume'), col_('Saldo final (L)', 'volume'),
      col_('Valor em estoque', 'moeda')],
    linhas: resumo,
    totais: null,
    blocos: blocos,
    mensagem: 'Baixa do estoque no período: ' + numBR_(baixaTotal, 1) + ' L' +
      ' (' + janela.rotulo + '). Baixa é o abastecimento interno do veículo — ' +
      'o que sai do tanque. Compra feita fora não passa por aqui.',
  };
}

/** Colunas da aferição, declaradas uma vez: o extrato e o relatório próprio usam as duas. */
const COLUNAS_AFERICAO_ = [
  { titulo: 'Data', tipo: 'data' }, { titulo: 'Produto', tipo: 'texto' },
  { titulo: 'Diferença (L)', tipo: 'volume' }, { titulo: 'Valor', tipo: 'moeda' },
  { titulo: 'Quem fez e por quê', tipo: 'texto' },
];

function linhasDeAfericao_(porProduto) {
  const linhas = [];
  porProduto.forEach(function (p) {
    p.m.ajustes.forEach(function (a) {
      linhas.push([formatarData_(a.data), p.produto, a.litros, a.valor, a.observacao]);
    });
  });
  return linhas.sort(function (a, b) { return a[0] < b[0] ? 1 : -1; });
}

/**
 * So as afericoes, com a justificativa de cada uma.
 *
 * Existe separado porque a pergunta e outra: o extrato responde "quanto saiu";
 * este responde "quem mexeu no saldo, quando e com que justificativa" — que e
 * a pergunta de quem audita.
 */
function relatorioAfericoes_(periodoEscolhido) {
  const janela = intervaloDeDatas_(periodoEscolhido, periodoAtual_());
  const porProduto = PRODUTOS_BOMBA.map(function (produto) {
    return { produto: produto, m: movimentosDoTanque_(produto, janela) };
  });
  const linhas = linhasDeAfericao_(porProduto);
  const totalLitros = porProduto.reduce(function (t, p) { return t + p.m.litrosAjuste; }, 0);
  const totalValor = porProduto.reduce(function (t, p) { return t + p.m.valorAjuste; }, 0);
  return {
    colunas: COLUNAS_AFERICAO_,
    linhas: linhas,
    totais: [null, null, totalLitros, totalValor, null],
    mensagem: linhas.length
      ? linhas.length + ' aferição(ões) ' + janela.rotulo + ', somando ' +
        numBR_(totalLitros, 1) + ' L de diferença. Sobra é entrada, falta é saída; ' +
        'as duas valem pelo mesmo preço que o tanque cobra do abastecimento.'
      : 'Nenhuma aferição de estoque ' + janela.rotulo + '.',
  };
}

function relatorioCombustivelLancado_(centro, categoria, placa, periodoEscolhido) {
  const janela = intervaloDeDatas_(periodoEscolhido);
  const veiculos = {};
  dadosVeiculosExecucao_().forEach(function (v) {
    const p = normalizaPlaca_(v[COL_VEIC.PLACA - 1]);
    if (p) {
      veiculos[p] = { patrimonio: String(v[COL_VEIC.CODIGO - 1] || ''),
        descricao: String(v[COL_VEIC.DESCRICAO - 1] || '') };
    }
  });

  const dados = lerLancamentos_().filter(function (l) {
    if (TIPOS_COMBUSTIVEL.indexOf(String(l[L_.TIPO])) === -1) return false;
    if (janela.ativo && !janela.contem(l[L_.DATA])) return false;
    if (centro && String(l[L_.CENTRO]) !== centro) return false;
    if (categoria && !categoriaCasa_(l[L_.CATEGORIA], categoria)) return false;
    if (placa && normalizaPlaca_(l[L_.PLACA]) !== placa) return false;
    return true;
  }).sort(function (a, b) { return b[L_.DATA] - a[L_.DATA]; });

  const acumulado = {};
  dados.forEach(function (l) {
    const p = normalizaPlaca_(l[L_.PLACA]);
    if (!acumulado[p]) {
      const v = veiculos[p] || {};
      acumulado[p] = { placa: String(l[L_.PLACA] || ''), descricao: v.descricao || '',
        abastecimentos: 0, litros: 0, valor: 0 };
    }
    acumulado[p].abastecimentos++;
    acumulado[p].litros += Number(l[L_.LITROS]) || 0;
    acumulado[p].valor += Number(l[L_.VALOR]) || 0;
  });
  const porVeiculo = Object.keys(acumulado).map(function (p) { return acumulado[p]; })
    .sort(function (a, b) { return b.valor - a.valor; });

  const somaLitros = dados.reduce(function (t, l) { return t + (Number(l[L_.LITROS]) || 0); }, 0);
  const somaValor = dados.reduce(function (t, l) { return t + (Number(l[L_.VALOR]) || 0); }, 0);

  return {
    colunas: [col_('Data', 'data'), col_('Placa'), col_('Patrimônio'), col_('Veículo'),
      col_('Tipo'), col_('Abastecimento'), col_('NF / Documento'),
      col_('Litros', 'litros'), col_('Valor', 'moeda'), col_('R$ / litro', 'moeda3'),
      col_('Centro de Custo'), col_('ID Lançamento')],
    linhas: dados.map(function (l) {
      const v = veiculos[normalizaPlaca_(l[L_.PLACA])] || {};
      const litros = Number(l[L_.LITROS]) || 0;
      const valor = Number(l[L_.VALOR]) || 0;
      return [formatarData_(l[L_.DATA]), l[L_.PLACA], v.patrimonio || '', v.descricao || '',
        l[L_.TIPO], tipoAbastecimentoDe_(l[L_.TIPO], l[L_.TIPO_ABASTECIMENTO]),
        l[L_.DOCUMENTO] || '', litros, valor,
        litros > 0 ? valor / litros : 0, l[L_.CENTRO], l[L_.ID]];
    }),
    // O preco medio do rodape e valor total / litros totais. Media das medias
    // daria outro numero: um abastecimento de 10 L pesaria igual a um de 300.
    totais: [null, null, null, null, null, null, null, somaLitros, somaValor,
      somaLitros > 0 ? somaValor / somaLitros : 0, null, null],
    consolidado: {
      // 'antes': este responde "quem está consumindo" e vai no topo, para nao
      // obrigar a rolar centenas de linhas ate chegar nele.
      posicao: 'antes',
      colunas: [col_('Placa'), col_('Veículo'), col_('Abastecimentos', 'numero'),
        col_('Litros', 'litros'), col_('Valor', 'moeda'), col_('R$ / litro', 'moeda3')],
      linhas: porVeiculo.map(function (v) {
        return [v.placa, v.descricao, v.abastecimentos, v.litros, v.valor,
          v.litros > 0 ? v.valor / v.litros : 0];
      }),
      totais: [null, null,
        porVeiculo.reduce(function (t, v) { return t + v.abastecimentos; }, 0),
        somaLitros, somaValor, somaLitros > 0 ? somaValor / somaLitros : 0],
      mensagem: 'Litros e valor por veículo, do que mais gastou para o que menos.',
    },
    mensagem: porVeiculo.length + ' veículo(s) • ' + dados.length + ' abastecimento(s) • ' +
      numBR_(somaLitros, 3) + ' L em toda a base (não apenas o período aberto).',
  };
}

function relatorioAbastecimento_(centro, categoria, placa) {
  const dados = filtrarResumo_(centro, categoria, placa)
    .filter(function (l) { return Number(l[R_.LITROS]) > 0; })
    .sort(function (a, b) { return Number(b[R_.COMBUSTIVEL]) - Number(a[R_.COMBUSTIVEL]); });
  return {
    colunas: [col_('Placa'), col_('Veículo'), col_('Categoria'), col_('Litros', 'litros'),
      col_('Valor', 'moeda'), col_('Preço/litro', 'moeda3'), col_('KM', 'numero'),
      col_('KM/litro', 'media'), col_('R$/KM', 'moeda3'), col_('IPVA (1/12)', 'moeda')],
    linhas: dados.map(function (l) {
      const litros = Number(l[R_.LITROS]) || 0;
      const valor = Number(l[R_.COMBUSTIVEL]) || 0;
      return [l[R_.PLACA], l[R_.DESCRICAO], l[R_.CATEGORIA], litros, valor,
        litros > 0 ? valor / litros : 0, l[R_.KM], l[R_.KM_LITRO], l[R_.RS_KM],
        l[R_.IPVA]];
    }),
    // Item 6 do escopo: a media GERAL da frota. Tem de ser KM total / litros totais.
    // Media das medias daria outro numero: um carro de passeio que rodou 200 km
    // pesaria igual a um caminhao que rodou 20.000. Antes as tres celulas de media
    // vinham nulas no rodape.
    totais: (function () {
      const litros = somarColunas_(dados, [R_.LITROS])[0];
      const valor = somarColunas_(dados, [R_.COMBUSTIVEL])[0];
      const km = somarColunas_(dados, [R_.KM])[0];
      return [null, null, null, litros, valor,
        litros > 0 ? valor / litros : 0, km,
        litros > 0 ? km / litros : 0, km > 0 ? valor / km : 0,
        somarColunas_(dados, [R_.IPVA])[0]];
    })(),
  };
}

/**
 * Item 8 do escopo: relatorio de IPVA.
 *
 * Mostra o valor ANUAL do cadastro ao lado do 1/12 que entrou no periodo, para a
 * conferencia ser direta: o mapa cobra um doze avos, e aqui se ve de onde ele saiu.
 */
/**
 * Manutencao realizada por veiculo: o que foi feito, de que natureza e em que peca.
 *
 * Difere do "Detalhamento de oficina" em duas coisas que importam:
 *   - cobre a BASE INTEIRA, nao so o periodo aberto. "O que ja foi feito neste
 *     carro" e pergunta da vida do ativo, nao do mes;
 *   - agrupa por veiculo (do que mais consumiu para o que menos) e traz o
 *     subtotal por natureza dentro de cada um, que e onde aparece o padrao:
 *     tres embreagens no mesmo veiculo em seis meses.
 *
 * Pneus entra junto com oficina porque e manutencao; como o tipo nao tem campo de
 * natureza, ele recebe a natureza 'Pneus' em vez de aparecer como nao informado.
 */
function relatorioManutencaoVeiculo_(centro, categoria, placa, incluirPneus, periodoEscolhido) {
  const janela = intervaloDeDatas_(periodoEscolhido);
  const veiculos = mapaVeiculosPorPlaca_();
  const alvo = placa ? normalizaPlaca_(placa) : '';
  // Pneu e manutencao, mas nao e servico de oficina: quem esta analisando a
  // oficina quer ver mao de obra e peca, e o pneu domina o valor e distorce a
  // leitura. Por isso os dois recortes existem separados.
  const tiposManutencao = incluirPneus === false
    ? TIPOS_OFICINA.slice() : TIPOS_OFICINA.concat(['Pneus']);

  const dados = lerLancamentos_().filter(function (l) {
    if (tiposManutencao.indexOf(String(l[L_.TIPO])) === -1) return false;
    if (janela.ativo && !janela.contem(l[L_.DATA])) return false;
    if (centro && String(l[L_.CENTRO]) !== centro) return false;
    if (categoria && !categoriaCasa_(l[L_.CATEGORIA], categoria)) return false;
    if (alvo && normalizaPlaca_(l[L_.PLACA]) !== alvo) return false;
    return true;
  });

  // Agrupa por veiculo para poder ordenar os blocos por gasto.
  const porPlaca = {};
  dados.forEach(function (l) {
    const p = normalizaPlaca_(l[L_.PLACA]);
    if (!porPlaca[p]) {
      const v = veiculos[p] || {};
      porPlaca[p] = { placa: l[L_.PLACA], descricao: v.descricao || '',
        itens: [], total: 0, naturezas: {} };
    }
    const valor = Number(l[L_.VALOR]) || 0;
    const natureza = String(l[L_.TIPO]) === 'Pneus'
      ? 'Pneus'
      : (String(l[L_.NATUREZA_OFICINA] || '').trim() || '(não informado)');
    porPlaca[p].itens.push({ linha: l, natureza: natureza, valor: valor });
    porPlaca[p].total += valor;
    porPlaca[p].naturezas[natureza] = (porPlaca[p].naturezas[natureza] || 0) + valor;
  });

  const ordenados = Object.keys(porPlaca)
    .map(function (p) { return porPlaca[p]; })
    .sort(function (a, b) { return b.total - a.total; });

  const linhas = [];
  ordenados.forEach(function (v) {
    // Cabecalho do bloco: identifica o veiculo e ja entrega o consolidado.
    linhas.push([
      (v.placa + (v.descricao ? ' — ' + v.descricao : '')).toUpperCase(),
      '', v.itens.length + ' serviço(s)', '',
      Object.keys(v.naturezas).sort(function (a, b) {
        return v.naturezas[b] - v.naturezas[a];
      })[0] || '',
      '', '', v.total,
    ]);
    v.itens
      .sort(function (a, b) { return b.linha[L_.DATA] - a.linha[L_.DATA]; })
      .forEach(function (i) {
        const l = i.linha;
        linhas.push([
          '', formatarData_(l[L_.DATA]), String(l[L_.TIPO]), i.natureza,
          String(l[L_.DETALHE_OFICINA] || '') || '(sem descrição)',
          String(l[L_.FORNECEDOR] || ''), String(l[L_.DOCUMENTO] || ''), i.valor,
        ]);
      });
  });

  return {
    colunas: [col_('Veículo'), col_('Data', 'data'), col_('Tipo de Despesa'),
      col_('Serviço / Natureza'), col_('Peça ou serviço realizado'),
      col_('Fornecedor'), col_('NF / OS'), col_('Valor', 'moeda')],
    linhas: linhas,
    totais: [null, null, null, null, null, null, null,
      dados.reduce(function (t, l) { return t + (Number(l[L_.VALOR]) || 0); }, 0)],
    consolidado: consolidadoOficina_(ordenados.map(function (v) {
      return { placa: v.placa, descricao: v.descricao, itens: v.itens.length,
        valor: v.total, naturezas: v.naturezas };
    })),
    mensagem: ordenados.length + ' veículo(s) • ' + dados.length + ' serviço(s) ' +
      (incluirPneus === false ? 'de oficina ' : 'de oficina e pneus ') +
      'em toda a base (não apenas o período aberto).',
  };
}

/** Cadastro indexado por placa normalizada — usado pelos relatorios de manutencao. */
function mapaVeiculosPorPlaca_() {
  const mapa = {};
  dadosVeiculosExecucao_().forEach(function (v) {
    mapa[normalizaPlaca_(v[COL_VEIC.PLACA - 1])] = {
      descricao: String(v[COL_VEIC.DESCRICAO - 1] || ''),
      patrimonio: String(v[COL_VEIC.CODIGO - 1] || ''),
      categoria: String(v[COL_VEIC.CATEGORIA - 1] || ''),
      // centro entrou na V4.8.7: o historico de KM filtra por centro, e sem este
      // campo o filtro passaria batido — nao daria erro, simplesmente nao filtraria.
      centro: normalizarCentroCusto_(v[COL_VEIC.CENTRO - 1]),
    };
  });
  return mapa;
}

/**
 * Busca de peca ou servico — para achar a NF e acionar garantia.
 *
 * A pergunta que este relatorio responde: "trocaram o alternador desse caminhao
 * ha quatro meses, qual foi a nota?". Nenhum relatorio anterior servia: o
 * detalhamento de oficina cobre so o periodo aberto, e os demais nao procuram
 * dentro do texto da peca.
 *
 * Procura em natureza, detalhe da peca, fornecedor e numero do documento, na base
 * INTEIRA. Ordena do mais recente para o mais antigo, que e a ordem de quem esta
 * conferindo prazo de garantia.
 *
 * A coluna "Há quanto tempo" existe porque garantia se conta em dias, e obrigar
 * alguem a subtrair datas de cabeca e como se perde prazo.
 */
function relatorioGarantia_(centro, categoria, placa, termo, periodoEscolhido) {
  const janela = intervaloDeDatas_(periodoEscolhido);
  const busca = String(termo || '').trim().toUpperCase();
  if (!busca) {
    return {
      colunas: [], linhas: [],
      mensagem: 'Digite a peça ou o serviço que você procura — por exemplo "alternador", ' +
        '"embreagem" ou "pastilha". A busca varre toda a base, não só o período aberto.',
    };
  }

  const veiculos = mapaVeiculosPorPlaca_();
  const alvo = placa ? normalizaPlaca_(placa) : '';
  const hoje = new Date();
  const tiposManutencao = TIPOS_OFICINA.concat(['Pneus']);

  const dados = lerLancamentos_().filter(function (l) {
    if (tiposManutencao.indexOf(String(l[L_.TIPO])) === -1) return false;
    if (janela.ativo && !janela.contem(l[L_.DATA])) return false;
    if (centro && String(l[L_.CENTRO]) !== centro) return false;
    if (categoria && !categoriaCasa_(l[L_.CATEGORIA], categoria)) return false;
    if (alvo && normalizaPlaca_(l[L_.PLACA]) !== alvo) return false;
    // Um so campo concatenado: quem procura "alternador" nao quer decidir se a
    // palavra estava na natureza, no detalhe ou na descricao do fornecedor.
    const texto = [
      l[L_.NATUREZA_OFICINA], l[L_.DETALHE_OFICINA],
      l[L_.FORNECEDOR], l[L_.DOCUMENTO], l[L_.OBSERVACAO],
    ].join(' ').toUpperCase();
    return texto.indexOf(busca) !== -1;
  }).sort(function (a, b) { return b[L_.DATA] - a[L_.DATA]; });

  return {
    colunas: [col_('Data', 'data'), col_('Há quanto tempo'), col_('Placa'), col_('Veículo'),
      col_('Serviço / Natureza'), col_('Peça ou serviço realizado'), col_('Fornecedor'),
      col_('NF / OS'), col_('Valor', 'moeda'), col_('ID Lançamento')],
    linhas: dados.map(function (l) {
      const data = l[L_.DATA];
      const dias = data instanceof Date
        ? Math.floor((hoje - data) / 86400000) : null;
      const p = normalizaPlaca_(l[L_.PLACA]);
      return [
        formatarData_(data),
        dias === null ? '' : (dias < 1 ? 'hoje' : dias + ' dia(s)'),
        l[L_.PLACA], (veiculos[p] || {}).descricao || '',
        String(l[L_.NATUREZA_OFICINA] || '') || (String(l[L_.TIPO]) === 'Pneus' ? 'Pneus' : ''),
        String(l[L_.DETALHE_OFICINA] || '') || '(sem descrição)',
        String(l[L_.FORNECEDOR] || ''),
        String(l[L_.DOCUMENTO] || '') || '(sem NF)',
        Number(l[L_.VALOR]) || 0,
        String(l[L_.ID] || ''),
      ];
    }),
    totais: [null, null, null, null, null, null, null, null,
      dados.reduce(function (t, l) { return t + (Number(l[L_.VALOR]) || 0); }, 0), null],
    mensagem: dados.length
      ? dados.length + ' ocorrência(s) de "' + termo + '" em toda a base. ' +
        'A coluna NF / OS é o documento para acionar a garantia.'
      : 'Nada encontrado para "' + termo + '". A busca cobre natureza, peça/serviço, ' +
        'fornecedor, NF e observação de todos os lançamentos de oficina e pneus.',
  };
}

/**
 * IPVA do periodo e o total ja lancado em parcelas.
 *
 * Antes isto lia o valor anual do CADASTRO. Desde a V4.8.7 o IPVA e despesa
 * lancada, entao o anual mostrado aqui e a soma das parcelas de verdade — o que
 * permite ver quem tem IPVA pela metade (lancado so parte do ano).
 */
function relatorioIpva_(centro, categoria, placa) {
  const dados = filtrarResumo_(centro, categoria, placa)
    .filter(function (l) { return Number(l[R_.IPVA]) > 0; })
    .sort(function (a, b) { return Number(b[R_.IPVA]) - Number(a[R_.IPVA]); });

  const lancadoPorPlaca = {};
  const parcelasPorPlaca = {};
  lerLancamentos_().forEach(function (l) {
    if (String(l[L_.TIPO] || '').trim() !== 'IPVA') return;
    const p = normalizaPlaca_(l[L_.PLACA]);
    lancadoPorPlaca[p] = (lancadoPorPlaca[p] || 0) + (Number(l[L_.VALOR]) || 0);
    parcelasPorPlaca[p] = (parcelasPorPlaca[p] || 0) + 1;
  });

  return {
    colunas: [col_('Placa'), col_('Veículo'), col_('Categoria'), col_('Centro de Custo'),
      col_('Total lançado', 'moeda'), col_('Parcelas', 'numero'),
      col_('IPVA no período', 'moeda'), col_('% do custo do veículo', 'decimal')],
    linhas: dados.map(function (l) {
      const p = normalizaPlaca_(l[R_.PLACA]);
      const mensal = Number(l[R_.IPVA]) || 0;
      const total = Number(l[R_.TOTAL]) || 0;
      return [l[R_.PLACA], l[R_.DESCRICAO], l[R_.CATEGORIA], l[R_.CENTRO],
        lancadoPorPlaca[p] || 0, parcelasPorPlaca[p] || 0, mensal,
        total > 0 ? (mensal / total) * 100 : 0];
    }),
    totais: [null, null, null, null,
      dados.reduce(function (t, l) {
        return t + (lancadoPorPlaca[normalizaPlaca_(l[R_.PLACA])] || 0);
      }, 0),
      dados.reduce(function (t, l) {
        return t + (parcelasPorPlaca[normalizaPlaca_(l[R_.PLACA])] || 0);
      }, 0),
      somarColunas_(dados, [R_.IPVA])[0], null],
    mensagem: dados.length + ' veículo(s) com IPVA no período. ' +
      'O IPVA entra como despesa lançada em 12 parcelas — use "Lançar IPVA anual".',
  };
}
/**
 * Historico de KM por veiculo (V4.8.7).
 *
 * A aba Odometro sempre teve os dados e nunca teve relatorio: so dava para ver
 * a ultima leitura, nunca a serie. Aqui cada leitura aparece com o que rodou
 * desde a anterior, em quantos dias e a media diaria.
 *
 * Cobre a base INTEIRA, nao o periodo aberto: a pergunta "quanto esse caminhao
 * rodou" e sobre a vida do veiculo.
 *
 * Leitura que RETROCEDE e marcada. Hoje isso so aparece como pendencia no
 * fechamento, e ali nao se ve ONDE a serie quebrou — que e o que permite
 * corrigir a leitura certa em vez de forcar a proxima.
 */
function relatorioHistoricoKm_(centro, categoria, placa, periodoEscolhido) {
  const janela = intervaloDeDatas_(periodoEscolhido);
  const veiculos = mapaVeiculosPorPlaca_();
  const alvo = placa ? normalizaPlaca_(placa) : '';
  const sheet = ss_().getSheetByName(ABAS.ODOMETRO);
  if (!sheet || sheet.getLastRow() < 2) {
    return { colunas: [], linhas: [], mensagem: 'Nenhuma leitura de odômetro registrada.' };
  }

  const porPlaca = {};
  lerOdometro_().forEach(function (l) {
    const data = l[0];
    const km = Number(l[2]);
    if (!(data instanceof Date) || isNaN(data.getTime())) return;
    if (janela.ativo && !janela.contem(data)) return;
    if (!isFinite(km) || km <= 0) return;
    const p = normalizaPlaca_(l[1]);
    if (!p) return;
    if (alvo && p !== alvo) return;
    const v = veiculos[p] || {};
    if (centro && String(v.centro || '') !== centro) return;
    if (categoria && !categoriaCasa_(v.categoria, categoria)) return;
    if (!porPlaca[p]) {
      porPlaca[p] = { placa: String(l[1]), descricao: v.descricao || '', leituras: [] };
    }
    porPlaca[p].leituras.push({ data: data, km: km });
  });

  const ordenados = Object.keys(porPlaca).map(function (p) {
    const v = porPlaca[p];
    // Ordem CRESCENTE para calcular os deltas; a exibicao inverte depois.
    v.leituras.sort(function (a, b) { return a.data - b.data; });
    let anterior = null;
    v.leituras.forEach(function (r) {
      r.rodou = anterior === null ? null : r.km - anterior.km;
      r.dias = anterior === null
        ? null : Math.round((r.data - anterior.data) / 86400000);
      r.retrocedeu = r.rodou !== null && r.rodou < 0;
      anterior = r;
    });
    const primeira = v.leituras[0];
    const ultima = v.leituras[v.leituras.length - 1];
    v.total = v.leituras.length > 1 ? ultima.km - primeira.km : 0;
    v.quebras = v.leituras.filter(function (r) { return r.retrocedeu; }).length;
    return v;
  }).sort(function (a, b) { return b.total - a.total; });

  const linhas = [];
  const refs = [];
  let quebrasTotais = 0;
  ordenados.forEach(function (v) {
    quebrasTotais += v.quebras;
    // A linha do veiculo e um RESUMO, e cada celula tem de cair na coluna do
    // tipo certo: texto em coluna numerica vira NaN na tela. O total rodado
    // vai para "Rodou desde a anterior", que e exatamente o que ele e.
    linhas.push([
      (v.placa + (v.descricao ? ' — ' + v.descricao : '')).toUpperCase(),
      '', '', v.total, '', '',
      v.leituras.length + ' leitura(s)' +
        (v.quebras ? ' • ⚠ ' + v.quebras + ' menor(es) que a anterior' : ''),
    ]);
    refs.push(null);
    v.leituras.slice().reverse().forEach(function (r) {
      // A referencia acompanha a linha: e por ela que a tela pede para
      // alterar ou excluir ESTA leitura. A aba Odometro nao tem ID, entao a
      // identidade e placa + dia + valor — conferida de novo no servidor
      // antes de escrever, porque numero de linha envelhece.
      refs.push({ placa: v.placa, data: isoDoDia_(r.data), km: r.km });
      linhas.push([
        '', formatarData_(r.data), r.km,
        r.rodou === null ? '' : r.rodou,
        r.dias === null ? '' : r.dias,
        r.dias && r.rodou !== null && r.dias > 0 ? r.rodou / r.dias : '',
        r.retrocedeu ? '⚠ retrocedeu' : '',
      ]);
    });
  });

  return {
    colunas: [col_('Veículo'), col_('Data', 'data'), col_('Leitura (KM)', 'numero'),
      col_('Rodou desde a anterior', 'numero'), col_('Dias', 'numero'),
      col_('KM/dia', 'media'), col_('Observação')],
    linhas: linhas,
    refs: refs,
    mensagem: ordenados.length + ' veículo(s) • ' +
      ordenados.reduce(function (t, v) { return t + v.leituras.length; }, 0) +
      ' leitura(s) em toda a base' +
      (quebrasTotais ? ' • ' + quebrasTotais + ' leitura(s) menor(es) que a anterior, ' +
        'marcadas na última coluna' : '') + '.',
  };
}


/** aaaa-mm-dd de um Date, no fuso da planilha. */
function isoDoDia_(data) {
  if (!(data instanceof Date) || isNaN(data.getTime())) return '';
  return Utilities.formatDate(data, timezone_(), 'yyyy-MM-dd');
}

/**
 * Acha a linha de UMA leitura de odometro.
 *
 * A aba Odometro nao tem coluna de ID — sao tres colunas desde a primeira
 * versao. Entao a identidade da leitura e placa + dia + valor, e e isso que a
 * tela devolve. Numero de linha NAO serve: entre desenhar o relatorio e
 * clicar no botao, outra pessoa pode ter excluido uma linha acima, e o alvo
 * desce sozinho. Esse defeito ja aconteceu neste projeto, com pendencia.
 *
 * Devolve { linha, iguais } ou { erro }. Leituras identicas (mesma placa,
 * mesmo dia, mesmo KM) sao, elas proprias, uma duplicidade: age-se na
 * primeira e diz-se quantas eram, em vez de recusar e deixar o usuario sem
 * saida.
 */
function localizarLeituraOdometro_(ref) {
  const placa = normalizaPlaca_(ref && ref.placa);
  const dia = String((ref && ref.data) || '').trim();
  const km = Number(ref && ref.km);
  if (!placa || !/^\d{4}-\d{2}-\d{2}$/.test(dia) || !isFinite(km)) {
    return { erro: 'Leitura não identificada. Atualize o relatório e tente de novo.' };
  }
  const achadas = [];
  lerOdometro_().forEach(function (l, i) {
    if (normalizaPlaca_(l[1]) !== placa) return;
    if (isoDoDia_(l[0]) !== dia) return;
    if (Number(l[2]) !== km) return;
    achadas.push(i + 2);   // a leitura comeca na linha 2 da aba
  });
  if (!achadas.length) {
    return { erro: 'Esta leitura não está mais na base — alguém pode tê-la alterado ou ' +
      'excluído enquanto o relatório estava aberto. Atualize o relatório.' };
  }
  return { linha: achadas[0], iguais: achadas.length };
}

/**
 * O que a data de uma leitura permite: mexer livre, ou mexer com confirmacao.
 *
 * V4.50. Antes isto recusava QUALQUER data anterior ao periodo aberto, mandando
 * reabrir o mes. Duas coisas diferentes estavam colapsadas numa:
 *
 *  - mes anterior que NAO foi fechado nao tem lacre nenhum. Recusar era atrito
 *    puro: nao havia nada para proteger;
 *  - mes FECHADO tem lacre, e o KM entra nele ('O|data|placa|km').
 *
 * E mesmo no mes fechado a trava nao precisa ser a dos lancamentos. Corrigir um
 * KM nao mexe em DINHEIRO: os lancamentos ficam intactos e o Total Geral do
 * Historico nao muda. O que muda e o KM rodado e o que depende dele (km/L,
 * R$/km) — e muda para o valor certo, que e o motivo da correcao.
 *
 * Uma leitura errada no fim do mes N erra DOIS meses: infla o N e desinfla o
 * N+1, ou o contrario. Corrigir acerta os dois. Nao da para acertar so o mes
 * seguinte, e a mensagem diz isso.
 */
function situacaoLeituraPeriodoAnterior_(dia) {
  const data = parseDataIsoEstrita_(dia);
  if (!data) return { livre: true };
  const periodo = periodoAtual_();
  if (data >= periodo.inicio) return { livre: true };
  const mes = mesCompetenciaDaData_(data);
  if (!competenciasFechadas_()[mes]) return { livre: true, anterior: mes, data: data };
  return { livre: false, fechado: true, mes: mes, data: data };
}

/** O aviso do mes fechado. Dono unico: a recusa e o re-selo citam o mesmo mes. */
function textoLeituraMesFechado_(situacao, acao) {
  return 'Esta leitura é de ' + formatarData_(situacao.data) + ', dentro de ' + situacao.mes +
    ', que já está fechado com lacre de integridade.\n\n' +
    'Nenhum valor em R$ muda: os lançamentos ficam como estão e o Total Geral de ' +
    situacao.mes + ' continua o mesmo. O que muda é o KM rodado de ' + situacao.mes +
    ' e de ' + proximoMes_(situacao.mes) + ', e os indicadores que dependem dele ' +
    '(km/L e R$/km) — nos dois meses, porque uma leitura errada erra os dois.\n\n' +
    'O lacre de ' + situacao.mes + ' será recalculado e a correção fica registrada no ' +
    'Histórico e no Log, com o de-para e o seu nome. Não é preciso reabrir o mês para ' +
    acao + '.';
}

/**
 * Recalcula o lacre da competencia e anota por que ele mudou.
 *
 * O lacre existe para dizer "toda mudanca esta registrada", nao "nada nunca
 * mudou". Mudanca feita pelo sistema, com de-para e autor, esta registrada —
 * reselar mantem a Auditoria apontando o que importa: a edicao digitada direto
 * na aba, que nao tem registro nenhum.
 *
 * Deixar o lacre velho seria pior que reselar: a Auditoria acusaria adulteracao
 * meses depois e ninguem lembraria da correcao de KM que a causou.
 *
 * CUIDADO: le a base DEPOIS da escrita, e por isso depende de o cache do
 * odometro ja estar invalidado e do flush. Reselar com o cache antigo gravaria
 * o hash do estado ANTERIOR — o lacre passaria a divergir justamente por causa
 * do re-selo. E o mesmo defeito que escondia o lancamento do Resumo na V4.43.
 */
function reselarCompetencia_(mes, motivo) {
  SpreadsheetApp.flush();
  const sheet = ss_().getSheetByName(ABAS.HISTORICO);
  if (!sheet || sheet.getLastRow() < 2) return { ok: false, mensagem: 'Histórico não encontrado.' };
  garantirColunas_(sheet, 6);
  const linhas = sheet.getLastRow() - 1;
  const dados = sheet.getRange(2, 1, linhas, 6).getValues();
  let alvo = -1;
  for (let i = 0; i < dados.length; i++) {
    let m = '';
    try { m = normalizarMesReferencia_(dados[i][0]); } catch (e) { continue; }
    if (m === mes) { alvo = i + 2; break; }
  }
  if (alvo === -1) return { ok: false, mensagem: 'Competência ' + mes + ' não está no Histórico.' };
  const snapshot = snapshotIntegridadeBase_();
  const novo = (snapshot[mes] || { hash: hashIntegridade_('') }).hash;
  sheet.getRange(alvo, 4).setValue(novo);
  const origem = String(dados[alvo - 2][5] || '').trim();
  sheet.getRange(alvo, 6).setValue((origem ? origem + ' | ' : '') + motivo);
  try { PropertiesService.getScriptProperties().deleteProperty(PROP_ALERTA_INTEGRIDADE_HISTORICO_); } catch (e) {}
  invalidarCacheSaude_();
  registrarLog_('Lacre recalculado', mes + ' • ' + motivo + ' • hash ' + novo.slice(0, 12));
  return { ok: true, hash: novo };
}

/**
 * Altera o KM de uma leitura.
 *
 * Nao recalcula o Resumo: ele le o odometro e e remontado por "Atualizar
 * relatorios", que leva minutos numa frota inteira. Fazer isso dentro do
 * clique arriscaria o limite de 6 minutos — o mesmo que travou o botao de
 * divergencias na V4.20. A mensagem avisa o que falta.
 */
function ajustarLeituraOdometro_(ref, novoKm, confirmarAlto, confirmarFechado) {
  exigirExecucaoMutacao_();
  const km = Number(novoKm);
  if (!isFinite(km) || km <= 0) {
    return { ok: false, mensagem: 'Informe um KM maior que zero.' };
  }
  // A MESMA guarda do lançamento. Corrigir uma leitura é onde o dígito a mais
  // tem a melhor chance de entrar: a pessoa já está convencida de que o valor
  // gravado está errado, e digita o "certo" com pressa.
  const dataRef = parseDataIsoEstrita_(ref && ref.data);
  const alto = avaliarPercursoAlto_(ref && ref.placa, km, dataRef);
  if (alto.alto && confirmarAlto !== true) {
    return { ok: false, kmAlto: true, mensagem: textoPercursoAlto_(alto) };
  }
  if (km === Number(ref && ref.km)) {
    return { ok: false, mensagem: 'O KM informado é igual ao que já está gravado.' };
  }
  const situacao = situacaoLeituraPeriodoAnterior_(ref && ref.data);
  if (situacao.fechado && confirmarFechado !== true) {
    return { ok: false, mesFechado: true, mes: situacao.mes,
      mensagem: textoLeituraMesFechado_(situacao, 'alterar o KM') };
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return { ok: false, mensagem: 'Outra operação está em andamento. Tente novamente em alguns segundos.' };
  }
  try {
    const achado = localizarLeituraOdometro_(ref);
    if (achado.erro) return { ok: false, mensagem: achado.erro };
    aba_(ABAS.ODOMETRO).getRange(achado.linha, 3).setValue(km);
    // Sem isto, tudo que ler o odometro nesta mesma execucao — inclusive a
    // releitura do proprio relatorio e o RE-SELO abaixo — continuaria com o
    // valor antigo.
    invalidarCacheOdometro_();
    registrarLog_('Odômetro alterado', ref.placa + ' • ' + ref.data + ' • ' +
      numBR_(Number(ref.km), 0) + ' → ' + numBR_(km, 0) + ' KM');
    const selo = situacao.fechado
      ? reselarCompetencia_(situacao.mes, 'KM ajustado em ' + dataBR_(new Date()) + ' por ' +
          (emailContextoAtual_() || 'sistema') + ': ' + normalizaPlaca_(ref.placa) + ' ' +
          ref.data + ' ' + numBR_(Number(ref.km), 0) + '→' + numBR_(km, 0))
      : null;
    return {
      ok: true,
      mes: situacao.fechado ? situacao.mes : '',
      mensagem: 'Leitura de ' + formatarData_(parseDataIsoEstrita_(ref.data)) + ' alterada de ' +
        numBR_(Number(ref.km), 0) + ' para ' + numBR_(km, 0) + ' KM.' +
        (achado.iguais > 1 ? ' Havia ' + achado.iguais + ' leituras idênticas; alterei uma delas.' : '') +
        textoSeloRecalculado_(situacao, selo) +
        ' O consumo do mês só muda depois de "Atualizar relatórios".',
    };
  } finally {
    lock.releaseLock();
  }
}

/** O que dizer sobre o lacre, nos tres desfechos possiveis. */
function textoSeloRecalculado_(situacao, selo) {
  if (!situacao.fechado) return '';
  if (selo && selo.ok) {
    return ' Lacre de ' + situacao.mes + ' recalculado (' + selo.hash.slice(0, 12) +
      '…) e a correção anotada no Histórico.';
  }
  // Nao da para deixar isto em silencio: o KM mudou e o lacre nao. A Auditoria
  // vai apontar divergencia, e quem ler o aviso agora sabe por que.
  return ' ATENÇÃO: o KM mudou, mas o lacre de ' + situacao.mes + ' NÃO foi recalculado (' +
    ((selo && selo.mensagem) || 'motivo desconhecido') + '). A Auditoria vai apontar ' +
    'divergência nesse mês até o lacre ser refeito.';
}

/** Exclui uma leitura de odometro. O de-para fica no Log. */
function excluirLeituraOdometro_(ref, confirmarFechado) {
  exigirExecucaoMutacao_();
  const situacao = situacaoLeituraPeriodoAnterior_(ref && ref.data);
  if (situacao.fechado && confirmarFechado !== true) {
    return { ok: false, mesFechado: true, mes: situacao.mes,
      mensagem: textoLeituraMesFechado_(situacao, 'excluir a leitura') };
  }
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return { ok: false, mensagem: 'Outra operação está em andamento. Tente novamente em alguns segundos.' };
  }
  try {
    const achado = localizarLeituraOdometro_(ref);
    if (achado.erro) return { ok: false, mensagem: achado.erro };
    aba_(ABAS.ODOMETRO).deleteRow(achado.linha);
    invalidarCacheOdometro_();
    registrarLog_('Odômetro excluído', ref.placa + ' • ' + ref.data + ' • ' +
      numBR_(Number(ref.km), 0) + ' KM');
    const selo = situacao.fechado
      ? reselarCompetencia_(situacao.mes, 'Leitura excluída em ' + dataBR_(new Date()) + ' por ' +
          (emailContextoAtual_() || 'sistema') + ': ' + normalizaPlaca_(ref.placa) + ' ' +
          ref.data + ' ' + numBR_(Number(ref.km), 0) + ' KM')
      : null;
    return {
      ok: true,
      mes: situacao.fechado ? situacao.mes : '',
      mensagem: 'Leitura de ' + formatarData_(parseDataIsoEstrita_(ref.data)) + ' (' +
        numBR_(Number(ref.km), 0) + ' KM) excluída.' +
        (achado.iguais > 1 ? ' Havia ' + achado.iguais + ' leituras idênticas; excluí uma delas.' : '') +
        textoSeloRecalculado_(situacao, selo) +
        ' O consumo do mês só muda depois de "Atualizar relatórios".',
    };
  } finally {
    lock.releaseLock();
  }
}

function webAjustarOdometro(token, ref, novoKm, confirmarAlto, confirmarFechado) {
  autorizarContextoWeb_(token, ['OPERADOR', 'ADMIN']);
  return ajustarLeituraOdometro_(ref, novoKm, confirmarAlto === true, confirmarFechado === true);
}

function webExcluirOdometro(token, ref, confirmarFechado) {
  autorizarContextoWeb_(token, ['OPERADOR', 'ADMIN']);
  return excluirLeituraOdometro_(ref, confirmarFechado === true);
}

function relatorioRanking_(centro, categoria, placa) {
  const dados = filtrarResumo_(centro, categoria, placa)
    .filter(function (l) { return Number(l[R_.KM]) > 0; })
    .sort(function (a, b) { return Number(b[R_.RS_KM]) - Number(a[R_.RS_KM]); });
  return {
    colunas: [col_('Placa'), col_('Veículo'), col_('Categoria'), col_('Centro de Custo'),
      col_('KM', 'numero'), col_('IPVA (1/12)', 'moeda'),
      col_('Custo total', 'moeda'), col_('R$/KM', 'moeda3')],
    linhas: dados.map(function (l) {
      return [l[R_.PLACA], l[R_.DESCRICAO], l[R_.CATEGORIA], l[R_.CENTRO],
        l[R_.KM], l[R_.IPVA], l[R_.TOTAL], l[R_.RS_KM]];
    }),
    totais: [null, null, null, null].concat(
      somarColunas_(dados, [R_.KM, R_.IPVA, R_.TOTAL, null])),
  };
}

/** Pivot: um período por linha, uma categoria (tipo ou centro) por coluna. */
function relatorioEvolucao_(indiceColuna, placa, periodoEscolhido) {
  const janela = intervaloDeDatas_(periodoEscolhido);
  const lancamentos = lerLancamentos_();
  const periodos = {};
  const categorias = {};

  lancamentos.forEach(function (l) {
    if (placa && normalizaPlaca_(l[L_.PLACA]) !== placa) return;
    if (janela.ativo && !janela.contem(l[L_.DATA])) return;
    const periodo = String(l[L_.PERIODO] || '');
    const chave = String(l[indiceColuna] || '(sem classificação)');
    if (!periodo) return;
    // mesmo critério do Resumo: imobilizado não é custo da frota
    if (TIPOS_FORA_DO_CUSTO.indexOf(String(l[L_.TIPO])) !== -1) return;
    if (!periodos[periodo]) periodos[periodo] = {};
    periodos[periodo][chave] = (periodos[periodo][chave] || 0) + (Number(l[L_.VALOR]) || 0);
    categorias[chave] = (categorias[chave] || 0) + (Number(l[L_.VALOR]) || 0);
  });

  const nomes = Object.keys(categorias).sort(function (a, b) {
    return categorias[b] - categorias[a];
  });
  const meses = Object.keys(periodos).sort();

  return {
    colunas: [col_('Período')].concat(nomes.map(function (n) { return col_(n, 'moeda'); }))
      .concat([col_('TOTAL', 'moeda')]),
    linhas: meses.map(function (mes) {
      const linha = [mes];
      let total = 0;
      nomes.forEach(function (nome) {
        const valor = periodos[mes][nome] || 0;
        linha.push(valor);
        total += valor;
      });
      linha.push(total);
      return linha;
    }),
    totais: [null].concat(nomes.map(function (n) { return categorias[n]; }))
      .concat([nomes.reduce(function (s, n) { return s + categorias[n]; }, 0)]),
  };
}

function relatorioDetalhamentoOficina_(centro, categoria, placa, periodoEscolhido) {
  const janela = intervaloDeDatas_(periodoEscolhido, periodoAtual_());
  const veiculos = {};
  dadosVeiculosExecucao_().forEach(function(v) {
    const p = normalizaPlaca_(v[COL_VEIC.PLACA - 1]);
    if (p) veiculos[p] = { patrimonio: String(v[COL_VEIC.CODIGO - 1] || ''), descricao: String(v[COL_VEIC.DESCRICAO - 1] || '') };
  });
  const dados = lerLancamentos_().filter(function(l) {
    const data = l[L_.DATA];
    if (!janela.contem(data)) return false;
    if (TIPOS_OFICINA.indexOf(String(l[L_.TIPO])) === -1) return false;
    if (centro && String(l[L_.CENTRO]) !== centro) return false;
    if (categoria && !categoriaCasa_(l[L_.CATEGORIA], categoria)) return false;
    if (placa && normalizaPlaca_(l[L_.PLACA]) !== placa) return false;
    return true;
  }).sort(function(a,b){ return b[L_.DATA] - a[L_.DATA]; });
  return {
    colunas: [col_('Data','data'), col_('Placa'), col_('Patrimônio'), col_('Veículo'), col_('Tipo de Despesa'),
      col_('Natureza da Oficina'), col_('Detalhe da Peça / Serviço'), col_('NF / Documento / OS'),
      col_('Valor','moeda'), col_('Centro de Custo'), col_('ID Lançamento')],
    linhas: dados.map(function(l) {
      const v = veiculos[normalizaPlaca_(l[L_.PLACA])] || {};
      return [formatarData_(l[L_.DATA]), l[L_.PLACA], v.patrimonio || '', v.descricao || '', l[L_.TIPO],
        l[L_.NATUREZA_OFICINA] || '(não informado)', l[L_.DETALHE_OFICINA] || '(não informado)',
        l[L_.DOCUMENTO] || '', l[L_.VALOR], l[L_.CENTRO], l[L_.ID]];
    }),
    // O rótulo "TOTAL" é posto pelo renderizador na coluna 0 quando ela vem nula.
    // Repeti-lo aqui produzia dois "TOTAL" no rodapé — os outros 7 relatórios
    // deixam a coluna 0 nula e só trazem os números.
    totais: [null,null,null,null,null,null,null,null,
      dados.reduce(function(s,l){return s+(Number(l[L_.VALOR])||0);},0),null,null],
    // Item 10: alem das linhas, o gasto consolidado por veiculo. Sem isto a
    // pergunta "qual veiculo esta consumindo oficina" so se responde somando a mao.
    consolidado: (function () {
      const acumulado = {};
      dados.forEach(function (l) {
        const p = normalizaPlaca_(l[L_.PLACA]);
        if (!acumulado[p]) {
          const v = veiculos[p] || {};
          acumulado[p] = { placa: l[L_.PLACA], descricao: v.descricao || '',
            itens: 0, valor: 0, naturezas: {} };
        }
        acumulado[p].itens++;
        acumulado[p].valor += Number(l[L_.VALOR]) || 0;
        const nat = String(l[L_.NATUREZA_OFICINA] || '(não informado)');
        acumulado[p].naturezas[nat] = (acumulado[p].naturezas[nat] || 0) + (Number(l[L_.VALOR]) || 0);
      });
      return consolidadoOficina_(Object.keys(acumulado).map(function (p) {
        return acumulado[p];
      }));
    })(),
    mensagem: dados.length + ' despesa(s) de oficina encontrada(s).'
  };
}

function relatorioExtrato_(centro, categoria, placa, periodoEscolhido) {
  // Sem escolha do usuario vale a competencia aberta, que e o que este
  // relatorio sempre foi. Com escolha, ela SUBSTITUI a competencia: pedir um
  // intervalo e receber o cruzamento dele com o mes aberto devolveria vazio
  // sem explicar por que.
  const janela = intervaloDeDatas_(periodoEscolhido, periodoAtual_());
  const dados = lerLancamentos_()
    .filter(function (l) {
      const data = l[L_.DATA];
      if (!janela.contem(data)) return false;
      if (centro && String(l[L_.CENTRO]) !== centro) return false;
      if (categoria && !categoriaCasa_(l[L_.CATEGORIA], categoria)) return false;
      if (placa && normalizaPlaca_(l[L_.PLACA]) !== placa) return false;
      return true;
    })
    .sort(function (a, b) { return b[L_.DATA] - a[L_.DATA]; });

  return {
    colunas: [col_('Data', 'data'), col_('Placa'), col_('Categoria'), col_('Tipo de Despesa'),
      col_('Natureza da Oficina'), col_('Detalhe da Peça / Serviço'), col_('Litros', 'litros'),
      col_('Valor', 'moeda'), col_('Centro de Custo'), col_('Fornecedor'), col_('NF / Documento / OS'), col_('ID Lançamento')],
    linhas: dados.map(function (l) {
      return [formatarData_(l[L_.DATA]), l[L_.PLACA], l[L_.CATEGORIA], l[L_.TIPO],
        l[L_.NATUREZA_OFICINA], l[L_.DETALHE_OFICINA], l[L_.LITROS], l[L_.VALOR],
        l[L_.CENTRO], l[L_.FORNECEDOR] || '', l[L_.DOCUMENTO], l[L_.ID]];
    }),
    totais: [null, null, null, null, null, null,
      dados.reduce(function (s, l) { return s + (Number(l[L_.LITROS]) || 0); }, 0),
      dados.reduce(function (s, l) { return s + (Number(l[L_.VALOR]) || 0); }, 0),
      null, null, null, null],
  };
}

/** V4.8: ativos (imobilizado) lançados no período aberto — Oficina Ativo e Plotagem. */
function relatorioAtivos_(centro, categoria, placa, periodoEscolhido) {
  const janela = intervaloDeDatas_(periodoEscolhido, periodoAtual_());
  const dados = lerLancamentos_()
    .filter(function (l) {
      const data = l[L_.DATA];
      if (!janela.contem(data)) return false;
      if (TIPOS_ATIVO.indexOf(String(l[L_.TIPO])) === -1) return false;
      if (centro && String(l[L_.CENTRO]) !== centro) return false;
      if (categoria && !categoriaCasa_(l[L_.CATEGORIA], categoria)) return false;
      if (placa && normalizaPlaca_(l[L_.PLACA]) !== placa) return false;
      return true;
    })
    .sort(function (a, b) { return b[L_.DATA] - a[L_.DATA]; });
  const porTipo = {};
  dados.forEach(function (l) {
    const t = String(l[L_.TIPO]);
    porTipo[t] = (porTipo[t] || 0) + (Number(l[L_.VALOR]) || 0);
  });
  return {
    colunas: [col_('Data', 'data'), col_('Placa'), col_('Tipo de Despesa'), col_('Detalhe'),
      col_('Fornecedor'), col_('NF / Documento'), col_('Valor', 'moeda'), col_('Centro de Custo'),
      col_('Categoria'), col_('ID Lançamento')],
    linhas: dados.map(function (l) {
      return [formatarData_(l[L_.DATA]), l[L_.PLACA], l[L_.TIPO],
        String(l[L_.DETALHE_OFICINA] || l[L_.OBSERVACAO] || ''), l[L_.FORNECEDOR] || '',
        l[L_.DOCUMENTO], l[L_.VALOR], l[L_.CENTRO], l[L_.CATEGORIA], l[L_.ID]];
    }),
    totais: [null, null, null, null, null, null,
      dados.reduce(function (s, l) { return s + (Number(l[L_.VALOR]) || 0); }, 0), null, null, null],
    mensagem: Object.keys(porTipo).map(function (t) {
      return t + ': R$ ' + porTipo[t].toLocaleString('pt-BR', { minimumFractionDigits: 2 });
    }).join(' • ') || 'Nenhum ativo lançado no período.',
  };
}

// ------------------------------------------------------- resumo e rateio

function webResumo(token, filtros) {
  exigirPerfilToken_(token, PERFIS_ACESSO);
  filtros = filtros || {};
  const centro = filtros.centro && filtros.centro !== 'TODOS' ? filtros.centro : null;
  const categoria = filtros.categoria && filtros.categoria !== 'TODAS' ? filtros.categoria : null;
  const dados = filtrarResumo_(centro, categoria)
    .sort(function (a, b) { return Number(b[R_.TOTAL]) - Number(a[R_.TOTAL]); });
  const qtdVeiculos = dadosVeiculosExecucao_().filter(function (v) { return String(v[COL_VEIC.PLACA - 1] || '').trim(); }).length;
  const mensagemVazio = !qtdVeiculos
    ? 'A aba Veículos está vazia — nenhum veículo cadastrado. Se eles foram apagados pelo "Zerar sistema" na opção TUDO, ' +
      'restaure o backup "antes de zerar o sistema" em Saúde do sistema.'
    : 'Nenhum veículo para o centro/categoria escolhidos.';

  return {
    colunas: [col_('Placa'), col_('Veículo'), col_('Centro de Custo'),
      col_('Combustível', 'moeda'), col_('Oficina', 'moeda'), col_('Pneus', 'moeda'),
      col_('Arla', 'moeda'), col_('Gás', 'moeda'), col_('Pedágio', 'moeda'), col_('IPVA (1/12)', 'moeda'),
      col_('Depreciação', 'moeda'), col_('KM', 'numero'),
      col_('R$/KM', 'moeda3'), col_('TOTAL', 'moeda')],
    linhas: dados.map(function (l) {
      return [l[R_.PLACA], l[R_.DESCRICAO], l[R_.CENTRO], l[R_.COMBUSTIVEL],
        l[R_.OFICINA], l[R_.PNEUS], l[R_.ARLA], l[R_.GAS] || 0, l[R_.PEDAGIO], l[R_.IPVA],
        l[R_.DEPRECIACAO], l[R_.KM], l[R_.RS_KM], l[R_.TOTAL]];
    }),
    totais: [null, null, null].concat(
      somarColunas_(dados, [R_.COMBUSTIVEL, R_.OFICINA, R_.PNEUS, R_.ARLA, R_.GAS, R_.PEDAGIO,
        R_.IPVA, R_.DEPRECIACAO, R_.KM, null, R_.TOTAL])),
    mensagem: dados.length ? '' : mensagemVazio,
  };
}

// ============================================================ V4.9: rateio por competência
/**
 * Por que esta aba existe.
 *
 * Ate a V4.8 o percentual de rateio vivia em UMA coluna da aba Centros de Custo:
 * o valor corrente, sobrescrito a cada alteracao. Como o operador ajusta os
 * percentuais todo mes antes de fechar, no instante em que ele mexia no % de
 * novembro o rateio de OUTUBRO passava a ser recalculado com os numeros de
 * novembro — e ninguem percebia, porque o TOTAL continua fechando. So a divisao
 * entre as lojas mudava. O proprio codigo ja admitia o vao, em
 * rateioExportacaoPeriodo_: "rateio percentual historico exato so existe quando
 * a exportacao e criada durante a competencia".
 *
 * Agora cada competencia guarda seu proprio bloco de percentuais. A aba Centros
 * continua existindo e continua sendo a fonte das FORMULAS da planilha (aba
 * Rateio por Centro, Dashboard): gravar a competencia corrente espelha nela, de
 * modo que nada na planilha precisou ser reescrito.
 */

/**
 * Escreve o cabecalho se a aba ainda nao tiver.
 *
 * A aba e criada pelo instalador, mas nada impede uma gravacao acontecer antes
 * de o usuario rodar "Instalar / atualizar". Sem isto a aba ficaria com dados a
 * partir da linha 2 e a linha 1 em branco — funciona, mas parece defeito.
 */
function garantirCabecalhoAba_(sheet, nome) {
  const cabecalho = CABECALHOS[nome];
  if (!cabecalho) return;
  const atual = sheet.getRange(1, 1, 1, cabecalho.length).getValues()[0];
  if (String(atual[0] || '').trim()) return;
  sheet.getRange(1, 1, 1, cabecalho.length).setValues([cabecalho]);
}

const COL_RM = { COMPETENCIA: 1, CENTRO: 2, PERCENTUAL: 3, RECEBE: 4, ATUALIZADO: 5, RESPONSAVEL: 6 };
const TOTAL_COL_RM = totalColunas_(COL_RM);

let RATEIO_MENSAL_EXEC_CACHE_ = null;

function lerRateioMensal_() {
  if (RATEIO_MENSAL_EXEC_CACHE_) return RATEIO_MENSAL_EXEC_CACHE_;
  const sheet = ss_().getSheetByName(ABAS.RATEIO_MENSAL);
  RATEIO_MENSAL_EXEC_CACHE_ = (sheet && sheet.getLastRow() >= 2)
    ? sheet.getRange(2, 1, sheet.getLastRow() - 1, TOTAL_COL_RM).getValues()
      .filter(function (l) { return l[COL_RM.COMPETENCIA - 1] && l[COL_RM.CENTRO - 1]; })
    : [];
  return RATEIO_MENSAL_EXEC_CACHE_;
}

function invalidarCacheRateioMensal_() { RATEIO_MENSAL_EXEC_CACHE_ = null; }

/** Percentuais gravados na aba Centros — a fonte corrente e o lastro de origem. */
function percentuaisDosCentros_() {
  const mapa = {};
  dadosCentrosExecucao_().forEach(function (c) {
    const nome = normalizarCentroCusto_(String(c[0] || '').trim());
    if (!nome) return;
    mapa[nome] = {
      percentual: Number(c[1]) || 0,
      recebe: String(c[2] || '').trim().toUpperCase() !== 'NAO',
    };
  });
  return mapa;
}

/**
 * Percentuais vigentes numa competencia.
 *
 * Nao grava nada ao ler. Se a competencia ainda nao tem bloco proprio, herda do
 * mes gravado mais recente ANTERIOR a ela — e, na falta de qualquer historico,
 * da aba Centros. A origem volta junto para a tela poder dizer de onde veio:
 * "herdado de 2026-09" e um aviso util, "3,83%" sozinho nao e.
 */
function percentuaisDaCompetencia_(mesRef) {
  const alvo = normalizarMesReferencia_(mesRef);
  const porMes = {};
  lerRateioMensal_().forEach(function (l) {
    const mes = normalizarMesReferencia_(l[COL_RM.COMPETENCIA - 1]);
    const nome = normalizarCentroCusto_(String(l[COL_RM.CENTRO - 1] || '').trim());
    if (!nome) return;
    (porMes[mes] || (porMes[mes] = {}))[nome] = {
      percentual: Number(l[COL_RM.PERCENTUAL - 1]) || 0,
      recebe: String(l[COL_RM.RECEBE - 1] || '').trim().toUpperCase() !== 'NAO',
    };
  });

  if (porMes[alvo]) return { percentuais: porMes[alvo], origem: alvo, proprio: true };

  const anteriores = Object.keys(porMes).filter(function (m) { return m < alvo; }).sort();
  if (anteriores.length) {
    const herdado = anteriores[anteriores.length - 1];
    return { percentuais: porMes[herdado], origem: herdado, proprio: false };
  }
  return { percentuais: percentuaisDosCentros_(), origem: 'cadastro', proprio: false };
}

/** Competencias que ja tem bloco gravado, mais recente primeiro. */
function competenciasComRateio_() {
  const vistos = {};
  lerRateioMensal_().forEach(function (l) {
    vistos[normalizarMesReferencia_(l[COL_RM.COMPETENCIA - 1])] = true;
  });
  return Object.keys(vistos).sort().reverse();
}

// ==========================================================================
// Paletes por loja (V4.51) — o driver do rateio do deposito
// ==========================================================================

/**
 * Por que paletes.
 *
 * O custo do DEPOSITO e das EMPILHADEIRAS e rateado para as filiais por um
 * percentual DIGITADO A MAO (Centros!B, espelhado em Rateio Mensal) que, quando
 * ninguem mexe, e herdado do mes anterior — indefinidamente. Era o unico numero
 * importante do sistema que ninguem re-derivava.
 *
 * Palete enviado por loja e um driver MEDIDO. Trocar um percentual arbitrado por
 * uma quantidade contada e a maior melhoria de exatidao disponivel aqui.
 *
 * Nao ha motor novo: isto CALCULA o percentual que o motor de rateio sempre leu.
 * O caminho de gravacao e o mesmo do ajuste manual (salvarRateioLote_), de modo
 * que a regra de competencia encerrada, o espelho em Centros e o Log nao podem
 * divergir entre os dois caminhos.
 */
const COL_PM = { COMPETENCIA: 1, CENTRO: 2, PALETES: 3, ATUALIZADO: 4, RESPONSAVEL: 5,
  PROPRIOS: 6, TERCEIROS: 7, VIAGENS: 8, KM: 9 };
const TOTAL_COL_PM = totalColunas_(COL_PM);

let PALETES_MENSAL_EXEC_CACHE_ = null;

function lerPaletesMensal_() {
  if (PALETES_MENSAL_EXEC_CACHE_) return PALETES_MENSAL_EXEC_CACHE_;
  const sheet = ss_().getSheetByName(ABAS.PALETES_MENSAL);
  PALETES_MENSAL_EXEC_CACHE_ = (sheet && sheet.getLastRow() >= 2)
    ? sheet.getRange(2, 1, sheet.getLastRow() - 1, TOTAL_COL_PM).getValues()
      .filter(function (l) { return l[COL_PM.COMPETENCIA - 1] && l[COL_PM.CENTRO - 1]; })
    : [];
  return PALETES_MENSAL_EXEC_CACHE_;
}

function invalidarCachePaletesMensal_() { PALETES_MENSAL_EXEC_CACHE_ = null; }

/**
 * Paletes de uma competencia. NAO herda do mes anterior — de proposito.
 *
 * O percentual herda porque e POLITICA: na falta de decisao nova, a anterior
 * continua valendo. Palete e MEDICAO: herdar a contagem de outubro como se
 * fosse a de novembro seria inventar um dado que ninguem contou, e o pior e que
 * daria um rateio de aparencia perfeita. Competencia sem palete devolve vazia, e
 * quem chama decide o que fazer com isso.
 */
function paletesDaCompetencia_(mesRef) {
  let alvo = '';
  try { alvo = normalizarMesReferencia_(mesRef); } catch (e) { return { competencia: '', itens: [], total: 0 }; }
  const porCentro = {};
  lerPaletesMensal_().forEach(function (l) {
    let m = '';
    try { m = normalizarMesReferencia_(l[COL_PM.COMPETENCIA - 1]); } catch (e) { return; }
    if (m !== alvo) return;
    const centro = normalizarCentroCusto_(String(l[COL_PM.CENTRO - 1] || '').trim());
    if (!centro) return;
    // Duas linhas da mesma loja na mesma competencia SOMAM. Pegar a primeira
    // perderia metade da contagem de quem envia em dois romaneios, e o rateio
    // sairia errado sem erro nenhum.
    const atual = porCentro[centro] || (porCentro[centro] =
      { paletes: 0, proprios: 0, terceiros: 0, viagens: 0, km: 0 });
    atual.paletes += Number(l[COL_PM.PALETES - 1]) || 0;
    atual.proprios += Number(l[COL_PM.PROPRIOS - 1]) || 0;
    atual.terceiros += Number(l[COL_PM.TERCEIROS - 1]) || 0;
    atual.viagens += Number(l[COL_PM.VIAGENS - 1]) || 0;
    atual.km += Number(l[COL_PM.KM - 1]) || 0;
  });
  const itens = Object.keys(porCentro).sort().map(function (centro) {
    const d = porCentro[centro];
    // Linha gravada ANTES de a separacao existir (V4.51) nao tem propria nem
    // terceiros. Sem este resgate, o R$/palete sumiria de toda loja antiga: o
    // relatorio divide pelos PROPRIOS. Com os DOIS vazios, o que se contou foi
    // a frota propria — era o unico numero que existia.
    //
    // A condicao exige os dois: uma loja com 0 proprios e 1.547 de terceiros e
    // medicao de verdade, e transformar isso em 1.547 proprios seria inventar.
    const semSeparacao = !d.proprios && !d.terceiros;
    return { centro: centro, paletes: d.paletes,
      proprios: semSeparacao ? d.paletes : d.proprios,
      terceiros: d.terceiros, viagens: d.viagens, km: d.km };
  });
  return {
    competencia: alvo,
    itens: itens,
    total: itens.reduce(function (t, i) { return t + i.paletes; }, 0),
    proprios: itens.reduce(function (t, i) { return t + i.proprios; }, 0),
    terceiros: itens.reduce(function (t, i) { return t + i.terceiros; }, 0),
  };
}

/** A competencia tem contagem propria de paletes? */
function competenciaTemPaletes_(mesRef) {
  return paletesDaCompetencia_(mesRef).total > 0;
}

/** Os centros-base: quem TEM o custo a distribuir. */
function centrosBaseDoRateio_() {
  return String(param_('BASE_RATEIO') || '').split(',')
    .map(function (n) { return normalizarCentroCusto_(String(n).trim()); })
    .filter(function (n) { return !!n; });
}

/**
 * Percentual de cada loja a partir dos paletes da competencia.
 *
 * Duas exclusoes, e as duas importam:
 *
 *  - loja marcada "Recebe Rateio = NAO" fica fora, inclusive do DENOMINADOR.
 *    No numerador so, ela comeria uma fatia que ninguem recebe e o rateio
 *    distribuiria menos que o custo inteiro.
 *  - centro que esta em BASE_RATEIO fica fora mesmo que o cadastro diga
 *    "Recebe = SIM". Ele e a ORIGEM do custo: receber a propria fatia e um
 *    circulo. Confiar so no "Recebe" faria o rateio depender de o cadastro
 *    estar certo — e na planilha do usuario esse campo e editado a mao.
 *
 * Nao forca a soma a dar exatamente 100: o rateio da planilha normaliza por
 * Sigma% e fecha com o Resumo de qualquer jeito. Forcar sobra de centavo numa
 * loja escolhida a dedo seria precisao falsa.
 */
function percentuaisDePaletes_(mesRef) {
  const paletes = paletesDaCompetencia_(mesRef);
  if (!paletes.total) {
    return { ok: false, itens: [], total: 0,
      mensagem: 'A competência ' + (paletes.competencia || mesRef) +
        ' não tem paletes informados. Informe a quantidade por loja antes de aplicar no rateio.' };
  }
  const cadastrados = percentuaisDosCentros_();
  const base = centrosBaseDoRateio_();
  const fora = [];
  const dentro = paletes.itens.filter(function (i) {
    const c = cadastrados[i.centro];
    if (base.indexOf(i.centro) !== -1) { fora.push(i.centro + ' (é base do rateio)'); return false; }
    if (!c) { fora.push(i.centro + ' (não está no cadastro de lojas)'); return false; }
    if (!c.recebe) { fora.push(i.centro + ' (Recebe Rateio = NAO)'); return false; }
    return i.paletes > 0;
  });
  const somaDentro = dentro.reduce(function (t, i) { return t + i.paletes; }, 0);
  if (!somaDentro) {
    return { ok: false, itens: [], total: paletes.total, fora: fora,
      mensagem: 'Nenhuma das lojas com paletes recebe rateio. Confira o cadastro de lojas ' +
        'e o parâmetro BASE_RATEIO.' };
  }
  // Toda loja cadastrada que RECEBE entra no resultado, mesmo com zero palete:
  // mandar so as lojas com palete deixaria o percentual ANTIGO da loja que nao
  // enviou nada intacto, e ela continuaria pagando deposito sem receber carga.
  const itens = Object.keys(cadastrados).sort().map(function (centro) {
    const dela = dentro.filter(function (i) { return i.centro === centro; })[0];
    const recebe = cadastrados[centro].recebe && base.indexOf(centro) === -1;
    return {
      centro: centro,
      paletes: dela ? dela.paletes : 0,
      percentual: recebe && dela ? dela.paletes / somaDentro : 0,
      recebe: cadastrados[centro].recebe,
    };
  });
  return { ok: true, itens: itens, total: paletes.total, paletesRateados: somaDentro, fora: fora,
    competencia: paletes.competencia };
}

/**
 * Grava (substituindo) o bloco de percentuais de uma competencia.
 *
 * Reescreve a aba inteira sem as linhas daquele mes e acrescenta as novas no fim.
 * Com 200 centros x 60 meses isso e uma escrita so — bem mais barato que procurar
 * e atualizar linha a linha, e sem o risco de deixar metade do bloco antigo.
 */
function gravarPercentuaisCompetencia_(mesRef, itens, responsavel) {
  exigirExecucaoMutacao_();
  const alvo = normalizarMesReferencia_(mesRef);
  const sheet = aba_(ABAS.RATEIO_MENSAL, true);
  garantirColunas_(sheet, TOTAL_COL_RM);
  garantirCabecalhoAba_(sheet, ABAS.RATEIO_MENSAL);

  const mantidas = lerRateioMensal_().filter(function (l) {
    return normalizarMesReferencia_(l[COL_RM.COMPETENCIA - 1]) !== alvo;
  });
  const agora = new Date();
  const quem = String(responsavel || emailContextoAtual_() || 'sistema');
  const novas = itens.map(function (i) {
    const linha = new Array(TOTAL_COL_RM).fill('');
    linha[COL_RM.COMPETENCIA - 1] = alvo;
    linha[COL_RM.CENTRO - 1] = i.centro;
    linha[COL_RM.PERCENTUAL - 1] = i.percentual; // fracao (0,0383), como a aba Centros
    linha[COL_RM.RECEBE - 1] = i.recebe ? 'SIM' : 'NAO';
    linha[COL_RM.ATUALIZADO - 1] = agora;
    linha[COL_RM.RESPONSAVEL - 1] = quem;
    return linha;
  });

  const todas = mantidas.concat(novas);
  garantirLinhas_(sheet, Math.max(LINHAS_MINIMAS[ABAS.RATEIO_MENSAL], todas.length + 50));
  const ultima = sheet.getLastRow();
  if (ultima >= 2) sheet.getRange(2, 1, ultima - 1, TOTAL_COL_RM).clearContent();
  if (todas.length) {
    sheet.getRange(2, 1, todas.length, TOTAL_COL_RM).setValues(todas);
    sheet.getRange(2, COL_RM.PERCENTUAL, todas.length, 1).setNumberFormat('0.000%');
    sheet.getRange(2, COL_RM.ATUALIZADO, todas.length, 1).setNumberFormat('dd/mm/yyyy HH:mm');
  }
  invalidarCacheRateioMensal_();
  return todas.length;
}

/**
 * Espelha os percentuais de uma competencia na aba Centros de Custo.
 *
 * So faz sentido para a competencia CORRENTE: as formulas da planilha (aba Rateio
 * por Centro, Dashboard, validarSistema_) leem Centros!B e nao sabem de competencia
 * nenhuma. Sem o espelho, a planilha mostraria um rateio e o app mostraria outro.
 */
function espelharPercentuaisNosCentros_(percentuais) {
  exigirExecucaoMutacao_();
  const sheet = aba_(ABAS.CENTROS);
  if (sheet.getLastRow() < 2) return 0;
  const n = sheet.getLastRow() - 1;
  const intervalo = sheet.getRange(2, 1, n, 3);
  const valores = intervalo.getValues();
  let alterados = 0;
  valores.forEach(function (linha) {
    const nome = normalizarCentroCusto_(String(linha[0] || '').trim());
    const novo = nome && percentuais[nome];
    if (!novo) return;
    const recebe = novo.recebe ? 'SIM' : 'NAO';
    if (Number(linha[1]) === novo.percentual && String(linha[2]).toUpperCase() === recebe) return;
    linha[1] = novo.percentual;
    linha[2] = recebe;
    alterados++;
  });
  if (alterados) {
    intervalo.setValues(valores);
    sheet.getRange(2, 2, n, 1).setNumberFormat('0.000%');
    CENTROS_EXEC_CACHE_ = null;
  }
  return alterados;
}

// ---------------------------------------------- geração da base e cache de apuração

const PROP_GERACAO_BASE_ = 'GERACAO_BASE_V4116';
const CACHE_APURACAO_PREFIXO_ = 'APUR_';
const CACHE_APURACAO_SEGUNDOS_ = 21600;   // 6 h; a geração é quem garante a validade
/** O CacheService recusa acima de 100 KB. Abaixo disso para sobrar folga. */
const LIMITE_CACHE_BYTES_ = 90000;

let GERACAO_BASE_EXEC_ = null;
let GERACAO_JA_AVANCADA_ = false;

/**
 * Numero que muda sempre que a base de lancamentos pode ter mudado.
 *
 * Serve de sufixo nas chaves de cache: em vez de sair apagando chave por chave
 * — que o CacheService nem permite, porque nao da para enumerar —, basta a
 * geracao avancar e TODAS as chaves antigas viram inalcancaveis de uma vez.
 */
function geracaoBase_() {
  if (GERACAO_BASE_EXEC_ !== null) return GERACAO_BASE_EXEC_;
  try {
    GERACAO_BASE_EXEC_ = String(
      PropertiesService.getDocumentProperties().getProperty(PROP_GERACAO_BASE_) || '0');
  } catch (e) {
    // Sem a propriedade nao da para saber se a base mudou, entao NAO SE CACHEIA.
    // A primeira versao devolvia 'sem-propriedade-' + Date.now() achando que uma
    // chave unica resolveria; duas chamadas no mesmo milissegundo geram a MESMA
    // chave, e aí o cache volta a valer sem ninguem garantir que a base nao mudou.
    // Alem disso aquilo enchia o cache de chaves inalcancaveis. Devolver nulo e
    // o fracasso seguro: lento, nunca errado.
    console.error('geração da base ilegível; apuração não será cacheada: ' + e.message);
    return null;
  }
  return GERACAO_BASE_EXEC_;
}

/** Avanca a geracao. Idempotente na execucao: 25 invalidacoes, uma escrita so. */
function avancarGeracaoBase_() {
  if (GERACAO_JA_AVANCADA_) return;
  try {
    const props = PropertiesService.getDocumentProperties();
    const nova = String((Number(props.getProperty(PROP_GERACAO_BASE_)) || 0) + 1);
    props.setProperty(PROP_GERACAO_BASE_, nova);
    GERACAO_BASE_EXEC_ = nova;
    GERACAO_JA_AVANCADA_ = true;
  } catch (e) {
    // Nao conseguiu avancar: zera o cache de execucao para a proxima leitura
    // reler a propriedade, em vez de seguir com um numero que pode estar velho.
    GERACAO_BASE_EXEC_ = null;
    console.error('avançar geração da base: ' + e.message);
  }
}

/**
 * Grava no cache dizendo ALTO quando nao consegue.
 *
 * Todos os `cache.put` do sistema estavam em `try {} catch (e) {}` mudo. Se o
 * payload passasse de 100 KB, o cache simplesmente parava de existir: o
 * aquecimento por gatilho viraria inutil e a lentidao voltaria sem nenhum
 * sinal de por que. Um log transforma regressao invisivel em linha de log.
 */
function guardarNoCache_(chave, objeto, segundos, rotulo) {
  let json;
  try { json = JSON.stringify(objeto); }
  catch (e) { console.error('cache ' + rotulo + ': não serializou — ' + e.message); return false; }
  if (json.length > LIMITE_CACHE_BYTES_) {
    console.error('cache ' + rotulo + ': ' + Math.round(json.length / 1024) +
      ' KB passa do limite de ' + Math.round(LIMITE_CACHE_BYTES_ / 1024) +
      ' KB; esta chave deixou de ser cacheada e a tela vai recalcular sempre.');
    return false;
  }
  try { CacheService.getScriptCache().put(chave, json, segundos); return true; }
  catch (e) { console.error('cache ' + rotulo + ': ' + e.message); return false; }
}

/**
 * Custo direto por centro numa competencia qualquer.
 *
 * Para a competencia corrente usa o Resumo ja calculado (barato, vem do cache).
 * Para meses passados RECALCULA com calcularLinhasResumo_, que e funcao pura
 * sobre o periodo — e o que torna o historico util em vez de apenas arquivado.
 *
 * Ressalva honesta, devolvida junto em `aproximado`: o seguro sai do cadastro
 * ATUAL do veiculo, e veiculos excluidos do cadastro nao aparecem.
 * Despesa lancada (combustivel, oficina, IPVA, depreciacao) e exata.
 */
function custoDiretoPorCentro_(mesRef) {
  const alvo = normalizarMesReferencia_(mesRef);
  const corrente = normalizarMesReferencia_(param_('MES_REFERENCIA'));

  function somar(linhas) {
    const direto = {};
    linhas.forEach(function (l) {
      const centro = normalizarCentroCusto_(String(l[R_.CENTRO] || '').trim()) || '(sem centro)';
      direto[centro] = (direto[centro] || 0) + (Number(l[R_.TOTAL]) || 0);
    });
    return direto;
  }

  // Competência aberta: vem do Resumo, que já está calculado e cacheado.
  if (alvo === corrente) {
    return { direto: somar(lerResumo_()), aproximado: false, corrente: corrente, cacheHit: false };
  }

  // Competência passada: recalcular custa uma varredura da base inteira, e o
  // seletor de mês do Rateio e do Orçamento dispara isso a cada troca. O
  // resultado é um mapa de ~30 centros — cabe folgado no cache. A geração no
  // nome da chave garante que uma escrita em qualquer lugar invalida tudo.
  const geracao = geracaoBase_();
  const chave = geracao === null ? null : CACHE_APURACAO_PREFIXO_ + alvo + '_' + geracao;
  if (chave) {
    try {
      const bruto = CacheService.getScriptCache().get(chave);
      if (bruto) {
        return { direto: JSON.parse(bruto), aproximado: true, corrente: corrente, cacheHit: true };
      }
    } catch (e) { console.error('ler apuração do cache: ' + e.message); }
  }

  const direto = somar(calcularLinhasResumo_(periodoDoMes_(alvo)));
  if (chave) guardarNoCache_(chave, direto, CACHE_APURACAO_SEGUNDOS_, 'apuração ' + alvo);
  return { direto: direto, aproximado: true, corrente: corrente, cacheHit: false };
}

/**
 * Nucleo da apuracao do rateio de uma competencia.
 *
 * Extraido de webRateio porque o orcamento precisa EXATAMENTE do mesmo numero:
 * se cada tela somasse o seu, "realizado" e "total do centro" divergiriam e
 * ninguem saberia qual acreditar.
 */
function apurarRateio_(mesRef) {
  const alvo = normalizarMesReferencia_(mesRef || param_('MES_REFERENCIA'));
  const apuracao = custoDiretoPorCentro_(alvo);
  const direto = apuracao.direto;
  const vigente = percentuaisDaCompetencia_(alvo);
  const percentuais = vigente.percentuais;

  const base = String(param_('BASE_RATEIO')).split(',')
    .map(function (n) { return normalizarCentroCusto_(n.trim()); })
    .filter(function (n) { return n; });
  const valorBase = base.reduce(function (soma, nome) { return soma + (direto[nome] || 0); }, 0);

  // Os percentuais herdados da planilha antiga somam 100,001%. Sem normalizar,
  // o rateio distribuiria mais do que existe e nao fecharia com o Resumo.
  const nomes = Object.keys(percentuais).sort();
  const somaPercentual = nomes.reduce(function (s, n) { return s + percentuais[n].percentual; }, 0);
  const fator = somaPercentual > 0 ? 1 / somaPercentual : 0;

  const linhas = nomes.map(function (nome) {
    const percentual = percentuais[nome].percentual;
    const recebe = percentuais[nome].recebe;
    const custoDireto = direto[nome] || 0;
    const rateio = recebe ? valorBase * percentual * fator : 0;
    const distribuido = base.indexOf(nome) !== -1 ? -custoDireto : 0;
    return { centro: nome, direto: custoDireto, percentual: percentual, recebe: recebe,
      rateio: rateio, distribuido: distribuido, total: custoDireto + rateio + distribuido,
      orfao: false };
  });

  // Um veiculo cujo centro nao esta cadastrado sairia da tabela em silencio e o
  // rateio deixaria de fechar com o Resumo. Melhor mostrar a sobra do que esconde-la.
  const orfaos = Object.keys(direto).filter(function (nome) {
    return !percentuais[nome] && direto[nome];
  });
  orfaos.forEach(function (nome) {
    linhas.push({ centro: nome, direto: direto[nome], percentual: 0, recebe: false,
      rateio: 0, distribuido: 0, total: direto[nome], orfao: true });
  });

  linhas.sort(function (a, b) { return b.total - a.total; });

  return { competencia: alvo, linhas: linhas, orfaos: orfaos, valorBase: valorBase,
    somaPercentual: somaPercentual, origemPercentuais: vigente.origem,
    proprio: vigente.proprio, aproximado: apuracao.aproximado,
    cacheHit: apuracao.cacheHit === true };
}

function webRateio(token, mesRef) {
  exigirPerfilToken_(token, PERFIS_ACESSO);
  const a = apurarRateio_(mesRef);

  const avisos = [avisoPercentual_(a.somaPercentual)];
  if (!a.proprio) {
    avisos.push(a.origemPercentuais === 'cadastro'
      ? '⚠ Esta competência ainda não tem percentuais próprios; está usando os da aba ' +
        ABAS.CENTROS + '. Salve na tela de centros para congelá-los aqui.'
      : '⚠ Percentuais herdados de ' + a.origemPercentuais + ' — esta competência ainda não ' +
        'tem os seus. Salve na tela de centros para congelá-los.');
  }
  if (a.aproximado) {
    avisos.push('Competência encerrada, ' +
      (a.cacheHit ? 'lida do cache' : 'recalculada a partir dos lançamentos') +
      '. O seguro usa o cadastro atual do veículo.');
  }
  if (a.orfaos.length) {
    avisos.push('⚠ ' + a.orfaos.length + ' centro(s) de custo aparecem nos veículos mas ' +
      'não estão cadastrados: ' + a.orfaos.join(', ') + '.');
  }

  const linhas = a.linhas.map(function (l) {
    return [l.centro + (l.orfao ? '  ⚠ não cadastrado' : ''), l.direto,
      l.percentual * 100, l.rateio, l.distribuido, l.total];
  });

  return {
    competencia: a.competencia,
    competencias: competenciasDisponiveis_(),
    origemPercentuais: a.origemPercentuais,
    colunas: [col_('Centro de Custo'), col_('Custo Direto', 'moeda'), col_('% Rateio', 'decimal'),
      col_('Rateio Recebido', 'moeda'), col_('Distribuído', 'moeda'), col_('TOTAL', 'moeda')],
    linhas: linhas,
    totais: [null,
      linhas.reduce(function (s, l) { return s + l[1]; }, 0), null,
      linhas.reduce(function (s, l) { return s + l[3]; }, 0),
      linhas.reduce(function (s, l) { return s + l[4]; }, 0),
      linhas.reduce(function (s, l) { return s + l[5]; }, 0)],
    mensagem: avisos.filter(function (x) { return x; }).join(' '),
  };
}

/** Competencias que o usuario pode escolher: as fechadas, as com rateio e a corrente. */
/**
 * As competencias para as quais o documento do fechamento SAI.
 *
 * A aberta, mais as que tem fotografia gravada. Oferecer na tela um mes sem
 * fotografia so para ele falhar no clique e desperdicar o tempo de quem pediu.
 */
function competenciasComDocumentoFechamento_() {
  const aberta = normalizarMesReferencia_(param_('MES_REFERENCIA'));
  const saida = [aberta];
  ss_().getSheets().forEach(function (f) {
    const m = /^Fechado (\d{4}-\d{2})$/.exec(f.getName());
    if (m && m[1] !== aberta) saida.push(m[1]);
  });
  return saida.filter(function (m, i, a) { return a.indexOf(m) === i; }).sort().reverse();
}

function competenciasDisponiveis_() {
  const vistos = {};
  const corrente = normalizarMesReferencia_(param_('MES_REFERENCIA'));
  vistos[corrente] = true;
  competenciasComRateio_().forEach(function (m) { vistos[m] = true; });
  const hist = ss_().getSheetByName(ABAS.HISTORICO);
  if (hist && hist.getLastRow() >= 2) {
    hist.getRange(2, 1, hist.getLastRow() - 1, 1).getValues().forEach(function (l) {
      const m = String(l[0] || '').trim();
      if (/^\d{4}-\d{2}$/.test(m)) vistos[m] = true;
    });
  }
  return Object.keys(vistos).sort().reverse();
}

/**
 * Lista de centros para edicao, com o percentual VIGENTE na competencia pedida.
 *
 * A tela era so leitura e mandava "edite na planilha". Como o ajuste e mensal e
 * rotineiro, ele passou a caber aqui — ver webSalvarRateioLote.
 */
function webCentros(token, mesRef) {
  exigirPerfilToken_(token, PERFIS_ACESSO);
  const corrente = normalizarMesReferencia_(param_('MES_REFERENCIA'));
  const alvo = normalizarMesReferencia_(mesRef || corrente);
  const vigente = percentuaisDaCompetencia_(alvo);
  const percentuais = vigente.percentuais;
  // A aba Centros define QUEM existe; a competencia define QUANTO. Um centro
  // cadastrado depois do mes herdado apareceria zerado e passaria despercebido.
  const cadastrados = percentuaisDosCentros_();
  const nomes = Object.keys(cadastrados).concat(Object.keys(percentuais))
    .filter(function (n, i, a) { return a.indexOf(n) === i; })
    .sort();

  const itens = nomes.map(function (nome) {
    const p = percentuais[nome] || cadastrados[nome] || { percentual: 0, recebe: true };
    return { centro: nome, percentual: p.percentual * 100, recebe: p.recebe,
      novo: !percentuais[nome],
      // Nao e por competencia, como o percentual: a loja abastece ou nao
      // abastece, hoje. Vai junto para a tela nao precisar de outra ida.
      combustivel: centroPermiteCombustivel_(nome) };
  });
  const soma = itens.reduce(function (s, i) { return s + i.percentual; }, 0);

  return {
    competencia: alvo,
    competencias: competenciasDisponiveis_(),
    corrente: corrente,
    editavel: alvo >= corrente,
    origem: vigente.origem,
    proprio: vigente.proprio,
    itens: itens,
    soma: soma,
    colunas: [col_('Centro de Custo'), col_('% Rateio', 'decimal'), col_('Recebe Rateio')],
    linhas: itens.map(function (i) { return [i.centro, i.percentual, i.recebe ? 'SIM' : 'NAO']; }),
    totais: [null, soma, null],
  };
}

const LIMITE_NOME_CENTRO_ = 60;

/**
 * Nome de loja aceito pelo cadastro. Devolve { nome } ou { erro }.
 *
 * O nome e CHAVE: ele aparece no cadastro do veiculo, no snapshot de cada
 * lancamento, no bloco de percentual da competencia e no parametro
 * BASE_RATEIO. Dois nomes que so diferem por espaco ou maiuscula viram duas
 * lojas na tela e uma soma de rateio que nao fecha — sem erro nenhum.
 */
function validarNomeCentro_(bruto) {
  const nome = normalizarCentroCusto_(String(bruto == null ? '' : bruto).replace(/\s+/g, ' ').trim());
  if (!nome) return { erro: 'Escreva o nome da loja.' };
  if (nome.length > LIMITE_NOME_CENTRO_) {
    return { erro: 'O nome da loja tem no máximo ' + LIMITE_NOME_CENTRO_ + ' caracteres.' };
  }
  if (/[,;]/.test(nome)) {
    // BASE_RATEIO guarda os centros-base separados por virgula: uma virgula
    // no nome partiria o parametro em dois centros inexistentes.
    return { erro: 'O nome da loja não pode ter vírgula nem ponto e vírgula.' };
  }
  return { nome: nome };
}

/** A loja ja existe no cadastro? Compara sem acento e sem maiuscula. */
function centroJaCadastrado_(nome) {
  const chave = chaveCentro_(nome);
  return listaCentros_().filter(function (c) { return chaveCentro_(c) === chave; })[0] || null;
}

function chaveCentro_(valor) {
  return String(valor == null ? '' : valor).normalize('NFD')
    .replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
}

/** Lancamentos de uma loja, separados entre periodo aberto e fechado. */
function lancamentosDoCentro_(nome) {
  const chave = chaveCentro_(nome);
  const inicio = periodoAtual_().inicio;
  const abertos = [], fechados = [];
  lerLancamentos_().forEach(function (l, i) {
    if (chaveCentro_(l[L_.CENTRO]) !== chave) return;
    const data = l[L_.DATA];
    if (Object.prototype.toString.call(data) === '[object Date]' && data >= inicio) abertos.push(i + 2);
    else fechados.push(i + 2);
  });
  return { abertos: abertos, fechados: fechados };
}

/** Veiculos do cadastro que apontam para a loja. Devolve as linhas da aba. */
function veiculosDoCentro_(nome) {
  const chave = chaveCentro_(nome);
  const linhas = [];
  dadosVeiculosExecucao_().forEach(function (v, i) {
    if (chaveCentro_(v[COL_VEIC.CENTRO - 1]) === chave) linhas.push(i + 2);
  });
  return linhas;
}

function centroEstaNaBaseDeRateio_(nome) {
  const chave = chaveCentro_(nome);
  return String(param_('BASE_RATEIO')).split(',').some(function (n) {
    return chaveCentro_(n) === chave;
  });
}

/** Cria a loja na aba Centros, com 0% e recebendo rateio. */
function criarCentro_(nomeBruto) {
  exigirExecucaoMutacao_();
  const v = validarNomeCentro_(nomeBruto);
  if (v.erro) return { ok: false, mensagem: v.erro };
  const existente = centroJaCadastrado_(v.nome);
  if (existente) {
    return { ok: false, mensagem: 'A loja "' + existente + '" já está cadastrada.' };
  }
  const sheet = aba_(ABAS.CENTROS);
  const linha = Math.max(sheet.getLastRow() + 1, 2);
  garantirLinhas_(sheet, linha);
  sheet.getRange(linha, 1, 1, TOTAL_COL_CENTRO).setValues([[v.nome, 0, 'SIM',
    centroSemCombustivelPorPadrao_(v.nome) ? 'NAO' : 'SIM']]);
  sheet.getRange(linha, 2).setNumberFormat('0.000%');
  CENTROS_EXEC_CACHE_ = null;
  invalidarCacheInicio_();
  registrarLog_('Criar loja', v.nome);
  return { ok: true, centro: v.nome, mensagem: 'Loja "' + v.nome + '" cadastrada com 0% de rateio. ' +
    'Defina o percentual na tabela abaixo e salve.' };
}

/**
 * Renomeia a loja em TODOS os lugares onde o nome e chave.
 *
 * Sao quatro: a aba Centros, o cadastro de Veiculos, o snapshot de centro dos
 * lancamentos do periodo aberto e os blocos de percentual das competencias
 * ainda abertas. Esquecer um deles nao da erro: cria uma segunda loja
 * fantasma, com parte dos veiculos ou parte do rateio.
 *
 * Lancamento de periodo fechado NAO e tocado — e historico lacrado, igual ao
 * que impede excluir um veiculo com passado. Por isso a loja com historico
 * nao pode ser renomeada: metade dos registros ficaria com o nome velho.
 */
function renomearCentro_(deBruto, paraBruto) {
  exigirExecucaoMutacao_();
  const origem = centroJaCadastrado_(normalizarCentroCusto_(String(deBruto || '').trim()));
  if (!origem) return { ok: false, mensagem: 'Loja não encontrada: ' + deBruto + '.' };
  const v = validarNomeCentro_(paraBruto);
  if (v.erro) return { ok: false, mensagem: v.erro };
  if (chaveCentro_(v.nome) === chaveCentro_(origem) && v.nome === origem) {
    return { ok: false, mensagem: 'O nome novo é igual ao atual.' };
  }
  const colisao = centroJaCadastrado_(v.nome);
  if (colisao && chaveCentro_(colisao) !== chaveCentro_(origem)) {
    return { ok: false, mensagem: 'Já existe a loja "' + colisao + '".' };
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) {
    return { ok: false, mensagem: 'Outra operação está em andamento. Tente novamente.' };
  }
  try {
    const lanc = lancamentosDoCentro_(origem);
    if (lanc.fechados.length) {
      return { ok: false, temHistorico: true, mensagem: 'A loja "' + origem + '" tem ' +
        lanc.fechados.length + ' lançamento(s) em períodos já fechados. Esses registros são ' +
        'histórico lacrado e ficariam com o nome antigo, criando duas lojas na mesma frota. ' +
        'Cadastre a loja nova, troque o centro de custo dos veículos e deixe a antiga sem uso.' };
    }

    // Uma leitura e uma escrita por aba, em bloco. Escrita celula a celula
    // dentro de laco e o custo mais caro do Apps Script, e aqui o laco anda
    // sobre a frota inteira: `conferir_desempenho.js` reprova quem volta a
    // fazer isso.
    trocarNaColuna_(aba_(ABAS.CENTROS), 1, dadosCentrosExecucao_().length, origem, v.nome);
    const veiculos = veiculosDoCentro_(origem);
    trocarNaColuna_(aba_(ABAS.VEICULOS), COL_VEIC.CENTRO,
      dadosVeiculosExecucao_().length, origem, v.nome);
    trocarNaColuna_(aba_(ABAS.LANCAMENTOS), COL_LANC.CENTRO,
      quantidadeLancamentosReais_(), origem, v.nome, lanc.abertos);

    // O bloco de percentual da competencia encerrada NAO muda: e historico.
    // E as linhas das outras lojas ficam como estao — regravar a competencia
    // inteira carimbaria data e responsavel em quem nao foi tocado.
    const corrente = normalizarMesReferencia_(param_('MES_REFERENCIA'));
    const rm = aba_(ABAS.RATEIO_MENSAL, true);
    const linhasRm = lerRateioMensal_().length;
    const blocos = {};
    if (linhasRm) {
      const coluna = rm.getRange(2, COL_RM.CENTRO, linhasRm, 1).getValues();
      const comps = rm.getRange(2, COL_RM.COMPETENCIA, linhasRm, 1).getValues();
      let mudou = false;
      for (let i = 0; i < linhasRm; i++) {
        const comp = normalizarMesReferencia_(comps[i][0]);
        if (comp < corrente) continue;
        if (chaveCentro_(coluna[i][0]) !== chaveCentro_(origem)) continue;
        coluna[i][0] = v.nome;
        blocos[comp] = true;
        mudou = true;
      }
      if (mudou) rm.getRange(2, COL_RM.CENTRO, linhasRm, 1).setValues(coluna);
    }

    let base = '';
    if (centroEstaNaBaseDeRateio_(origem)) {
      base = String(param_('BASE_RATEIO')).split(',')
        .map(function (n) { return chaveCentro_(n) === chaveCentro_(origem) ? v.nome : n.trim(); })
        .filter(function (n) { return n; }).join(',');
      gravarParam_('BASE_RATEIO', base);
    }

    CENTROS_EXEC_CACHE_ = null;
    VEICULOS_EXEC_CACHE_ = null;
    invalidarCacheLancamentos_();
    RATEIO_MENSAL_EXEC_CACHE_ = null;
    invalidarCacheInicio_();
    registrarLog_('Renomear loja', origem + ' → ' + v.nome + ' • ' + veiculos.length +
      ' veículo(s), ' + lanc.abertos.length + ' lançamento(s) do período aberto, ' +
      Object.keys(blocos).length + ' competência(s)' + (base ? ', base de rateio' : ''));
    return { ok: true, centro: v.nome, mensagem: 'Loja "' + origem + '" renomeada para "' + v.nome +
      '". Atualizados: ' + veiculos.length + ' veículo(s), ' + lanc.abertos.length +
      ' lançamento(s) do período aberto e ' + Object.keys(blocos).length + ' competência(s) de rateio.' +
      (base ? ' A base de rateio também foi ajustada.' : '') +
      ' Rode "Atualizar relatórios" para o Resumo acompanhar.' };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Troca um nome de centro numa coluna inteira, numa leitura e uma escrita.
 *
 * `linhasPermitidas` limita a troca a linhas especificas (os lancamentos do
 * periodo aberto); sem ela, troca em todas que casarem. Hoje a guarda do
 * lacre ja impede que exista linha fechada quando se chega aqui — o filtro e
 * a segunda tranca: se um dia a guarda afrouxar, o historico continua
 * intocado em vez de ser reescrito em silencio.
 */
function trocarNaColuna_(sheet, coluna, quantidade, de, para, linhasPermitidas) {
  if (!sheet || quantidade < 1) return 0;
  const permitidas = linhasPermitidas
    ? linhasPermitidas.reduce(function (m, n) { m['#' + n] = true; return m; }, {})
    : null;
  const valores = sheet.getRange(2, coluna, quantidade, 1).getValues();
  const chave = chaveCentro_(de);
  let trocadas = 0;
  for (let i = 0; i < quantidade; i++) {
    if (permitidas && !permitidas['#' + (i + 2)]) continue;
    if (chaveCentro_(valores[i][0]) !== chave) continue;
    valores[i][0] = para;
    trocadas++;
  }
  if (trocadas) sheet.getRange(2, coluna, quantidade, 1).setValues(valores);
  return trocadas;
}

/**
 * Exclui a loja do cadastro — so quando nada aponta para ela.
 *
 * Nao ha "excluir em cascata" aqui de proposito: apagar a loja de um veiculo
 * ou de um lancamento deixaria o custo sem dono, e o rateio passaria a
 * distribuir sobre uma base diferente da do mes anterior sem ninguem pedir.
 */
function excluirCentro_(nomeBruto) {
  exigirExecucaoMutacao_();
  const alvo = centroJaCadastrado_(normalizarCentroCusto_(String(nomeBruto || '').trim()));
  if (!alvo) return { ok: false, mensagem: 'Loja não encontrada: ' + nomeBruto + '.' };
  if (chaveCentro_(alvo) === chaveCentro_(CENTRO_ADM_CENTRAL_)) {
    return { ok: false, mensagem: 'A loja "' + CENTRO_ADM_CENTRAL_ + '" é do próprio sistema e ' +
      'não pode ser excluída.' };
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) {
    return { ok: false, mensagem: 'Outra operação está em andamento. Tente novamente.' };
  }
  try {
    const veiculos = veiculosDoCentro_(alvo);
    if (veiculos.length) {
      return { ok: false, emUso: true, mensagem: 'A loja "' + alvo + '" é o centro de custo de ' +
        veiculos.length + ' veículo(s). Troque o centro deles antes de excluí-la.' };
    }
    const lanc = lancamentosDoCentro_(alvo);
    const total = lanc.abertos.length + lanc.fechados.length;
    if (total) {
      return { ok: false, emUso: true, mensagem: 'A loja "' + alvo + '" aparece em ' + total +
        ' lançamento(s). Esses registros ficariam com um centro de custo que não existe mais.' };
    }
    if (centroEstaNaBaseDeRateio_(alvo)) {
      return { ok: false, emUso: true, mensagem: 'A loja "' + alvo + '" é base do rateio ' +
        '(parâmetro BASE_RATEIO). Tire-a da base antes de excluí-la.' };
    }

    const sheet = aba_(ABAS.CENTROS);
    let removidas = 0;
    const linhas = dadosCentrosExecucao_();
    for (let i = linhas.length - 1; i >= 0; i--) {
      if (chaveCentro_(linhas[i][0]) === chaveCentro_(alvo)) { sheet.deleteRow(i + 2); removidas++; }
    }
    if (!removidas) return { ok: false, mensagem: 'Loja não encontrada na aba ' + ABAS.CENTROS + '.' };
    garantirLinhas_(sheet, LINHAS_MINIMAS[ABAS.CENTROS] || 2);

    CENTROS_EXEC_CACHE_ = null;
    invalidarCacheInicio_();
    registrarLog_('Excluir loja', alvo);
    return { ok: true, mensagem: 'Loja "' + alvo + '" excluída do cadastro. Os percentuais dela ' +
      'nas competências já encerradas continuam no histórico.' };
  } finally {
    lock.releaseLock();
  }
}

function webCriarCentro(token, nome) {
  autorizarContextoWeb_(token, 'ADMIN');
  return criarCentro_(nome);
}

function webRenomearCentro(token, de, para) {
  autorizarContextoWeb_(token, 'ADMIN');
  return renomearCentro_(de, para);
}

function webExcluirCentro(token, nome) {
  autorizarContextoWeb_(token, 'ADMIN');
  return excluirCentro_(nome);
}

/**
 * Grava de uma vez todos os percentuais editados na tela.
 *
 * Em lote de proposito: o ajuste mensal mexe em varias lojas ao mesmo tempo, e
 * salvar uma a uma deixaria a base num estado intermediario em que a soma nao
 * fecha — exatamente o estado que o aviso de 100% existe para denunciar.
 *
 * O percentual chega em % (3,83) e e gravado como fracao (0,0383), que e o que a
 * coluna guarda e o que o rateio soma. Gravar 3,83 ali faria o centro receber
 * trezentas e oitenta e tres vezes a base.
 */
/** Grava (substituindo) o bloco de paletes de uma competencia. */
function gravarPaletesCompetencia_(mesRef, itens, responsavel) {
  exigirExecucaoMutacao_();
  const alvo = normalizarMesReferencia_(mesRef);
  const sheet = aba_(ABAS.PALETES_MENSAL, true);
  garantirColunas_(sheet, TOTAL_COL_PM);
  garantirCabecalhoAba_(sheet, ABAS.PALETES_MENSAL);

  const mantidas = lerPaletesMensal_().filter(function (l) {
    let m = '';
    try { m = normalizarMesReferencia_(l[COL_PM.COMPETENCIA - 1]); } catch (e) { return true; }
    return m !== alvo;
  });
  const agora = new Date();
  const quem = String(responsavel || emailContextoAtual_() || 'sistema');
  const novas = itens.map(function (i) {
    const linha = new Array(TOTAL_COL_PM).fill('');
    linha[COL_PM.COMPETENCIA - 1] = alvo;
    linha[COL_PM.CENTRO - 1] = i.centro;
    linha[COL_PM.PALETES - 1] = Number(i.paletes) || 0;
    linha[COL_PM.ATUALIZADO - 1] = agora;
    linha[COL_PM.RESPONSAVEL - 1] = quem;
    // Sem medicao propria, o total responde pela frota propria: e o que a
    // colagem simples informa. Inventar zero em "terceiros" seria afirmar que
    // nao houve terceiro, e isso ninguem mediu.
    linha[COL_PM.PROPRIOS - 1] = i.proprios === undefined || i.proprios === null
      ? (Number(i.paletes) || 0) : (Number(i.proprios) || 0);
    linha[COL_PM.TERCEIROS - 1] = Number(i.terceiros) || 0;
    linha[COL_PM.VIAGENS - 1] = Number(i.viagens) || 0;
    linha[COL_PM.KM - 1] = Number(i.km) || 0;
    return linha;
  });

  const todas = mantidas.concat(novas);
  garantirLinhas_(sheet, Math.max(LINHAS_MINIMAS[ABAS.PALETES_MENSAL], todas.length + 50));
  const ultima = sheet.getLastRow();
  if (ultima >= 2) sheet.getRange(2, 1, ultima - 1, TOTAL_COL_PM).clearContent();
  if (todas.length) {
    sheet.getRange(2, 1, todas.length, TOTAL_COL_PM).setValues(todas);
    sheet.getRange(2, COL_PM.PALETES, todas.length, 1).setNumberFormat('#,##0');
    sheet.getRange(2, COL_PM.PROPRIOS, todas.length, 4).setNumberFormat('#,##0');
    sheet.getRange(2, COL_PM.ATUALIZADO, todas.length, 1).setNumberFormat('dd/mm/yyyy HH:mm');
    // Competencia como TEXTO: sem isto o Sheets le "2026-12" como data e guarda
    // um Date. A leitura normaliza, mas gravar texto como texto evita na origem.
    sheet.getRange(2, COL_PM.COMPETENCIA, todas.length, 1).setNumberFormat('@');
  }
  invalidarCachePaletesMensal_();
  return novas.length;
}

/**
 * Le a colagem de paletes: uma loja e uma quantidade por linha.
 *
 * Nao grava nada. A tela mostra o total para ser conferido contra o romaneio
 * antes de confirmar — e o total de paletes e exatamente o tipo de numero que o
 * operador sabe de cabeca, entao conferir custa nada e pega tudo.
 */
function analisarImportacaoPaletes_(texto) {
  const cadastrados = percentuaisDosCentros_();
  const itens = [];
  const semCadastro = [];
  const ignoradas = [];
  const vistos = {};
  String(texto == null ? '' : texto).split(/\r?\n/).forEach(function (bruta) {
    const linha = String(bruta || '').trim();
    if (!linha) return;
    // Aceita TAB (colagem de planilha) e ponto e virgula. A virgula nao serve
    // como separador: ela e separador DECIMAL em pt-BR, e "Loja 08,50" seria
    // partido no lugar errado.
    const partes = linha.split(/\t|;/).map(function (c) { return String(c).trim(); });
    if (partes.length < 2) { ignoradas.push(linha); return; }
    const nome = normalizarCentroCusto_(partes[0].replace(/\s+/g, ' '));
    const qtd = valorImportadoParaNumero_(partes[partes.length - 1]);
    if (!nome || qtd === null || !(qtd >= 0)) { ignoradas.push(linha); return; }
    if (!cadastrados[nome]) { semCadastro.push(nome); return; }
    if (vistos[nome] !== undefined) {
      // Duas linhas da mesma loja SOMAM: quem envia em dois romaneios cola duas
      // linhas, e pegar uma so perderia metade da carga dela.
      itens[vistos[nome]].paletes += qtd;
      return;
    }
    vistos[nome] = itens.length;
    itens.push({ centro: nome, paletes: qtd });
  });
  return {
    itens: itens,
    quantidade: itens.length,
    total: itens.reduce(function (t, i) { return t + i.paletes; }, 0),
    semCadastro: semCadastro.filter(function (n, i, a) { return a.indexOf(n) === i; }),
    ignoradas: ignoradas,
  };
}

/** Teto de linhas lidas da planilha de origem. Romaneio nao tem 5.000 lojas. */
const LIMITE_LINHAS_PLANILHA_PALETES_ = 5000;

/**
 * Acha a coluna da loja e a da quantidade pelo CABECALHO.
 *
 * Um romaneio de WMS vem com dez colunas e o cabecalho nem sempre na linha 1.
 * Exigir "coluna A e coluna B" obrigaria o usuario a editar o arquivo antes —
 * e arquivo editado a mao antes de importar e onde entra o erro que ninguem ve.
 *
 * As duas colunas tem de estar na MESMA linha. Achar "loja" na linha 2 e
 * "paletes" na linha 7 nao e um cabecalho: e coincidencia, e seguir com isso
 * leria duas colunas que nao se correspondem.
 */
function colunasDePaletes_(valores) {
  const reLoja = /\b(loja|centro|destino|filial|unidade|cliente)\b/i;
  const reQtd = /(palete|pallet|quantidade|\bqtde?\b|\bqt\b|volume)/i;
  const ate = Math.min(valores.length, 15);
  for (let i = 0; i < ate; i++) {
    let loja = -1, qtd = -1;
    for (let j = 0; j < valores[i].length; j++) {
      const texto = String(valores[i][j] == null ? '' : valores[i][j]).trim();
      if (!texto) continue;
      if (loja === -1 && reLoja.test(texto)) loja = j;
      else if (qtd === -1 && reQtd.test(texto)) qtd = j;
    }
    if (loja !== -1 && qtd !== -1) {
      return { loja: loja, qtd: qtd, cabecalho: i, detectado: true,
        rotuloLoja: String(valores[i][loja]).trim(), rotuloQtd: String(valores[i][qtd]).trim() };
    }
  }
  // Sem cabecalho reconhecido: A e B, e a previa DIZ que foi palpite.
  return { loja: 0, qtd: 1, cabecalho: -1, detectado: false, rotuloLoja: '', rotuloQtd: '' };
}

/**
 * Quantidade de uma celula.
 *
 * Celula que JA e numero vem como numero — sem passar pela heuristica de
 * separador decimal. Ela existe para TEXTO colado, e aplicada a um numero de
 * verdade ela erra: 1.234 gravado como numero viraria 1234, porque tres casas
 * depois do ponto parecem separador de milhar.
 */
function quantidadeDeCelula_(celula) {
  if (typeof celula === 'number') return isFinite(celula) ? celula : null;
  return valorImportadoParaNumero_(celula);
}

/** Linha de total/subtotal, que nao e loja. */
function ehLinhaDeTotal_(texto) {
  return /^(total|totais|soma|subtotal|geral|total\s+geral)\b/i.test(String(texto || '').trim());
}

/** Texto comparavel: sem acento, sem maiuscula, espacos colapsados. */
function chaveTextoSimples_(valor) {
  return String(valor == null ? '' : valor).normalize('NFD')
    .replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Converte o codigo de loja do arquivo no nome do centro de custo.
 *
 * O arquivo identifica a loja por CODIGO (L01, CB08) e o cadastro por NOME
 * ("Loja 01", "COMBO 08"). A coluna de nome do arquivo nao serve de chave: ela
 * traz "Loja 1" e "CB8", que nao casam com "Loja 01" nem com "COMBO 08".
 *
 * A regra e do arquivo do usuario, nao uma lei do sistema — por isso tenta
 * varias formas e, se nenhuma casar, devolve null para a loja aparecer na lista
 * de recusadas, em vez de ser adivinhada.
 */
function centroDoCodigoDeLoja_(codigo, nomeNoArquivo, cadastrados) {
  const porChave = {};
  Object.keys(cadastrados || {}).forEach(function (nome) { porChave[chaveCentro_(nome)] = nome; });

  const candidatos = [];
  const bruto = String(codigo == null ? '' : codigo).trim();
  const m = /^(L|CB)\s*0*(\d{1,3})$/i.exec(bruto);
  if (m) {
    const n = ('0' + m[2]).slice(-2);
    candidatos.push((m[1].toUpperCase() === 'L' ? 'Loja ' : 'COMBO ') + n);
  }
  if (bruto) candidatos.push(bruto);
  if (nomeNoArquivo) candidatos.push(String(nomeNoArquivo).trim());

  for (let i = 0; i < candidatos.length; i++) {
    const achado = porChave[chaveCentro_(candidatos[i])];
    if (achado) return achado;
  }
  return null;
}

/**
 * O layout "uma linha por loja, colunas nomeadas" — o do arquivo do usuario.
 *
 * Ele tem o que a colagem simples nao tem: paletes da frota PROPRIA e de
 * TERCEIROS separados, viagens e KM. Ler so uma coluna de total jogaria fora
 * justamente a separacao que ele quer para comparar frota propria com a
 * transportadora.
 *
 * Devolve null quando o cabecalho nao e este — e ai quem chama cai no leitor
 * simples de duas colunas.
 */
function lerLayoutViagensPorLoja_(valores) {
  const ate = Math.min(valores.length, 12);
  for (let i = 0; i < ate; i++) {
    const mapa = {};
    for (let j = 0; j < valores[i].length; j++) {
      const chave = chaveTextoSimples_(valores[i][j]);
      if (chave && mapa[chave] === undefined) mapa[chave] = j;
    }
    const codigo = mapa['codigo'];
    const total = mapa['paletes total'];
    // Exige CODIGO e PALETES TOTAL na MESMA linha. Qualquer um dos dois
    // sozinho e coincidencia, e seguir com isso leria colunas que nao se
    // correspondem.
    if (codigo === undefined || total === undefined) continue;
    return {
      cabecalho: i,
      codigo: codigo,
      total: total,
      nome: mapa['loja'],
      proprios: mapa['paletes propria'],
      terceiros: mapa['paletes vieira'] !== undefined ? mapa['paletes vieira'] : mapa['paletes terceiros'],
      viagens: mapa['viagens contadas total'] !== undefined
        ? mapa['viagens contadas total'] : mapa['viagens'],
      km: mapa['km total'],
    };
  }
  return null;
}

/**
 * Escolhe a aba a ler quando o usuario nao informa uma.
 *
 * A PRIMEIRA aba do arquivo dele e um layout lado a lado com seis blocos, que
 * nenhum leitor entende; a aba util esta no fim. Pegar "a primeira" leria o
 * arquivo errado em silencio, que e o pior desfecho possivel numa importacao.
 */
function escolherAbaPaletes_(origem) {
  const folhas = origem.getSheets();
  for (let i = 0; i < folhas.length; i++) {
    const f = folhas[i];
    const ultima = Math.min(f.getLastRow(), 12);
    if (ultima < 1) continue;
    const amostra = f.getRange(1, 1, ultima, Math.max(f.getLastColumn(), 2)).getValues();
    if (lerLayoutViagensPorLoja_(amostra)) return f;
  }
  return folhas[0];
}

/**
 * Le os paletes de OUTRA planilha do Drive. Nao grava nada.
 *
 * Mesmo caminho do "Importar MAPA antigo": o arquivo vai para o Drive
 * convertido em Planilha Google e o usuario cola o link. Melhor que upload pelo
 * navegador — sem limite de tamanho da pagina, e fica registrado qual arquivo
 * foi usado.
 */
function lerPlanilhaPaletes_(link, nomeAba) {
  const id = extrairIdPlanilha_(link);
  if (!id) {
    return { ok: false, mensagem: 'Não consegui identificar a planilha nesse link. ' +
      'Cole o endereço completo do Drive, ou só o ID.' };
  }
  let origem;
  try { origem = SpreadsheetApp.openById(id); }
  catch (e) {
    return { ok: false, mensagem: 'Não consegui abrir essa planilha: ' + e.message +
      ' Confira se ela está no Drive, convertida para Planilhas Google, e se você tem acesso.' };
  }
  const abas = origem.getSheets().map(function (a) { return a.getName(); });
  const sheet = nomeAba ? origem.getSheetByName(nomeAba) : escolherAbaPaletes_(origem);
  if (!sheet) {
    return { ok: false, abas: abas,
      mensagem: 'A planilha não tem aba chamada "' + nomeAba + '". Abas disponíveis: ' +
        abas.join(', ') + '.' };
  }
  const ultima = Math.min(sheet.getLastRow(), LIMITE_LINHAS_PLANILHA_PALETES_);
  if (ultima < 1) {
    return { ok: false, abas: abas, aba: sheet.getName(),
      mensagem: 'A aba "' + sheet.getName() + '" está vazia.' };
  }
  const valores = sheet.getRange(1, 1, ultima, Math.max(sheet.getLastColumn(), 2)).getValues();
  const rico = lerLayoutViagensPorLoja_(valores);
  const col = rico ? null : colunasDePaletes_(valores);

  const cadastrados = percentuaisDosCentros_();
  const itens = [];
  const vistos = {};
  const semCadastro = [];
  const ignoradas = [];
  const inicio = (rico ? rico.cabecalho : col.cabecalho) + 1;
  function numeroDa(linha, indice) {
    if (indice === undefined || indice === null) return 0;
    const n = quantidadeDeCelula_(linha[indice]);
    return n === null ? 0 : n;
  }
  for (let i = inicio; i < valores.length; i++) {
    const linha = valores[i];
    const bruto = String(linha[rico ? rico.codigo : col.loja] == null
      ? '' : linha[rico ? rico.codigo : col.loja]).trim();
    const rotulo = rico && rico.nome !== undefined ? String(linha[rico.nome] || '').trim() : bruto;
    if (!bruto && !rotulo) continue;
    if (ehLinhaDeTotal_(bruto) || ehLinhaDeTotal_(rotulo)) continue;
    const qtd = quantidadeDeCelula_(linha[rico ? rico.total : col.qtd]);
    if (qtd === null || !(qtd >= 0)) { ignoradas.push(rotulo || bruto); continue; }
    const nome = rico
      ? centroDoCodigoDeLoja_(bruto, rotulo, cadastrados)
      : (cadastrados[normalizarCentroCusto_(bruto.replace(/\s+/g, ' '))]
        ? normalizarCentroCusto_(bruto.replace(/\s+/g, ' ')) : null);
    if (!nome) { semCadastro.push(rotulo || bruto); continue; }
    const dados = {
      centro: nome,
      paletes: qtd,
      proprios: rico ? numeroDa(linha, rico.proprios) : qtd,
      terceiros: rico ? numeroDa(linha, rico.terceiros) : 0,
      viagens: rico ? numeroDa(linha, rico.viagens) : 0,
      km: rico ? numeroDa(linha, rico.km) : 0,
    };
    // A mesma loja em varias linhas SOMA: romaneio por viagem traz a loja uma
    // vez por viagem, e pegar so a primeira perderia o resto da carga dela.
    if (vistos[nome] !== undefined) {
      const alvo = itens[vistos[nome]];
      ['paletes', 'proprios', 'terceiros', 'viagens', 'km'].forEach(function (c) {
        alvo[c] += dados[c];
      });
      continue;
    }
    vistos[nome] = itens.length;
    itens.push(dados);
  }
  return {
    ok: true,
    id: id,
    abas: abas,
    aba: sheet.getName(),
    linhasLidas: valores.length,
    truncada: sheet.getLastRow() > LIMITE_LINHAS_PLANILHA_PALETES_,
    layout: rico ? 'viagens-por-loja' : 'duas-colunas',
    colunas: rico
      ? { detectado: true, rotuloLoja: 'Código', rotuloQtd: 'Paletes total', cabecalho: rico.cabecalho }
      : col,
    proprios: itens.reduce(function (t, i) { return t + i.proprios; }, 0),
    terceiros: itens.reduce(function (t, i) { return t + i.terceiros; }, 0),
    itens: itens,
    quantidade: itens.length,
    total: itens.reduce(function (t, i) { return t + i.paletes; }, 0),
    semCadastro: semCadastro.filter(function (n, i, a) { return a.indexOf(n) === i; }),
    ignoradas: ignoradas.slice(0, 30),
    totalIgnoradas: ignoradas.length,
  };
}

/**
 * Primeiro passo: le e devolve o que SERIA gravado.
 *
 * A colagem dispensa previa porque o usuario ve o que colou. Um arquivo, nao:
 * ele nao sabe qual coluna o sistema leu nem quantas linhas entenderam. Sem a
 * previa, a deteccao de coluna erraria calada e o rateio inteiro sairia errado
 * a partir de um numero que ninguem conferiu.
 */
function webPaletesAnalisarPlanilha(token, link, nomeAba) {
  autorizarContextoWeb_(token, 'ADMIN');
  const r = lerPlanilhaPaletes_(link, nomeAba);
  if (!r.ok) return r;
  return {
    ok: true,
    aba: r.aba,
    abas: r.abas,
    quantidade: r.quantidade,
    total: r.total,
    colunas: r.colunas,
    truncada: r.truncada,
    linhasLidas: r.linhasLidas,
    amostra: r.itens.slice(0, 10),
    semCadastro: r.semCadastro.slice(0, 30),
    totalSemCadastro: r.semCadastro.length,
    ignoradas: r.ignoradas,
    totalIgnoradas: r.totalIgnoradas,
  };
}

/** Segundo passo: grava e aplica no rateio, depois de o usuario ver o total. */
function webPaletesImportarPlanilha(token, link, nomeAba, mesRef) {
  autorizarContextoWeb_(token, 'ADMIN');
  const alvo = normalizarMesReferencia_(mesRef || param_('MES_REFERENCIA'));
  const r = lerPlanilhaPaletes_(link, nomeAba);
  if (!r.ok) return r;
  if (!r.itens.length) {
    return { ok: false, mensagem: 'Nenhuma linha da planilha casou com o cadastro de lojas. ' +
      (r.colunas.detectado
        ? 'Li a coluna "' + r.colunas.rotuloLoja + '" como loja.'
        : 'Não reconheci o cabeçalho e li a coluna A como loja.'),
      recusados: r.semCadastro.slice(0, 30) };
  }
  const efeito = aplicarPaletesNaCompetencia_(alvo, r.itens, 'planilha ' + r.id + ' / ' + r.aba);
  return {
    ok: true,
    gravados: r.itens.length,
    total: r.total,
    recusados: r.semCadastro.slice(0, 30),
    totalRecusados: r.semCadastro.length,
    mensagem: r.itens.length + ' loja(s) e ' + numBR_(r.total, 0) + ' palete(s) importados da aba "' +
      r.aba + '" para ' + alvo + '.' + textoMudancaRateio_(efeito.rateio) +
      (r.semCadastro.length ? ' ' + r.semCadastro.length + ' loja(s) fora do cadastro não entraram.' : '') +
      (r.truncada ? ' ATENÇÃO: a planilha tem mais de ' + LIMITE_LINHAS_PLANILHA_PALETES_ +
        ' linhas e só as primeiras foram lidas.' : ''),
    dados: webPaletes(token, alvo),
  };
}

function webPaletes(token, mesRef) {
  exigirPerfilToken_(token, PERFIS_ACESSO);
  const corrente = normalizarMesReferencia_(param_('MES_REFERENCIA'));
  const alvo = normalizarMesReferencia_(mesRef || corrente);
  const paletes = paletesDaCompetencia_(alvo);
  const porCentro = {};
  paletes.itens.forEach(function (i) { porCentro[i.centro] = i.paletes; });
  const cadastrados = percentuaisDosCentros_();
  const base = centrosBaseDoRateio_();
  const vigente = percentuaisDaCompetencia_(alvo);

  const itens = Object.keys(cadastrados).sort().map(function (centro) {
    return {
      centro: centro,
      paletes: porCentro[centro] === undefined ? '' : porCentro[centro],
      recebe: cadastrados[centro].recebe,
      base: base.indexOf(centro) !== -1,
      percentualVigente: ((vigente.percentuais[centro] || { percentual: 0 }).percentual) * 100,
    };
  });
  const previsao = percentuaisDePaletes_(alvo);
  return {
    competencia: alvo,
    corrente: corrente,
    competencias: competenciasDisponiveis_(),
    editavel: alvo >= corrente,
    itens: itens,
    total: paletes.total,
    proprios: paletes.proprios,
    terceiros: paletes.terceiros,
    origemPercentual: vigente.origem,
    // O percentual que SAIRIA dos paletes, sem gravar nada: a tela compara com o
    // vigente antes de o usuario aplicar.
    previsao: previsao.ok ? previsao.itens.map(function (i) {
      return { centro: i.centro, percentual: i.percentual * 100 };
    }) : null,
    previsaoMensagem: previsao.ok ? '' : previsao.mensagem,
    fora: previsao.fora || [],
    colunas: [col_('Centro de Custo'), col_('Paletes', 'numero'),
      col_('% vigente', 'decimal'), col_('% pelos paletes', 'decimal')],
    linhas: itens.map(function (i) {
      const p = previsao.ok
        ? (previsao.itens.filter(function (x) { return x.centro === i.centro; })[0] || { percentual: 0 })
        : null;
      return [i.centro, i.paletes === '' ? null : i.paletes, i.percentualVigente,
        p ? p.percentual * 100 : null];
    }),
  };
}

/**
 * Grava os paletes e JA aplica no rateio.
 *
 * Mesma decisao da importacao de depreciacao: gravar o numero e deixar o efeito
 * para um segundo clique produz o estado em que o dado esta na planilha e o
 * sistema nao sabe dele. Aqui isso seria pior, porque o rateio antigo continuaria
 * valendo e ninguem perceberia.
 *
 * Em troca, a resposta diz exatamente o que se mexeu, loja por loja: redistribuir
 * o custo do deposito entre as lojas e efeito grande para vir de uma colagem, e o
 * operador tem de ver o de-para na hora, nao no fechamento.
 */
function aplicarPaletesNaCompetencia_(alvo, itens, rotulo) {
  gravarPaletesCompetencia_(alvo, itens, emailContextoAtual_());
  registrarLog_('Paletes da competência ' + alvo, rotulo + ' • ' + itens.length +
    ' loja(s) • ' + numBR_(itens.reduce(function (t, i) { return t + (Number(i.paletes) || 0); }, 0), 0) +
    ' palete(s)');
  const calculo = percentuaisDePaletes_(alvo);
  if (!calculo.ok) return { ok: true, aplicado: false, calculo: calculo, rateio: null };
  const rateio = salvarRateioLote_(alvo, calculo.itens.map(function (i) {
    return { centro: i.centro, percentual: i.percentual, recebe: i.recebe };
  }), 'paletes da competência');
  return { ok: true, aplicado: rateio.ok === true, calculo: calculo, rateio: rateio };
}

/** Resume o de-para do rateio para a mensagem, sem despejar 160 lojas. */
function textoMudancaRateio_(rateio) {
  if (!rateio) return '';
  if (!rateio.ok) return ' O rateio NÃO foi atualizado: ' + rateio.mensagem;
  if (!rateio.mudancas.length) return ' O rateio já estava igual ao que os paletes indicam.';
  const grandes = rateio.mudancas.slice()
    .sort(function (a, b) { return Math.abs(b.para - b.de) - Math.abs(a.para - a.de); })
    .slice(0, 5)
    .map(function (m) { return m.centro + ' ' + numBR_(m.de, 2) + '% → ' + numBR_(m.para, 2) + '%'; });
  return ' Rateio atualizado em ' + rateio.mudancas.length + ' loja(s). Maiores mudanças: ' +
    grandes.join(' • ') + '.' + (rateio.aviso || '');
}

function webPaletesImportar(token, texto, mesRef) {
  autorizarContextoWeb_(token, 'ADMIN');
  const alvo = normalizarMesReferencia_(mesRef || param_('MES_REFERENCIA'));
  const r = analisarImportacaoPaletes_(texto);
  if (!r.itens.length) {
    return { ok: false, mensagem: 'Nenhuma linha da colagem casou com o cadastro de lojas. ' +
      'Use uma loja e uma quantidade por linha, separadas por TAB ou ponto e vírgula.',
      recusados: r.semCadastro.slice(0, 30) };
  }
  const efeito = aplicarPaletesNaCompetencia_(alvo, r.itens, 'importação');
  return {
    ok: true,
    gravados: r.itens.length,
    total: r.total,
    recusados: r.semCadastro.slice(0, 30),
    totalRecusados: r.semCadastro.length,
    mensagem: r.itens.length + ' loja(s) e ' + numBR_(r.total, 0) + ' palete(s) gravados em ' +
      alvo + '.' + textoMudancaRateio_(efeito.rateio) +
      (r.semCadastro.length ? ' ' + r.semCadastro.length + ' loja(s) fora do cadastro não entraram.' : '') +
      (r.ignoradas.length ? ' ' + r.ignoradas.length + ' linha(s) sem quantidade legível foram ignoradas.' : ''),
    dados: webPaletes(token, alvo),
  };
}

function webPaletesSalvarLote(token, dados) {
  autorizarContextoWeb_(token, 'ADMIN');
  const alvo = normalizarMesReferencia_((dados && dados.competencia) || param_('MES_REFERENCIA'));
  const brutos = (dados && dados.itens) || [];
  if (!brutos.length) return { ok: false, mensagem: 'Nenhuma loja foi enviada.' };
  const cadastrados = percentuaisDosCentros_();
  const itens = [];
  for (let i = 0; i < brutos.length; i++) {
    const nome = normalizarCentroCusto_(String(brutos[i].centro || '').trim());
    if (!nome) return { ok: false, mensagem: 'Linha ' + (i + 1) + ': loja em branco.' };
    if (!cadastrados[nome]) {
      return { ok: false, mensagem: 'Loja não encontrada no cadastro: ' + nome + '.' };
    }
    const bruto = String(brutos[i].paletes === undefined || brutos[i].paletes === null
      ? '' : brutos[i].paletes).trim();
    if (bruto === '') continue;   // loja em branco nao e zero: e "nao informado"
    const qtd = valorImportadoParaNumero_(bruto);
    if (qtd === null || !isFinite(qtd) || qtd < 0 || qtd > 1000000) {
      return { ok: false, mensagem: nome + ': a quantidade de paletes precisa ser um número ' +
        'entre 0 e 1.000.000. Recebi "' + bruto + '".' };
    }
    itens.push({ centro: nome, paletes: qtd });
  }
  if (!itens.length) {
    return { ok: false, mensagem: 'Nenhuma quantidade foi informada. Deixar tudo em branco ' +
      'apagaria a contagem da competência; para isso use "Excluir os paletes da competência".' };
  }
  const efeito = aplicarPaletesNaCompetencia_(alvo, itens, 'digitação');
  return {
    ok: true,
    mensagem: itens.length + ' loja(s) e ' +
      numBR_(itens.reduce(function (t, i) { return t + i.paletes; }, 0), 0) +
      ' palete(s) gravados em ' + alvo + '.' + textoMudancaRateio_(efeito.rateio),
    dados: webPaletes(token, alvo),
  };
}

/** Aplica no rateio os paletes JA gravados, sem regravar a contagem. */
function webPaletesAplicarNoRateio(token, mesRef) {
  autorizarContextoWeb_(token, 'ADMIN');
  const alvo = normalizarMesReferencia_(mesRef || param_('MES_REFERENCIA'));
  const calculo = percentuaisDePaletes_(alvo);
  if (!calculo.ok) return { ok: false, mensagem: calculo.mensagem };
  const rateio = salvarRateioLote_(alvo, calculo.itens.map(function (i) {
    return { centro: i.centro, percentual: i.percentual, recebe: i.recebe };
  }), 'paletes da competência');
  if (!rateio.ok) return { ok: false, mensagem: rateio.mensagem };
  return { ok: true,
    mensagem: 'Rateio de ' + alvo + ' recalculado a partir de ' + numBR_(calculo.paletesRateados, 0) +
      ' palete(s).' + textoMudancaRateio_(rateio),
    dados: webPaletes(token, alvo) };
}

/**
 * Dono unico da gravacao do rateio de uma competencia.
 *
 * V4.51: extraido de webSalvarRateioLote porque agora ha DOIS caminhos que
 * gravam percentual — o ajuste manual e a aplicacao dos paletes. Tudo o que vale
 * para um vale para o outro: competencia encerrada nao recebe, o espelho em
 * Centros so vale para a corrente, e o Log tem de registrar o de-para.
 *
 * Deixar isso duplicado seria repetir o defeito que mais voltou neste projeto,
 * agora com dinheiro: uma rota respeitando a trava do mes encerrado e a outra
 * nao. A regra estatica em conferir_paletes_rateio.js proibe
 * gravarPercentuaisCompetencia_ fora daqui.
 */
function salvarRateioLote_(alvo, limpos, rotuloOrigem) {
  const corrente = normalizarMesReferencia_(param_('MES_REFERENCIA'));
  if (alvo < corrente) {
    return { ok: false, mensagem: 'A competência ' + alvo + ' já foi encerrada. ' +
      'Os percentuais dela ficam como estão, que é o motivo de existirem por competência.' };
  }
  const anterior = percentuaisDaCompetencia_(alvo);
  gravarPercentuaisCompetencia_(alvo, limpos, emailContextoAtual_());

  // Espelha na aba Centros so quando e a competencia corrente: as formulas da
  // planilha leem Centros!B e nao conhecem competencia.
  const mapa = {};
  limpos.forEach(function (i) { mapa[i.centro] = { percentual: i.percentual, recebe: i.recebe }; });
  if (alvo === corrente) espelharPercentuaisNosCentros_(mapa);

  invalidarCacheInicio_();
  const mudancas = limpos.filter(function (i) {
    const a = anterior.percentuais[i.centro];
    return !a || Math.abs(a.percentual - i.percentual) > 1e-9 || a.recebe !== i.recebe;
  });
  registrarLog_('Rateio da competência ' + alvo,
    (rotuloOrigem ? rotuloOrigem + ' • ' : '') +
    mudancas.length + ' centro(s) alterado(s): ' + (mudancas.map(function (i) {
      const a = anterior.percentuais[i.centro];
      return i.centro + ' ' + ((a ? a.percentual : 0) * 100).toFixed(3) + '% -> ' +
        (i.percentual * 100).toFixed(3) + '%';
    }).join(' • ') || 'nenhum valor mudou'));

  const soma = limpos.reduce(function (t, i) { return t + i.percentual; }, 0) * 100;
  // A soma nao BLOQUEIA: o rateio e normalizado por Sigma% e fecha com o Resumo de
  // qualquer jeito. Mas somar diferente de 100 quase sempre e digitacao pela metade,
  // e o operador precisa saber disso agora, nao no fechamento.
  const aviso = Math.abs(soma - 100) > 0.01
    ? ' Atenção: os percentuais somam ' + soma.toFixed(3) + '%, não 100%. ' +
      'O rateio é normalizado e continua fechando com o Resumo, mas confira se ficou faltando alguém.'
    : '';
  return {
    ok: true,
    soma: soma,
    competencia: alvo,
    alterados: mudancas.length,
    mudancas: mudancas.map(function (i) {
      const a = anterior.percentuais[i.centro];
      return { centro: i.centro, de: (a ? a.percentual : 0) * 100, para: i.percentual * 100 };
    }),
    aviso: aviso,
    mensagem: 'Rateio de ' + alvo + ' gravado — ' + mudancas.length +
      ' centro(s) alterado(s).' + aviso,
  };
}

function webSalvarRateioLote(token, dados) {
  autorizarContextoWeb_(token, 'ADMIN');
  const corrente = normalizarMesReferencia_(param_('MES_REFERENCIA'));
  const alvo = normalizarMesReferencia_((dados && dados.competencia) || corrente);
  const itens = (dados && dados.itens) || [];
  if (!itens.length) return { ok: false, mensagem: 'Nenhum centro foi enviado.' };

  const cadastrados = percentuaisDosCentros_();
  const limpos = [];
  for (let i = 0; i < itens.length; i++) {
    const nome = normalizarCentroCusto_(String(itens[i].centro || '').trim());
    if (!nome) return { ok: false, mensagem: 'Linha ' + (i + 1) + ': centro de custo em branco.' };
    if (!cadastrados[nome]) {
      return { ok: false, mensagem: 'Centro não encontrado: ' + nome +
        '. Cadastre a loja em "Cadastrar loja", no alto da tela de Centros de custo.' };
    }
    const bruto = String(itens[i].percentual === undefined ? '' : itens[i].percentual)
      .trim().replace(',', '.');
    const percentual = Number(bruto);
    if (bruto === '' || !isFinite(percentual) || percentual < 0 || percentual > 100) {
      return { ok: false, mensagem: nome + ': o percentual precisa ser um número entre 0 e 100.' };
    }
    limpos.push({ centro: nome, percentual: percentual / 100, recebe: itens[i].recebe !== false });
  }
  return salvarRateioLote_(alvo, limpos, 'ajuste manual');
}

// ============================================================ V4.9: orçamento por centro
/**
 * O sistema media o custo com precisao de centavo e nao tinha NADA com que
 * compara-lo. "A Loja 08 gastou R$ 41.230" nao diz se foi bom ou ruim.
 *
 * O orcamento e gravado por competencia, igual ao rateio e pelo mesmo motivo: o
 * previsto de outubro tem de continuar sendo o previsto de outubro depois que
 * novembro for ajustado.
 *
 * O realizado NAO e o custo direto: e o TOTAL do centro depois do rateio — o
 * mesmo numero da tela de rateio. Comparar previsto com custo direto deixaria de
 * fora justamente a parcela do deposito que a loja recebe.
 */
const COL_ORC = { COMPETENCIA: 1, CENTRO: 2, VALOR: 3, ATUALIZADO: 4, RESPONSAVEL: 5 };
const TOTAL_COL_ORC = totalColunas_(COL_ORC);

let ORCAMENTO_EXEC_CACHE_ = null;

function lerOrcamento_() {
  if (ORCAMENTO_EXEC_CACHE_) return ORCAMENTO_EXEC_CACHE_;
  const sheet = ss_().getSheetByName(ABAS.ORCAMENTO);
  ORCAMENTO_EXEC_CACHE_ = (sheet && sheet.getLastRow() >= 2)
    ? sheet.getRange(2, 1, sheet.getLastRow() - 1, TOTAL_COL_ORC).getValues()
      .filter(function (l) { return l[COL_ORC.COMPETENCIA - 1] && l[COL_ORC.CENTRO - 1]; })
    : [];
  return ORCAMENTO_EXEC_CACHE_;
}

function invalidarCacheOrcamento_() { ORCAMENTO_EXEC_CACHE_ = null; }

/** Previsto por centro na competencia; herda do mes gravado anterior, como o rateio. */
function orcamentoDaCompetencia_(mesRef) {
  const alvo = normalizarMesReferencia_(mesRef);
  const porMes = {};
  lerOrcamento_().forEach(function (l) {
    const mes = normalizarMesReferencia_(l[COL_ORC.COMPETENCIA - 1]);
    const nome = normalizarCentroCusto_(String(l[COL_ORC.CENTRO - 1] || '').trim());
    if (!nome) return;
    (porMes[mes] || (porMes[mes] = {}))[nome] = Number(l[COL_ORC.VALOR - 1]) || 0;
  });
  if (porMes[alvo]) return { valores: porMes[alvo], origem: alvo, proprio: true };
  const anteriores = Object.keys(porMes).filter(function (m) { return m < alvo; }).sort();
  if (anteriores.length) {
    const herdado = anteriores[anteriores.length - 1];
    return { valores: porMes[herdado], origem: herdado, proprio: false };
  }
  return { valores: {}, origem: '', proprio: false };
}

function gravarOrcamentoCompetencia_(mesRef, itens, responsavel) {
  exigirExecucaoMutacao_();
  const alvo = normalizarMesReferencia_(mesRef);
  const sheet = aba_(ABAS.ORCAMENTO, true);
  garantirColunas_(sheet, TOTAL_COL_ORC);
  garantirCabecalhoAba_(sheet, ABAS.ORCAMENTO);

  const mantidas = lerOrcamento_().filter(function (l) {
    return normalizarMesReferencia_(l[COL_ORC.COMPETENCIA - 1]) !== alvo;
  });
  const agora = new Date();
  const quem = String(responsavel || emailContextoAtual_() || 'sistema');
  const novas = itens.map(function (i) {
    const linha = new Array(TOTAL_COL_ORC).fill('');
    linha[COL_ORC.COMPETENCIA - 1] = alvo;
    linha[COL_ORC.CENTRO - 1] = i.centro;
    linha[COL_ORC.VALOR - 1] = i.valor;
    linha[COL_ORC.ATUALIZADO - 1] = agora;
    linha[COL_ORC.RESPONSAVEL - 1] = quem;
    return linha;
  });

  const todas = mantidas.concat(novas);
  garantirLinhas_(sheet, Math.max(LINHAS_MINIMAS[ABAS.ORCAMENTO], todas.length + 50));
  const ultima = sheet.getLastRow();
  if (ultima >= 2) sheet.getRange(2, 1, ultima - 1, TOTAL_COL_ORC).clearContent();
  if (todas.length) {
    sheet.getRange(2, 1, todas.length, TOTAL_COL_ORC).setValues(todas);
    sheet.getRange(2, COL_ORC.VALOR, todas.length, 1).setNumberFormat('R$ #,##0.00');
    sheet.getRange(2, COL_ORC.ATUALIZADO, todas.length, 1).setNumberFormat('dd/mm/yyyy HH:mm');
  }
  invalidarCacheOrcamento_();
  return todas.length;
}

/**
 * Fracao do periodo ja decorrida, usada na projecao.
 *
 * Devolve 1 para competencia encerrada (nada a projetar) e nunca menos que um
 * dia: no primeiro dia do periodo, dividir por zero mandaria a projecao ao
 * infinito e a tela mostraria "estouro" em toda loja que gastasse um real.
 */
function fracaoPeriodoDecorrida_(periodo, agora) {
  const hoje = agora || new Date();
  const dia = 24 * 60 * 60 * 1000;
  const total = Math.max(1, Math.round((periodo.fim - periodo.inicio) / dia) + 1);
  if (hoje >= periodo.fim) return { fracao: 1, decorridos: total, total: total };
  if (hoje <= periodo.inicio) return { fracao: 1 / total, decorridos: 1, total: total };
  const decorridos = Math.max(1, Math.round((hoje - periodo.inicio) / dia) + 1);
  return { fracao: Math.min(1, decorridos / total), decorridos: decorridos, total: total };
}

function webOrcamento(token, mesRef) {
  exigirPerfilToken_(token, PERFIS_ACESSO);
  const corrente = normalizarMesReferencia_(param_('MES_REFERENCIA'));
  const alvo = normalizarMesReferencia_(mesRef || corrente);
  const apuracao = apurarRateio_(alvo);
  const previsto = orcamentoDaCompetencia_(alvo);
  const periodo = periodoDoMes_(alvo);
  const andamento = alvo === corrente
    ? fracaoPeriodoDecorrida_(periodo)
    : { fracao: 1, decorridos: 0, total: 0 };

  // Realizado = TOTAL do centro depois do rateio, igual a tela de rateio.
  const realizado = {};
  apuracao.linhas.forEach(function (l) { realizado[l.centro] = l.total; });

  const nomes = Object.keys(previsto.valores).concat(Object.keys(realizado))
    .filter(function (n, i, a) { return a.indexOf(n) === i; })
    .filter(function (n) { return (previsto.valores[n] || 0) > 0 || (realizado[n] || 0) !== 0; })
    .sort();

  const linhas = nomes.map(function (nome) {
    const prev = Number(previsto.valores[nome]) || 0;
    const real = Number(realizado[nome]) || 0;
    const projetado = andamento.fracao > 0 ? real / andamento.fracao : real;
    const desvio = real - prev;
    const desvioPct = prev > 0 ? (desvio / prev) * 100 : 0;
    let situacao;
    if (prev <= 0) situacao = 'SEM ORÇAMENTO';
    else if (real > prev) situacao = 'ESTOUROU';
    else if (projetado > prev) situacao = 'VAI ESTOURAR';
    else situacao = 'DENTRO';
    return [nome, prev, real, desvio, desvioPct, projetado, situacao];
  });

  linhas.sort(function (a, b) { return b[4] - a[4]; });

  const avisos = [];
  if (!nomes.length) {
    avisos.push('Nenhum orçamento lançado ainda. Informe o previsto de cada centro ' +
      'para a tela passar a comparar.');
  } else if (!previsto.proprio && previsto.origem) {
    avisos.push('⚠ Orçamento herdado de ' + previsto.origem + ' — esta competência ainda ' +
      'não tem o seu. Salve para congelá-lo aqui.');
  }
  if (alvo === corrente && andamento.total) {
    avisos.push('Período ' + andamento.decorridos + '/' + andamento.total + ' dias. ' +
      'A projeção repete até o fim o ritmo de gasto até aqui.');
  }
  if (apuracao.aproximado) {
    avisos.push('Competência encerrada, ' +
      (apuracao.cacheHit ? 'lida do cache' : 'recalculada a partir dos lançamentos') + '.');
  }

  return {
    competencia: alvo,
    competencias: competenciasDisponiveis_(),
    corrente: corrente,
    editavel: alvo >= corrente,
    origem: previsto.origem,
    proprio: previsto.proprio,
    // Para EDITAR vem a lista completa de centros cadastrados, nao a filtrada da
    // tabela: um centro novo, ainda sem gasto nem previsto, nao apareceria em
    // `nomes` e ficaria impossivel de orcar pela tela.
    itens: Object.keys(percentuaisDosCentros_()).sort().map(function (n) {
      return { centro: n, valor: Number(previsto.valores[n]) || 0 };
    }),
    colunas: [col_('Centro de Custo'), col_('Previsto', 'moeda'), col_('Realizado', 'moeda'),
      col_('Desvio R$', 'moeda'), col_('Desvio %', 'decimal'),
      col_('Projeção fim do período', 'moeda'), col_('Situação')],
    linhas: linhas,
    totais: [null,
      linhas.reduce(function (s, l) { return s + l[1]; }, 0),
      linhas.reduce(function (s, l) { return s + l[2]; }, 0),
      linhas.reduce(function (s, l) { return s + l[3]; }, 0),
      null,
      linhas.reduce(function (s, l) { return s + l[5]; }, 0),
      null],
    mensagem: avisos.join(' '),
  };
}

function webSalvarOrcamento(token, dados) {
  autorizarContextoWeb_(token, 'ADMIN');
  const corrente = normalizarMesReferencia_(param_('MES_REFERENCIA'));
  const alvo = normalizarMesReferencia_((dados && dados.competencia) || corrente);
  if (alvo < corrente) {
    return { ok: false, mensagem: 'A competência ' + alvo + ' já foi encerrada; ' +
      'o orçamento dela fica como está.' };
  }
  const itens = (dados && dados.itens) || [];
  if (!itens.length) return { ok: false, mensagem: 'Nenhum centro foi enviado.' };

  const cadastrados = percentuaisDosCentros_();
  const limpos = [];
  for (let i = 0; i < itens.length; i++) {
    const nome = normalizarCentroCusto_(String(itens[i].centro || '').trim());
    if (!nome) return { ok: false, mensagem: 'Linha ' + (i + 1) + ': centro de custo em branco.' };
    if (!cadastrados[nome]) {
      return { ok: false, mensagem: 'Centro não encontrado: ' + nome +
        '. Cadastre a loja em "Cadastrar loja", no alto da tela de Centros de custo.' };
    }
    const bruto = String(itens[i].valor === undefined ? '' : itens[i].valor).trim()
      .replace(/\./g, '').replace(',', '.');
    const valor = bruto === '' ? 0 : Number(bruto);
    if (!isFinite(valor) || valor < 0) {
      return { ok: false, mensagem: nome + ': o valor previsto precisa ser um número maior ou igual a zero.' };
    }
    limpos.push({ centro: nome, valor: valor });
  }

  const anterior = orcamentoDaCompetencia_(alvo);
  gravarOrcamentoCompetencia_(alvo, limpos, emailContextoAtual_());
  const mudancas = limpos.filter(function (i) {
    return Math.abs((Number(anterior.valores[i.centro]) || 0) - i.valor) > 0.005;
  });
  registrarLog_('Orçamento da competência ' + alvo,
    mudancas.length + ' centro(s): ' + (mudancas.map(function (i) {
      return i.centro + ' ' + (Number(anterior.valores[i.centro]) || 0).toFixed(2) +
        ' -> ' + i.valor.toFixed(2);
    }).join(' • ') || 'nenhum valor mudou'));

  const total = limpos.reduce(function (s, i) { return s + i.valor; }, 0);
  return {
    ok: true,
    competencia: alvo,
    alterados: mudancas.length,
    total: total,
    mensagem: 'Orçamento de ' + alvo + ' gravado — ' + mudancas.length +
      ' centro(s) alterado(s). Previsto total: R$ ' +
      total.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '.',
  };
}

/**
 * Mensagem sobre a soma dos percentuais. Desvio pequeno é normalizado em
 * silêncio no cálculo, mas o usuário precisa saber que existe.
 */
function avisoPercentual_(soma) {
  const desvio = soma - 1;
  if (Math.abs(desvio) < 1e-9) return '';
  if (Math.abs(desvio) > 0.005) {
    return '⚠ Os percentuais de rateio somam ' + (soma * 100).toFixed(3) +
      '%, não 100%. Corrija na aba Centros de Custo — o desvio é grande.';
  }
  return 'Os percentuais somam ' + (soma * 100).toFixed(3) +
    '%; o rateio foi normalizado para fechar com o total.';
}

// ------------------------------------------------------ consulta veículo

function webConsultaVeiculo(token, placaOuPatrimonio) {
  exigirPerfilToken_(token, PERFIS_ACESSO);
  const resolvido = resolverVeiculo_(placaOuPatrimonio, false);
  if (!resolvido.ok) return { ok:false, mensagem:resolvido.mensagem };
  const alvo = normalizaPlaca_(resolvido.veiculo.placa);
  const linha = lerResumo_().filter(function (l) {
    return normalizaPlaca_(l[R_.PLACA]) === alvo;
  })[0];
  if (!linha) return { ok: false, mensagem: 'Veículo encontrado, mas ainda não aparece no Resumo. Atualize os relatórios.' };

  const periodo = periodoAtual_();
  const lancamentos = lerLancamentos_()
    .filter(function (l) {
      const data = l[L_.DATA];
      return normalizaPlaca_(l[L_.PLACA]) === alvo &&
        data instanceof Date && data >= periodo.inicio && data <= periodo.fim;
    })
    .sort(function (a, b) { return b[L_.DATA] - a[L_.DATA]; })
    .map(function (l) {
      return {
        data: formatarData_(l[L_.DATA]), tipo: String(l[L_.TIPO]),
        naturezaOficina: String(l[L_.NATUREZA_OFICINA] || ''),
        detalheOficina: String(l[L_.DETALHE_OFICINA] || ''),
        litros: Number(l[L_.LITROS]) || 0, valor: Number(l[L_.VALOR]) || 0,
        documento: String(l[L_.DOCUMENTO] || ''), id: String(l[L_.ID] || ''),
      };
    });

  return {
    ok: true,
    placa: String(linha[R_.PLACA]),
    patrimonio: String(resolvido.veiculo.patrimonio || ''),
    descricao: String(linha[R_.DESCRICAO] || ''),
    categoria: String(linha[R_.CATEGORIA] || ''),
    centro: String(linha[R_.CENTRO] || ''),
    indicadores: {
      total: Number(linha[R_.TOTAL]) || 0,
      km: Number(linha[R_.KM]) || 0,
      rsKm: Number(linha[R_.RS_KM]) || 0,
      kmLitro: Number(linha[R_.KM_LITRO]) || 0,
      litros: Number(linha[R_.LITROS]) || 0,
      oficina: Number(linha[R_.OFICINA]) || 0,
      combustivel: Number(linha[R_.COMBUSTIVEL]) || 0,
      depreciacao: Number(linha[R_.DEPRECIACAO]) || 0,
      ipva: Number(linha[R_.IPVA]) || 0,
    },
    lancamentos: lancamentos,
    ultimoOdometro: ultimoOdometro(alvo),
  };
}

// ------------------------------------------------------------- cadastros

function webVeiculos(token, busca) {
  exigirPerfilToken_(token, PERFIS_ACESSO);
  const termo = String(busca || '').toUpperCase().trim();
  const sheet = aba_(ABAS.VEICULOS);
  if (sheet.getLastRow() < 2) return { colunas: [], linhas: [] };
  const dados = sheet.getRange(2, 1, sheet.getLastRow() - 1,
      Math.min(TOTAL_COL_VEIC, sheet.getMaxColumns())).getValues()
    .filter(function (l) {
      if (!l[0]) return false;
      if (!termo) return true;
      return (String(l[0]) + ' ' + String(l[1]) + ' ' + String(l[3]) + ' ' + String(l[4])).toUpperCase()
        .indexOf(termo) !== -1;
    });
  return {
    colunas: [col_('Placa'), col_('Patrimônio'), col_('Descrição'), col_('Categoria'), col_('Centro de Custo'),
      col_('Combustível'), col_('Depreciação', 'moeda'), col_('Emplacamento', 'moeda'),
      col_('Seguro', 'moeda'), col_('IPVA anual', 'moeda'), col_('Ativo')],
    linhas: dados.map(function (l) {
      return [l[0], l[4], l[1], l[2], l[3], l[COL_VEIC.COMBUSTIVEL - 1] || '',
        l[5], l[6], l[7], Number(l[12]) || 0, l[10]];
    }),
  };
}

/**
 * Cria ou atualiza um veiculo.
 *
 * Na edicao os campos que o formulario NAO envia (bonus, aba de origem) sao
 * preservados da linha atual — sobrescrever a linha inteira apagaria dados que
 * vieram da migracao e que ninguem digitaria de novo.
 */
/**
 * Separa um texto colado em placas/patrimonios, um por item.
 *
 * Aceita quebra de linha, virgula, ponto e virgula e tabulacao — que e como
 * sai de uma planilha, de um WhatsApp ou de um e-mail. O hifen NAO separa:
 * `normalizaPlaca_` ja o trata como espaco, e a frota do usuario tem placas
 * gravadas em par (cavalo-carreta, "MCZ2627-QHC8466"). Quebrar no hifen
 * transformaria um veiculo em dois que nao existem.
 */
function itensColados_(texto) {
  return String(texto == null ? '' : texto)
    .split(/[\n\r,;\t]+/)
    .map(function (t) { return t.trim(); })
    .filter(function (t) { return t; });
}

/**
 * Classifica varios veiculos de uma vez.
 *
 * Existe porque o filtro por grupo de frota (V4.36) sai da CATEGORIA do
 * cadastro: sem ela preenchida, "Frota Entregas" devolve vazio e parece
 * defeito. Abrir 30 cadastros a mao para arrumar isso e onde a pessoa desiste.
 *
 * Uma leitura e UMA escrita, da coluna Categoria apenas. Gravar linha por
 * linha seriam 30 escritas, e escrever a linha inteira arriscaria levar junto
 * um valor lido antes de outra edicao.
 */
function classificarVeiculosEmLote_(categoriaBruta, texto) {
  exigirExecucaoMutacao_();
  const categoria = String(categoriaBruta == null ? '' : categoriaBruta).trim();
  if (!categoria) return { ok: false, mensagem: 'Escolha a categoria.' };
  if (listaCategorias_().indexOf(categoria) === -1) {
    return { ok: false, mensagem: 'Categoria "' + categoria + '" não existe no cadastro.' };
  }
  const itens = itensColados_(texto);
  if (!itens.length) return { ok: false, mensagem: 'Cole as placas ou os patrimônios, um por linha.' };
  if (itens.length > 500) return { ok: false, mensagem: 'Máximo de 500 itens por vez.' };

  const sheet = aba_(ABAS.VEICULOS);
  const n = Math.max(sheet.getLastRow() - 1, 0);
  if (n < 1) return { ok: false, mensagem: 'Nenhum veículo cadastrado.' };
  const coluna = sheet.getRange(2, COL_VEIC.CATEGORIA, n, 1);
  const categorias = coluna.getValues();
  const placas = sheet.getRange(2, COL_VEIC.PLACA, n, 1).getValues();

  const indicePorPlaca = {};
  placas.forEach(function (linha, i) {
    const chave = normalizaPlaca_(linha[0]);
    if (chave && indicePorPlaca[chave] === undefined) indicePorPlaca[chave] = i;
  });

  const alterados = [];
  const jaEstavam = [];
  const naoEncontrados = [];
  const vistos = {};
  itens.forEach(function (item) {
    // `resolverVeiculo_` aceita placa E codigo de patrimonio: a lista pode vir
    // de qualquer um dos dois, e exigir placa seria exigir uma traducao a mao.
    const r = resolverVeiculo_(item, false);
    const chave = r.ok ? normalizaPlaca_(r.veiculo.placa) : '';
    const i = chave === '' ? undefined : indicePorPlaca[chave];
    if (i === undefined) { naoEncontrados.push(item); return; }
    if (vistos[chave]) return;        // repetido na lista colada
    vistos[chave] = true;
    const atual = String(categorias[i][0] || '').trim();
    if (atual === categoria) { jaEstavam.push(chave); return; }
    categorias[i][0] = categoria;
    alterados.push(chave);
  });

  if (alterados.length) {
    coluna.setValues(categorias);
    VEICULOS_EXEC_CACHE_ = null;
    CLASSIF_MEMO_EXEC_ = null;
    invalidarCacheInicio_();
    registrarLog_('Classificar veículos',
      alterados.length + ' veículo(s) em "' + categoria + '": ' + alterados.join(', '));
    atualizarResumoSeguro_();
  }

  const partes = [];
  partes.push(alterados.length + ' veículo(s) classificado(s) como "' + categoria + '"');
  if (jaEstavam.length) partes.push(jaEstavam.length + ' já estava(m) assim');
  if (naoEncontrados.length) {
    partes.push(naoEncontrados.length + ' não encontrado(s): ' +
      naoEncontrados.slice(0, 15).join(', ') + (naoEncontrados.length > 15 ? '…' : ''));
  }
  return {
    // `ok` so pela execucao: uma lista em que nada mudou porque tudo ja estava
    // certo nao e erro. O que o usuario precisa saber vai na mensagem e nas
    // listas, item por item.
    ok: true,
    categoria: categoria,
    alterados: alterados,
    jaEstavam: jaEstavam,
    naoEncontrados: naoEncontrados,
    mensagem: partes.join(' • ') + '.',
  };
}

function webClassificarVeiculos(token, categoria, texto) {
  autorizarContextoWeb_(token, 'ADMIN');
  return classificarVeiculosEmLote_(categoria, texto);
}

function webSalvarVeiculo(token, dados) {
  autorizarContextoWeb_(token, 'ADMIN');
  const placa = normalizaPlaca_(dados.placa);
  if (!placa) return { ok: false, mensagem: 'Informe a placa ou o identificador.' };
  const centroNormalizado = normalizarCentroCusto_(dados.centro);
  if (!centroNormalizado) return { ok: false, mensagem: 'Escolha o centro de custo.' };
  if (listaCentros_().indexOf(centroNormalizado) === -1) {
    return { ok: false, mensagem: 'Centro de custo não cadastrado: ' + centroNormalizado + '.' };
  }

  const sheet = aba_(ABAS.VEICULOS);
  // A gravacao escreve a linha INTEIRA, inclusive a coluna do cavalo (V4.42).
  // Numa planilha que ainda nao rodou o Instalar ela nao existe, e tanto ler
  // como escrever ali LANCA. Aqui a coluna e criada com o cabecalho certo: o
  // campo novo passa a funcionar sem depender de o usuario rodar o Instalar.
  garantirColunasVeiculos_(sheet);
  const indice = listaPlacas_(false).indexOf(placa);
  const atual = indice === -1 ? [] : sheet.getRange(indice + 2, 1, 1, TOTAL_COL_VEIC).getValues()[0];

    // Placa que SO difere por espaco ou hifen ja esta cadastrada?
  //
  // `normalizaPlaca_` tira o hifen e aperta os espacos, mas NAO remove o
  // espaco: para o sistema, "N 292" e "N292" sao dois veiculos. Na planilha do
  // usuario isso aconteceu — o mesmo equipamento cadastrado duas vezes, um
  // recebendo todos os lancamentos e o outro parado em zero no Resumo para
  // sempre, inflando a contagem de ativos e a lista de veiculos sem lancamento.
  const chaveFrouxa = placa.replace(/[\s-]/g, '');
  const colisao = dadosVeiculosExecucao_().filter(function (l) {
    const outra = normalizaPlaca_(l[COL_VEIC.PLACA - 1]);
    return outra && outra !== placa && outra.replace(/[\s-]/g, '') === chaveFrouxa;
  })[0];
  if (colisao && indice === -1) {
    return { ok: false, mensagem: 'Já existe o veículo "' + colisao[COL_VEIC.PLACA - 1] +
      '", que só difere de "' + placa + '" por espaço ou hífen. Para o sistema seriam ' +
      'DOIS veículos: um receberia os lançamentos e o outro ficaria zerado no Resumo. ' +
      'Use a placa que já existe, ou corrija a grafia dela antes de cadastrar esta.' };
  }

/** Usa o valor enviado; se não veio, mantém o que já estava. */
  function manter(enviado, posicao, padrao) {
    if (enviado !== undefined && enviado !== null && enviado !== '') return enviado;
    if (indice !== -1 && atual[posicao] !== '') return atual[posicao];
    return padrao;
  }

  const descricao = String(manter(dados.descricao, 1, '') || '').trim().slice(0, 180);
  const categoria = String(manter(dados.categoria, 2, 'Leve') || '').trim().slice(0, 120) || 'Leve';
  const codigo = String(manter(dados.codigo, 4, '') || '').trim().slice(0, 120);
  if (codigo) {
    const chaveCodigo = chavePatrimonio_(codigo);
    const conflito = dadosVeiculosExecucao_().filter(function(l) {
      return normalizaPlaca_(l[COL_VEIC.PLACA - 1]) !== placa &&
        chavePatrimonio_(l[COL_VEIC.CODIGO - 1]) === chaveCodigo;
    })[0];
    if (conflito) return { ok:false, mensagem:'Código Patrimônio "' + codigo + '" já está vinculado ao veículo ' + conflito[COL_VEIC.PLACA - 1] + '.' };
  }
  const abaOrigem = String(manter(dados.aba, 11, '') || '').trim().slice(0, 120);
  const numerosVeiculo = {
    depreciacao: Number(dados.depreciacao || 0),
    // A tela nao manda mais este campo. `manter` devolve o que ja esta na
    // celula: o valor historico fica onde esta, apenas nao e mais usado nem
    // editavel. Zerar aqui apagaria o dado de 167 veiculos sem ninguem pedir.
    emplacamento: Number(manter(dados.emplacamento, COL_VEIC.EMPLACAMENTO - 1, 0)),
    seguro: Number(dados.seguro || 0),
    bonus: Number(manter(dados.bonus, 8, 0)),
    precoCombustivel: Number(dados.precoCombustivel || 0),
    ipva: Number(manter(dados.ipva, 12, 0))
  };
  const numeroInvalido = Object.keys(numerosVeiculo).filter(function(k) {
    return !isFinite(numerosVeiculo[k]) || numerosVeiculo[k] < 0 || numerosVeiculo[k] > 1000000000;
  });
  if (numeroInvalido.length) return { ok: false, mensagem: 'Valor numérico inválido no cadastro: ' + numeroInvalido.join(', ') + '.' };

  // V4.42: o cavalo que puxa esta carreta. Recusa o que tornaria o conjunto
  // mentiroso (nao e carreta, aponta a si mesma, aponta outra carreta, aponta
  // placa que nao existe) e AVISA, sem recusar, quando o apontado existe mas
  // nao esta na categoria de cavalo — travar ali impediria o cadastro de quem
  // ainda nao reclassificou os cavalinhos.
  //
  // O `manter` NAO serve aqui: ele devolve o que esta na celula quando o campo
  // vem vazio, e isso tornaria impossivel DESFAZER um vinculo — a tela manda
  // o campo vazio justamente quando a pessoa apagou a placa do cavalo. A
  // regra e outra: se a chave veio na chamada, ela MANDA, vazia ou nao; se
  // nao veio (importador, cadastro em lote), o que esta na celula fica.
  const cavaloEnviado = Object.prototype.hasOwnProperty.call(dados || {}, 'cavalo')
    ? dados.cavalo
    : (indice === -1 ? '' : atual[COL_VEIC.CAVALO - 1]);
  const cavaloVinculado = resolverCavaloDaCarreta_(cavaloEnviado, placa, categoria);
  if (!cavaloVinculado.ok) return { ok: false, mensagem: cavaloVinculado.mensagem };

  const linha = [
    placa, descricao, categoria, centroNormalizado, codigo,
    numerosVeiculo.depreciacao, numerosVeiculo.emplacamento, numerosVeiculo.seguro,
    numerosVeiculo.bonus, numerosVeiculo.precoCombustivel,
    dados.ativo === false ? 'NAO' : 'SIM', abaOrigem, numerosVeiculo.ipva,
    String(manter(dados.combustivel, COL_VEIC.COMBUSTIVEL - 1, '') || '').trim().slice(0, 30),
    cavaloVinculado.placa,
  ];

  if (indice === -1) {
    sheet.getRange(sheet.getLastRow() + 1, 1, 1, TOTAL_COL_VEIC).setValues([linha]);
    registrarLog_('Cadastro de veículo', 'novo: ' + placa);
    VEICULOS_EXEC_CACHE_ = null;
    invalidarCacheInicio_();
    atualizarResumoSeguro_();
    return { ok: true, mensagem: 'Veículo ' + placa + ' cadastrado e incluído no Resumo.' +
      (cavaloVinculado.aviso ? ' ' + cavaloVinculado.aviso : '') };
  }
  sheet.getRange(indice + 2, 1, 1, TOTAL_COL_VEIC).setValues([linha]);
  registrarLog_('Cadastro de veículo', 'alterado: ' + placa);
  VEICULOS_EXEC_CACHE_ = null;
  invalidarCacheInicio_();
  atualizarResumoSeguro_();
  // Na EDIÇÃO a colisão não bloqueia: ela já existe na base, e travar aqui
  // impediria justamente quem está tentando arrumar o cadastro.
  const avisoColisao = colisao
    ? ' Atenção: "' + colisao[COL_VEIC.PLACA - 1] + '" é o mesmo veículo com outra grafia. ' +
      'Enquanto os dois existirem, um deles fica zerado no Resumo.' : '';
  return { ok: true, mensagem: 'Veículo ' + placa + ' atualizado.' +
    (cavaloVinculado.aviso ? ' ' + cavaloVinculado.aviso : '') + avisoColisao };
}

/**
 * O cavalo de uma carreta, validado.
 *
 * Dono unico da regra, para a tela, o cadastro em lote e qualquer importacao
 * dizerem a MESMA coisa. Um vinculo aceito aqui e um custo somado no conjunto
 * errado todo mes, e ninguem reconfere cadastro antigo.
 */
function garantirColunasVeiculos_(sheet) {
  garantirColunas_(sheet, TOTAL_COL_VEIC);
  const cabecalho = CABECALHOS[ABAS.VEICULOS];
  const atual = sheet.getRange(1, 1, 1, TOTAL_COL_VEIC).getValues()[0];
  // Preenche o que FALTA e preserva o que existe: regravar o cabecalho inteiro
  // renomearia coluna que o usuario ajustou a mao, e isso ninguem pediu. Uma
  // gravacao so — celula a celula num laco e o que deixa a planilha lenta.
  let falta = false;
  const linha = cabecalho.map(function (titulo, i) {
    if (String(atual[i] == null ? '' : atual[i]).trim() !== '') return atual[i];
    falta = true;
    return titulo;
  });
  if (falta) sheet.getRange(1, 1, 1, TOTAL_COL_VEIC).setValues([linha]);
}

function resolverCavaloDaCarreta_(valor, placaDoVeiculo, categoriaDoVeiculo) {
  const cavalo = normalizaPlaca_(valor || '');
  if (!cavalo) return { ok: true, placa: '' };
  if (!ehCategoriaCarreta_(categoriaDoVeiculo)) {
    return { ok: false, mensagem: 'Só carreta tem cavalo vinculado. A categoria de ' +
      placaDoVeiculo + ' é "' + categoriaDoVeiculo + '". Para desfazer o vínculo, ' +
      'apague o campo "Cavalo do Conjunto".' };
  }
  if (cavalo === normalizaPlaca_(placaDoVeiculo)) {
    return { ok: false, mensagem: 'A carreta não pode ser o próprio cavalo.' };
  }
  const achado = dadosVeiculosExecucao_().filter(function (v) {
    return normalizaPlaca_(v[COL_VEIC.PLACA - 1]) === cavalo;
  })[0];
  if (!achado) {
    return { ok: false, mensagem: 'Cavalo "' + cavalo + '" não está cadastrado. ' +
      'Cadastre o cavalo mecânico antes de vincular a carreta.' };
  }
  const categoriaCavalo = String(achado[COL_VEIC.CATEGORIA - 1] || '');
  if (ehCategoriaCarreta_(categoriaCavalo)) {
    return { ok: false, mensagem: cavalo + ' é uma carreta ("' + categoriaCavalo +
      '"), não pode puxar outra.' };
  }
  const aviso = ehCategoriaCavalo_(categoriaCavalo) ? '' :
    'Vínculo gravado, mas ' + cavalo + ' está na categoria "' + categoriaCavalo +
    '". Se for cavalo mecânico, reclassifique para "Cavalo Mecanico" — é o que ' +
    'separa trator de caminhão no painel da frota.';
  return { ok: true, placa: String(achado[COL_VEIC.PLACA - 1] || '').trim(), aviso: aviso };
}

function webVeiculo(token, placaOuPatrimonio) {
  exigirPerfilToken_(token, PERFIS_ACESSO);
  const resolvido = resolverVeiculo_(placaOuPatrimonio, false);
  if (!resolvido.ok) return null;
  const alvo = normalizaPlaca_(resolvido.veiculo.placa);
  const sheet = aba_(ABAS.VEICULOS);
  const placas = listaPlacas_(false);
  const indice = placas.map(normalizaPlaca_).indexOf(alvo);
  if (indice === -1) return null;
  const l = sheet.getRange(indice + 2, 1, 1,
    Math.min(TOTAL_COL_VEIC, sheet.getMaxColumns())).getValues()[0];
  return {
    placa: l[0], descricao: l[1], categoria: l[2], centro: l[3], codigo: l[4],
    depreciacao: l[5], emplacamento: l[6], seguro: l[7], bonus: l[8],
    precoCombustivel: l[9], ativo: String(l[10]).toUpperCase() !== 'NAO',
    aba: l[11], ipva: Number(l[12]) || 0,
    combustivel: String(l[COL_VEIC.COMBUSTIVEL - 1] || ''),
    cavalo: String(l[COL_VEIC.CAVALO - 1] || ''),
  };
}

// ------------------------------------------------ depreciação mensal

/** Data civil de hoje no fuso horário da planilha. */
function hojeNoFuso_() {
  const p = Utilities.formatDate(new Date(), timezone_(), 'yyyy-MM-dd').split('-');
  return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]), 0, 0, 0, 0);
}

/** Último dia contábil do período (sempre dia 25 na regra atual). */
function dataUltimoDiaPeriodo_(periodo) {
  return new Date(periodo.fim.getFullYear(), periodo.fim.getMonth(), periodo.fim.getDate(), 0, 0, 0, 0);
}

function mesmaData_(a, b) {
  return a instanceof Date && b instanceof Date &&
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
}

/**
 * A competencia tem valor PROPRIO, vindo da aba Depreciacao Mensal.
 *
 * E a evidencia de que o usuario ja importou (ou digitou) os valores daquele
 * mes. Diferente do valor que vem do cadastro do veiculo, que existe sempre e
 * portanto nao prova nada.
 */
function competenciaTemValorImportado_(mesRef) {
  let alvo = '';
  try { alvo = normalizarMesReferencia_(mesRef); } catch (e) { return false; }
  if (!alvo) return false;
  return lerDepreciacaoMensal_().some(function (l) {
    try { return normalizarMesReferencia_(l[COL_DM.COMPETENCIA - 1]) === alvo; } catch (e) { return false; }
  });
}

/**
 * Quando a depreciacao do mes pode ser gerada e lancada.
 *
 * V4.49: eram duas regras colapsadas numa. A pergunta nao e "ja chegou o fim do
 * mes?", e "o valor do mes ja esta definido?". Importar a planilha de
 * depreciacao e exatamente isso: o valor de cada bem vem do arquivo, nao muda
 * mais, e esperar o dia 30 para gravar o que ja se sabe no dia 5 nao protege
 * nada — so faz o custo chegar atrasado ao Resumo.
 *
 * Sem importacao, a regra antiga continua: o valor vem do CADASTRO, que o
 * usuario pode editar a qualquer momento ate o fim do mes, e gerar no dia 5
 * congelaria um numero que ainda vai mudar.
 *
 * O `mesRef` nao e opcional por conveniencia: sem ele a funcao nao sabe qual
 * competencia olhar e cairia silenciosamente na regra antiga. A regra estatica
 * em conferir_depreciacao_antecipada.js exige os dois argumentos em todo lugar.
 */
function depreciacaoLiberada_(periodo, mesRef) {
  if (competenciaTemValorImportado_(mesRef)) return true;
  return hojeNoFuso_().getTime() >= dataUltimoDiaPeriodo_(periodo).getTime();
}

/** Por que a depreciacao ainda nao esta liberada — para a tela dizer o que fazer. */
function textoDepreciacaoAguardando_(periodo, mesExtenso) {
  return 'A depreciação de ' + mesExtenso + ' ainda não tem valor próprio: ela viria do ' +
    'cadastro dos veículos, que pode mudar até o fim do mês. Importe a planilha de ' +
    'depreciação da competência e ela entra na hora — ou aguarde ' +
    formatarData_(dataUltimoDiaPeriodo_(periodo)) + ', quando o valor do cadastro é usado.';
}

function totalDepreciacaoLancadaPlacaPeriodo_(placa, periodo) {
  const sheet = aba_(ABAS.LANCAMENTOS);
  const n = quantidadeLancamentosReais_();
  if (n < 1) return 0;
  const dados = sheet.getRange(2, 1, n, 5).getValues();
  const alvo = normalizaPlaca_(placa);
  return dados.reduce(function (soma, l) {
    const data = l[0];
    if (!(data instanceof Date) || data < periodo.inicio || data > periodo.fim) return soma;
    if (normalizaPlaca_(l[1]) !== alvo || ['Depreciação', 'Depreciacao'].indexOf(String(l[2] || '').trim()) === -1) return soma;
    return soma + (Number(l[4]) || 0);
  }, 0);
}

/** Situação da depreciação de cada veículo ativo na competência aberta. */
// ==========================================================================
// IPVA anual em 12 parcelas (V4.8.7)
// ==========================================================================

const PREFIXO_GRUPO_IPVA_ = 'IPVA-';
const PARCELAS_IPVA_ = 12;

/**
 * Divide um valor em N parcelas de centavos exatos.
 *
 * R$ 1.000 em 12 nao da numero redondo: 83,333... Arredondar as 12 para 83,33
 * somaria R$ 999,96 e o IPVA do ano ficaria R$ 0,04 menor do que a nota — uma
 * diferenca pequena que destroi a conciliacao justamente de quem confere.
 * A sobra vai toda na ULTIMA parcela.
 */
function dividirEmParcelas_(valorTotal, quantidade) {
  const centavosTotal = Math.round(Number(valorTotal) * 100);
  const base = Math.floor(centavosTotal / quantidade);
  const parcelas = [];
  let acumulado = 0;
  for (let i = 0; i < quantidade - 1; i++) {
    parcelas.push(base / 100);
    acumulado += base;
  }
  parcelas.push((centavosTotal - acumulado) / 100);
  return parcelas;
}

/** "2026-07" + 3 -> "2026-10". Aritmetica de competencia, sem Date. */
function somarMesesCompetencia_(mesRef, meses) {
  const partes = normalizarMesReferencia_(mesRef).split('-');
  const indice = Number(partes[0]) * 12 + (Number(partes[1]) - 1) + Number(meses);
  const ano = Math.floor(indice / 12);
  const mes = (indice % 12) + 1;
  return ano + '-' + (mes < 10 ? '0' : '') + mes;
}

/** Parcelas de IPVA ja lancadas para a placa, agrupadas pelo grupo de origem. */
/**
 * Lancamento com data futura POR DESENHO, nao por engano.
 *
 * Desde a V4.8.7 o IPVA e lancado como 12 parcelas, cada uma datada no fim da
 * SUA competencia — inclusive as que ainda nao chegaram. Isso e o ponto delas:
 * o encargo anual aparece diluido mes a mes no mapa, em vez de pesar tudo num
 * mes so.
 *
 * O validador de "lancamento em periodo futuro" nasceu para pegar quem digitou
 * 2027 no lugar de 2026, e nao sabia dessas. Resultado: toda parcela agendada
 * virava pendencia, e a lista enchia de itens que ninguem consegue resolver
 * porque nao sao problema — exatamente o tipo de ruido que faz o operador parar
 * de olhar a tela de conferencia.
 *
 * O reconhecimento e pelo marcador de grupo que lancarIpvaAnual_ grava na
 * observacao, nao so pelo tipo: um IPVA avulso digitado com data errada CONTINUA
 * sendo acusado, que e o comportamento certo.
 */
function lancamentoAgendado_(linha) {
  if (String(linha[L_.TIPO] || '').trim() !== 'IPVA') return false;
  return new RegExp(PREFIXO_GRUPO_IPVA_ + '[A-Za-z0-9]+')
    .test(String(linha[L_.OBSERVACAO] || ''));
}

/**
 * Indice de IPVA por placa, construido numa passagem so.
 *
 * Antes isto varria TODOS os lancamentos uma vez POR PLACA. A tela de IPVA e o
 * alerta diario percorrem a frota inteira chamando esta funcao, entao com 167
 * veiculos e 20 mil lancamentos davam 3,3 milhoes de iteracoes, com regex de
 * normalizacao de placa em cada uma. Medido: 1,07 s so nisto, em Node — no
 * Apps Script, varias vezes mais.
 *
 * O indice e amarrado a IDENTIDADE do array de lancamentos, como o memo da
 * classificacao: quando LANCAMENTOS_EXEC_CACHE_ cai, a releitura devolve um
 * array novo e o indice se descarta sozinho. Sem segundo lugar para lembrar.
 */
let IPVA_INDICE_EXEC_ = null;

function indiceIpvaPorPlaca_() {
  const fonte = lerLancamentos_();
  if (IPVA_INDICE_EXEC_ && IPVA_INDICE_EXEC_.fonte === fonte) return IPVA_INDICE_EXEC_.mapa;
  const mapa = {};
  fonte.forEach(function (l) {
    if (String(l[L_.TIPO] || '').trim() !== 'IPVA') return;
    const chave = '#' + normalizaPlaca_(l[L_.PLACA]);
    const grupos = mapa[chave] || (mapa[chave] = {});
    const achado = String(l[L_.OBSERVACAO] || '').match(/IPVA-[A-Za-z0-9]+/);
    const grupo = achado ? achado[0] : '(sem grupo)';
    if (!grupos[grupo]) grupos[grupo] = { parcelas: 0, total: 0, competencias: [] };
    grupos[grupo].parcelas++;
    grupos[grupo].total += Number(l[L_.VALOR]) || 0;
    grupos[grupo].competencias.push(String(l[L_.PERIODO] || ''));
  });
  IPVA_INDICE_EXEC_ = { fonte: fonte, mapa: mapa };
  return mapa;
}

function gruposIpvaDaPlaca_(placa) {
  const guardado = indiceIpvaPorPlaca_()['#' + normalizaPlaca_(placa)];
  if (!guardado) return {};
  // Copia: quem mexer no resultado nao pode corromper o indice da execucao.
  const copia = {};
  Object.keys(guardado).forEach(function (g) {
    copia[g] = { parcelas: guardado[g].parcelas, total: guardado[g].total,
      competencias: guardado[g].competencias.slice() };
  });
  return copia;
}

/**
 * Lanca o IPVA anual de um veiculo como 12 parcelas mensais.
 *
 * Gera 12 LINHAS em vez de guardar uma linha anual e dividir na hora de somar.
 * O motivo e consistencia: com uma linha so, o Resumo mostraria R$ 200 e o
 * Extrato do mesmo mes mostraria R$ 2.400. Discordancia silenciosa entre duas
 * telas do mesmo sistema e o que faz o usuario parar de confiar nos numeros.
 *
 * Cada parcela cai no ULTIMO dia da sua competencia — inclusive em competencias
 * futuras, que o fluxo normal de lancamento recusa. Por isso escreve direto,
 * pelo mesmo caminho que gerarDepreciacaoMensal_ usa.
 */
function lancarIpvaAnual_(dados) {
  exigirExecucaoMutacao_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) {
    return { ok: false, mensagem: 'Outro lançamento está em andamento. Tente de novo em instantes.' };
  }
  try {
    const erros = [];
    const resolvido = resolverVeiculo_((dados && dados.placa) || '', false);
    if (!resolvido.ok) {
      return { ok: false, mensagem: resolvido.mensagem || 'Informe a placa ou o patrimônio.' };
    }
    const placa = normalizaPlaca_(resolvido.veiculo.placa);

    const valorAnual = Number(String((dados && dados.valorAnual) || '').toString().replace(',', '.'));
    if (!isFinite(valorAnual) || valorAnual <= 0) erros.push('Informe o valor ANUAL do IPVA.');
    if (valorAnual > 1000000) erros.push('Valor acima do limite de segurança. Confira a nota.');

    const documento = String((dados && dados.documento) || '').trim().slice(0, 160);
    if (!documento) erros.push('Informe o número do documento (DUA, guia ou NF do IPVA).');

    let mesInicial;
    try {
      mesInicial = normalizarMesReferencia_((dados && dados.mesInicial) || param_('MES_REFERENCIA'));
    } catch (e) {
      erros.push('Competência inicial inválida. Use o formato AAAA-MM.');
    }
    if (erros.length) return { ok: false, mensagem: erros.join('\n') };

    // Mesmo documento ja lancado para a placa: quase sempre e duplo clique ou
    // relancamento sem querer. 12 parcelas duplicadas dobram o IPVA do ano
    // inteiro, entao aqui a recusa e deliberada.
    const jaLancado = lerLancamentos_().filter(function (l) {
      return String(l[L_.TIPO] || '').trim() === 'IPVA' &&
        normalizaPlaca_(l[L_.PLACA]) === placa &&
        String(l[L_.DOCUMENTO] || '').trim().toUpperCase() === documento.toUpperCase();
    });
    if (jaLancado.length && !(dados && dados.confirmarDuplicidade === true)) {
      return {
        ok: false, duplicidade: true,
        mensagem: 'O documento ' + documento + ' já tem ' + jaLancado.length +
          ' parcela(s) de IPVA lançada(s) para ' + placa +
          '. Confirme se realmente quer lançar outro ano com o mesmo documento.',
      };
    }

    const grupo = PREFIXO_GRUPO_IPVA_ + Utilities.getUuid().slice(0, 8).toUpperCase();
    const valores = dividirEmParcelas_(valorAnual, PARCELAS_IPVA_);
    const classificacao = classificacaoVeiculoAtual_(placa);

    const linhas = valores.map(function (valor, i) {
      const competencia = somarMesesCompetencia_(mesInicial, i);
      const periodoParcela = periodoDoMes_(competencia);
      const fim = periodoParcela.fim;
      const data = new Date(fim.getFullYear(), fim.getMonth(), fim.getDate(), 12, 0, 0);
      return linhaLancamento_({
        DATA: data, PLACA: resolvido.veiculo.placa, TIPO: 'IPVA', VALOR: valor,
        DOCUMENTO: documento,
        OBSERVACAO: 'IPVA ' + grupo + ' • parcela ' + (i + 1) + '/' + PARCELAS_IPVA_ +
          ' • competência ' + competencia + ' • anual R$ ' + numBR_(valorAnual),
        CENTRO: classificacao.centro, CATEGORIA: classificacao.categoria,
        ID: novoIdLancamento_(),
      });
    });

    const sheet = aba_(ABAS.LANCAMENTOS);
    const gravacao = gravarBlocoLancamentos_(sheet, linhas, { formatar: true });
    if (!gravacao.ok) return { ok: false, mensagem: 'IPVA NÃO lançado. ' + gravacao.mensagem };
    invalidarCacheInicio_();
    atualizarResumoSeguro_();
    registrarLog_('IPVA anual', placa + ' • ' + grupo + ' • R$ ' + valorAnual.toFixed(2) +
      ' em ' + PARCELAS_IPVA_ + ' parcelas a partir de ' + mesInicial);

    return {
      ok: true,
      grupo: grupo,
      parcelas: linhas.length,
      valorParcela: valores[0],
      mensagem: 'IPVA de ' + placa + ' lançado: R$ ' + valorAnual.toFixed(2).replace('.', ',') +
        ' em ' + PARCELAS_IPVA_ + ' parcelas de R$ ' + valores[0].toFixed(2).replace('.', ',') +
        (valores[PARCELAS_IPVA_ - 1] !== valores[0]
          ? ' (a última de R$ ' + valores[PARCELAS_IPVA_ - 1].toFixed(2).replace('.', ',') +
            ', para fechar o centavo)' : '') +
        ', de ' + mesInicial + ' a ' + somarMesesCompetencia_(mesInicial, PARCELAS_IPVA_ - 1) +
        '. Grupo ' + grupo + '.',
    };
  } finally {
    lock.releaseLock();
  }
}

function webLancarIpva(token, dados) {
  autorizarContextoWeb_(token, 'ADMIN');
  return lancarIpvaAnual_(dados);
}

/** Situacao do IPVA por veiculo: o que foi lancado e o que falta. */
function webSituacaoIpva(token) {
  exigirPerfilToken_(token, PERFIS_ACESSO);
  const linhas = [];
  dadosVeiculosExecucao_().forEach(function (v) {
    const placa = String(v[COL_VEIC.PLACA - 1] || '').trim();
    if (!placa) return;
    const sugerido = Number(v[COL_VEIC.IPVA - 1]) || 0;
    const grupos = gruposIpvaDaPlaca_(placa);
    const nomes = Object.keys(grupos);
    const lancado = nomes.reduce(function (t, g) { return t + grupos[g].total; }, 0);
    const parcelas = nomes.reduce(function (t, g) { return t + grupos[g].parcelas; }, 0);
    if (!sugerido && !parcelas) return;   // veiculo sem IPVA nenhum nao polui a lista
    linhas.push([placa, String(v[COL_VEIC.DESCRICAO - 1] || ''), sugerido, lancado,
      parcelas, nomes.join(', ')]);
  });
  linhas.sort(function (a, b) { return b[3] - a[3]; });
  return {
    colunas: [col_('Placa'), col_('Veículo'), col_('Valor sugerido (cadastro)', 'moeda'),
      col_('Lançado em parcelas', 'moeda'), col_('Parcelas', 'numero'), col_('Grupos')],
    linhas: linhas,
    totais: [null, null,
      linhas.reduce(function (t, l) { return t + l[2]; }, 0),
      linhas.reduce(function (t, l) { return t + l[3]; }, 0),
      linhas.reduce(function (t, l) { return t + l[4]; }, 0), null],
    mensagem: 'O valor do cadastro é apenas sugestão ao lançar. O que entra no mapa ' +
      'são as parcelas lançadas.',
  };
}

// ============================================================ depreciação mensal
//
// V4.18: a depreciação de cada bem passou a vir do arquivo mensal do contábil,
// por competência, em vez de sair só do campo fixo do cadastro de Veículos.
// O campo do cadastro continua existindo como RESERVA: bem que não veio no
// arquivo do mês é depreciado pelo valor de cadastro, e o sistema diz que usou
// a reserva. Assim nada deixa de ser depreciado por esquecimento no arquivo.

const COL_DM = { COMPETENCIA: 1, BEM: 2, PLACA: 3, VALOR: 4, ORIGEM: 5,
  ATUALIZADO: 6, RESPONSAVEL: 7 };
const TOTAL_COL_DM = totalColunas_(COL_DM);

const ORIGEM_DEP_IMPORTADO_ = 'IMPORTADO';
const ORIGEM_DEP_MANUAL_ = 'MANUAL';
const ORIGEM_DEP_CADASTRO_ = 'CADASTRO';

let DEPRECIACAO_MENSAL_EXEC_CACHE_ = null;

function lerDepreciacaoMensal_() {
  if (DEPRECIACAO_MENSAL_EXEC_CACHE_) return DEPRECIACAO_MENSAL_EXEC_CACHE_;
  const sheet = ss_().getSheetByName(ABAS.DEPRECIACAO_MENSAL);
  DEPRECIACAO_MENSAL_EXEC_CACHE_ = (sheet && sheet.getLastRow() >= 2)
    ? sheet.getRange(2, 1, sheet.getLastRow() - 1, TOTAL_COL_DM).getValues()
      .filter(function (l) { return l[COL_DM.COMPETENCIA - 1] && l[COL_DM.BEM - 1]; })
    : [];
  return DEPRECIACAO_MENSAL_EXEC_CACHE_;
}

function invalidarCacheDepreciacaoMensal_() { DEPRECIACAO_MENSAL_EXEC_CACHE_ = null; }

/**
 * Converte o valor como ele chega de uma colagem de planilha.
 *
 * A armadilha e o ponto sozinho: em pt-BR "4.310" e quatro mil e trezentos,
 * mas "470.04" e quatrocentos e setenta. Errar isso multiplica ou divide a
 * depreciacao por mil, e NAO da erro — so grava o numero errado.
 *
 * Regra, nesta ordem:
 *   1. ha virgula e ponto  -> o ULTIMO que aparecer e o decimal
 *   2. so virgula          -> decimal
 *   3. so ponto, com exatamente 3 digitos depois do unico ponto -> milhar
 *   4. so ponto            -> decimal
 *
 * Mesmo assim a importacao mostra o total antes de gravar, para ser conferido
 * contra o "Total Geral" do arquivo: heuristica boa ainda e heuristica.
 */
function valorImportadoParaNumero_(bruto) {
  let t = String(bruto == null ? '' : bruto).trim();
  if (!t) return null;
  t = t.replace(/^R\$\s*/i, '').replace(/\s/g, '');
  const negativo = /^\(.*\)$/.test(t) || /^-/.test(t);
  t = t.replace(/[()\-]/g, '');
  if (!/^[\d.,]+$/.test(t)) return null;

  const ultimaVirgula = t.lastIndexOf(',');
  const ultimoPonto = t.lastIndexOf('.');
  let limpo;
  if (ultimaVirgula !== -1 && ultimoPonto !== -1) {
    const decimal = ultimaVirgula > ultimoPonto ? ',' : '.';
    const milhar = decimal === ',' ? '.' : ',';
    limpo = t.split(milhar).join('').replace(decimal, '.');
  } else if (ultimaVirgula !== -1) {
    limpo = t.split(',').join('.');
    if (limpo.split('.').length > 2) return null;   // 1,234,567 nao e pt-BR
  } else if (ultimoPonto !== -1) {
    const pontos = t.split('.').length - 1;
    const depois = t.length - ultimoPonto - 1;
    limpo = (pontos > 1 || depois === 3) ? t.split('.').join('') : t;
  } else {
    limpo = t;
  }
  const n = Number(limpo);
  if (!isFinite(n)) return null;
  return Math.round((negativo ? -n : n) * 100) / 100;
}

/** Linha que e cabecalho ou totalizador, e nao um bem. */
function linhaNaoEhBem_(primeira) {
  const t = String(primeira == null ? '' : primeira).trim();
  if (!t) return true;
  const semAcento = t.toUpperCase()
    .replace(/[ÁÀÂÃÄ]/g, 'A').replace(/[ÉÈÊË]/g, 'E').replace(/[ÍÌÎÏ]/g, 'I')
    .replace(/[ÓÒÔÕÖ]/g, 'O').replace(/[ÚÙÛÜ]/g, 'U').replace(/Ç/g, 'C');
  // "Total Geral" e a ultima linha do arquivo do contabil. Importa-la criaria
  // um bem fantasma com a soma de todos os outros.
  if (/^TOTAL\b/.test(semAcento) || /\bTOTAL GERAL\b/.test(semAcento)) return true;
  if (semAcento === 'BEM' || semAcento === 'PATRIMONIO' || semAcento === 'CODIGO') return true;
  return false;
}

/**
 * Le a colagem do arquivo de bens e devolve o que seria gravado, SEM gravar.
 *
 * Devolve tambem o que nao entrou e por que: linha ignorada em silencio e o
 * jeito mais facil de perder um bem inteiro sem ninguem notar.
 */
function analisarImportacaoDepreciacao_(texto) {
  const linhas = String(texto == null ? '' : texto).split(/\r?\n/);
  const itens = [];
  const ignoradas = [];
  const vistos = {};
  let duplicadas = 0;

  linhas.forEach(function (linha, i) {
    if (!String(linha).trim()) return;
    const celulas = String(linha).split(/\t|;/).map(function (c) { return String(c).trim(); });
    const bem = chavePatrimonio_(celulas[0]);
    if (linhaNaoEhBem_(celulas[0])) return;          // cabeçalho e total saem calados
    if (celulas.length < 2) {
      ignoradas.push({ linha: i + 1, texto: linha.slice(0, 60), motivo: 'sem a coluna do valor' });
      return;
    }
    const valor = valorImportadoParaNumero_(celulas[celulas.length - 1]);
    if (valor === null) {
      ignoradas.push({ linha: i + 1, texto: linha.slice(0, 60),
        motivo: 'valor não reconhecido: "' + celulas[celulas.length - 1] + '"' });
      return;
    }
    if (valor <= 0) {
      ignoradas.push({ linha: i + 1, texto: linha.slice(0, 60),
        motivo: 'valor zero ou negativo (R$ ' + numBR_(valor, 2) + ')' });
      return;
    }
    const chave = '#' + bem;
    if (vistos[chave] !== undefined) {
      // O mesmo bem duas vezes: somar seria inventar, e o ultimo vencer seria
      // escolher no escuro. Soma e avisa, para o total bater com o arquivo.
      itens[vistos[chave]].valor = Math.round((itens[vistos[chave]].valor + valor) * 100) / 100;
      itens[vistos[chave]].vezes++;
      duplicadas++;
      return;
    }
    vistos[chave] = itens.length;
    itens.push({ bem: bem, valor: valor, vezes: 1 });
  });

  // Casa cada bem com o cadastro: sem placa, o custo nao tem centro para ir.
  const porPatrimonio = {};
  const porFrouxo = {};
  dadosVeiculosExecucao_().forEach(function (v) {
    const pat = chavePatrimonio_(v[COL_VEIC.CODIGO - 1]);
    if (!pat) return;
    if (porPatrimonio[pat] === undefined) porPatrimonio[pat] = v;
    else porPatrimonio[pat] = 'AMBIGUO';
    const fx = '#' + patrimonioFrouxo_(pat);
    if (porFrouxo[fx] === undefined) porFrouxo[fx] = { patrimonio: pat, veiculo: v };
    else porFrouxo[fx] = 'AMBIGUO';
  });
  const semCadastro = [];
  const ambiguos = [];
  const quaseAcertos = [];
  itens.forEach(function (it) {
    const achado = porPatrimonio[it.bem];
    if (achado === undefined) {
      it.placa = '';
      semCadastro.push(it.bem);
      // Quase-acerto: existe no cadastro um codigo que so difere em zero a
      // esquerda ou pontuacao. NAO casa — so conta, para o operador decidir
      // qual dos dois esta errado.
      const perto = porFrouxo['#' + patrimonioFrouxo_(it.bem)];
      if (perto && perto !== 'AMBIGUO' && perto.patrimonio !== it.bem) {
        quaseAcertos.push({ noArquivo: it.bem, noCadastro: perto.patrimonio,
          placa: String(perto.veiculo[COL_VEIC.PLACA - 1] || '').trim(),
          descricao: String(perto.veiculo[COL_VEIC.DESCRICAO - 1] || '').trim() });
      }
      return;
    }
    if (achado === 'AMBIGUO') { it.placa = ''; ambiguos.push(it.bem); return; }
    it.placa = String(achado[COL_VEIC.PLACA - 1] || '').trim();
    it.descricao = String(achado[COL_VEIC.DESCRICAO - 1] || '').trim();
  });

  return {
    itens: itens,
    total: itens.reduce(function (t, i) { return t + i.valor; }, 0),
    quantidade: itens.length,
    duplicadas: duplicadas,
    ignoradas: ignoradas,
    semCadastro: semCadastro,
    ambiguos: ambiguos,
    quaseAcertos: quaseAcertos,
    // Bens do cadastro que o arquivo NAO trouxe: vao depreciar pela reserva.
    // Saber disso antes de gravar e melhor que descobrir no fechamento.
    prontos: itens.filter(function (i) { return i.placa; }).length,
  };
}

/**
 * Forma frouxa do patrimonio, SO para achar quase-acerto.
 *
 * "10000017" e "0010000017" sao o mesmo bem para um humano e bens diferentes
 * para o sistema. Casar os dois automaticamente seria pior que nao casar:
 * dois veiculos distintos podem legitimamente ter codigos que so diferem em
 * zero a esquerda, e a depreciacao iria para o errado em silencio. Esta forma
 * serve so para AVISAR, nunca para decidir.
 */
function patrimonioFrouxo_(valor) {
  const t = chavePatrimonio_(valor).replace(/[^A-Z0-9]/g, '').replace(/^0+/, '');
  return t || chavePatrimonio_(valor).replace(/[^A-Z0-9]/g, '');
}

/**
 * Audita o vinculo placa <-> bem no cadastro, sem depender de arquivo nenhum.
 *
 * Tres coisas quebram a importacao, e so uma delas e barulhenta:
 *   - patrimonio duplicado   -> ja e pendencia; a importacao recusa
 *   - veiculo ativo SEM patrimonio -> SILENCIOSO: nunca casa, nunca reclama
 *   - patrimonios que so diferem em zero a esquerda -> o arquivo casa com um
 *     e o operador jura que mandou o outro
 */
function conferirVinculoBemPlaca_() {
  const semPatrimonio = [];
  const porPatrimonio = {};
  const porFrouxo = {};
  let ativos = 0;

  dadosVeiculosExecucao_().forEach(function (v) {
    const placa = String(v[COL_VEIC.PLACA - 1] || '').trim();
    if (!placa) return;
    const ativo = String(v[COL_VEIC.ATIVO - 1] || '').trim().toUpperCase() !== 'NAO';
    if (!ativo) return;
    ativos++;
    const pat = chavePatrimonio_(v[COL_VEIC.CODIGO - 1]);
    const descricao = String(v[COL_VEIC.DESCRICAO - 1] || '').trim();
    if (!pat) { semPatrimonio.push({ placa: placa, descricao: descricao }); return; }
    (porPatrimonio['#' + pat] || (porPatrimonio['#' + pat] = [])).push(placa);
    (porFrouxo['#' + patrimonioFrouxo_(pat)] || (porFrouxo['#' + patrimonioFrouxo_(pat)] = []))
      .push({ placa: placa, patrimonio: pat });
  });

  const duplicados = Object.keys(porPatrimonio)
    .filter(function (k) { return porPatrimonio[k].length > 1; })
    .map(function (k) { return { patrimonio: k.slice(1), placas: porPatrimonio[k] }; });

  // Codigos diferentes que viram o mesmo depois de tirar zero a esquerda.
  const parecidos = Object.keys(porFrouxo)
    .map(function (k) {
      const distintos = {};
      porFrouxo[k].forEach(function (x) { distintos[x.patrimonio] = true; });
      return Object.keys(distintos).length > 1 ? { formas: Object.keys(distintos),
        placas: porFrouxo[k].map(function (x) { return x.placa; }) } : null;
    })
    .filter(function (x) { return x; });

  return {
    ativos: ativos,
    comPatrimonio: ativos - semPatrimonio.length,
    semPatrimonio: semPatrimonio,
    duplicados: duplicados,
    parecidos: parecidos,
    ok: !semPatrimonio.length && !duplicados.length && !parecidos.length,
  };
}

/** Valores da competencia, por patrimonio. Indice de uma passagem. */
let DEP_MENSAL_INDICE_EXEC_ = null;

function valoresDepreciacaoDaCompetencia_(mesRef) {
  const alvo = normalizarMesReferencia_(mesRef);
  const fonte = lerDepreciacaoMensal_();
  if (!DEP_MENSAL_INDICE_EXEC_ || DEP_MENSAL_INDICE_EXEC_.fonte !== fonte) {
    const porMes = {};
    fonte.forEach(function (l) {
      // normalizarMesReferencia_, NAO String(): "2026-08" numa celula sem
      // formato texto vira Date no Sheets, e String(Date) da
      // "Sat Aug 01 2026 ...". Comparar isso com "2026-08" nunca casa, e o
      // sintoma e o pior possivel: o bem aparece na lista (que normaliza) e
      // a situacao diz SEM VALOR (que nao normalizava). Mesma armadilha da
      // V4.8, agora num lugar novo.
      let mes;
      try { mes = normalizarMesReferencia_(l[COL_DM.COMPETENCIA - 1]); }
      catch (e) { return; }
      const bem = chavePatrimonio_(l[COL_DM.BEM - 1]);
      if (!mes || !bem) return;
      const m = porMes['#' + mes] || (porMes['#' + mes] = {});
      m['#' + bem] = {
        valor: Number(l[COL_DM.VALOR - 1]) || 0,
        origem: String(l[COL_DM.ORIGEM - 1] || '').trim() || ORIGEM_DEP_IMPORTADO_,
      };
    });
    DEP_MENSAL_INDICE_EXEC_ = { fonte: fonte, porMes: porMes };
  }
  return DEP_MENSAL_INDICE_EXEC_.porMes['#' + alvo] || {};
}

/**
 * Valor a depreciar de um bem na competencia, e de onde ele veio.
 *
 * A ordem e a decisao do usuario: o arquivo do mes manda; na falta dele, o
 * campo do cadastro entra como reserva, e isso fica DITO. Reserva silenciosa
 * seria indistinguivel de valor conferido.
 */
function valorDepreciacaoDoBem_(patrimonio, valorCadastro, valoresDoMes) {
  const chave = '#' + chavePatrimonio_(patrimonio);
  const doMes = valoresDoMes[chave];
  if (doMes && doMes.valor > 0) return { valor: doMes.valor, origem: doMes.origem };
  return { valor: Number(valorCadastro) || 0, origem: ORIGEM_DEP_CADASTRO_ };
}

/**
 * Grava os valores de UMA competencia, substituindo o que havia dela.
 *
 * Substitui em vez de somar: importar o mesmo arquivo duas vezes tem de dar o
 * mesmo resultado. Outras competencias ficam intactas.
 */
function gravarDepreciacaoCompetencia_(mesRef, itens, origem, responsavel) {
  exigirExecucaoMutacao_();
  const alvo = normalizarMesReferencia_(mesRef);
  const sheet = aba_(ABAS.DEPRECIACAO_MENSAL, true);
  garantirColunas_(sheet, TOTAL_COL_DM);
  garantirCabecalhoAba_(sheet, ABAS.DEPRECIACAO_MENSAL);

  const outras = lerDepreciacaoMensal_().filter(function (l) {
    return normalizarMesReferencia_(l[COL_DM.COMPETENCIA - 1]) !== alvo;
  });
  const agora = new Date();
  const quem = String(responsavel || emailContextoAtual_() || 'sistema');
  const novas = itens.map(function (i) {
    const linha = new Array(TOTAL_COL_DM).fill('');
    linha[COL_DM.COMPETENCIA - 1] = alvo;
    linha[COL_DM.BEM - 1] = chavePatrimonio_(i.bem);
    linha[COL_DM.PLACA - 1] = String(i.placa || '');
    linha[COL_DM.VALOR - 1] = Number(i.valor) || 0;
    linha[COL_DM.ORIGEM - 1] = String(i.origem || origem || ORIGEM_DEP_IMPORTADO_);
    linha[COL_DM.ATUALIZADO - 1] = agora;
    linha[COL_DM.RESPONSAVEL - 1] = quem;
    return linha;
  });

  const todas = outras.concat(novas);
  garantirLinhas_(sheet, Math.max(LINHAS_MINIMAS[ABAS.DEPRECIACAO_MENSAL], todas.length + 50));
  const ultima = sheet.getLastRow();
  if (ultima >= 2) sheet.getRange(2, 1, ultima - 1, TOTAL_COL_DM).clearContent();
  if (todas.length) {
    sheet.getRange(2, 1, todas.length, TOTAL_COL_DM).setValues(todas);
    sheet.getRange(2, COL_DM.VALOR, todas.length, 1).setNumberFormat('R$ #,##0.00');
    sheet.getRange(2, COL_DM.ATUALIZADO, todas.length, 1).setNumberFormat('dd/mm/yyyy HH:mm');
    sheet.getRange(2, COL_DM.BEM, todas.length, 1).setNumberFormat('@');
    // Sem isto o Sheets le "2026-08" como data de agosto de 2026 e guarda um
    // Date na celula. A leitura ja normaliza, mas gravar texto como texto
    // evita o problema na origem — e deixa a aba legivel.
    sheet.getRange(2, COL_DM.COMPETENCIA, todas.length, 1).setNumberFormat('@');
  }
  invalidarCacheDepreciacaoMensal_();
  DEP_MENSAL_INDICE_EXEC_ = null;
  return novas.length;
}

/** Os bens ja gravados numa competencia, para a tela listar e editar. */
function bensDaCompetencia_(mesRef) {
  const alvo = normalizarMesReferencia_(mesRef);
  const porPatrimonio = {};
  dadosVeiculosExecucao_().forEach(function (v) {
    const pat = chavePatrimonio_(v[COL_VEIC.CODIGO - 1]);
    if (pat && porPatrimonio[pat] === undefined) porPatrimonio[pat] = v;
  });
  return lerDepreciacaoMensal_()
    .filter(function (l) { return normalizarMesReferencia_(l[COL_DM.COMPETENCIA - 1]) === alvo; })
    .map(function (l) {
      const bem = chavePatrimonio_(l[COL_DM.BEM - 1]);
      const v = porPatrimonio[bem];
      return {
        bem: bem,
        placa: String(l[COL_DM.PLACA - 1] || '') ||
          (v ? String(v[COL_VEIC.PLACA - 1] || '') : ''),
        descricao: v ? String(v[COL_VEIC.DESCRICAO - 1] || '') : '⚠ sem cadastro',
        centro: v ? String(v[COL_VEIC.CENTRO - 1] || '') : '',
        valor: Number(l[COL_DM.VALOR - 1]) || 0,
        origem: String(l[COL_DM.ORIGEM - 1] || ''),
      };
    })
    .sort(function (a, b) { return b.valor - a.valor; });
}

/** Diferenca abaixo disto e ruido de arredondamento, nao erro de valor. */
const CENTAVOS_DEPRECIACAO_ = 0.05;

/**
 * Lancamentos de Depreciacao da competencia, por placa.
 *
 * Guarda as LINHAS, nao so a soma: para acertar um valor e preciso saber qual
 * lancamento corrigir, e se ha mais de um nao da para escolher sozinho.
 */
function lancamentosDepreciacaoDoPeriodo_(periodo) {
  const porPlaca = {};
  lerLancamentos_().forEach(function (l) {
    const d = l[L_.DATA];
    if (!(d instanceof Date) || d < periodo.inicio || d > periodo.fim) return;
    if (['Depreciação', 'Depreciacao'].indexOf(String(l[L_.TIPO] || '').trim()) === -1) return;
    const placa = normalizaPlaca_(l[L_.PLACA]);
    if (!placa) return;
    (porPlaca['#' + placa] || (porPlaca['#' + placa] = [])).push({
      id: String(l[L_.ID] || ''),
      linha: l.linhaPlanilha,
      valor: Number(l[L_.VALOR]) || 0,
      data: d,
      documento: String(l[L_.DOCUMENTO] || ''),
      observacao: String(l[L_.OBSERVACAO] || ''),
    });
  });
  return porPlaca;
}

/**
 * As divergencias entre o que a competencia manda e o que foi lancado.
 *
 * Separa CENTAVOS de DIFERENCA REAL porque sao problemas diferentes com o
 * mesmo rotulo: R$ 0,02 e o lancamento antigo arredondado de outro jeito;
 * R$ 840,07 e o valor do cadastro velho contra o valor novo do contabil.
 * Juntar os dois num unico "DIVERGENTE" faz o operador aprovar no automatico
 * — e um dia aprovar junto uma diferenca que importava.
 */
function divergenciasDepreciacao_(statusPronto) {
  // Recebe o status quando quem chama ja o calculou: webDepreciacao precisa
  // dos dois, e apurar duas vezes e uma varredura inteira do Resumo a toa.
  const status = statusPronto || statusDepreciacaoMensal_();
  const periodo = periodoDoMes_(status.mes);
  const porPlaca = lancamentosDepreciacaoDoPeriodo_(periodo);

  const itens = [];
  status.itens.forEach(function (i) {
    const lancados = porPlaca['#' + normalizaPlaca_(i.placa)] || [];
    const somaLancada = lancados.reduce(function (t, x) { return t + x.valor; }, 0);
    const previsto = Number(i.valorMensal) || 0;
    const diferenca = Math.round((somaLancada - previsto) * 100) / 100;
    if (!lancados.length) return;                       // nada lancado: e PENDENTE, nao divergencia
    if (Math.abs(diferenca) < 0.005) return;            // bate

    let impedimento = '';
    if (lancados.length > 1) {
      impedimento = lancados.length + ' lançamentos de depreciação para esta placa no período — ' +
        'não dá para saber qual ajustar';
    } else if (previsto <= 0) {
      impedimento = 'a competência não tem valor para este bem; ajustar significaria apagar o ' +
        'lançamento, e apagar é decisão sua';
    }

    itens.push({
      placa: i.placa,
      bem: i.bem,
      descricao: i.descricao,
      centro: i.centro,
      previsto: previsto,
      lancado: somaLancada,
      diferenca: diferenca,
      origemValor: i.origemValor,
      quantidade: lancados.length,
      id: lancados.length === 1 ? lancados[0].id : '',
      linha: lancados.length === 1 ? lancados[0].linha : 0,
      centavos: Math.abs(diferenca) <= CENTAVOS_DEPRECIACAO_,
      impedimento: impedimento,
      ajustavel: !impedimento,
    });
  });

  itens.sort(function (a, b) { return Math.abs(b.diferenca) - Math.abs(a.diferenca); });
  const ajustaveis = itens.filter(function (i) { return i.ajustavel; });
  return {
    mes: status.mes,
    mesExtenso: status.mesExtenso,
    itens: itens,
    total: itens.length,
    ajustaveis: ajustaveis.length,
    bloqueadas: itens.length - ajustaveis.length,
    deCentavos: itens.filter(function (i) { return i.centavos; }).length,
    somaDiferenca: Math.round(itens.reduce(function (t, i) { return t + i.diferenca; }, 0) * 100) / 100,
    somaAjustavel: Math.round(ajustaveis.reduce(function (t, i) { return t + i.diferenca; }, 0) * 100) / 100,
  };
}

function statusDepreciacaoMensal_() {
  const mesRef = normalizarMesReferencia_(param_('MES_REFERENCIA'));
  const periodo = periodoDoMes_(mesRef);
  const dataLancamento = dataUltimoDiaPeriodo_(periodo);
  const liberada = depreciacaoLiberada_(periodo, mesRef);
  const veiculos = dadosVeiculosExecucao_();
  const lancados = {};
  const lancadosForaData = {};
  const lancadosConfirmados = {};   // fora da data, mas com a data CONFIRMADA por alguém
  const sheet = aba_(ABAS.LANCAMENTOS);

  const qtdLancDep = quantidadeLancamentosReais_();
  if (qtdLancDep >= 1) {
    sheet.getRange(2, 1, qtdLancDep, COL_LANC.OBSERVACAO).getValues().forEach(function (l) {
      const data = l[0];
      if (!(data instanceof Date) || data < periodo.inicio || data > periodo.fim) return;
      if (['Depreciação', 'Depreciacao'].indexOf(String(l[2] || '').trim()) === -1) return;
      const placa = normalizaPlaca_(l[1]);
      if (!placa) return;
      const valor = Number(l[4]) || 0;
      if (mesmaData_(data, dataLancamento)) {
        lancados[placa] = (lancados[placa] || 0) + valor;
      } else if (observacaoConfirmaData_(l[COL_LANC.OBSERVACAO - 1])) {
        lancadosConfirmados[placa] = (lancadosConfirmados[placa] || 0) + valor;
      } else {
        lancadosForaData[placa] = (lancadosForaData[placa] || 0) + valor;
      }
    });
  }

  const itens = [];
  let previstos = 0, concluidos = 0, pendentes = 0, divergentes = 0, semValor = 0, aguardando = 0;
  let valorPrevisto = 0, valorLancado = 0;
  let deOrigemArquivo = 0, deOrigemReserva = 0;
  const valoresDoMes = valoresDepreciacaoDaCompetencia_(mesRef);

  veiculos.forEach(function (v) {
    const placa = normalizaPlaca_(v[COL_VEIC.PLACA - 1]);
    if (!placa) return;
    const ativo = String(v[COL_VEIC.ATIVO - 1] || '').trim().toUpperCase() !== 'NAO';
    if (!ativo) return;
    const patrimonio = chavePatrimonio_(v[COL_VEIC.CODIGO - 1]);
    const resolvido = valorDepreciacaoDoBem_(patrimonio, v[COL_VEIC.DEPRECIACAO - 1], valoresDoMes);
    const valorMensal = resolvido.valor;
    if (valorMensal > 0) {
      if (resolvido.origem === ORIGEM_DEP_CADASTRO_) deOrigemReserva++;
      else deOrigemArquivo++;
    }
    // Data confirmada conta como lançada: o valor é validado normalmente (OK/DIVERGENTE),
    // só a exigência de ser no último dia é dispensada.
    const lancadoConfirmado = Number(lancadosConfirmados[placa] || 0);
    const lancado = Number(lancados[placa] || 0) + lancadoConfirmado;
    const lancadoForaData = Number(lancadosForaData[placa] || 0);
    let situacao = 'SEM VALOR';

    if (valorMensal > 0) {
      previstos++;
      valorPrevisto += valorMensal;
      valorLancado += lancado + lancadoForaData;

      if (lancadoForaData > 0) {
        situacao = 'DATA INCORRETA';
        divergentes++;
      } else if (lancado === 0) {
        if (liberada) {
          situacao = 'PENDENTE';
          pendentes++;
        } else {
          situacao = 'AGUARDANDO';
          aguardando++;
        }
      } else if (Math.abs(lancado - valorMensal) > 0.01) {
        situacao = 'DIVERGENTE';
        divergentes++;
      } else {
        situacao = 'OK';
        concluidos++;
      }
    } else {
      semValor++;
    }

    itens.push({
      placa: placa,
      bem: patrimonio,
      origemValor: valorMensal > 0 ? resolvido.origem : '',
      descricao: String(v[COL_VEIC.DESCRICAO - 1] || ''),
      centro: String(v[COL_VEIC.CENTRO - 1] || ''),
      // Centro e categoria prontos para o lancamento, colhidos aqui porque a
      // linha do veiculo ja esta em maos. Buscar isto depois, placa por placa,
      // varre a lista inteira de veiculos uma vez por placa.
      centroLancamento: normalizarCentroCusto_(v[COL_VEIC.CENTRO - 1]) || '⚠ sem cadastro',
      categoriaLancamento: String(v[COL_VEIC.CATEGORIA - 1] || '').trim() || '⚠ sem cadastro',
      valorMensal: valorMensal,
      lancado: lancado,
      lancadoForaData: lancadoForaData,
      lancadoConfirmado: lancadoConfirmado,
      dataConfirmada: lancadoConfirmado > 0,
      situacao: situacao,
    });
  });

  return {
    mes: mesRef,
    mesExtenso: nomeDoMes_(mesRef),
    periodo: formatarData_(periodo.inicio) + ' a ' + formatarData_(periodo.fim),
    dataLancamento: formatarData_(dataLancamento),
    liberada: liberada,
    previstos: previstos, concluidos: concluidos, pendentes: pendentes,
    divergentes: divergentes, aguardando: aguardando, semValor: semValor,
    // Quantos aguardam confirmação de data (o botão só aparece se > 0) e quantos já foram confirmados.
    foraDeData: itens.filter(function (i) { return i.situacao === 'DATA INCORRETA'; }).length,
    dataConfirmada: itens.filter(function (i) { return i.dataConfirmada; }).length,
    valorPrevisto: valorPrevisto, valorLancado: valorLancado,
    // Quantos valores vieram do arquivo da competência e quantos caíram na
    // reserva do cadastro. Sem isto a reserva seria indistinguível do
    // valor conferido pelo contábil.
    deOrigemArquivo: deOrigemArquivo, deOrigemReserva: deOrigemReserva,
    itens: itens
  };
}

/**
 * Confirmar a DATA da depreciação (V4.22)
 * ---------------------------------------
 * A depreciação é exigida no último dia do período. Quando o lançamento está na
 * planilha, com o valor certo, mas em outra data DENTRO da competência, o sistema
 * dizia "DATA INCORRETA", contava como divergente e bloqueava o fechamento — mesmo
 * com o custo já somado no Resumo (a soma depende só de a data estar no período).
 *
 * Confirmar = alguém atesta que aquela data está aceita. A confirmação fica GRAVADA
 * NA PRÓPRIA LINHA (início da Observação), então:
 *  - não há tabela nova para instalar, e a marca viaja com o lançamento;
 *  - a data e o valor NÃO são alterados: o Resumo e os relatórios seguem idênticos;
 *  - o valor continua sendo conferido: confirmar a data não esconde divergência.
 */
const MARCA_DATA_DEP_CONFIRMADA_ = '[DATA CONFIRMADA';

function observacaoConfirmaData_(obs) {
  return String(obs || '').indexOf(MARCA_DATA_DEP_CONFIRMADA_) !== -1;
}

/**
 * Confirma a data dos lançamentos de depreciação em situação DATA INCORRETA.
 * `placas` limita a confirmação; sem lista, confirma todas. Só a competência aberta.
 */
function confirmarDataDepreciacao_(placas) {
  exigirExecucaoMutacao_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    return { ok: false, confirmados: [], mensagem: 'Outra operação está em andamento. Tente de novo em alguns segundos.' };
  }
  try {
    const status = statusDepreciacaoMensal_();
    exigirCompetenciaAberta_(status.mes);
    const periodo = periodoDoMes_(status.mes);
    const dataCorreta = dataUltimoDiaPeriodo_(periodo);

    const filtro = {};
    let temFiltro = false;
    (placas || []).forEach(function (p) { filtro['#' + normalizaPlaca_(p)] = true; temFiltro = true; });

    const alvos = {};
    let totalAlvos = 0;
    status.itens.forEach(function (i) {
      if (i.situacao !== 'DATA INCORRETA') return;
      const chave = '#' + normalizaPlaca_(i.placa);
      if (temFiltro && !filtro[chave]) return;
      alvos[chave] = i;
      totalAlvos++;
    });
    if (!totalAlvos) {
      return { ok: false, confirmados: [], mensagem: 'Nenhuma depreciação com data incorreta para confirmar em ' + status.mesExtenso + '.' };
    }

    const sheet = aba_(ABAS.LANCAMENTOS);
    const ultima = ultimaLinhaLancamentoReal_();
    if (ultima < 2) return { ok: false, confirmados: [], mensagem: 'Não há lançamentos.' };
    const n = ultima - 1;
    const faixaObs = sheet.getRange(2, COL_LANC.OBSERVACAO, n, 1);
    const obs = faixaObs.getValues();
    const datas = sheet.getRange(2, COL_LANC.DATA, n, 1).getValues();
    const placasCol = sheet.getRange(2, COL_LANC.PLACA, n, 1).getValues();
    const tipos = sheet.getRange(2, COL_LANC.TIPO, n, 1).getValues();
    const valores = sheet.getRange(2, COL_LANC.VALOR, n, 1).getValues();

    const carimbo = Utilities.formatDate(new Date(), timezone_(), 'dd/MM/yyyy HH:mm');
    const quem = String(emailContextoAtual_() || 'sistema');
    const porPlaca = {};
    let lancamentos = 0;

    for (let i = 0; i < n; i++) {
      const d = datas[i][0];
      if (!(d instanceof Date) || d < periodo.inicio || d > periodo.fim) continue;
      if (mesmaData_(d, dataCorreta)) continue;
      if (['Depreciação', 'Depreciacao'].indexOf(String(tipos[i][0] || '').trim()) === -1) continue;
      const chave = '#' + normalizaPlaca_(placasCol[i][0]);
      if (!alvos[chave]) continue;
      if (observacaoConfirmaData_(obs[i][0])) continue;
      const marca = MARCA_DATA_DEP_CONFIRMADA_ + ' em ' + carimbo + ' por ' + quem +
        ': lançada em ' + formatarData_(d) + ', exigido ' + formatarData_(dataCorreta) + ']';
      // A marca vai NA FRENTE: o corte de 1000 caracteres tira o fim da observação
      // antiga, nunca a confirmação.
      obs[i][0] = (marca + (obs[i][0] ? ' ' + obs[i][0] : '')).slice(0, 1000);
      const p = porPlaca[chave] || (porPlaca[chave] = { placa: alvos[chave].placa, lancamentos: 0, valor: 0 });
      p.lancamentos++;
      p.valor += Number(valores[i][0]) || 0;
      lancamentos++;
    }

    if (!lancamentos) {
      return { ok: false, confirmados: [], mensagem: 'Nenhum lançamento de depreciação com data fora do dia ' +
        formatarData_(dataCorreta) + ' foi encontrado para as placas informadas.' };
    }

    faixaObs.setValues(obs);
    SpreadsheetApp.flush();
    invalidarCacheLancamentos_();
    invalidarCacheInicio_();
    escreverConferencia_(coletarProblemas_());

    const confirmados = Object.keys(porPlaca).map(function (k) { return porPlaca[k]; });
    registrarLog_('Confirmar data da depreciação', status.mes + ' • ' + confirmados.length + ' placa(s) • ' +
      lancamentos + ' lançamento(s) • ' + confirmados.map(function (c) { return c.placa; }).join(', '));
    return {
      ok: true,
      confirmados: confirmados,
      mensagem: lancamentos + ' lançamento(s) de ' + confirmados.length + ' veículo(s) com data confirmada. ' +
        'O valor continua sendo conferido: se ainda houver diferença, aparece como divergente.',
      status: statusDepreciacaoMensal_(),
    };
  } finally {
    lock.releaseLock();
  }
}

/** Menu Fechamento > Confirmar data da depreciação. */
function confirmarDataDepreciacaoComAviso() {
  exigirExecucaoMutacao_();
  const ui = SpreadsheetApp.getUi();
  const status = statusDepreciacaoMensal_();
  const fora = status.itens.filter(function (i) { return i.situacao === 'DATA INCORRETA'; });
  if (!fora.length) {
    alerta_('Confirmar data da depreciação', 'Nenhuma depreciação com data incorreta em ' + status.mesExtenso + '.');
    return;
  }
  const lista = fora.slice(0, 15).map(function (i) {
    return '• ' + i.placa + ' — R$ ' + numBR_(i.lancadoForaData, 2);
  }).join('\n') + (fora.length > 15 ? '\n… e mais ' + (fora.length - 15) + ' veículo(s)' : '');
  const r = ui.alert('Confirmar data da depreciação',
    fora.length + ' veículo(s) com depreciação lançada fora do dia ' + status.dataLancamento + ':\n\n' + lista +
    '\n\nConfirmar mantém data e valor como estão (o custo já está no Resumo) e libera o fechamento ' +
    'quanto à data. A confirmação fica registrada na Observação de cada lançamento e no Log.\n\nConfirma?',
    ui.ButtonSet.YES_NO);
  if (r !== ui.Button.YES) return;
  const res = confirmarDataDepreciacao_();
  alerta_(res.ok ? 'Data confirmada' : 'Nada confirmado', res.mensagem +
    (res.status ? '\n\nPendentes: ' + res.status.pendentes + '\nDivergentes: ' + res.status.divergentes : ''));
}

function gerarDepreciacaoMensal_() {
  exigirExecucaoMutacao_();
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const status = statusDepreciacaoMensal_();
    const periodo = periodoDoMes_(status.mes);
    if (!status.liberada) {
      return {
        gerados: 0,
        status: status,
        mensagem: textoDepreciacaoAguardando_(periodo, status.mesExtenso) +
          ' Até lá ela fica como AGUARDANDO e não conta como pendência.'
      };
    }
    const dataLancamento = new Date(periodo.fim.getFullYear(), periodo.fim.getMonth(), periodo.fim.getDate(), 12, 0, 0);
    const faltantes = status.itens.filter(function (i) { return i.situacao === 'PENDENTE'; });
    if (!faltantes.length) return { gerados: 0, status: status, mensagem: 'Nenhuma depreciação pendente para gerar.' };

    const linhas = faltantes.map(function (i) {
      return linhaLancamento_({
        DATA: dataLancamento, PLACA: i.placa, TIPO: 'Depreciação', VALOR: i.valorMensal,
        DOCUMENTO: 'DEP-' + status.mes,
        OBSERVACAO: 'Depreciação mensal gerada automaticamente para ' + status.mes,
        CENTRO: i.centroLancamento, CATEGORIA: i.categoriaLancamento,
        ID: novoIdLancamento_(),
      });
    });
    const sheet = aba_(ABAS.LANCAMENTOS);
    const gravacao = gravarBlocoLancamentos_(sheet, linhas, { formatar: true });
    if (!gravacao.ok) {
      return { gerados: 0, status: status, mensagem: 'Depreciação NÃO gerada. ' + gravacao.mensagem };
    }
    invalidarCacheInicio_();
    atualizarResumoSeguro_();
    registrarLog_('Depreciação mensal', status.mes + ' • ' + linhas.length + ' veículo(s) • R$ ' +
      faltantes.reduce(function (s, i) { return s + i.valorMensal; }, 0).toFixed(2));
    return {
      gerados: linhas.length,
      status: statusDepreciacaoMensal_(),
      mensagem: linhas.length + ' lançamento(s) de depreciação gerado(s) para ' + status.mesExtenso + '.'
    };
  } finally {
    lock.releaseLock();
  }
}

function webDepreciacao(token, mesRef) {
  exigirPerfilToken_(token, 'ADMIN');
  const status = statusDepreciacaoMensal_();
  const alvo = mesRef ? normalizarMesReferencia_(mesRef) : status.mes;
  return {
    status: status,
    competencia: alvo,
    competenciaAberta: status.mes,
    competencias: competenciasComDepreciacao_(),
    bens: bensDaCompetencia_(alvo),
    totalBens: bensDaCompetencia_(alvo).reduce(function (t, b) { return t + b.valor; }, 0),
    vinculo: conferirVinculoBemPlaca_(),
    // Vem junto com a tela: descobrir que ha divergencia nao pode depender de
    // o operador clicar num botao no meio da pagina.
    divergencias: alvo === status.mes ? divergenciasDepreciacao_(status) : null,
  };
}

function competenciasComDepreciacao_() {
  const vistos = {};
  lerDepreciacaoMensal_().forEach(function (l) {
    vistos[normalizarMesReferencia_(l[COL_DM.COMPETENCIA - 1])] = true;
  });
  vistos[normalizarMesReferencia_(param_('MES_REFERENCIA'))] = true;
  return Object.keys(vistos).sort().reverse();
}

/**
 * Primeiro passo da importacao: le e devolve o que SERIA gravado.
 *
 * Nao grava nada. A tela mostra o total e a contagem para serem conferidos
 * contra o "Total Geral" do arquivo antes de confirmar — a leitura do valor
 * depende de heuristica de separador decimal, e heuristica boa ainda erra.
 */
/**
 * Acerta o VALOR dos lancamentos, em lote e no lugar.
 *
 * A primeira versao chamava corrigirLancamento_ por divergencia, que exclui e
 * regrava. Excluir empurra para cima TODAS as linhas de baixo: com 20 mil
 * lancamentos e 50 divergencias davam meio milhao de linhas copiadas, muito
 * acima do limite de 6 minutos do Apps Script. O cliente nunca recebia
 * resposta e o botao ficava preso em "Acertando...".
 *
 * Aqui sao DUAS escritas no total, independentemente de quantas divergencias.
 * E o lancamento mantem o ID — que as pendencias referenciam e que o
 * excluir-e-regravar trocava.
 *
 * A rastreabilidade fica na propria linha: a observacao passa a dizer de
 * quanto para quanto, quando e por quem. Alem do Log.
 */
function ajustarValoresDepreciacao_(alvos, mes) {
  const sheet = aba_(ABAS.LANCAMENTOS);
  const ultima = ultimaLinhaLancamentoReal_();
  const ajustados = [], falhados = [];
  if (ultima < 2 || !alvos.length) return { ajustados: ajustados, falhados: falhados };

  const n = ultima - 1;
  const faixaValor = sheet.getRange(2, COL_LANC.VALOR, n, 1);
  const faixaObs = sheet.getRange(2, COL_LANC.OBSERVACAO, n, 1);
  const valores = faixaValor.getValues();
  const obs = faixaObs.getValues();
  // Confere a identidade da linha antes de escrever: numero de linha e
  // coordenada que envelhece, e gravar na linha errada trocaria o valor de
  // OUTRO lancamento sem ninguem ver.
  const placas = sheet.getRange(2, COL_LANC.PLACA, n, 1).getValues();
  const tipos = sheet.getRange(2, COL_LANC.TIPO, n, 1).getValues();
  const ids = sheet.getRange(2, COL_LANC.ID, n, 1).getValues();

  const carimbo = Utilities.formatDate(new Date(), timezone_(), 'dd/MM/yyyy HH:mm');
  const quem = String(emailContextoAtual_() || 'sistema');
  let mudou = false;

  alvos.forEach(function (a) {
    const i = Number(a.linha) - 2;
    if (!(i >= 0 && i < n)) {
      falhados.push({ placa: a.placa, motivo: 'linha ' + a.linha + ' fora da faixa de lançamentos' });
      return;
    }
    const idNaLinha = String(ids[i][0] || '').trim();
    if (a.id && idNaLinha && idNaLinha !== a.id) {
      falhados.push({ placa: a.placa, motivo: 'a linha ' + a.linha + ' já é de outro lançamento (' +
        idNaLinha + '); recarregue a tela' });
      return;
    }
    if (normalizaPlaca_(placas[i][0]) !== normalizaPlaca_(a.placa)) {
      falhados.push({ placa: a.placa, motivo: 'a linha ' + a.linha + ' é da placa ' +
        placas[i][0] + '; recarregue a tela' });
      return;
    }
    if (['Depreciação', 'Depreciacao'].indexOf(String(tipos[i][0] || '').trim()) === -1) {
      falhados.push({ placa: a.placa, motivo: 'a linha ' + a.linha + ' não é depreciação' });
      return;
    }
    const de = Number(valores[i][0]) || 0;
    valores[i][0] = a.previsto;
    obs[i][0] = ('Depreciação mensal de ' + mes + ' — valor da competência. ' +
      'Ajustado de R$ ' + numBR_(de, 2) + ' para R$ ' + numBR_(a.previsto, 2) +
      ' em ' + carimbo + ' por ' + quem + '.').slice(0, 1000);
    mudou = true;
    ajustados.push({ placa: a.placa, de: de, para: a.previsto });
  });

  if (mudou) {
    faixaValor.setValues(valores);
    faixaObs.setValues(obs);
    SpreadsheetApp.flush();
    invalidarCacheLancamentos_();
  }
  return { ajustados: ajustados, falhados: falhados };
}

/** Primeiro passo: lista as divergencias, sem mexer em nada. */
function webDepreciacaoDivergencias(token) {
  exigirPerfilToken_(token, 'ADMIN');
  return divergenciasDepreciacao_();
}

/**
 * Segundo passo: acerta o lancamento pelo valor da competencia.
 *
 * Vai por corrigirLancamento_, que exclui e regrava com trilha em Lancamentos
 * Excluidos. Nao e um UPDATE no valor: a correcao de um lancamento ja gerado
 * tem de ficar auditavel, senao o total do mes muda sem rastro.
 *
 * `placas` limita o ajuste ao que o usuario marcou. Sem lista, ajusta todas as
 * ajustaveis — nunca as bloqueadas.
 */
function webDepreciacaoAjustarDivergencias(token, placas) {
  autorizarContextoWeb_(token, 'ADMIN');
  const d = divergenciasDepreciacao_();
  exigirCompetenciaAberta_(d.mes);

  const filtro = {};
  let temFiltro = false;
  (placas || []).forEach(function (p) { filtro['#' + normalizaPlaca_(p)] = true; temFiltro = true; });

  const alvos = d.itens.filter(function (i) {
    if (!i.ajustavel) return false;
    return !temFiltro || filtro['#' + normalizaPlaca_(i.placa)];
  });
  if (!alvos.length) {
    return { ok: false, mensagem: d.bloqueadas
      ? 'Nenhuma divergência ajustável. ' + d.bloqueadas + ' precisa(m) de decisão manual.'
      : 'Nenhuma divergência para ajustar.' };
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    return { ok: false, mensagem: 'Outra operação está em andamento. Tente de novo em alguns segundos.' };
  }
  let ajustados, falhados;
  try {
    const r = ajustarValoresDepreciacao_(alvos, d.mes);
    ajustados = r.ajustados;
    falhados = r.falhados;
  } finally {
    lock.releaseLock();
  }

  invalidarCacheInicio_();
  atualizarResumoSeguro_();
  escreverConferencia_(coletarProblemas_());
  registrarLog_('Ajustar divergências de depreciação',
    d.mes + ' • ' + ajustados.length + ' ajustado(s)' +
    (falhados.length ? ' • ' + falhados.length + ' falhou/falharam' : ''));

  return {
    ok: ajustados.length > 0,
    ajustados: ajustados,
    falhados: falhados,
    mensagem: ajustados.length + ' lançamento(s) acertado(s) pelo valor da competência' +
      (falhados.length ? ' • ' + falhados.length + ' não deu(ram) certo' : '') + '.',
    divergencias: divergenciasDepreciacao_(),
    dados: webDepreciacao(token, d.mes),
  };
}

/** Conferencia do vinculo placa <-> bem, sem arquivo nenhum. */
function webDepreciacaoConferirVinculo(token) {
  exigirPerfilToken_(token, 'ADMIN');
  return conferirVinculoBemPlaca_();
}

function webDepreciacaoAnalisar(token, texto) {
  exigirPerfilToken_(token, 'ADMIN');
  const r = analisarImportacaoDepreciacao_(texto);
  return {
    quantidade: r.quantidade,
    prontos: r.prontos,
    total: r.total,
    duplicadas: r.duplicadas,
    ignoradas: r.ignoradas.slice(0, 30),
    totalIgnoradas: r.ignoradas.length,
    semCadastro: r.semCadastro.slice(0, 30),
    totalSemCadastro: r.semCadastro.length,
    ambiguos: r.ambiguos.slice(0, 20),
    quaseAcertos: r.quaseAcertos.slice(0, 20),
    totalQuaseAcertos: r.quaseAcertos.length,
    amostra: r.itens.slice(0, 8),
  };
}

/**
 * Segundo passo: grava, depois de o usuario ver o total.
 *
 * Bem sem cadastro NAO entra. Sem placa o custo nao tem centro para ir, e um
 * valor gravado que nunca vira lancamento so faria o total da tela divergir
 * do que o Resumo mostra. Volta na lista de recusados, para ser cadastrado.
 */
function webDepreciacaoImportar(token, texto, mesRef) {
  autorizarContextoWeb_(token, 'ADMIN');
  const alvo = normalizarMesReferencia_(mesRef || param_('MES_REFERENCIA'));
  exigirCompetenciaAberta_(alvo);
  const r = analisarImportacaoDepreciacao_(texto);
  const aceitos = r.itens.filter(function (i) { return i.placa; });
  if (!aceitos.length) {
    return { ok: false, mensagem: 'Nenhum bem da colagem casou com o cadastro de veículos. ' +
      'Confira se a primeira coluna é o patrimônio.', recusados: r.semCadastro.slice(0, 30) };
  }
  const gravados = gravarDepreciacaoCompetencia_(alvo, aceitos, ORIGEM_DEP_IMPORTADO_);
  invalidarCacheInicio_();
  registrarLog_('Importar depreciação', alvo + ' • ' + gravados + ' bem(ns) • R$ ' +
    numBR_(aceitos.reduce(function (t, i) { return t + i.valor; }, 0), 2));

  // V4.49: importar JA LANCA. Gravar o valor na aba e deixar o lancamento para
  // um segundo clique era a origem do "o veiculo nao tem custo no periodo":
  // o valor estava na planilha, o Resumo nao sabia dele, e sessenta veiculos
  // apareciam como parados esperando um botao.
  //
  // So na competencia ABERTA: gerarDepreciacaoMensal_ trabalha sobre
  // MES_REFERENCIA, e gerar aqui para outra competencia lancaria no periodo
  // errado, em silencio.
  let lancados = 0;
  let avisoLancamento = '';
  if (alvo === normalizarMesReferencia_(param_('MES_REFERENCIA'))) {
    try {
      const g = gerarDepreciacaoMensal_();
      lancados = g.gerados || 0;
      if (!lancados && g.mensagem) avisoLancamento = ' • ' + g.mensagem;
    } catch (e) {
      // O valor ESTA gravado; o lancamento e que falhou. Dizer que a importacao
      // deu errado faria o usuario importar de novo sem necessidade.
      avisoLancamento = ' • os valores foram gravados, mas o lançamento automático falhou: ' +
        e.message + '. Use "Gerar depreciação mensal".';
      registrarLog_('Importar depreciação', alvo + ' • lançamento automático falhou: ' + e.message);
    }
  } else {
    avisoLancamento = ' • competência fora da aberta: os valores ficam guardados e serão ' +
      'lançados quando ela for a competência aberta';
  }

  return {
    ok: true,
    gravados: gravados,
    lancados: lancados,
    recusados: r.semCadastro.slice(0, 30),
    totalRecusados: r.semCadastro.length,
    mensagem: gravados + ' bem(ns) gravado(s) na competência ' + alvo +
      (lancados ? ' • ' + lancados + ' lançamento(s) de depreciação gerado(s)' : '') +
      (r.semCadastro.length ? ' • ' + r.semCadastro.length + ' sem cadastro de veículo, não entraram' : '') +
      avisoLancamento,
    dados: webDepreciacao(token, alvo),
  };
}

/** Lancamento manual de um bem, ou correcao do valor importado. */
function webDepreciacaoSalvarBem(token, mesRef, bem, valor) {
  autorizarContextoWeb_(token, 'ADMIN');
  const alvo = normalizarMesReferencia_(mesRef || param_('MES_REFERENCIA'));
  exigirCompetenciaAberta_(alvo);
  const patrimonio = chavePatrimonio_(bem);
  if (!patrimonio) return { ok: false, mensagem: 'Informe o bem / patrimônio.' };
  const numero = valorImportadoParaNumero_(valor);
  if (numero === null || numero <= 0) {
    return { ok: false, mensagem: 'Valor inválido: "' + valor + '". Use por exemplo 1.234,56.' };
  }
  const resolvido = resolverVeiculo_(patrimonio, false);
  if (!resolvido.ok) {
    return { ok: false, mensagem: 'Patrimônio ' + patrimonio + ' não está no cadastro de veículos. ' +
      'Cadastre o bem antes de lançar a depreciação dele.' };
  }
  const atuais = bensDaCompetencia_(alvo).filter(function (b) { return b.bem !== patrimonio; });
  atuais.push({ bem: patrimonio, placa: resolvido.veiculo.placa, valor: numero,
    origem: ORIGEM_DEP_MANUAL_ });
  gravarDepreciacaoCompetencia_(alvo, atuais, ORIGEM_DEP_MANUAL_);
  invalidarCacheInicio_();
  registrarLog_('Depreciação manual', alvo + ' • ' + patrimonio + ' • R$ ' + numBR_(numero, 2));
  return { ok: true, mensagem: 'Bem ' + patrimonio + ' gravado em ' + alvo + '.',
    dados: webDepreciacao(token, alvo) };
}

function webDepreciacaoExcluirBem(token, mesRef, bem) {
  autorizarContextoWeb_(token, 'ADMIN');
  const alvo = normalizarMesReferencia_(mesRef || param_('MES_REFERENCIA'));
  exigirCompetenciaAberta_(alvo);
  const patrimonio = chavePatrimonio_(bem);
  const antes = bensDaCompetencia_(alvo);
  const depois = antes.filter(function (b) { return b.bem !== patrimonio; });
  if (depois.length === antes.length) {
    return { ok: false, mensagem: 'Bem ' + patrimonio + ' não está na competência ' + alvo + '.' };
  }
  gravarDepreciacaoCompetencia_(alvo, depois, ORIGEM_DEP_MANUAL_);
  invalidarCacheInicio_();
  registrarLog_('Depreciação removida', alvo + ' • ' + patrimonio);
  return { ok: true, mensagem: 'Bem ' + patrimonio + ' removido de ' + alvo + '.',
    dados: webDepreciacao(token, alvo) };
}

/**
 * Competencia fechada nao recebe depreciacao nova.
 *
 * O mes fechado tem lacre de integridade; mexer no valor depois faria o lacre
 * deixar de bater sem que ninguem tivesse editado um lancamento.
 */
function exigirCompetenciaAberta_(alvo) {
  const aberta = normalizarMesReferencia_(param_('MES_REFERENCIA'));
  if (alvo > aberta) {
    throw new Error('A competência ' + alvo + ' é futura. A aberta é ' + aberta + '.');
  }
  if (alvo < aberta && competenciasFechadas_()[alvo]) {
    throw new Error('A competência ' + alvo + ' está fechada e tem lacre de integridade. ' +
      'Reabra o período antes de alterar a depreciação dela.');
  }
}

function webGerarDepreciacao(token) {
  autorizarContextoWeb_(token, 'ADMIN');
  const r = gerarDepreciacaoMensal_();
  // Revalida para retirar automaticamente as pendências de depreciação recém-resolvidas.
  escreverConferencia_(coletarProblemas_());
  invalidarCacheInicio_();
  return r;
}

/** Confirma a data da depreciação fora do último dia (todas, ou só as `placas`). */
function webDepreciacaoConfirmarData(token, placas) {
  autorizarContextoWeb_(token, 'ADMIN');
  const r = confirmarDataDepreciacao_(placas);
  invalidarCacheInicio_();
  r.dados = webDepreciacao(token);
  return r;
}

// ------------------------------------------------ pendências no Web App

function webPendencias(token) {
  exigirPerfilToken_(token, ['OPERADOR', 'ADMIN']);
  const sheet = garantirAbaPendencias_(false);
  if (!sheet || sheet.getLastRow() < 3) {
    return { total: 0, pendentes: 0, analise: 0, informativos: 0, linhas: [] };
  }
  const dados = sheet.getRange(3, 1, sheet.getLastRow() - 2, 7).getValues();
  const linhas = [];
  let pendentes = 0, analise = 0, informativos = 0;
  const contarDepreciacao = depreciacaoPodeContarComoPendencia_();
  dados.forEach(function (l, i) {
    if (!l[0] || String(l[0]).trim() === 'Nenhum problema encontrado.') return;
    // Compatibilidade com versões anteriores: se ficaram linhas antigas de depreciação
    // gravadas na guia, elas não aparecem nem contam antes do último dia do período.
    if (!contarDepreciacao && ehPendenciaDepreciacao_(l[2])) return;
    const status = String(l[4] || 'PENDENTE').trim().toUpperCase();
    if (status === 'PENDENTE') pendentes++;
    if (status === 'EM ANÁLISE') analise++;
    if (status === STATUS_INFORMATIVO_) informativos++;
    linhas.push({
      linha: i + 3, origem: String(l[0] || ''), placa: String(l[1] || ''),
      problema: String(l[2] || ''), detalhe: String(l[3] || ''),
      status: status, observacao: String(l[5] || ''),
      // V4.9.1: quando o problema e um campo faltando numa linha conhecida, a
      // tela mostra o campo e grava a correcao — em vez de so deixar marcar
      // RESOLVIDO com o dado ainda errado.
      correcao: correcaoDaPendencia_(String(l[0] || ''), String(l[2] || ''),
        String(l[3] || ''), String(l[1] || '')),
      // Quando nao da para corrigir por um campo, a tela mostra o caminho certo
      // em vez de deixar so Status/Observacao, que resolve nada.
      acao: acaoDaPendencia_(String(l[2] || '')),
      validadoEm: l[6] instanceof Date ? Utilities.formatDate(l[6], timezone_(), 'dd/MM/yyyy HH:mm') : String(l[6] || '')
    });
  });
  return { total: pendentes + analise, pendentes: pendentes, analise: analise,
    informativos: informativos, linhas: linhas, listas: listasDeCorrecao_() };
}

// ====================================================== V4.9.1: corrigir pendência na hora
/**
 * A tela de pendencias listava o problema e oferecia Status + Observacao. Dava
 * para marcar RESOLVIDO escrevendo "serviço" na observacao — e o lancamento
 * continuava sem detalhe nenhum. A pendencia sumia da contagem, o dado ficava
 * errado, e a conferencia passava a mentir.
 *
 * Agora, quando o problema e um campo faltando numa linha conhecida, a tela traz
 * o campo e grava a correcao na base. A pendencia some porque foi RESOLVIDA, nao
 * porque alguem disse que estava.
 *
 * Nem todo problema entra aqui, de proposito. Ficam de fora:
 *  - os que nao sao de uma linha so (soma de rateio, placa duplicada);
 *  - os que exigem cadastro novo, nao edicao (placa nao cadastrada);
 *  - datas. Mudar a data de um lancamento muda a COMPETENCIA dele, podendo
 *    joga-lo para dentro ou para fora de um periodo fechado e alterando o hash
 *    de integridade. Isso nao pode acontecer num campo de preenchimento rapido.
 */
const CORRECOES_PENDENCIA_ = {};
/**
 * Alguns problemas trazem um valor variavel no proprio nome — por exemplo
 * "Descrição do veículo com erro (#REF!)". Busca exata nunca casaria, entao
 * essas ficam num registro por PREFIXO.
 */
const CORRECOES_PENDENCIA_PREFIXO_ = [];

function registrarCorrecaoPendencia_(problema, spec) { CORRECOES_PENDENCIA_[problema] = spec; }

function registrarCorrecaoPendenciaPorPrefixo_(prefixo, spec) {
  CORRECOES_PENDENCIA_PREFIXO_.push({ prefixo: prefixo, spec: spec });
}

/**
 * Listas de opcoes dos campos de correcao, resolvidas POR NOME.
 *
 * Antes cada spec carregava a propria funcao e correcaoDaPendencia_ a chamava
 * uma vez POR PENDENCIA. Com 110 pendencias e 170 veiculos isso era 110
 * reconstrucoes da lista de placas por requisicao — e, pior, as 110 copias
 * identicas viajavam para o navegador: 117 KB onde bastavam 43.
 *
 * Agora a spec diz so o NOME da lista, webPendencias manda cada uma uma vez, e
 * a tela resolve. Nome em vez de funcao tambem deixa a spec serializavel, o que
 * e o que permite manda-la para o cliente sem avaliar nada.
 */
function opcoesDaLista_(nome) {
  if (nome === 'naturezas') return NATUREZAS_OFICINA.slice();
  if (nome === 'tipos') return TIPOS_DESPESA_MANUAL.slice();
  if (nome === 'centros') return listaCentros_();
  if (nome === 'categorias') return listaCategorias_();
  if (nome === 'placas') return listaPlacas_(false);
  if (nome === 'situacao') return ['SIM', 'NAO'];
  return [];
}

/** Todas as listas usadas pelos campos de correcao, montadas UMA vez. */
function listasDeCorrecao_() {
  const nomes = {};
  Object.keys(CORRECOES_PENDENCIA_).forEach(function (k) {
    if (CORRECOES_PENDENCIA_[k].lista) nomes[CORRECOES_PENDENCIA_[k].lista] = true;
  });
  CORRECOES_PENDENCIA_PREFIXO_.forEach(function (x) {
    if (x.spec.lista) nomes[x.spec.lista] = true;
  });
  const saida = {};
  Object.keys(nomes).forEach(function (n) { saida[n] = opcoesDaLista_(n); });
  return saida;
}

/**
 * Campos de uma spec, sempre como lista.
 *
 * A maioria das pendencias se resolve num campo so, e por isso a spec nasceu
 * com coluna/tipo/rotulo soltos. Mas "preco fora da curva" nao tem UM culpado:
 * a razao pode estar errada pelo valor ou pela quantidade, e so quem olha o
 * lancamento sabe qual. Mandar o operador para outra tela para metade dos casos
 * e empurrar o trabalho para longe de onde ele ja esta.
 *
 * Specs de um campo continuam escritas do jeito curto; esta funcao as embrulha.
 */
function camposDaSpec_(spec) {
  if (spec.campos) return spec.campos;
  return [{ chave: 'valor', coluna: spec.coluna, tipo: spec.tipo, rotulo: spec.rotulo,
    ajuda: spec.ajuda || '', lista: spec.lista || null,
    minimo: spec.minimo, minimoNumero: spec.minimoNumero,
    travaCompetencia: spec.travaCompetencia === true }];
}

/** Spec de correcao de um problema: exata primeiro, depois por prefixo. */
function specDaPendencia_(problema) {
  const nome = String(problema || '').trim();
  if (CORRECOES_PENDENCIA_[nome]) return CORRECOES_PENDENCIA_[nome];
  for (let i = 0; i < CORRECOES_PENDENCIA_PREFIXO_.length; i++) {
    if (nome.indexOf(CORRECOES_PENDENCIA_PREFIXO_[i].prefixo) === 0) {
      return CORRECOES_PENDENCIA_PREFIXO_[i].spec;
    }
  }
  return null;
}

(function () {
  const L = ABAS.LANCAMENTOS, O = ABAS.ODOMETRO, V = ABAS.VEICULOS;

  registrarCorrecaoPendencia_('Oficina sem natureza da despesa', {
    aba: L, coluna: COL_LANC.NATUREZA_OFICINA, tipo: 'lista', rotulo: 'Natureza da despesa',
    ajuda: 'classifique como peça, serviço ou outra natureza',
    lista: 'naturezas' });

  registrarCorrecaoPendencia_('Oficina sem detalhe da peça/serviço', {
    aba: L, coluna: COL_LANC.DETALHE_OFICINA, tipo: 'texto', rotulo: 'Detalhe da peça / serviço',
    ajuda: 'descreva o que foi comprado ou executado', minimo: 3 });

  registrarCorrecaoPendencia_('Oficina sem NF/OS/documento', {
    aba: L, coluna: COL_LANC.DOCUMENTO, tipo: 'texto', rotulo: 'NF / OS / documento',
    ajuda: 'informe o documento que comprova a despesa' });

  registrarCorrecaoPendencia_('Lançamento incompleto (sem tipo de despesa)', {
    aba: L, coluna: COL_LANC.TIPO, tipo: 'lista', rotulo: 'Tipo de despesa',
    lista: 'tipos' });

  registrarCorrecaoPendencia_('Tipo de despesa desconhecido', {
    aba: L, coluna: COL_LANC.TIPO, tipo: 'lista', rotulo: 'Tipo de despesa',
    lista: 'tipos' });

  registrarCorrecaoPendencia_('Lançamento sem centro de custo congelado', {
    aba: L, coluna: COL_LANC.CENTRO, tipo: 'lista', rotulo: 'Centro de custo',
    lista: 'centros' });

  registrarCorrecaoPendencia_('Lançamento sem categoria congelada', {
    aba: L, coluna: COL_LANC.CATEGORIA, tipo: 'lista', rotulo: 'Categoria',
    lista: 'categorias' });

  registrarCorrecaoPendencia_('Valor negativo', {
    aba: L, coluna: COL_LANC.VALOR, tipo: 'numero', rotulo: 'Valor R$', minimoNumero: 0,
    ajuda: 'despesa é valor positivo; estorno se faz excluindo o lançamento' });

  registrarCorrecaoPendencia_('Litros informados num tipo que não é abastecimento', {
    aba: L, coluna: COL_LANC.LITROS, tipo: 'numero', rotulo: 'Litros', minimoNumero: 0,
    ajuda: 'zere os litros, ou corrija o tipo de despesa no lançamento' });

  // ---- datas. Ficaram de fora ate a V4.9.2 por um motivo que continua valendo:
  // mudar a data de um lancamento muda a COMPETENCIA dele. Agora entram, mas com
  // trava — ver travaCompetenciaFechada_: a gravacao e recusada se a data velha
  // OU a nova cair num mes ja fechado, porque isso mexeria no hash de integridade
  // de um periodo que ja foi assinado.
  registrarCorrecaoPendencia_('Data inválida', {
    aba: L, coluna: COL_LANC.DATA, tipo: 'data', rotulo: 'Data do lançamento',
    travaCompetencia: true,
    ajuda: 'a data define a competência; mês já fechado é recusado' });

  registrarCorrecaoPendencia_('Lançamento em período futuro', {
    aba: L, coluna: COL_LANC.DATA, tipo: 'data', rotulo: 'Data do lançamento',
    travaCompetencia: true,
    ajuda: 'a data define a competência; mês já fechado é recusado' });

  registrarCorrecaoPendencia_('Data de odômetro inválida', {
    aba: O, coluna: 1, tipo: 'data', rotulo: 'Data da leitura',
    travaCompetencia: true });

  registrarCorrecaoPendencia_('Leitura de KM em período futuro', {
    aba: O, coluna: 1, tipo: 'data', rotulo: 'Data da leitura',
    travaCompetencia: true });

  // ---- placa do lancamento. Corrigir aqui e melhor que cadastrar um veiculo
  // fantasma so para a pendencia sumir.
  registrarCorrecaoPendencia_('Placa não cadastrada em Veículos', {
    aba: L, coluna: COL_LANC.PLACA, tipo: 'lista', rotulo: 'Placa / ID',
    ajuda: 'escolha o veículo certo; se a placa existe mesmo, cadastre-a em Veículos',
    lista: 'placas' });

  // ---- cadastro do veiculo (ADMIN, localizado pela placa)
  registrarCorrecaoPendencia_('Lançamento do período em veículo inativo', {
    aba: V, coluna: COL_VEIC.ATIVO, tipo: 'lista', rotulo: 'Situação do veículo',
    localizar: 'placa', perfil: 'ADMIN',
    ajuda: 'reative se ele voltou a rodar; se o lançamento é que está errado, corrija a placa dele',
    lista: 'situacao' });

  registrarCorrecaoPendencia_('Centro de custo do veículo ativo não existe na aba Centros de Custo', {
    aba: V, coluna: COL_VEIC.CENTRO, tipo: 'lista', rotulo: 'Centro de custo',
    localizar: 'placa', perfil: 'ADMIN',
    lista: 'centros' });

  registrarCorrecaoPendencia_('Veículo ativo sem Código Patrimônio', {
    aba: V, coluna: COL_VEIC.CODIGO, tipo: 'texto', rotulo: 'Código Patrimônio',
    localizar: 'placa', perfil: 'ADMIN',
    ajuda: 'o mesmo número que vem na coluna "Bem" do arquivo de depreciação' });

  registrarCorrecaoPendencia_('Código Patrimônio duplicado', {
    aba: V, coluna: COL_VEIC.CODIGO, tipo: 'texto', rotulo: 'Código Patrimônio',
    localizar: 'placa', perfil: 'ADMIN',
    ajuda: 'informe o código correto deste veículo; o outro continua como está' });

  // ---- celulas do cadastro com erro de formula (#REF!, #N/A...). O nome do campo
  // vem no proprio texto do problema, entao a busca e por PREFIXO.
  registrarCorrecaoPendenciaPorPrefixo_('Descrição do veículo com erro', {
    aba: V, coluna: COL_VEIC.DESCRICAO, tipo: 'texto', rotulo: 'Descrição',
    localizar: 'placa', perfil: 'ADMIN' });

  registrarCorrecaoPendenciaPorPrefixo_('Categoria do veículo com erro', {
    aba: V, coluna: COL_VEIC.CATEGORIA, tipo: 'lista', rotulo: 'Categoria',
    localizar: 'placa', perfil: 'ADMIN',
    lista: 'categorias' });

  registrarCorrecaoPendenciaPorPrefixo_('Centro de Custo do veículo com erro', {
    aba: V, coluna: COL_VEIC.CENTRO, tipo: 'lista', rotulo: 'Centro de custo',
    localizar: 'placa', perfil: 'ADMIN',
    lista: 'centros' });

  // Preço fora da curva não tem UM culpado: a razão pode estar errada pelo
  // valor ou pela quantidade, e só quem olha o lançamento sabe qual. Oferece os
  // dois e grava o que for preenchido — exigir ambos obrigaria a redigitar um
  // número que já está certo, que é como se erra um número certo.
  registrarCorrecaoPendencia_('Preço por quilo fora da curva', {
    aba: L, campos: [
      { chave: 'valor', coluna: COL_LANC.VALOR, tipo: 'numero', rotulo: 'Valor R$',
        minimoNumero: 0, ajuda: 'o que a nota realmente cobrou' },
      // botijao: liga a calculadora de unidades na tela. A NF de GLP vem em
      // UNIDADES ("Qtde 6 • botijão de 20 KG"), e quem lê "20 KG" na descrição
      // digita 20 em vez de 120 — perdendo o 6 e sextuplicando o preço por quilo.
      { chave: 'quantidade', coluna: COL_LANC.LITROS, tipo: 'numero',
        rotulo: 'Quantidade (kg)', minimoNumero: 0, botijao: true,
        ajuda: 'o TOTAL em quilos: 6 botijões de 20 kg = 120 kg' },
    ] });

  registrarCorrecaoPendencia_('Preço por litro fora da curva', {
    aba: L, campos: [
      { chave: 'valor', coluna: COL_LANC.VALOR, tipo: 'numero', rotulo: 'Valor R$',
        minimoNumero: 0, ajuda: 'o que a nota realmente cobrou' },
      { chave: 'quantidade', coluna: COL_LANC.LITROS, tipo: 'numero',
        rotulo: 'Litros', minimoNumero: 0, ajuda: 'litros abastecidos' },
    ] });

  registrarCorrecaoPendencia_('KM/horímetro inválido', {
    aba: O, coluna: 3, tipo: 'numero', rotulo: 'KM / horímetro', minimoNumero: 0 });

  registrarCorrecaoPendencia_('Leitura de KM menor que a anterior', {
    aba: O, coluna: 3, tipo: 'numero', rotulo: 'KM / horímetro', minimoNumero: 0,
    ajuda: 'confira o odômetro do veículo; leitura que retrocede quebra o KM rodado' });

  // Veiculos nao tem numero de linha na pendencia: a linha e achada pela placa.
  // Cadastro de veiculo e ADMIN em todo o resto do sistema (webSalvarVeiculo);
  // seria incoerente o operador alterar o mesmo campo por esta porta.
  registrarCorrecaoPendencia_('Veículo ativo sem centro de custo', {
    aba: V, coluna: COL_VEIC.CENTRO, tipo: 'lista', rotulo: 'Centro de custo',
    localizar: 'placa', perfil: 'ADMIN',
    lista: 'centros' });

  registrarCorrecaoPendencia_('Veículo ativo sem categoria', {
    aba: V, coluna: COL_VEIC.CATEGORIA, tipo: 'lista', rotulo: 'Categoria',
    localizar: 'placa', perfil: 'ADMIN',
    lista: 'categorias' });
})();

/**
 * Pendencias que NAO se resolvem por um campo, mas tem um caminho certo.
 *
 * Antes a tela nao dizia nada e o operador ficava com Status/Observacao, que e
 * o mesmo que nada. Aqui ela aponta o que fazer: ou um botao que executa a
 * rotina que ja existe, ou um atalho para a tela onde aquilo se resolve.
 *
 *   tipo 'rotina' -> botao que chama a funcao nomeada em `executar`
 *   tipo 'atalho' -> botao que abre a tela `tela`
 */
const ACOES_PENDENCIA_ = {
  'Lançamento sem ID de auditoria': {
    tipo: 'rotina', executar: 'ids', rotulo: 'Gerar os IDs que faltam',
    explicacao: 'O ID é gerado pelo sistema, não digitado. A rotina preenche ' +
      'todos os lançamentos que estão sem ele.' },
  'ID de lançamento duplicado': {
    tipo: 'rotina', executar: 'ids', rotulo: 'Gerar os IDs que faltam',
    explicacao: 'Se um dos lançamentos ficou sem ID, a rotina resolve. Dois ' +
      'lançamentos com o MESMO ID preenchido precisam de olho humano: um deles ' +
      'costuma ser cópia indevida do outro.' },
  'Soma dos percentuais de rateio não fecha 100%': {
    tipo: 'atalho', tela: 'centros', rotulo: 'Abrir centros de custo',
    explicacao: 'Não é um campo só: os percentuais se ajustam em conjunto, na ' +
      'tela de centros, e valem para a competência aberta.' },
  'Depreciação mensal não lançada': {
    tipo: 'atalho', tela: 'depreciacao', rotulo: 'Abrir depreciação mensal',
    explicacao: 'A depreciação é lançada em lote pelo botão “Gerar pendentes”, ' +
      'no último dia do período.' },
  'Depreciação mensal divergente': {
    tipo: 'atalho', tela: 'depreciacao', rotulo: 'Abrir depreciação mensal',
    explicacao: 'O valor lançado não bate com o cadastro. Confira os dois antes ' +
      'de relançar — mexer num campo só esconderia a diferença em vez de explicá-la.' },
  'Depreciação lançada fora do último dia do período': {
    tipo: 'atalho', tela: 'depreciacao', rotulo: 'Abrir depreciação mensal',
    explicacao: 'A data do lançamento é que está errada, e mudá-la pode trocar a ' +
      'competência. Se a data está aceita, use “Confirmar data da depreciação” ' +
      '(menu Fechamento ou tela de depreciação): o lançamento fica como está e a ' +
      'pendência some.' },
  'Abasteceu e não registrou KM nenhum': {
    tipo: 'atalho', tela: 'lancar', rotulo: 'Lançar leitura de odômetro',
    explicacao: 'O veículo abasteceu e não tem nenhuma leitura de odômetro no ' +
      'período. Sem leitura não há km/L nem custo por KM para este veículo.' },
  'Abasteceu mais de uma vez e só tem uma leitura de KM': {
    tipo: 'atalho', tela: 'lancar', rotulo: 'Lançar leitura de odômetro',
    explicacao: 'Falta uma LEITURA, não um campo errado: houve mais de um ' +
      'abastecimento e só um deles trouxe o KM. O percurso entre eles ficou sem medida.' },
  'Leituras de KM do período são todas iguais': {
    tipo: 'atalho', tela: 'lancar', rotulo: 'Conferir as leituras do veículo',
    explicacao: 'Há duas ou mais leituras no período e todas com o mesmo KM. ' +
      'Ou o veículo não rodou, ou alguma leitura foi repetida por engano.' },

};

/**
 * O status INFORMATIVO continua ACEITO, mas nada mais o produz.
 *
 * A V4.46 criou esse status para "Sem nenhum custo no periodo" parar de contar
 * como pendencia e de bloquear o fechamento. Na V4.47 essa linha saiu da
 * conferencia de vez: virou relatorio. O status fica porque planilha que rodou
 * a V4.46 TEM linhas gravadas com ele — e, se a lista de status nao o
 * aceitasse, a revalidacao as devolveria para PENDENTE e o fechamento voltaria
 * a travar, por uma versao de meia hora atras. Elas somem sozinhas na primeira
 * revalidacao; ate la, nao contam.
 */
const STATUS_INFORMATIVO_ = 'INFORMATIVO';
const STATUS_PENDENCIA_ = ['PENDENTE', 'EM ANÁLISE', 'RESOLVIDO', STATUS_INFORMATIVO_];

/**
 * Problemas que NASCEM informativos, e continuam informativos.
 *
 * "Lançamento em período futuro" descreve, por definição, algo que está FORA do
 * período que se está fechando: a despesa não entra no Resumo deste mês e não
 * pode torná-lo errado. Travar o fechamento por causa dela é travar novembro
 * por causa de dezembro — e o operador não tem como resolver, porque não há
 * nada errado para corrigir.
 *
 * O aviso CONTINUA: ele nasceu para pegar quem digitou 2027 no lugar de 2026, e
 * isso ainda precisa aparecer. Mas como ponto de atenção, não como tranca.
 *
 * E é FORÇADO a cada revalidação, não só no nascimento: a linha que já está
 * gravada como PENDENTE numa planilha em uso continuaria bloqueando para
 * sempre, e o usuário teria de trocar o status de cada uma na mão sem saber
 * disso.
 */
const PROBLEMAS_INFORMATIVOS_ = [
  'Lançamento em período futuro',
  'Leitura de KM em período futuro',
];

/** Dono único do status com que uma pendência nasce — e do que a prende nele. */
function statusInicialPendencia_(problema) {
  return PROBLEMAS_INFORMATIVOS_.indexOf(String(problema == null ? '' : problema).trim()) !== -1
    ? STATUS_INFORMATIVO_ : 'PENDENTE';
}

/** O problema é informativo por natureza? */
function ehProblemaInformativo_(problema) {
  return statusInicialPendencia_(problema) === STATUS_INFORMATIVO_;
}

function acaoDaPendencia_(problema) {
  return ACOES_PENDENCIA_[String(problema || '').trim()] || null;
}

/** Executa a rotina de reparo associada a uma pendencia. */
function webAcaoPendencia(token, linhaPendencia) {
  autorizarContextoWeb_(token, 'ADMIN');
  const sheetPend = garantirAbaPendencias_(false);
  const alvo = Math.floor(Number(linhaPendencia) || 0);
  if (!sheetPend || alvo < 3 || alvo > sheetPend.getLastRow()) {
    return { ok: false, mensagem: 'Pendência não encontrada. Clique em “Revalidar”.' };
  }
  const problema = String(sheetPend.getRange(alvo, 3).getValue() || '').trim();
  const acao = acaoDaPendencia_(problema);
  if (!acao || acao.tipo !== 'rotina') {
    return { ok: false, mensagem: 'Esta pendência não tem rotina automática.' };
  }

  let feito;
  if (acao.executar === 'ids') feito = garantirIdsLancamentos_();
  else return { ok: false, mensagem: 'Rotina desconhecida: ' + acao.executar + '.' };

  invalidarCachesDaAba_(ABAS.LANCAMENTOS);
  registrarLog_('Rotina de pendência', problema + ' • ' + acao.executar + ' • ' + feito + ' item(ns)');
  const revalidacao = revalidarPendenciasSeguro_();
  if (!revalidacao.ok) {
    return { ok: true, revalidou: false, pendentes: null,
      mensagem: feito + ' lançamento(s) receberam ID. MAS a lista não pôde ser ' +
        'refeita: ' + revalidacao.erro + ' — rode "Instalar / atualizar sistema".' };
  }
  return {
    ok: true, revalidou: true,
    mensagem: feito + ' lançamento(s) receberam ID. ' +
      revalidacao.pendentes + ' pendência(s) em aberto.',
    pendentes: revalidacao.pendentes,
  };
}

/** Coluna da placa em cada aba, para a reverificacao do alvo. */
function colunaPlacaDaAba_(aba) {
  if (aba === ABAS.LANCAMENTOS) return COL_LANC.PLACA;
  if (aba === ABAS.ODOMETRO) return 2;
  if (aba === ABAS.VEICULOS) return COL_VEIC.PLACA;
  return 0;
}

/**
 * Numero da linha alvo, extraido do detalhe da pendencia ("linha 35 • ...").
 *
 * O formato e gerado pelo proprio coletor, sempre com esse prefixo. Quando nao
 * casa, a pendencia simplesmente nao e corrigivel pela tela — que e o padrao
 * seguro: melhor nao oferecer o campo do que gravar na linha errada.
 */
function linhaAlvoPendencia_(detalhe) {
  const texto = String(detalhe || '').trim();
  const padrao = /^linha\s+(\d+)\b/.exec(texto);
  if (padrao) return Number(padrao[1]);
  // Rede de seguranca para detalhes que escrevem "(linha 96)" no fim. O formato
  // oficial e o prefixo — ha regra estatica na suite cobrando isso —, mas um
  // parser rigido demais transforma divergencia de texto em campo que some da
  // tela sem erro nenhum, que foi exatamente o que aconteceu com a leitura de
  // KM retrocedida.
  const solto = /\blinha\s+(\d+)\b/.exec(texto);
  return solto ? Number(solto[1]) : 0;
}

/** Descricao da correcao possivel para uma pendencia, ou null. */
function correcaoDaPendencia_(origem, problema, detalhe, placa) {
  const spec = specDaPendencia_(problema);
  if (!spec) return null;
  if (spec.aba !== origem) return null;
  const porPlaca = spec.localizar === 'placa';
  const linha = porPlaca ? 0 : linhaAlvoPendencia_(detalhe);
  if (!porPlaca && linha < 2) return null;
  if (porPlaca && !String(placa || '').trim()) return null;
  return {
    aba: spec.aba, linha: linha, id: idAlvoPendencia_(detalhe),
    somenteAdmin: spec.perfil === 'ADMIN',
    campos: camposDaSpec_(spec).map(function (c) {
      return { chave: c.chave, tipo: c.tipo, rotulo: c.rotulo,
        ajuda: c.ajuda || '', lista: c.lista || null, botijao: c.botijao === true };
    }),
  };
}

/**
 * Localiza e CONFERE a linha que a correcao vai tocar.
 *
 * A reverificacao nao e zelo excessivo. O numero da linha foi gravado quando a
 * conferencia rodou; se alguem apagou uma linha de Lançamentos desde entao, a
 * "linha 35" aponta hoje para outro lancamento — e gravar ali corromperia um
 * registro que estava certo, em silencio. Conferir a placa antes de escrever e
 * o que impede isso.
 */
function alvoCorrecaoPendencia_(spec, linhaAlvo, placaEsperada, idEsperado) {
  const sheet = aba_(spec.aba);
  const colPlaca = colunaPlacaDaAba_(spec.aba);
  const esperada = normalizaPlaca_(placaEsperada);

  // O ID manda, quando existe. O numero da linha e uma coordenada que envelhece:
  // excluir um lancamento sobe as de baixo uma casa, e a "linha 39" passa a ser
  // outra despesa. O ID identifica o REGISTRO, entao reencontra o alvo certo
  // mesmo depois do deslocamento — em vez de recusar, ou de gravar no vizinho.
  if (idEsperado && spec.aba === ABAS.LANCAMENTOS) {
    const ultimaLanc = sheet.getLastRow();
    if (ultimaLanc >= 2) {
      const ids = sheet.getRange(2, COL_LANC.ID, ultimaLanc - 1, 1).getDisplayValues();
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0] || '').trim() === idEsperado) {
          return { ok: true, sheet: sheet, linha: i + 2, porId: true };
        }
      }
    }
    return { ok: false, mensagem: 'O lançamento ' + idEsperado + ' não está mais na base ' +
      '— pode ter sido excluído. Clique em “Revalidar” para a lista ser refeita.' };
  }

  if (spec.localizar === 'placa') {
    if (!esperada) return { ok: false, mensagem: 'A pendência não tem placa para localizar o cadastro.' };
    const ultima = sheet.getLastRow();
    if (ultima < 2) return { ok: false, mensagem: 'A aba ' + spec.aba + ' está vazia.' };
    const placas = sheet.getRange(2, colPlaca, ultima - 1, 1).getValues();
    for (let i = 0; i < placas.length; i++) {
      if (normalizaPlaca_(placas[i][0]) === esperada) return { ok: true, sheet: sheet, linha: i + 2 };
    }
    return { ok: false, mensagem: 'Placa ' + placaEsperada + ' não encontrada em ' + spec.aba + '.' };
  }

  if (linhaAlvo < 2 || linhaAlvo > sheet.getLastRow()) {
    return { ok: false, mensagem: 'A linha ' + linhaAlvo + ' não existe mais em ' + spec.aba +
      '. Clique em “Revalidar” para a lista ser refeita.' };
  }
  const atual = normalizaPlaca_(sheet.getRange(linhaAlvo, colPlaca).getValue());
  if (esperada && atual !== esperada) {
    return { ok: false, mensagem: 'A linha ' + linhaAlvo + ' de ' + spec.aba + ' não é mais do ' +
      'veículo ' + placaEsperada + ' (está como ' + (atual || 'vazia') + '). A base mudou desde a ' +
      'última conferência — clique em “Revalidar” antes de corrigir.' };
  }
  return { ok: true, sheet: sheet, linha: linhaAlvo };
}

/** Competencias ja fechadas, lidas do Historico. */
function competenciasFechadas_() {
  const fechadas = {};
  const hist = ss_().getSheetByName(ABAS.HISTORICO);
  if (hist && hist.getLastRow() >= 2) {
    hist.getRange(2, 1, hist.getLastRow() - 1, 1).getDisplayValues().forEach(function (l) {
      const m = String(l[0] || '').trim();
      if (/^\d{4}-\d{2}$/.test(m)) fechadas[m] = true;
    });
  }
  return fechadas;
}

/**
 * Impede que uma correcao de data toque um periodo ja fechado.
 *
 * Confere os DOIS lados. A data nova obviamente — ninguem pode empurrar despesa
 * para dentro de um mes assinado. Mas a velha tambem: tirar um lancamento de um
 * mes fechado muda o total e o hash dele por tras, e o fechamento deixa de
 * valer sem ninguem saber. Nos dois casos a correcao e recusada e a saida e
 * reabrir a competencia, de proposito e por escrito.
 */
function travaCompetenciaFechada_(dataAntiga, dataNova) {
  const fechadas = competenciasFechadas_();
  const lados = [
    { rotulo: 'A data atual', data: dataAntiga },
    { rotulo: 'A data nova', data: dataNova },
  ];
  for (let i = 0; i < lados.length; i++) {
    const d = lados[i].data;
    if (!(d instanceof Date) || isNaN(d.getTime())) continue;
    const mes = mesCompetenciaDaData_(d);
    if (fechadas[mes]) {
      return { ok: false, mensagem: lados[i].rotulo + ' cai na competência ' + mes +
        ', que já foi fechada. Corrigir aqui mudaria o total e o hash de um período ' +
        'assinado. Reabra a competência antes, se for mesmo o caso.' };
    }
  }
  return { ok: true };
}

/** Converte e valida o valor digitado conforme o tipo do campo. */
function valorCorrecaoPendencia_(spec, bruto) {
  if (spec.tipo === 'data') {
    // O <input type="date"> manda AAAA-MM-DD. Montar com new Date(texto) leria
    // como UTC e poderia voltar um dia em fuso negativo — o que, num sistema com
    // corte no dia 25, joga o lancamento para a competencia anterior.
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(bruto || '').trim());
    if (!m) return { ok: false, mensagem: spec.rotulo + ': informe uma data válida.' };
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0, 0);
    if (isNaN(d.getTime()) || d.getDate() !== Number(m[3])) {
      return { ok: false, mensagem: spec.rotulo + ': essa data não existe.' };
    }
    const limite = new Date();
    limite.setFullYear(limite.getFullYear() + 1);
    if (d > limite) {
      return { ok: false, mensagem: spec.rotulo + ': data mais de um ano no futuro.' };
    }
    return { ok: true, valor: d };
  }
  if (spec.tipo === 'numero') {
    const texto = String(bruto === undefined || bruto === null ? '' : bruto).trim()
      .replace(/\./g, '').replace(',', '.');
    const n = texto === '' ? NaN : Number(texto);
    if (!isFinite(n)) return { ok: false, mensagem: spec.rotulo + ': informe um número.' };
    if (spec.minimoNumero !== undefined && n < spec.minimoNumero) {
      return { ok: false, mensagem: spec.rotulo + ': não pode ser menor que ' + spec.minimoNumero + '.' };
    }
    return { ok: true, valor: n };
  }
  const texto = String(bruto === undefined || bruto === null ? '' : bruto).trim();
  if (spec.tipo === 'lista') {
    const opcoes = opcoesDaLista_(spec.lista);
    if (opcoes.indexOf(texto) === -1) {
      return { ok: false, mensagem: spec.rotulo + ': escolha uma das opções da lista.' };
    }
    return { ok: true, valor: texto };
  }
  if (!texto) return { ok: false, mensagem: spec.rotulo + ' não pode ficar em branco.' };
  if (spec.minimo && texto.length < spec.minimo) {
    return { ok: false, mensagem: spec.rotulo + ': escreva pelo menos ' + spec.minimo + ' caracteres. ' +
      'Um texto genérico não ajuda ninguém na hora de cobrar garantia.' };
  }
  return { ok: true, valor: texto.slice(0, 300) };
}

/**
 * Grava a correcao na base e refaz a conferencia.
 *
 * Revalida no fim de proposito: a pendencia tem de sumir porque o problema
 * acabou, nao porque alguem a marcou como resolvida.
 */
function webCorrigirPendencia(token, linhaPendencia, valorNovo) {
  const sessao = autorizarContextoWeb_(token, ['OPERADOR', 'ADMIN']);
  const sheetPend = garantirAbaPendencias_(false);
  const alvoLinha = Math.floor(Number(linhaPendencia) || 0);
  if (!sheetPend || alvoLinha < 3 || alvoLinha > sheetPend.getLastRow()) {
    return { ok: false, mensagem: 'Pendência não encontrada. Clique em “Revalidar”.' };
  }
  const p = sheetPend.getRange(alvoLinha, 1, 1, 4).getValues()[0];
  const origem = String(p[0] || '').trim();
  const placa = String(p[1] || '').trim();
  const problema = String(p[2] || '').trim();
  const detalhe = String(p[3] || '').trim();

  const spec = specDaPendencia_(problema);
  if (!spec || spec.aba !== origem) {
    return { ok: false, mensagem: 'Esta pendência não se resolve por um campo só; ' +
      'é preciso tratá-la na planilha.' };
  }
  if (spec.perfil === 'ADMIN' && sessao.perfil !== 'ADMIN') {
    return { ok: false, mensagem: 'Esta correção mexe no cadastro do veículo — só ADMIN.' };
  }

  // O valor chega como escalar (campo unico, formato antigo) ou como objeto
  // {chave: valor} quando a pendencia oferece mais de um campo.
  const campos = camposDaSpec_(spec);
  const escalar = valorNovo === null || typeof valorNovo !== 'object';
  // Escalar so vale quando a pendencia tem UM campo. Numa de dois, um escalar
  // vindo de aba antiga iria para o primeiro campo — gravando VALOR onde o
  // operador quis dizer QUANTIDADE, e estragando um numero que estava certo.
  if (escalar && campos.length > 1) {
    return { ok: false, recarregar: true,
      mensagem: 'Esta pendência agora tem mais de um campo. Atualize a página ' +
        'para a tela carregar os campos novos.' };
  }
  const entrada = escalar ? { valor: valorNovo } : valorNovo;

  // So o que foi preenchido e gravado: na pendencia de preco, o operador corrige
  // o valor OU a quantidade, nao os dois. Exigir ambos o obrigaria a redigitar
  // um numero certo, que e como se erra um numero certo.
  const aplicar = [];
  for (let i = 0; i < campos.length; i++) {
    const c = campos[i];
    const bruto = entrada[c.chave];
    if (bruto === undefined || bruto === null || String(bruto).trim() === '') continue;
    const convertido = valorCorrecaoPendencia_(c, bruto);
    if (!convertido.ok) return { ok: false, mensagem: convertido.mensagem };
    aplicar.push({ campo: c, valor: convertido.valor });
  }
  if (!aplicar.length) {
    return { ok: false, mensagem: campos.length > 1
      ? 'Preencha o campo que está errado — pode ser só um dos dois.'
      : campos[0].rotulo + ': informe o valor correto.' };
  }

  const alvo = alvoCorrecaoPendencia_(spec, linhaAlvoPendencia_(detalhe), placa,
    idAlvoPendencia_(detalhe));
  if (!alvo.ok) return { ok: false, mensagem: alvo.mensagem };

  // Confere a trava de competencia ANTES de gravar qualquer campo: metade
  // gravada e pior que nada gravado.
  for (let i = 0; i < aplicar.length; i++) {
    if (!aplicar[i].campo.travaCompetencia) continue;
    const anteriorData = alvo.sheet.getRange(alvo.linha, aplicar[i].campo.coluna).getValue();
    const trava = travaCompetenciaFechada_(anteriorData, aplicar[i].valor);
    if (!trava.ok) return { ok: false, mensagem: trava.mensagem };
  }

  const mudancas = [];
  aplicar.forEach(function (a) {
    const celula = alvo.sheet.getRange(alvo.linha, a.campo.coluna);
    const anterior = celula.getValue();
    celula.setValue(a.valor);
    if (a.campo.tipo === 'data') celula.setNumberFormat('dd/mm/yyyy');
    mudancas.push(a.campo.rotulo + ': "' +
      String(anterior === '' ? '(vazio)' : anterior) + '" -> "' + a.valor + '"');
  });

  invalidarCachesDaAba_(spec.aba);
  registrarLog_('Corrigir pendência',
    problema + ' • ' + spec.aba + ' linha ' + alvo.linha + ' • ' + mudancas.join(' • '));

  // Refaz a conferencia inteira: corrigir um campo pode resolver mais de uma
  // pendencia da mesma linha, e deixar as outras na tela seria mentira.
  const revalidacao = revalidarPendenciasSeguro_();
  const gravou = aplicar.map(function (a) { return a.campo.rotulo; }).join(' e ') +
    ' gravado em ' + spec.aba + ', linha ' + alvo.linha + '.';
  if (!revalidacao.ok) {
    // O campo FOI gravado; o que falhou foi refazer a lista. Dizer isso com todas
    // as letras, senao o operador acha que a correção não pegou e corrige de novo.
    return {
      ok: true, revalidou: false, pendentes: null,
      mensagem: gravou + ' MAS a lista de pendências não pôde ser refeita, então ' +
        'este item continua aparecendo na tela. Motivo: ' + revalidacao.erro +
        ' — normalmente é a planilha estar numa versão anterior: rode ' +
        '"🚚 Sistema de Frota → Instalar / atualizar sistema" e clique em Revalidar.',
    };
  }
  // O campo foi gravado e a lista foi refeita — mas a condicao pode continuar
  // valendo. Dizer isso agora evita o operador corrigir a mesma coisa de novo
  // achando que o sistema nao gravou.
  const situacao = pendenciaAindaPresente_(revalidacao.problemas, origem, placa, problema,
    linhaAlvoPendencia_(detalhe), idAlvoPendencia_(detalhe));
  if (situacao.aindaLa) {
    return {
      ok: true, revalidou: true, resolvida: false, pendentes: revalidacao.pendentes,
      mensagem: gravou + ' Mas o problema CONTINUA nesta mesma linha: "' +
        situacao.aindaLa + '". O campo que você corrigiu não é o que está errado ' +
        'neste caso — ajuste o lançamento em "Corrigir / excluir lançamento".',
    };
  }
  // Outras ocorrencias do mesmo tipo no mesmo veiculo nao sao culpa desta
  // correcao: sao itens proprios, cada um com o seu botao na lista.
  const sobram = situacao.outrasDoTipo
    ? ' Este veículo ainda tem ' + situacao.outrasDoTipo + ' outra(s) pendência(s) ' +
      'do mesmo tipo, em linhas diferentes — cada uma com o seu botão na lista.'
    : '';
  return {
    ok: true, revalidou: true, resolvida: true,
    mensagem: gravou + ' Pendência resolvida.' + sobram + ' ' +
      revalidacao.pendentes + ' em aberto no total.',
    pendentes: revalidacao.pendentes,
  };
}

/** Invalida os caches de execucao afetados por uma escrita na aba. */
function invalidarCachesDaAba_(aba) {
  if (aba === ABAS.LANCAMENTOS) invalidarCacheLancamentos_();
  if (aba === ABAS.ODOMETRO) invalidarCacheOdometro_();
  if (aba === ABAS.VEICULOS) VEICULOS_EXEC_CACHE_ = null;
  if (aba === ABAS.DEPRECIACAO_MENSAL) { invalidarCacheDepreciacaoMensal_(); DEP_MENSAL_INDICE_EXEC_ = null; }
  if (aba === ABAS.PALETES_MENSAL) invalidarCachePaletesMensal_();
  if (aba === ABAS.CENTROS) CENTROS_EXEC_CACHE_ = null;
  invalidarCacheInicio_();
  invalidarCacheSaude_();
  marcarResumoDesatualizado_();
}

/** Refaz a conferencia sem deixar um erro dela derrubar a correcao ja gravada. */
/**
 * Refaz a conferencia. Devolve { ok, pendentes, erro }.
 *
 * ATENCAO ao motivo deste formato. Antes devolvia um numero ou `null`, e quem
 * chamava transformava o null numa frase mansa no FIM de uma mensagem de
 * SUCESSO: "...gravado. Conferência não pôde ser refeita agora." O operador lia
 * o verde, corrigia o campo de verdade, e a pendencia continuava na tela — sem
 * nenhuma pista do porque.
 *
 * E a falha nao e hipotetica: coletarProblemas_ chama garantirResumoAtualizado_,
 * que LANCA quando a aba Resumo esta com a largura de uma versao anterior. Quem
 * colou o codigo novo sem rodar "Instalar / atualizar" cai exatamente nisso.
 *
 * Agora o motivo sobe junto e a tela mostra em vermelho.
 */
function revalidarPendenciasSeguro_() {
  // Sem forcar CONTEXTO_SISTEMA_INTERNO_: quem chama ja passou por
  // autorizarContextoWeb_, e manter o contexto do usuario preserva a autoria.
  // Esta rotina e chamada pelo fluxo de correcao/revalidacao da tela de pendencias.
  // Inclui as verificacoes exclusivas do fechamento para nao apagar da conferencia
  // os avisos de KM/custo zero antes da validacao final da competencia.
  try {
    const problemas = coletarProblemas_({ fechamento: true });
    escreverConferencia_(problemas);
    return { ok: true, pendentes: contarPendenciasConferencia_(), problemas: problemas };
  } catch (e) {
    console.error('revalidar pendências: ' + e.message);
    return { ok: false, pendentes: null, erro: e.message };
  }
}

/**
 * A pendencia que acabou de ser corrigida continua sendo coletada?
 *
 * Existe porque "corrigi e continua ali" tem mais de uma causa, e o operador
 * nao tem como distinguir: o campo pode ter sido gravado e a condicao continuar
 * valendo. No caso que motivou isto — "Preço por quilo fora da curva" num
 * botijao de gas — a correcao oferecida e a QUANTIDADE, mas se o errado for o
 * VALOR nenhuma quantidade plausivel resolve, e o item voltava sem explicacao
 * nenhuma.
 *
 * Devolve o detalhe NOVO, que ja traz o numero recalculado.
 */
function pendenciaAindaPresente_(problemas, origem, placa, problema, linhaAlvo, idAlvo) {
  const alvoPlaca = normalizaPlaca_(placa);
  const mesmoTipo = (problemas || []).filter(function (p) {
    return String(p[0]) === origem && String(p[2]) === problema &&
      normalizaPlaca_(p[1]) === alvoPlaca;
  });

  // A MESMA ocorrencia, nao so o mesmo tipo.
  //
  // A primeira versao casava por aba+placa+problema e ignorava a linha. Um
  // veiculo com DUAS leituras de KM retrocedidas, uma na linha 133 e outra na
  // 178: o operador corrigia a 133, a 133 sumia, e o sistema anunciava "o
  // problema CONTINUA" mostrando a 178 — culpando uma correcao que tinha dado
  // certo e mandando consertar o que ja estava consertado.
  //
  // Dentro da mesma requisicao as linhas nao se deslocam (correcao nunca apaga
  // linha), entao comparar o numero e seguro aqui — diferente da chave da
  // pendencia, que atravessa exclusoes e por isso nao pode usa-lo.
  // Compara pelo ID quando existe: e o unico identificador que sobrevive a um
  // deslocamento de linha no meio do caminho.
  function mesmaOcorrencia(p) {
    if (idAlvo) return idAlvoPendencia_(p[3]) === idAlvo;
    if (linhaAlvo) return linhaAlvoPendencia_(p[3]) === linhaAlvo;
    return true;
  }
  const mesma = mesmoTipo.filter(mesmaOcorrencia)[0];

  return {
    aindaLa: mesma ? String(mesma[3] || '') : null,
    outrasDoTipo: mesmoTipo.filter(function (p) { return !mesmaOcorrencia(p); }).length,
  };
}

/**
 * `esperado` e o texto do problema que a tela estava mostrando naquela linha.
 *
 * Sem ele, bastava alguem revalidar entre o carregamento da tela e o clique em
 * Salvar para a linha 12 passar a ser outra pendencia — e o status ia para o
 * problema errado, em silencio. webCorrigirPendencia ja reverificava o alvo
 * desde a V4.9.1; este endpoint, mais antigo, tinha ficado de fora.
 */
function webAtualizarPendencia(token, linha, status, observacao, esperado) {
  autorizarContextoWeb_(token, ['OPERADOR', 'ADMIN']);
  status = String(status || '').trim().toUpperCase();
  if (STATUS_PENDENCIA_.indexOf(status) === -1) {
    return { ok: false, mensagem: 'Status inválido.' };
  }
  const sheet = garantirAbaPendencias_(true);
  linha = Number(linha);
  if (!Number.isInteger(linha) || !(linha >= 3 && linha <= sheet.getLastRow())) return { ok: false, mensagem: 'Pendência não encontrada.' };

  const atual = String(sheet.getRange(linha, 3).getValue() || '').trim();
  const visto = String(esperado || '').trim();
  if (visto && atual !== visto) {
    return { ok: false, recarregar: true,
      mensagem: 'A lista mudou desde que você abriu a tela: a linha ' + linha +
        ' agora é "' + atual + '", não "' + visto + '". Nada foi gravado. ' +
        'A tela vai recarregar.' };
  }

  // RESOLVIDO é aceito como exceção conferida. A inconsistência original
  // permanece visível na descrição e no histórico de auditoria; não se altera
  // automaticamente o lançamento de origem.

  sheet.getRange(linha, 5).setValue(status);
  sheet.getRange(linha, 6).setValue(String(observacao || ''));
  registrarLog_('Atualizar pendência', 'linha ' + linha + ' • ' + atual + ' • ' + status + (observacao ? ' • ' + String(observacao).slice(0, 300) : ''));

  invalidarCacheInicio_();
  return { ok: true, mensagem: status === 'RESOLVIDO' ? 'Pendência marcada como resolvida.' : 'Pendência atualizada.' };
}

function webRevalidarPendencias(token) {
  autorizarContextoWeb_(token, 'ADMIN');
  // Revalidacao feita na tela de pendencias deve usar o mesmo escopo do fechamento.
  // Sem fechamento:true, os alertas de KM/custo zero somem e voltam como PENDENTE.
  const problemas = coletarProblemas_({ fechamento: true });
  escreverConferencia_(problemas);
  invalidarCacheInicio_();
  registrarLog_('Revalidar pendências', problemas.length + ' ponto(s)');
  return webPendencias(token);
}

// ------------------------------------------------------ operações do mês

function webValidar(token) {
  autorizarContextoWeb_(token, 'ADMIN');
  // Validacao manual solicitada pelo administrador: inclui os testes de fechamento.
  const problemas = coletarProblemas_({ fechamento: true });
  escreverConferencia_(problemas);
  invalidarCacheInicio_();
  registrarLog_('Validar dados (web)', problemas.length + ' ponto(s)');
  return {
    total: problemas.length,
    colunas: [col_('Origem'), col_('Placa'), col_('Problema'), col_('Detalhe')],
    linhas: problemas,
  };
}

function webAtualizarRelatorios(token) {
  autorizarContextoWeb_(token, 'ADMIN');
  reconstruirRelatorios_();
  invalidarCacheInicio_();
  registrarLog_('Atualizar relatórios (web)', '');
  return 'Relatórios reconstruídos a partir dos lançamentos.';
}

/** Prévia do fechamento: o que vai acontecer, sem executar nada. */
function webPreviaFechamento(token) {
  autorizarContextoWeb_(token, 'ADMIN');
  const mesRef = normalizarMesReferencia_(param_('MES_REFERENCIA'));
  const periodo = periodoAtual_();
  // A previa precisa reproduzir exatamente a coleta do fechamento definitivo.
  // Antes, coletava sem fechamento:true, apagava as 15 pendencias de Resumo e
  // a validacao critica as recriava como PENDENTE.
  const problemas = coletarProblemas_({ fechamento: true });
  escreverConferencia_(problemas);
  const estado = estadoConferencia_();
  const resumo = lerResumo_();
  const total = resumo.reduce(function (s, l) { return s + (Number(l[R_.TOTAL]) || 0); }, 0);
  return {
    mes: mesRef,
    mesExtenso: nomeDoMes_(mesRef),
    periodo: formatarData_(periodo.inicio) + ' a ' + formatarData_(periodo.fim),
    total: total,
    proximo: nomeDoMes_(proximoMes_(mesRef)),
    pendencias: estado.pendentes,
    // A tela mostra as excecoes NOMEADAS antes de o botao de fechar aparecer:
    // quem assina precisa ver o que esta aceitando, nao so que existe algo.
    excecoes: estado.excecoes,
    depreciacao: statusDepreciacaoMensal_(),
  };
}

/** Executa o fechamento. Exige a confirmação explícita do mês. */
function webFecharPeriodo(token, confirmacao) {
  autorizarContextoWeb_(token, 'ADMIN');
  const mesRef = normalizarMesReferencia_(param_('MES_REFERENCIA'));
  if (String(confirmacao).trim() !== mesRef) {
    return { ok: false, mensagem: 'Confirmação não confere. Digite exatamente ' + mesRef + '.' };
  }
  const r = executarFechamentoCritico_(mesRef);
  if (!r.ok) return r;
  const quantas = (r.excecoes || []).length;
  return {
    ok: true,
    excecoes: r.excecoes || [],
    mensagem: nomeDoMes_(mesRef) + ' fechado em R$ ' +
      Number(r.total).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) +
      '. Agora aberto em ' + nomeDoMes_(proximoMes_(mesRef)) + '.' +
      (quantas ? ' Fechado com ' + quantas + ' pendência(s) aceita(s) como exceção — ' +
        'a lista ficou no Log.' : ''),
    backup: r.backup,
    exportacao: r.exportacao
  };
}

// ------------------------------------------------- parâmetros e atividade

function webParametros(token) {
  exigirPerfilToken_(token, 'ADMIN');
  const sheet = aba_(ABAS.PARAMETROS);
  const total = PARAMETROS_PADRAO.length;
  const dados = sheet.getRange(LINHA_PARAM_INICIAL, 1, total, 3).getValues();
  return dados.filter(function (l) { return l[0]; }).map(function (l) {
    const nome = String(l[0]);
    // DIA_FIM_PERIODO virou editável em V4.7.2. DIA_INICIO_PERIODO continua travado
    // porque é derivado do corte, não um valor independente.
    let valor = String(l[1]);
    if (nome === 'MES_REFERENCIA') { try { valor = normalizarMesReferencia_(l[1]); } catch (e) {} }
    // V4.8: a competência (período aberto) passou a ser editável pelo ADMIN.
    return { nome: nome, valor: valor, descricao: String(l[2]),
      editavel: nome !== 'DIA_INICIO_PERIODO' };
  });
}

function webSalvarParametro(token, nome, valor) {
  autorizarContextoWeb_(token, 'ADMIN');
  let recalcularCompetencia = false;
  let impactoCorte = null;
  const permitidos = PARAMETROS_PADRAO.map(function (p) { return p[0]; });
  if (permitidos.indexOf(nome) === -1) return { ok: false, mensagem: 'Parâmetro desconhecido.' };
  let avisoPeriodo = '';
  if (nome === 'MES_REFERENCIA') {
    // V4.8: liberado para o ADMIN. Muda o período aberto (datas aceitas nos lançamentos
    // e o período de todos os relatórios). Não mexe em nenhum lançamento.
    try { valor = normalizarMesReferencia_(valor); }
    catch (e) { return { ok: false, mensagem: 'Período inválido. Use o formato AAAA-MM, por exemplo 2026-09.' }; }
    const anterior = normalizarMesReferencia_(param_('MES_REFERENCIA'));
    if (valor === anterior) return { ok: true, mensagem: 'O período aberto já é ' + nomeDoMes_(valor) + '.' };
    if (ss_().getSheetByName('Fechado ' + valor)) {
      avisoPeriodo = ' Atenção: ' + nomeDoMes_(valor) + ' já tinha sido fechado; lançamentos novos nele vão ' +
        'divergir do fechamento guardado (a Auditoria vai apontar).';
    }
    CORTE_COMPETENCIA_EXEC_ = null;
  }
  if (nome === 'DIA_INICIO_PERIODO') {
    return { ok: false, mensagem: 'O dia de abertura é derivado do dia de corte. Altere DIA_FIM_PERIODO.' };
  }
  if (nome === 'DIA_FIM_PERIODO') {
    const corte = Math.floor(Number(String(valor).replace(',', '.')));
    if (!isFinite(corte) || corte < 1 || corte > 31) {
      return { ok: false, mensagem: 'O dia de corte precisa ser um número de 1 a 31. Use 28 ou mais para fechar por mês civil (dia 1 ao último dia).' };
    }
    valor = corte;
    // Mede ANTES de mexer: depois da troca não há como saber o que mudou.
    try { impactoCorte = impactoDoCorteNosFechados_(corte); } catch (e) { impactoCorte = null; }
    limparPeriodoLivre_();   // mudar o corte = voltar à regra do corte (sai das datas livres)
    // Mudar o corte reescreve a competência de TODA a base: lançamentos mudam de mês.
    // reconstruirRelatorios_() no fim não basta — quem redesenha a fórmula da coluna
    // Período é formatarLancamentos_, e ela tem de rodar ANTES dos relatórios.
    recalcularCompetencia = true;
  }
  if (nome === 'CUSTO_HORA_MOTORISTA') {
    valor = Number(String(valor).replace(',', '.'));
    if (!isFinite(valor) || valor < 0 || valor > 1000000) return { ok: false, mensagem: 'CUSTO_HORA_MOTORISTA precisa ser um número não negativo e dentro de uma faixa plausível.' };
  }
  if (nome === 'EMPRESA') {
    valor = String(valor || '').trim().slice(0, 150);
    if (!valor) return { ok: false, mensagem: 'EMPRESA não pode ficar vazia.' };
  }
  if (nome === 'DOMINIOS_LOGIN') {
    const normalizado = normalizarDominiosLogin_(valor);
    if (!normalizado.dominios.length) return { ok: false, mensagem: 'Informe pelo menos um domínio corporativo em DOMINIOS_LOGIN.' };
    if (normalizado.invalidos.length) return { ok: false, mensagem: 'Domínio inválido: ' + normalizado.invalidos.join(', ') + '.' };
    valor = normalizado.valor;
  }
  if (nome === 'BASE_RATEIO') {
    valor = String(valor || '').trim().slice(0, 500);
    if (!valor) return { ok: false, mensagem: 'BASE_RATEIO não pode ficar vazia.' };
  }
  if (nome === 'EMAIL_ALERTAS') {
    // Vazio e valido: e como se desliga o alerta diario.
    valor = String(valor || '').trim().slice(0, 500);
    try { listaDeEmails_(valor, { permiteVazio: true }); }
    catch (e) { return { ok: false, mensagem: 'EMAIL_ALERTAS: ' + e.message }; }
  }
  if (nome === 'HORA_ALERTA') {
    const hora = Math.floor(Number(valor));
    if (!isFinite(hora) || hora < 0 || hora > 23) {
      return { ok: false, mensagem: 'HORA_ALERTA precisa ser um número de 0 a 23.' };
    }
    valor = hora;
  }
  if (nome === 'ESTOQUE_MINIMO_L') {
    const litros = Number(String(valor).replace(',', '.'));
    if (!isFinite(litros) || litros < 0) {
      return { ok: false, mensagem: 'ESTOQUE_MINIMO_L precisa ser um número maior ou igual a zero.' };
    }
    valor = litros;
  }
  gravarParam_(nome, valor);
  // O gatilho guarda a hora dentro dele; mudar o parametro sem recria-lo deixaria
  // o alerta saindo no horario antigo para sempre.
  if (nome === 'HORA_ALERTA') {
    try { garantirTriggerAlertaDiario_(); }
    catch (e) { console.error('recriar gatilho do alerta: ' + e.message); }
  }
  if (recalcularCompetencia) {
    // gravarParam_ já zerou PARAM_EXEC_CACHE_, então aqui a fórmula nova
    // sai com o corte novo.
    const contextoAnterior = CONTEXTO_SISTEMA_INTERNO_;
    CONTEXTO_SISTEMA_INTERNO_ = true;
    try {
      gravarParam_('DIA_INICIO_PERIODO', diaInicioPeriodo_());   // derivado, acompanha
      formatarLancamentos_();
    } finally {
      CONTEXTO_SISTEMA_INTERNO_ = contextoAnterior;
    }
  }
  reconstruirRelatorios_();
  montarCentralOperacional_();
  invalidarCacheInicio_();
  invalidarCacheSaude_();
  registrarLog_('Alterar parâmetro (web)', nome + ' = ' + valor);
  if (nome === 'MES_REFERENCIA') {
    const p = periodoAtual_();
    return { ok: true, recarregar: true, mensagem: 'Período aberto alterado para ' + nomeDoMes_(valor) + ' (' +
      formatarData_(p.inicio) + ' a ' + formatarData_(p.fim) + '). Relatórios recalculados.' + avisoPeriodo };
  }
  return {
    ok: true,
    mensagem: recalcularCompetencia
      ? 'Dia de corte alterado para ' + valor + '. Período: ' +
        (ehMesCivil_() ? 'mês civil (dia 1 ao último dia)'
          : 'dia ' + diaInicioPeriodo_() + ' do mês anterior ao dia ' + valor) +
        '. Competência e relatórios recalculados.' + textoImpactoDoCorte_(impactoCorte)
      : nome + ' atualizado e relatórios sincronizados automaticamente.'
  };
}

// ------------------------------------------- fornecedores e carga na bomba (web)

function webFornecedores(token, busca) {
  exigirPerfilToken_(token, PERFIS_ACESSO);
  const termo = String(busca || '').toUpperCase().trim();
  const dados = dadosFornecedoresExecucao_().filter(function (l) {
    if (!termo) return true;
    return (String(l[COL_FORN.NOME - 1]) + ' ' + String(l[COL_FORN.CNPJ - 1]) + ' ' +
      String(l[COL_FORN.TIPO - 1])).toUpperCase().indexOf(termo) !== -1;
  });
  return {
    colunas: [col_('Fornecedor'), col_('CNPJ'), col_('Ramo'), col_('Ativo'), col_('Observação')],
    linhas: dados.map(function (l) {
      return [l[COL_FORN.NOME - 1], l[COL_FORN.CNPJ - 1], l[COL_FORN.TIPO - 1],
        String(l[COL_FORN.ATIVO - 1] || 'SIM').toUpperCase() === 'NAO' ? 'NAO' : 'SIM',
        l[COL_FORN.OBSERVACAO - 1]];
    }),
    mensagem: dados.length + ' fornecedor(es).',
  };
}

/** O aviso, em uma frase, de que meses já fechados mudaram de composição. */
function textoImpactoDoCorte_(impacto) {
  if (!impacto || !impacto.movidos) return '';
  const base = ' ' + numBR_(impacto.movidos, 0) + ' lançamento(s) mudaram de competência.';
  if (!impacto.fechadosAfetados.length) return base;
  const quais = impacto.fechadosAfetados.map(function (f) {
    return f.mes + ' (' + numBR_(f.lancamentos, 0) + ')';
  }).join(', ');
  return base + ' ATENÇÃO: isso muda a composição de competência(s) JÁ FECHADA(S) — ' +
    quais + '. A Auditoria vai apontar divergência no hash de integridade desses meses, ' +
    'porque o fechamento guardou outra composição. Se quiser o hash alinhado com a regra ' +
    'nova, reabra e feche esses meses de novo.';
}

function webSalvarFornecedor(token, dados) {
  autorizarContextoWeb_(token, 'ADMIN');
  const nome = String((dados && dados.nome) || '').trim().slice(0, 180);
  if (!nome) return { ok: false, mensagem: 'Informe o nome do fornecedor.' };
  const tipo = String((dados && dados.tipo) || '').trim().slice(0, 120);
  if (tipo && TIPOS_FORNECEDOR.indexOf(tipo) === -1) {
    return { ok: false, mensagem: 'Ramo inválido: ' + tipo + '.' };
  }
  // So os digitos: e o que faz "12.345.678/0001-90" e "12345678000190" serem o
  // mesmo CNPJ na hora de detectar duplicata.
  const cnpj = String((dados && dados.cnpj) || '').replace(/\D/g, '').slice(0, 14);
  const observacao = String((dados && dados.observacao) || '').trim().slice(0, 500);
  const ativo = dados && dados.ativo === false ? 'NAO' : 'SIM';

  const sheet = aba_(ABAS.FORNECEDORES);
  const existentes = dadosFornecedoresExecucao_();
  const alvo = nome.toUpperCase();
  let indice = -1;
  for (let i = 0; i < existentes.length; i++) {
    if (String(existentes[i][COL_FORN.NOME - 1]).trim().toUpperCase() === alvo) { indice = i; break; }
  }
  if (cnpj) {
    const conflito = existentes.filter(function (l, i) {
      return i !== indice &&
        String(l[COL_FORN.CNPJ - 1] || '').replace(/\D/g, '') === cnpj;
    })[0];
    if (conflito) {
      return { ok: false, mensagem: 'Este CNPJ já está cadastrado para "' +
        conflito[COL_FORN.NOME - 1] + '".' };
    }
  }

  const linha = [nome, cnpj, tipo, ativo, observacao];
  const destino = indice === -1 ? Math.max(sheet.getLastRow() + 1, 2) : indice + 2;
  garantirLinhas_(sheet, destino);
  sheet.getRange(destino, 1, 1, linha.length).setValues([linha]);
  sheet.getRange(destino, COL_FORN.CNPJ).setNumberFormat('@');
  invalidarCacheFornecedores_();
  registrarLog_('Cadastro de fornecedor', (indice === -1 ? 'novo: ' : 'alterado: ') + nome);
  return { ok: true, mensagem: 'Fornecedor ' + nome + (indice === -1 ? ' cadastrado.' : ' atualizado.') };
}

/** Situacao dos tanques: o que o operador precisa ver antes de abastecer. */
function webTanques(token) {
  exigirPerfilToken_(token, PERFIS_ACESSO);
  const linhas = PRODUTOS_BOMBA.map(function (produto) {
    const e = estadoTanque_(produto, null);
    return [produto, e.litros, e.valor, e.precoLitro, e.litrosSemLastro];
  });
  return {
    colunas: [col_('Produto'), col_('Saldo (L)', 'litros'), col_('Valor em estoque', 'moeda'),
      col_('Custo médio R$/L', 'moeda3'), col_('Saída sem carga (L)', 'litros')],
    linhas: linhas,
    mensagem: 'Custo médio ponderado móvel: cada carga recalcula o saldo inteiro.',
  };
}

function webCargasBomba(token, limite) {
  exigirPerfilToken_(token, PERFIS_ACESSO);
  const quantas = Math.max(1, Math.min(500, Math.floor(Number(limite || 100)) || 100));
  const dados = lerCargasBomba_().slice(-quantas).reverse();
  return {
    itens: dados.map(function (c) {
      return { linha: c.linha, data: Utilities.formatDate(c[COL_CARGA.DATA - 1], timezone_(), 'yyyy-MM-dd'),
        documento: String(c[COL_CARGA.DOCUMENTO - 1] || ''), produto: String(c[COL_CARGA.PRODUTO - 1] || ''),
        quantidade: Number(c[COL_CARGA.QUANTIDADE - 1]) || 0, valor: Number(c[COL_CARGA.VALOR - 1]) || 0,
        observacao: String(c[COL_CARGA.OBSERVACAO - 1] || ''),
        ajuste: ehAjusteEstoque_(c[COL_CARGA.DOCUMENTO - 1]) };
    }),
    colunas: [col_('Data', 'data'), col_('NF / Documento'), col_('Produto'),
      col_('Quantidade (L)', 'litros'), col_('Valor', 'moeda'), col_('R$ / Litro', 'moeda3'),
      col_('Observação')],
    linhas: dados.map(function (c) {
      const litros = Number(c[COL_CARGA.QUANTIDADE - 1]) || 0;
      const valor = Number(c[COL_CARGA.VALOR - 1]) || 0;
      return [formatarData_(c[COL_CARGA.DATA - 1]), c[COL_CARGA.DOCUMENTO - 1],
        c[COL_CARGA.PRODUTO - 1], litros, valor, litros > 0 ? valor / litros : 0,
        c[COL_CARGA.OBSERVACAO - 1]];
    }),
    totais: [null, null, null,
      dados.reduce(function (t, c) { return t + (Number(c[COL_CARGA.QUANTIDADE - 1]) || 0); }, 0),
      dados.reduce(function (t, c) { return t + (Number(c[COL_CARGA.VALOR - 1]) || 0); }, 0),
      null, null],
    mensagem: dados.length + ' carga(s) registrada(s).',
  };
}

function webSalvarCargaBomba(token, dados) {
  autorizarContextoWeb_(token, ['OPERADOR', 'ADMIN']);
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return { ok: false, mensagem: 'Outra carga está sendo processada. Tente novamente em instantes.' };
  }
  try {
    const erros = [];
    const data = parseDataIsoEstrita_((dados && dados.data) || '');
    if (!data) erros.push('Informe uma data válida.');
    const produto = String((dados && dados.produto) || '').trim().toUpperCase();
    if (PRODUTOS_BOMBA.indexOf(produto) === -1) {
      erros.push('Produto inválido. Use ' + PRODUTOS_BOMBA.join(' ou ') + '.');
    }
    const quantidade = Number((dados && dados.quantidade) || 0);
    const valor = Number((dados && dados.valor) || 0);
    if (!isFinite(quantidade) || quantidade <= 0) erros.push('Quantidade precisa ser maior que zero.');
    if (!isFinite(valor) || valor <= 0) erros.push('Valor da NF precisa ser maior que zero.');
    if (quantidade > 1000000) erros.push('Quantidade acima do limite de segurança.');
    if (valor > 1000000000) erros.push('Valor acima do limite de segurança.');
    const documento = String((dados && dados.documento) || '').trim().slice(0, 160);
    if (!documento) erros.push('Informe o número da NF da carga.');
    const observacao = String((dados && dados.observacao) || '').trim().slice(0, 500);
    if (erros.length) return { ok: false, mensagem: erros.join('\n') };

    // Mesma NF, mesmo produto e mesma data ja lancada: quase sempre e duplo clique.
    const repetida = lerCargasBomba_().filter(function (c) {
      return String(c[COL_CARGA.DOCUMENTO - 1] || '').trim().toUpperCase() === documento.toUpperCase() &&
        String(c[COL_CARGA.PRODUTO - 1] || '').trim().toUpperCase() === produto &&
        mesmaData_(c[COL_CARGA.DATA - 1], data);
    })[0];
    if (repetida && !(dados && dados.confirmarDuplicidade === true)) {
      return { ok: false, duplicidade: true,
        mensagem: 'A NF ' + documento + ' de ' + produto + ' já foi lançada em ' +
          formatarData_(data) + '. Confirme se quiser lançar mesmo assim.' };
    }

    const sheet = aba_(ABAS.CARGA_BOMBA);
    const linha = Math.max(sheet.getLastRow() + 1, 2);
    garantirLinhas_(sheet, linha);
    // PRECO_LITRO fica de fora: e formula matricial no cabecalho da coluna.
    sheet.getRange(linha, COL_CARGA.DATA, 1, COL_CARGA.VALOR)
      .setValues([[data, documento, produto, quantidade, valor]]);
    sheet.getRange(linha, COL_CARGA.OBSERVACAO).setValue(observacao);
    sheet.getRange(linha, COL_CARGA.DATA).setNumberFormat('dd/mm/yyyy');
    sheet.getRange(linha, COL_CARGA.QUANTIDADE).setNumberFormat('#,##0.000');
    sheet.getRange(linha, COL_CARGA.VALOR).setNumberFormat('R$ #,##0.00');

    invalidarCacheInicio_();
    const tanque = estadoTanque_(produto, null);
    registrarLog_('Carga na bomba', produto + ' • ' + quantidade.toFixed(3) + ' L • R$ ' +
      valor.toFixed(2) + ' • NF ' + documento);
    return {
      ok: true,
      mensagem: 'Carga registrada: ' + quantidade.toFixed(3).replace('.', ',') + ' L de ' +
        produto + ' a R$ ' + (valor / quantidade).toFixed(4).replace('.', ',') + '/L. ' +
        'Saldo do tanque: ' + tanque.litros.toFixed(3).replace('.', ',') + ' L. ' +
        'A partir de agora o litro sai a R$ ' + tanque.precoLitro.toFixed(4).replace('.', ',') +
        ' (preço desta carga); custo médio do estoque R$ ' +
        tanque.custoMedio.toFixed(4).replace('.', ',') + '/L.',
      saldo: tanque.litros,
      custoMedio: tanque.precoLitro,
      custoMedioEstoque: tanque.custoMedio,
    };
  } finally {
    lock.releaseLock();
  }
}

/** Custo que um abastecimento interno receberia agora — para o formulario mostrar. */
function webCustoBomba(token, dataIso) {
  exigirPerfilToken_(token, PERFIS_ACESSO);
  const data = parseDataIsoEstrita_(dataIso || '');
  const tanque = estadoTanque_(PRODUTO_DIESEL, data);
  return {
    produto: PRODUTO_DIESEL,
    // `custoMedio` aqui e o preco que o tanque COBRA (ultima carga). O nome
    // ficou por causa da tela, que ja le essa chave; o custo medio do
    // estoque vai ao lado, com nome proprio.
    custoMedio: tanque.precoLitro,
    custoMedioEstoque: tanque.custoMedio,
    diferencaValorizacao: tanque.diferencaValorizacao,
    saldo: tanque.litros,
    disponivel: tanque.precoLitro > 0,
  };
}

function webLog(token, limite) {
  exigirPerfilToken_(token, 'ADMIN');
  const sheet = ss_().getSheetByName(ABAS.LOG);
  if (!sheet || sheet.getLastRow() < 2) return { colunas: [], linhas: [] };
  const solicitado = Math.max(1, Math.min(500, Math.floor(Number(limite || 50)) || 50));
  const quantas = Math.min(solicitado, sheet.getLastRow() - 1);
  const dados = sheet.getRange(sheet.getLastRow() - quantas + 1, 1, quantas, 4).getValues()
    .reverse();
  return {
    colunas: [col_('Quando'), col_('Quem'), col_('Ação'), col_('Detalhe')],
    linhas: dados.map(function (l) {
      return [
        l[0] instanceof Date
          ? Utilities.formatDate(l[0], ss_().getSpreadsheetTimeZone(), 'dd/MM/yyyy HH:mm')
          : String(l[0]),
        l[1], l[2], l[3],
      ];
    }),
  };
}

/** Exporta uma competência inteira para uma Planilha Google independente. */
function webExportarPeriodo(token, mesRef) {
  autorizarContextoWeb_(token, 'ADMIN');
  return exportarPeriodoPlanilha_(mesRef || param_('MES_REFERENCIA'), 'manual via Web App');
}

/** Gera o PDF e devolve o link (o app não consegue baixar direto do iframe). */
function webExportarPdf(token, nomeAba) {
  autorizarContextoWeb_(token, 'ADMIN');
  const arquivo = exportarAbaComoPdf_(nomeAba || ABAS.RESUMO);
  registrarLog_('Exportar PDF (web)', nomeAba);
  return { ok: true, mensagem: arquivo.getName(), url: arquivo.getUrl() };
}

function webEnviarEmail(token, destinatarios, nomeAba) {
  autorizarContextoWeb_(token, 'ADMIN');
  const mensagem = enviarRelatorioPorEmail_(destinatarios, nomeAba || ABAS.RESUMO);
  registrarLog_('Enviar e-mail (web)', nomeAba + ' → ' + destinatarios);
  return { ok: true, mensagem: mensagem };
}

// ==========================================================================
// 15_Blindagem_V4.gs
// ==========================================================================

/**
 * BLINDAGEM OPERACIONAL V4
 * ------------------------
 * O objetivo deste módulo é manter a operação administrável pelo próprio Web App:
 * - diagnóstico de saúde;
 * - autorreparo seguro de estrutura/fórmulas (sem apagar base operacional);
 * - backup integral manual e automático;
 * - restauração assistida das bases a partir de um backup;
 * - redundância mínima de administradores.
 */

function listarAdminsAtivos_() {
  const sheet = ss_().getSheetByName(ABAS.USUARIOS);
  if (!sheet || sheet.getLastRow() < 2) return [];
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, 6).getValues()
    .filter(function (l) {
      return l[0] &&
        String(l[2] || '').trim().toUpperCase() === 'ADMIN' &&
        String(l[5] || '').trim().toUpperCase() === 'SIM';
    })
    .map(function (l) { return String(l[0] || '').trim().toLowerCase(); });
}

function pastaBackupsSistema_() {
  const props = PropertiesService.getScriptProperties();
  const idSalvo = props.getProperty('PASTA_BACKUPS_FROTA_ID');
  if (idSalvo) {
    try { return DriveApp.getFolderById(idSalvo); } catch (e) {}
  }

  const arquivoOrigem = DriveApp.getFileById(ss_().getId());
  let pai = null;
  try {
    const pais = arquivoOrigem.getParents();
    if (pais.hasNext()) pai = pais.next();
  } catch (e) {}

  let pasta = null;
  try {
    const existentes = pai ? pai.getFoldersByName(PASTA_BACKUPS_SISTEMA_)
      : DriveApp.getFoldersByName(PASTA_BACKUPS_SISTEMA_);
    if (existentes.hasNext()) pasta = existentes.next();
  } catch (e) {}

  if (!pasta) {
    pasta = pai ? pai.createFolder(PASTA_BACKUPS_SISTEMA_)
      : DriveApp.createFolder(PASTA_BACKUPS_SISTEMA_);
  }
  props.setProperty('PASTA_BACKUPS_FROTA_ID', pasta.getId());
  return pasta;
}

function listarBackupsSistema_(limite) {
  const pasta = pastaBackupsSistema_();
  const arquivos = pasta.getFiles();
  const itens = [];
  while (arquivos.hasNext()) {
    const f = arquivos.next();
    if (String(f.getName()).indexOf(PREFIXO_BACKUP_SISTEMA_) !== 0) continue;
    const criado = f.getDateCreated();
    itens.push({
      id: f.getId(),
      nome: f.getName(),
      url: f.getUrl(),
      criadoMs: criado.getTime(),
      criadoEm: Utilities.formatDate(criado, timezone_(), 'dd/MM/yyyy HH:mm')
    });
  }
  itens.sort(function (a, b) { return b.criadoMs - a.criadoMs; });
  return itens.slice(0, Math.max(1, Number(limite || 10)));
}

function limparBackupsAntigos_() {
  const pasta = pastaBackupsSistema_();
  const arquivos = pasta.getFiles();
  const itens = [];
  while (arquivos.hasNext()) {
    const f = arquivos.next();
    if (String(f.getName()).indexOf(PREFIXO_BACKUP_SISTEMA_) !== 0) continue;
    itens.push({ arquivo: f, criado: f.getDateCreated(), criadoMs: f.getDateCreated().getTime() });
  }
  itens.sort(function (a, b) { return b.criadoMs - a.criadoMs; });

  // Retenção V4.5: mantém 30 cópias recentes + 1 âncora por mês para até 12 meses anteriores.
  // Assim a operação diária continua bem coberta e a empresa ganha histórico de longo prazo.
  const manter = {};
  itens.slice(0, MAX_BACKUPS_SISTEMA_).forEach(function(item){ manter[item.arquivo.getId()] = true; });
  const meses = {};
  let mesesMantidos = 0;
  itens.slice(MAX_BACKUPS_SISTEMA_).forEach(function(item) {
    const chave = Utilities.formatDate(item.criado, timezone_(), 'yyyy-MM');
    if (!meses[chave] && mesesMantidos < 12) {
      meses[chave] = true;
      mesesMantidos++;
      manter[item.arquivo.getId()] = true;
    }
  });
  itens.forEach(function (item) {
    if (manter[item.arquivo.getId()]) return;
    try { item.arquivo.setTrashed(true); } catch (e) {}
  });
}

function ultimaLinhaRealPorColuna_(sheet, coluna) {
  return ultimaLinhaComDado_(sheet, coluna);
}

function criarBackupPreMigracao_(motivo) {
  SpreadsheetApp.flush();
  const pasta = pastaBackupsSistema_();
  const agora = new Date();
  const carimbo = Utilities.formatDate(agora, timezone_(), 'yyyy-MM-dd_HH-mm-ss');
  const nome = PREFIXO_BACKUP_SISTEMA_ + carimbo + '_PRE_MIGRACAO';
  const copia = DriveApp.getFileById(ss_().getId()).makeCopy(nome, pasta);
  return {
    ok: true, id: copia.getId(), nome: copia.getName(), url: copia.getUrl(),
    criadoEm: Utilities.formatDate(agora, timezone_(), 'dd/MM/yyyy HH:mm'),
    motivo: String(motivo || 'pré-migração'), validado: false
  };
}

function validarBackupSistema_(backupId) {
  const origem = ss_();
  const copia = SpreadsheetApp.openById(String(backupId));
  const obrigatorias = [ABAS.PARAMETROS, ABAS.CENTROS, ABAS.VEICULOS, ABAS.LANCAMENTOS,
    ABAS.ODOMETRO, ABAS.HISTORICO, ABAS.USUARIOS];
  const faltam = obrigatorias.filter(function(n){ return !copia.getSheetByName(n); });
  if (faltam.length) return { ok: false, mensagem: 'Backup incompleto: faltam ' + faltam.join(', ') };
  const conferir = [ABAS.CENTROS, ABAS.VEICULOS, ABAS.LANCAMENTOS, ABAS.ODOMETRO, ABAS.HISTORICO];
  const divergencias = [];
  conferir.forEach(function(n) {
    const a = origem.getSheetByName(n), b = copia.getSheetByName(n);
    const la = n === ABAS.LANCAMENTOS ? ultimaLinhaRealPorColuna_(a, COL_LANC.PLACA) : (a ? a.getLastRow() : 0);
    const lb = n === ABAS.LANCAMENTOS ? ultimaLinhaRealPorColuna_(b, COL_LANC.PLACA) : (b ? b.getLastRow() : 0);
    if (la !== lb) divergencias.push(n + ': ' + la + ' != ' + lb);
  });
  // Confere também o último ID real de lançamento, evitando validar somente quantidade.
  const aLanc = origem.getSheetByName(ABAS.LANCAMENTOS), bLanc = copia.getSheetByName(ABAS.LANCAMENTOS);
  const laLanc = ultimaLinhaRealPorColuna_(aLanc, COL_LANC.PLACA), lbLanc = ultimaLinhaRealPorColuna_(bLanc, COL_LANC.PLACA);
  if (laLanc >= 2 && lbLanc >= 2) {
    const idA = String(aLanc.getRange(laLanc, COL_LANC.ID).getDisplayValue() || '').trim();
    const idB = String(bLanc.getRange(lbLanc, COL_LANC.ID).getDisplayValue() || '').trim();
    if (idA !== idB) divergencias.push('Último ID de lançamento divergente');
  }
  if (divergencias.length) return { ok: false, mensagem: 'Validação divergente: ' + divergencias.join(' • ') };
  return { ok: true, mensagem: 'Estrutura, contagem operacional e último ID conferidos.' };
}

function criarBackupSistema_(motivo) {
  SpreadsheetApp.flush();
  const pasta = pastaBackupsSistema_();
  const agora = new Date();
  const carimbo = Utilities.formatDate(agora, timezone_(), 'yyyy-MM-dd_HH-mm-ss');
  const nome = PREFIXO_BACKUP_SISTEMA_ + carimbo;
  const origem = DriveApp.getFileById(ss_().getId());
  const copia = origem.makeCopy(nome, pasta);
  let validacao = { ok: false, mensagem: 'validação não executada' };
  // A cópia do Drive pode levar alguns instantes até ficar totalmente disponível ao Sheets.
  // Repetimos a conferência poucas vezes para não transformar uma latência transitória em falso erro.
  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    try { validacao = validarBackupSistema_(copia.getId()); }
    catch (e) { validacao = { ok: false, mensagem: e.message }; }
    if (validacao.ok) break;
    if (tentativa < 3) Utilities.sleep(700 * tentativa);
  }
  if (!validacao.ok) {
    throw new Error('Backup criado, porém não passou na validação automática: ' + validacao.mensagem + '. Cópia preservada: ' + copia.getName());
  }

  const props = PropertiesService.getScriptProperties();
  props.setProperties({
    ULTIMO_BACKUP_FROTA_ID: copia.getId(),
    ULTIMO_BACKUP_FROTA_EM: String(agora.getTime()),
    ULTIMO_BACKUP_FROTA_MOTIVO: String(motivo || 'manual'),
    ULTIMO_BACKUP_FROTA_VALIDADO: 'SIM',
    ULTIMO_BACKUP_FROTA_VALIDACAO: validacao.mensagem,
    ULTIMO_BACKUP_FROTA_VERSAO: VERSAO_SISTEMA
  }, false);

  limparBackupsAntigos_();
  registrarLog_('Backup do sistema', String(motivo || 'manual') + ' • ' + copia.getName());
  return {
    ok: true,
    id: copia.getId(),
    nome: copia.getName(),
    url: copia.getUrl(),
    criadoEm: Utilities.formatDate(agora, timezone_(), 'dd/MM/yyyy HH:mm'),
    motivo: String(motivo || 'manual'),
    validado: true,
    validacao: validacao.mensagem
  };
}

function garantirBackupInicial_() {
  const props = PropertiesService.getScriptProperties();
  const versaoBackup = String(props.getProperty('ULTIMO_BACKUP_FROTA_VERSAO') || '');
  const lista = listarBackupsSistema_(1);
  if (lista.length && versaoBackup === VERSAO_SISTEMA) return lista[0];
  return criarBackupSistema_(lista.length ? 'backup de atualização V' + VERSAO_SISTEMA : 'backup inicial V' + VERSAO_SISTEMA);
}

function triggerBackupAtivo_() {
  return ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === FUNCAO_BACKUP_AUTOMATICO_;
  });
}

function garantirTriggerBackupDiario_() {
  if (triggerBackupAtivo_()) return false;
  ScriptApp.newTrigger(FUNCAO_BACKUP_AUTOMATICO_)
    .timeBased()
    .atHour(HORA_BACKUP_AUTOMATICO_)
    .everyDays(1)
    .inTimezone(timezone_())
    .create();
  registrarLog_('Backup automático', 'gatilho diário criado para a janela das ' +
    ('0' + HORA_BACKUP_AUTOMATICO_).slice(-2) + 'h');
  return true;
}


function triggerAuditoriaEdicaoAtivo_() {
  return ScriptApp.getProjectTriggers().some(function(t){
    return t.getHandlerFunction() === FUNCAO_AUDITORIA_EDICAO_;
  });
}

function garantirTriggerAuditoriaEdicao_() {
  if (triggerAuditoriaEdicaoAtivo_()) return false;
  ScriptApp.newTrigger(FUNCAO_AUDITORIA_EDICAO_).forSpreadsheet(ss_()).onEdit().create();
  registrarLog_('Auditoria de edição', 'gatilho instalável criado para registrar alterações diretas nas bases sensíveis');
  return true;
}

function triggerFlushLoginsAtivo_() {
  return ScriptApp.getProjectTriggers().some(function(t){
    return t.getHandlerFunction() === FUNCAO_FLUSH_LOGINS_;
  });
}

function garantirTriggerFlushLogins_() {
  if (triggerFlushLoginsAtivo_()) return false;
  ScriptApp.newTrigger(FUNCAO_FLUSH_LOGINS_).timeBased().everyHours(1).create();
  registrarLog_('Auditoria de login', 'gatilho horário criado para descarregar logins pendentes sem atrasar a autenticação');
  return true;
}

/**
 * Mantem quentes os caches que o primeiro acesso do dia pagaria (V4.8.7).
 *
 * Medicao que originou isto, num login real: servidor 3.259 ms = login 956 +
 * estrutura 896 + painel 1.187. Os tres foram ERRO DE CACHE. Os dois ultimos,
 * 2.083 ms, sao recalculo que ninguem precisava ter esperado — bastava alguem
 * ter aberto o sistema nos minutos anteriores.
 *
 * Quem paga esse custo e sempre o primeiro usuario da manha, que e justamente
 * quem forma a impressao de que o sistema e lento.
 *
 * NAO aquece o login: a autenticacao depende do usuario e, de todo jeito, o
 * maior pedaco daqueles 956 ms e abrir a planilha — custo que toda execucao
 * paga por conta propria e nenhum gatilho adianta.
 *
 * Falha aqui nunca derruba nada: e so uma visita antecipada.
 */
function aquecerCachesAgendado_() {
  const lock = LockService.getScriptLock();
  // Sem fila: se outra passagem ainda roda, esta nao tem o que fazer.
  if (!lock.tryLock(1000)) return;
  try {
    CONTEXTO_SISTEMA_INTERNO_ = true;
    let ok = 0;
    try { bootstrapMetaComCache_(true); ok++; } catch (e) { console.error('aquecer meta: ' + e.message); }
    try { dadosInicioComCache_(true); ok++; } catch (e) { console.error('aquecer início: ' + e.message); }
    return ok;
  } finally {
    CONTEXTO_SISTEMA_INTERNO_ = false;
    lock.releaseLock();
  }
}

function triggerAquecerCachesAtivo_() {
  return ScriptApp.getProjectTriggers().some(function(t){
    return t.getHandlerFunction() === FUNCAO_AQUECER_CACHES_;
  });
}

function garantirTriggerAquecerCaches_() {
  if (triggerAquecerCachesAtivo_()) return false;
  ScriptApp.newTrigger(FUNCAO_AQUECER_CACHES_).timeBased().everyMinutes(5).create();
  registrarLog_('Desempenho', 'gatilho de 5 min criado para manter os caches do app quentes');
  return true;
}

function removerTriggersLegados_() {
  const legados = ['backupAutomaticoDiario', 'auditoriaEdicaoInstalavel', 'processarLoginsPendentesAgendado'];
  let removidos = 0;
  ScriptApp.getProjectTriggers().forEach(function(t) {
    if (legados.indexOf(t.getHandlerFunction()) === -1) return;
    try { ScriptApp.deleteTrigger(t); removidos++; } catch (e) {}
  });
  return removidos;
}

// ============================================================ V4.9: alerta diário
/**
 * Tudo o que este alerta conta JA EXISTIA no sistema — e so aparecia para quem
 * abrisse a tela e procurasse. Um tanque no fim, uma leitura de odometro que
 * retrocedeu e um IPVA esquecido nao melhoram sozinhos: eles pioram em silencio
 * ate o fechamento. O gatilho diario inverte isso.
 *
 * Duas regras de desenho:
 *  - Nao manda nada quando nao ha nada. Um e-mail diario dizendo "tudo certo"
 *    vira filtro no Outlook em duas semanas, e junto com ele some o dia em que
 *    havia algo.
 *  - Reusa os MESMOS criterios das telas. O alerta de custo por km, por exemplo,
 *    e a regra identica a da formatacao condicional do Resumo (acima de 2x a
 *    media da frota). Dois criterios parecidos mas diferentes seriam pior que
 *    nenhum: a tela diria uma coisa e o e-mail outra.
 */
const FUNCAO_ALERTA_DIARIO_ = 'enviarAlertasDiariosAgendado_';
const ESTOQUE_MINIMO_PADRAO_ = 500;

/**
 * Numero no formato brasileiro, para texto que uma PESSOA le.
 *
 * `toFixed` usa ponto decimal. Em pt-BR ponto e separador de MILHAR, entao
 * "R$ 4.604/km" — que e R$ 4,604 — se le como quatro mil e seiscentos reais por
 * quilometro. Num relatorio de custo isso nao parece erro de formatacao: parece
 * catastrofe, e o operador vai atras de um problema que nao existe.
 *
 * E a mesma familia das duas armadilhas de locale que ja morderam este projeto:
 * o separador de argumento (";" e nao ",") e o codigo de ano do TEXT ("aaaa" e
 * nao "yyyy"). A diferenca e que esta nao da erro — so mente.
 */
function numBR_(valor, casas) {
  return Number(valor || 0).toLocaleString('pt-BR', {
    minimumFractionDigits: casas === undefined ? 2 : casas,
    maximumFractionDigits: casas === undefined ? 2 : casas,
  });
}

/** Veiculos com custo por km ou consumo fora da curva na competencia aberta. */
/**
 * Colunas de custo que VARIAM com o uso do veiculo.
 *
 * Depreciacao, IPVA, seguro e emplacamento correm igual com o veiculo parado na
 * garagem; multa e comportamento, nao consumo. Deixa-los no R$/km fazia um
 * veiculo que rodou pouco aparecer caríssimo por km sem ter nada de errado no
 * consumo — o divisor e que era pequeno.
 */
const R_CUSTO_VARIAVEL_ = ['COMBUSTIVEL', 'LUBRIFICANTE', 'ARLA', 'LAVACAO',
  'OFICINA', 'PNEUS', 'PEDAGIO', 'GAS'];

/** Minimo de veiculos com rodagem na categoria para ela servir de referencia. */
const MINIMO_VEICULOS_REFERENCIA_ = 4;
/** Fracao da rodagem mediana da categoria abaixo da qual o veiculo nao e avaliado. */
const FRACAO_RODAGEM_MINIMA_ = 0.2;

/**
 * Custo de MANUTENCAO: acontece por evento, nao por mes.
 *
 * Uma preventiva de R$ 2.130 nao e "o custo daquele mes" — e o custo de vinte
 * mil quilometros, que calhou de ser pago naquele mes. Comparar isso contra a
 * mediana mensal da categoria e erro de categoria: julga um evento com a regua
 * de uma rotina. Por isso sai da conta de outlier e vira bloco proprio.
 */
const R_CUSTO_MANUTENCAO_ = ['OFICINA', 'PNEUS'];

/** Custo que anda junto com o km todo mes: e esse que a mediana sabe julgar. */
const R_CUSTO_RODAGEM_ = R_CUSTO_VARIAVEL_.filter(function (n) {
  return R_CUSTO_MANUTENCAO_.indexOf(n) === -1;
});

/**
 * Soma colunas de UMA linha do Resumo, pelos NOMES de R_.
 *
 * O nome tem de ser este, e nao "somarColunas_": ja existe uma
 * `somarColunas_(linhas, indices)` nos relatorios, que recebe VARIAS linhas e
 * indices numericos e devolve um ARRAY. Em Apps Script o arquivo inteiro e um
 * escopo so, entao a segunda definicao sobrescreve a primeira em silencio —
 * sem erro, sem aviso. Foi o que aconteceu na V4.16 e quebrou os relatorios
 * e o login. Ver conferir_nomes_unicos.js.
 */
function somarColunasDoResumo_(linha, colunas) {
  let total = 0;
  colunas.forEach(function (nome) { total += Number(linha[R_[nome]]) || 0; });
  return total;
}

function custoRodagemResumo_(linha) { return somarColunasDoResumo_(linha, R_CUSTO_RODAGEM_); }
function custoManutencaoResumo_(linha) { return somarColunasDoResumo_(linha, R_CUSTO_MANUTENCAO_); }

function custoVariavelResumo_(linha) {
  let total = 0;
  R_CUSTO_VARIAVEL_.forEach(function (nome) { total += Number(linha[R_[nome]]) || 0; });
  return total;
}

/** Rotulo legivel de cada coluna de custo variavel, para a composicao do alerta. */
const ROTULO_CUSTO_VARIAVEL_ = {
  COMBUSTIVEL: 'combustível', LUBRIFICANTE: 'lubrificante', ARLA: 'ARLA',
  LAVACAO: 'lavação', OFICINA: 'oficina', PNEUS: 'pneus',
  PEDAGIO: 'pedágio', GAS: 'gás',
};

/**
 * Rubrica que mais pesa no custo variavel do veiculo, com a participacao dela.
 *
 * Existe porque "R$ 6,103/km, mais que o dobro da mediana" manda o operador
 * abrir a consulta de cada veiculo para descobrir o obvio. No caso que motivou
 * isto — uma Saveiro com R$ 2.130 de oficina diluidos em 456 km — o consumo
 * estava normal (5,23 km/l) e o estouro era manutencao pontual. Dizer isso na
 * propria linha separa "mes atipico" de "problema estrutural" sem sair da tela.
 */
function rubricaDominante_(linha, colunas) {
  let melhor = null;
  let total = 0;
  (colunas || R_CUSTO_VARIAVEL_).forEach(function (nome) {
    const v = Number(linha[R_[nome]]) || 0;
    total += v;
    if (!melhor || v > melhor.valor) melhor = { nome: nome, valor: v };
  });
  if (!melhor || total <= 0 || melhor.valor <= 0) return null;
  return {
    rotulo: ROTULO_CUSTO_VARIAVEL_[melhor.nome] || melhor.nome.toLowerCase(),
    valor: melhor.valor,
    fracao: melhor.valor / total,
  };
}

/**
 * Mediana de uma lista de numeros.
 *
 * E a referencia certa para DETECTAR outlier, e a media nao e — pelo motivo
 * simples de que o proprio outlier entra na media e levanta a barra que deveria
 * julga-lo. Num grupo de cinco carretas em que uma bebe o dobro, a media sobe o
 * bastante para a culpada passar despercebida. A mediana nao se move.
 *
 * Para RELATAR consumo a conta continua sendo total/total (ver o rodape do
 * relatorio de consumo): ali o que importa e o peso de cada veiculo, nao a
 * robustez a extremo. Sao perguntas diferentes.
 */
function mediana_(valores) {
  const ordenados = valores.slice().sort(function (a, b) { return a - b; });
  if (!ordenados.length) return 0;
  const meio = Math.floor(ordenados.length / 2);
  return ordenados.length % 2 ? ordenados[meio] : (ordenados[meio - 1] + ordenados[meio]) / 2;
}

/**
 * Veiculos fora da curva DA PROPRIA CATEGORIA na competencia aberta.
 *
 * A primeira versao comparava todo mundo com a media da frota inteira e gerava
 * 74 avisos de uma vez. Nao era sensibilidade: era erro de metodo, em cinco
 * frentes.
 *
 *  1. CATEGORIAS MISTURADAS. Numa frota com carro e carreta, a media geral fica
 *     em ~10 km/l — numero de carro. Carreta faz 2,5 km/l, que e o normal dela,
 *     e caía abaixo da metade da media POR CONSTRUCAO. Todo caminhao era eterno
 *     "fora da curva", e aviso que aponta sempre os mesmos nao aponta nada.
 *  2. MEDIA COMO REFERENCIA. Ver mediana_.
 *  3. O MESMO VEICULO CONTADO DUAS VEZES. Quem roda pouco por litro gasta mais
 *     por km — e o mesmo fato fisico. Saiam duas linhas por veiculo.
 *  4. CUSTO FIXO NO R$/KM. Ver R_CUSTO_VARIAVEL_.
 *  5. SEM PISO DE RODAGEM. Poucos km no periodo = divisor minusculo = qualquer
 *     valor vira outlier.
 *
 * O piso e relativo a categoria, nao um numero fixo: empilhadeira marca HORA no
 * mesmo campo em que o caminhao marca KM, e um piso absoluto excluiria todas as
 * empilhadeiras ou nenhuma carreta.
 */
/**
 * Manutencao do mes: informacao, nao anomalia.
 *
 * Este bloco existe porque oficina e pneus saíram da conta de outlier. Eles
 * continuam importando — R$ 2.130 numa Saveiro merece ser visto —, so nao
 * merecem ser chamados de "consumo fora da curva". A diferenca nao e de
 * formatacao: um aviso que diz a coisa errada ensina a ignorar o aviso.
 *
 * Nao ha criterio estatistico aqui de proposito. Comparar um gasto por evento
 * contra a mediana mensal dos outros veiculos seria o mesmo erro, so que num
 * bloco novo. E um corte por valor, e diz que e um corte por valor.
 */
function alertasManutencao_() {
  const piso = Number(paramOuPadrao_('MANUTENCAO_RELEVANTE_RS', 1500)) || 0;
  if (piso <= 0) return [];

  const relevantes = lerResumo_()
    .map(function (l) {
      return {
        placa: String(l[R_.PLACA] || ''),
        categoria: String(l[R_.CATEGORIA] || '').trim() || '(sem categoria)',
        valor: custoManutencaoResumo_(l),
        km: Number(l[R_.KM]) || 0,
      };
    })
    .filter(function (v) { return v.placa && v.valor >= piso; })
    .sort(function (a, b) { return b.valor - a.valor; });

  if (!relevantes.length) return [];

  const itens = relevantes.map(function (v) {
    // A rodagem vai junto porque e ela que diz se o gasto se dilui ou nao.
    const porKm = v.km > 0 ? ' — R$ ' + numBR_(v.valor / v.km, 2) + '/km se diluído nos ' +
      numBR_(v.km, 0) + ' km do mês' : ' — veículo sem rodagem no mês';
    return v.placa + ' (' + v.categoria + ') — R$ ' + numBR_(v.valor, 2) +
      ' em oficina e pneus' + porKm;
  });
  itens.push('— corte por valor (acima de R$ ' + numBR_(piso, 2) + '), não por desvio: ' +
    'manutenção é gasto por evento, e um mês caro pode ser simplesmente a ' +
    'preventiva que venceu.');
  return itens;
}

/**
 * A referencia de "fora da curva", por categoria.
 *
 * Existe para a planilha e o alerta NAO poderem divergir. Ate a V4.20 a
 * formatacao condicional do Resumo usava `$U4 > 2*$U$3` — o R$/km de cada
 * veiculo contra o dobro do numero da FROTA INTEIRA. Com transporte a 85% do
 * custo, isso pinta toda carreta de vermelho, todo dia. Vermelho que aparece
 * sempre deixa de significar alguma coisa.
 *
 * O alerta ja tinha abandonado esse criterio na V4.9.5. Esta funcao e a
 * unica dona da regra, e os dois a consomem. Ver conferir_telas.js... na
 * verdade conferir_alerta_diario.js, que confere no fonte que ninguem
 * recalculou a regra por fora.
 *
 * Devolve, por categoria: o limite (2x a mediana do custo de rodagem por km),
 * a mediana do km/l, e o piso de rodagem. Categoria sem referencia suficiente
 * fica de fora do mapa — e nao ter referencia nao e o mesmo que estar dentro
 * da curva: e nao poder afirmar nada.
 */
function referenciaPorCategoria_(linhas) {
  const grupos = {};
  linhas.forEach(function (l) {
    if ((Number(l[R_.KM]) || 0) <= 0) return;
    const cat = String(l[R_.CATEGORIA] || '').trim() || '(sem categoria)';
    (grupos[cat] || (grupos[cat] = [])).push(l);
  });

  const mapa = {};
  let semReferencia = 0, poucaRodagem = 0;

  Object.keys(grupos).forEach(function (cat) {
    const grupo = grupos[cat];
    if (grupo.length < MINIMO_VEICULOS_REFERENCIA_) {
      // Com dois ou tres veiculos nao da para separar sinal de ruido: qualquer
      // um deles move a propria referencia.
      semReferencia += grupo.length;
      return;
    }
    const rodagemMinima = mediana_(grupo.map(function (l) { return Number(l[R_.KM]) || 0; })) *
      FRACAO_RODAGEM_MINIMA_;
    const avaliados = grupo.filter(function (l) {
      if ((Number(l[R_.KM]) || 0) >= rodagemMinima) return true;
      poucaRodagem++;
      return false;
    });
    if (avaliados.length < MINIMO_VEICULOS_REFERENCIA_) {
      semReferencia += avaliados.length;
      return;
    }
    const custos = avaliados.map(function (l) {
      return custoRodagemResumo_(l) / (Number(l[R_.KM]) || 1);
    });
    const kmLitros = avaliados
      .map(function (l) {
        const litros = Number(l[R_.LITROS]) || 0;
        return litros > 0 ? (Number(l[R_.KM]) || 0) / litros : 0;
      })
      .filter(function (x) { return x > 0; });

    mapa['#' + cat] = {
      categoria: cat,
      rodagemMinima: rodagemMinima,
      refCustoKm: mediana_(custos),
      refKmLitro: mediana_(kmLitros),
      avaliados: avaliados.length,
    };
  });

  return { mapa: mapa, semReferencia: semReferencia, poucaRodagem: poucaRodagem };
}

/** A referencia que vale para esta linha, ou null quando nao ha. */
function referenciaDaLinha_(linha, ref) {
  const cat = String(linha[R_.CATEGORIA] || '').trim() || '(sem categoria)';
  const r = ref.mapa['#' + cat];
  if (!r) return null;
  if ((Number(linha[R_.KM]) || 0) < r.rodagemMinima) return null;
  return r;
}

/**
 * Preenche as duas colunas que a formatacao condicional le.
 *
 * Grava o limite em vez de deixar a planilha calcular: mediana por categoria
 * nao se escreve em formula de formatacao condicional sem array, e array ali
 * nao e confiavel. Calculado aqui, e exatamente o mesmo numero do alerta.
 */
function preencherReferenciaRodagem_(linhas) {
  const ref = referenciaPorCategoria_(linhas);
  linhas.forEach(function (l) {
    const km = Number(l[R_.KM]) || 0;
    l[R_.RS_KM_RODAGEM] = km > 0 ? Math.round((custoRodagemResumo_(l) / km) * 1000) / 1000 : 0;
    const r = referenciaDaLinha_(l, ref);
    // Vazio, nao zero: zero seria lido como "limite zero" e pintaria tudo.
    l[R_.LIMITE_CATEGORIA] = (r && r.refCustoKm > 0)
      ? Math.round(2 * r.refCustoKm * 1000) / 1000 : '';
  });
  return linhas;
}

function alertasConsumo_() {
  const linhas = lerResumo_().filter(function (l) { return Number(l[R_.KM]) > 0; });
  if (!linhas.length) return [];

  // A regra vem de referenciaPorCategoria_, a mesma que a formatação
  // condicional do Resumo usa. Recalcular aqui faria a planilha e o e-mail
  // discordarem — foi o que aconteceu entre a V4.9.5 e a V4.21.
  const ref = referenciaPorCategoria_(linhas);
  const achados = [];

  Object.keys(ref.mapa).sort(function (a, b) {
    return ref.mapa[a].categoria.localeCompare(ref.mapa[b].categoria);
  }).forEach(function (chave) {
    const r = ref.mapa[chave];
    linhas.forEach(function (l) {
      if (referenciaDaLinha_(l, ref) !== r) return;
      const km = Number(l[R_.KM]) || 0;
      const litros = Number(l[R_.LITROS]) || 0;
      const custoKm = custoRodagemResumo_(l) / (km || 1);
      const kmLitro = litros > 0 ? km / litros : 0;
      const placa = String(l[R_.PLACA] || '');
      const desvios = [];

      if (r.refCustoKm > 0 && custoKm > 2 * r.refCustoKm) {
        // A composição vem junto: sem ela, descobrir que foi uma oficina pontual
        // exige abrir a consulta de um veículo por vez.
        const dominante = rubricaDominante_(l, R_CUSTO_RODAGEM_);
        const comp = dominante
          ? ' — ' + Math.round(dominante.fracao * 100) + '% é ' + dominante.rotulo +
            ' (R$ ' + numBR_(dominante.valor, 2) + ' em ' + numBR_(km, 0) + ' km)'
          : '';
        desvios.push('custo de rodagem R$ ' + numBR_(custoKm, 3) + '/km, mais que o dobro ' +
          'da mediana da categoria (R$ ' + numBR_(r.refCustoKm, 3) + ')' + comp);
      }
      if (r.refKmLitro > 0 && kmLitro > 0 && kmLitro < r.refKmLitro / 2) {
        desvios.push('rendimento ' + numBR_(kmLitro, 2) + ' km/l, menos da metade ' +
          'da mediana da categoria (' + numBR_(r.refKmLitro, 2) + ')');
      }
      // Um achado por veiculo: os dois desvios sao o mesmo fato visto de dois
      // angulos, e duas linhas so inflam a contagem.
      if (desvios.length) achados.push(placa + ' (' + r.categoria + ') — ' + desvios.join('; '));
    });
  });

  if (ref.semReferencia) {
    achados.push('— ' + ref.semReferencia + ' veículo(s) não avaliados: a categoria deles tem ' +
      'menos de ' + MINIMO_VEICULOS_REFERENCIA_ + ' veículos rodando, e não dá para ' +
      'dizer o que é fora da curva com tão pouca referência.');
  }
  if (ref.poucaRodagem) {
    achados.push('— ' + ref.poucaRodagem + ' veículo(s) não avaliados por rodagem baixa no ' +
      'período: com poucos quilômetros, o custo por km não significa nada.');
  }
  return achados;
}

function alertasTanqueEPendencias_() {
  const achados = [];
  const minimo = Number(param_('ESTOQUE_MINIMO_L')) || ESTOQUE_MINIMO_PADRAO_;
  PRODUTOS_BOMBA.forEach(function (produto) {
    const e = estadoTanque_(produto, null);
    if (e.litros < minimo) {
      achados.push(produto + ' — saldo de ' + numBR_(e.litros, 1) + ' L, abaixo do ' +
        'mínimo de ' + numBR_(minimo, 0) + ' L');
    }
    if (e.litrosSemLastro > 0.001) {
      achados.push(produto + ' — ' + numBR_(e.litrosSemLastro, 1) + ' L saíram sem carga ' +
        'registrada; o custo desses litros não tem lastro');
    }
  });
  const pendentes = contarPendenciasConferencia_();
  if (pendentes > 0) {
    achados.push(pendentes + ' pendência(s) de conferência em aberto');
  }
  return achados;
}

/** Leituras que retrocederam no periodo aberto e IPVA cadastrado sem parcela lancada. */
function alertasOdometroEIpva_() {
  const achados = [];
  const periodo = periodoAtual_();
  const leituras = lerOdometro_()
    .map(function (o, i) { return { data: o[0], placa: normalizaPlaca_(o[1]), km: Number(o[2]), linha: i + 2 }; })
    .filter(function (o) {
      return o.data instanceof Date && !isNaN(o.data.getTime()) && o.placa && isFinite(o.km);
    })
    .sort(function (a, b) {
      if (a.placa !== b.placa) return a.placa < b.placa ? -1 : 1;
      return a.data - b.data;
    });
  for (let i = 1; i < leituras.length; i++) {
    const atual = leituras[i];
    const anterior = leituras[i - 1];
    if (atual.placa !== anterior.placa) continue;
    if (atual.data < periodo.inicio || atual.data > periodo.fim) continue;
    if (atual.km < anterior.km) {
      achados.push(atual.placa + ' — leitura de ' + formatarData_(atual.data) + ' é ' +
        numBR_(atual.km, 0) + ' km, menor que a anterior (' + numBR_(anterior.km, 0) +
        ' km), linha ' + atual.linha);
    }
  }

  dadosVeiculosExecucao_().forEach(function (v) {
    const placa = String(v[COL_VEIC.PLACA - 1] || '').trim();
    if (!placa) return;
    if (String(v[COL_VEIC.ATIVO - 1] || '').trim().toUpperCase() === 'NAO') return;
    const sugerido = Number(v[COL_VEIC.IPVA - 1]) || 0;
    if (sugerido <= 0) return;
    const grupos = gruposIpvaDaPlaca_(placa);
    const parcelas = Object.keys(grupos).reduce(function (t, g) { return t + grupos[g].parcelas; }, 0);
    if (!parcelas) {
      achados.push(placa + ' — IPVA de R$ ' + numBR_(sugerido, 2) + ' no cadastro e ' +
        'nenhuma parcela lançada');
    }
  });
  return achados;
}

/**
 * Monta o alerta do dia. Devolve { blocos, total } — nunca envia nada.
 * Separado do envio de proposito: assim da para conferir o conteudo pelo menu
 * sem disparar e-mail para ninguem.
 */
function montarAlertasDiarios_() {
  const blocos = [];
  function bloco(titulo, itens) {
    if (itens && itens.length) blocos.push({ titulo: titulo, itens: itens });
  }
  // Cada bloco e isolado: um erro em "tanque" nao pode impedir o aviso de odometro.
  try { bloco('Consumo fora da curva', alertasConsumo_()); }
  catch (e) { blocos.push({ titulo: 'Consumo fora da curva', itens: ['Não foi possível apurar: ' + e.message] }); }
  try { bloco('Manutenção do mês', alertasManutencao_()); }
  catch (e) { blocos.push({ titulo: 'Manutenção do mês', itens: ['Não foi possível apurar: ' + e.message] }); }
  try { bloco('Tanque e pendências', alertasTanqueEPendencias_()); }
  catch (e) { blocos.push({ titulo: 'Tanque e pendências', itens: ['Não foi possível apurar: ' + e.message] }); }
  try { bloco('Odômetro e IPVA', alertasOdometroEIpva_()); }
  catch (e) { blocos.push({ titulo: 'Odômetro e IPVA', itens: ['Não foi possível apurar: ' + e.message] }); }

  return {
    blocos: blocos,
    total: blocos.reduce(function (s, b) { return s + b.itens.length; }, 0),
  };
}

/** Destinatarios do alerta, do parametro EMAIL_ALERTAS. Lista vazia desliga o envio. */
function destinatariosAlerta_() {
  return listaDeEmails_(param_('EMAIL_ALERTAS'),
    { permiteVazio: true, ignorarInvalidos: true });
}

/**
 * Quantos itens de um bloco cabem no e-mail antes de virar rolagem inutil.
 * Um bloco com 74 linhas empurra os outros tres para fora da primeira tela, e
 * quem abre so ve um deles.
 */
const MAXIMO_ITENS_POR_BLOCO_ = 12;

function corpoAlertaHtml_(alertas, mesRef) {
  const periodo = periodoDoMes_(mesRef);
  const linhas = alertas.blocos.map(function (b) {
    const mostrados = b.itens.slice(0, MAXIMO_ITENS_POR_BLOCO_);
    const resto = b.itens.length - mostrados.length;
    return '<h3 style="margin:18px 0 6px;font-size:15px;color:#222">' + b.titulo +
      ' <span style="color:#888;font-weight:normal">(' + b.itens.length + ')</span></h3>' +
      '<ul style="margin:0;padding-left:20px;color:#333;font-size:14px;line-height:1.6">' +
      mostrados.map(function (i) { return '<li>' + i + '</li>'; }).join('') +
      (resto > 0 ? '<li style="color:#888">e mais ' + resto + ' — veja a lista inteira ' +
        'no sistema, em Configurações → Ver o alerta de hoje.</li>' : '') + '</ul>';
  }).join('');
  return '<div style="font-family:Arial,Helvetica,sans-serif;max-width:640px">' +
    '<p style="font-size:14px;color:#333">Competência <b>' + mesRef + '</b> — período de ' +
    formatarData_(periodo.inicio) + ' a ' + formatarData_(periodo.fim) + '.<br>' +
    '<b>' + alertas.total + '</b> ponto(s) pedindo atenção hoje.</p>' +
    linhas +
    '<p style="color:#666;font-size:12px;margin-top:22px">Enviado pelo Sistema de Controle ' +
    'de Custos de Frota. Para parar, esvazie o parâmetro EMAIL_ALERTAS na aba ' +
    ABAS.PARAMETROS + '.</p></div>';
}

/**
 * Funcao do gatilho diario. Nao lanca: um erro aqui mataria o gatilho em silencio.
 * Devolve o que fez, para o teste e para o menu conseguirem conferir.
 */
function enviarAlertasDiariosAgendado_() {
  try {
    CONTEXTO_SISTEMA_INTERNO_ = true;
    const destinos = destinatariosAlerta_();
    if (!destinos.length) return { enviado: false, motivo: 'EMAIL_ALERTAS vazio' };

    const alertas = montarAlertasDiarios_();
    // Silencio quando esta tudo certo: e o que mantem o e-mail digno de ser aberto.
    if (!alertas.total) return { enviado: false, motivo: 'nada a relatar', total: 0 };

    const restante = MailApp.getRemainingDailyQuota();
    if (restante < 1) {
      console.error('alerta diário: cota de e-mail esgotada');
      return { enviado: false, motivo: 'cota esgotada' };
    }
    const mesRef = normalizarMesReferencia_(param_('MES_REFERENCIA'));
    MailApp.sendEmail({
      to: destinos.join(','),
      subject: '[Frota] ' + alertas.total + ' ponto(s) de atenção — ' + mesRef,
      htmlBody: corpoAlertaHtml_(alertas, mesRef),
      name: String(param_('EMPRESA')),
    });
    registrarLog_('Alerta diário enviado', alertas.total + ' ponto(s) para ' + destinos.join(', '));
    return { enviado: true, total: alertas.total, destinos: destinos.length };
  } catch (e) {
    console.error('alerta diário: ' + e.message);
    return { enviado: false, motivo: e.message };
  } finally {
    CONTEXTO_SISTEMA_INTERNO_ = false;
  }
}

/** Cria (ou recria, se a hora mudou) o gatilho diario do alerta. */
function garantirTriggerAlertaDiario_() {
  const hora = Math.max(0, Math.min(23, Math.floor(Number(param_('HORA_ALERTA'))) || 7));
  const existentes = ScriptApp.getProjectTriggers().filter(function (t) {
    return t.getHandlerFunction() === FUNCAO_ALERTA_DIARIO_;
  });
  // O gatilho nao expoe a hora configurada, entao nao da para comparar: na duvida
  // recria. Sao duas chamadas por instalacao, nao por execucao.
  existentes.forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger(FUNCAO_ALERTA_DIARIO_).timeBased().atHour(hora).everyDays(1).create();
  return hora;
}

/** Previa do alerta na tela, sem enviar nada. */
function webPreviaAlertas(token) {
  exigirPerfilToken_(token, PERFIS_ACESSO);
  const alertas = montarAlertasDiarios_();
  const destinos = destinatariosAlerta_();
  const linhas = [];
  alertas.blocos.forEach(function (b) {
    b.itens.forEach(function (i) { linhas.push([b.titulo, i]); });
  });
  return {
    colunas: [col_('Bloco'), col_('Ponto de atenção')],
    linhas: linhas,
    total: alertas.total,
    destinos: destinos,
    mensagem: !destinos.length
      ? '⚠ Nenhum destinatário configurado. Preencha EMAIL_ALERTAS na aba ' +
        ABAS.PARAMETROS + ' para o alerta diário passar a ser enviado.'
      : (alertas.total
        ? 'Hoje o alerta seria enviado para ' + destinos.join(', ') + '.'
        : 'Nada a relatar hoje — nesse caso o sistema não envia e-mail nenhum.'),
  };
}

function triggerAlertaDiarioAtivo_() {
  return ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === FUNCAO_ALERTA_DIARIO_;
  });
}

/**
 * Garante que a competencia ABERTA ja tenha bloco proprio de percentuais.
 *
 * Fecha o unico vao da transicao para a V4.9. Sem isto: instala em julho, nao
 * mexe na tela, fecha julho. Em agosto o operador ajusta o rateio — agora agosto
 * tem bloco e julho nao tem nenhum. Julho cairia no ultimo recurso, que e a aba
 * Centros, que ja foi espelhada com os valores de AGOSTO. O mes de transicao
 * herdaria do futuro, que e exatamente o defeito que esta versao veio consertar.
 *
 * Idempotente: so escreve quando a competencia ainda nao tem bloco.
 */
function semearRateioCompetenciaAtual_() {
  exigirExecucaoMutacao_();
  const mes = normalizarMesReferencia_(param_('MES_REFERENCIA'));
  invalidarCacheRateioMensal_();
  const vigente = percentuaisDaCompetencia_(mes);
  if (vigente.proprio) return 0;

  const percentuais = vigente.percentuais;
  const itens = Object.keys(percentuais).sort().map(function (nome) {
    return { centro: nome, percentual: percentuais[nome].percentual,
      recebe: percentuais[nome].recebe };
  });
  if (!itens.length) return 0;
  gravarPercentuaisCompetencia_(mes, itens, 'instalação');
  registrarLog_('Rateio da competência ' + mes,
    'bloco inicial gravado na instalação a partir de ' + vigente.origem +
    ' (' + itens.length + ' centro(s))');
  return itens.length;
}

function garantirAutomacoesSistema_() {
  const legadosRemovidos = removerTriggersLegados_();
  return {
    legadosRemovidos: legadosRemovidos,
    backupCriado: garantirTriggerBackupDiario_(),
    auditoriaCriada: garantirTriggerAuditoriaEdicao_(),
    loginsCriado: garantirTriggerFlushLogins_(),
    aquecimentoCriado: garantirTriggerAquecerCaches_(),
    alertaHora: garantirTriggerAlertaDiario_(),
    backupAtivo: triggerBackupAtivo_(),
    auditoriaAtiva: triggerAuditoriaEdicaoAtivo_(),
    loginsAtivo: triggerFlushLoginsAtivo_(),
    aquecimentoAtivo: triggerAquecerCachesAtivo_(),
    alertaAtivo: triggerAlertaDiarioAtivo_()
  };
}

const PROP_ALERTA_INTEGRIDADE_HISTORICO_ = 'ALERTA_INTEGRIDADE_HISTORICO_V46';

/** Marca imediatamente uma edição manual que tocou uma competência já fechada. */
function registrarAlertaIntegridadeHistorica_(e, quem) {
  try {
    if (!e || !e.range) return false;
    const sheet = e.range.getSheet();
    const nome = sheet.getName();
    if ([ABAS.LANCAMENTOS, ABAS.ODOMETRO].indexOf(nome) === -1) return false;
    const primeira = Math.max(2, e.range.getRow());
    const ultima = e.range.getRow() + e.range.getNumRows() - 1;
    if (ultima < 2) return false;
    const qtd = ultima - primeira + 1;
    const datas = sheet.getRange(primeira, 1, qtd, 1).getValues();
    const atual = normalizarMesReferencia_(param_('MES_REFERENCIA'));
    const hist = ss_().getSheetByName(ABAS.HISTORICO);
    const fechados = {};
    if (hist && hist.getLastRow() >= 2) {
      hist.getRange(2, 1, hist.getLastRow() - 1, 1).getDisplayValues().forEach(function(l) {
        const m = String(l[0] || '').trim(); if (m) fechados[m] = true;
      });
    }
    const meses = {};
    datas.forEach(function(l) {
      const d = l[0];
      if (!(d instanceof Date) || isNaN(d.getTime())) return;
      const mes = mesCompetenciaDaData_(d);
      if (mes && mes < atual && fechados[mes]) meses[mes] = true;
    });
    const afetados = Object.keys(meses);
    if (!afetados.length) return false;
    const payload = {
      quandoMs: Date.now(), quem: String(quem || '(desconhecido)'),
      aba: nome, faixa: e.range.getA1Notation(), periodos: afetados
    };
    PropertiesService.getScriptProperties().setProperty(PROP_ALERTA_INTEGRIDADE_HISTORICO_, JSON.stringify(payload));
    invalidarCacheSaude_();
    return true;
  } catch (err) {
    console.error('registrarAlertaIntegridadeHistorica_: ' + err.message);
    return false;
  }
}

/** Auditoria passiva: registra alterações manuais e sinaliza imediatamente histórico fechado tocado. */
function auditoriaEdicaoInstalavel_(e) {
  try {
    if (!e || !e.range) return;
    const nome = e.range.getSheet().getName();
    const sensiveis = [ABAS.LANCAMENTOS,ABAS.ODOMETRO,ABAS.VEICULOS,ABAS.CENTROS,ABAS.PARAMETROS,ABAS.USUARIOS];
    if (sensiveis.indexOf(nome) === -1) return;
    let quem='';
    try { if(e.user && typeof e.user.getEmail==='function') quem=e.user.getEmail()||''; } catch(err) {}
    quem=String(quem||'').trim().toLowerCase() || '(identidade não fornecida pelo Google)';
    let detalhe=nome+'!'+e.range.getA1Notation()+' • '+e.range.getNumRows()+'x'+e.range.getNumColumns();
    if (e.oldValue !== undefined || e.value !== undefined) {
      detalhe += ' • anterior: ' + String(e.oldValue===undefined?'(vazio)':e.oldValue).slice(0,120) +
        ' • novo: ' + String(e.value===undefined?'(vazio)':e.value).slice(0,120);
    }
    // Dois ADMINs podem ter gatilhos próprios durante uma sucessão. O cache compartilhado
    // deduplica o mesmo evento sem depender de quem criou o gatilho.
    const bucket=Math.floor(Date.now()/5000);
    const chave='AUD_EDIT_'+hashIntegridade_(nome+'|'+e.range.getA1Notation()+'|'+String(e.oldValue)+'|'+String(e.value)+'|'+bucket).slice(0,32);
    const cache=CacheService.getScriptCache();
    const lock=LockService.getScriptLock();
    if (!lock.tryLock(1500)) return;
    try {
      if (cache.get(chave)) return;
      cache.put(chave,'1',15);
    } finally { lock.releaseLock(); }
    const historicoTocado = registrarAlertaIntegridadeHistorica_(e, quem);
    registrarLogComUsuario_(quem,historicoTocado?'⚠ Edição em período fechado':'Edição direta na planilha',detalhe);

    // V4.8: este gatilho roda com a conta de quem o instalou (ADMIN), que pode gravar
    // no Resumo protegido. Recalcula em segundo plano após edição direta nas bases.
    if ([ABAS.LANCAMENTOS, ABAS.ODOMETRO, ABAS.VEICULOS, ABAS.PARAMETROS].indexOf(nome) !== -1) {
      const contextoResumo = CONTEXTO_SISTEMA_INTERNO_;
      CONTEXTO_SISTEMA_INTERNO_ = true;
      try {
        VEICULOS_EXEC_CACHE_ = null; PARAM_EXEC_CACHE_ = null; invalidarCacheLancamentos_();
        atualizarResumoSeguro_();
      } finally { CONTEXTO_SISTEMA_INTERNO_ = contextoResumo; }
    }

    // Se um ADMIN alterar diretamente identidade/perfil/ativo na aba Usuários,
    // o gatilho instalável (executado pelo criador autorizado) ressincroniza as proteções.
    if (nome === ABAS.USUARIOS) {
      const cIni=e.range.getColumn(), cFim=cIni+e.range.getNumColumns()-1;
      if (cIni <= 6 && cFim >= 1) {
        const contextoInternoAnterior=CONTEXTO_SISTEMA_INTERNO_;
        CONTEXTO_SISTEMA_INTERNO_=true;
        try { protegerAbasCalculadas_(); invalidarCacheSaude_(); }
        catch(syncErr) { registrarLogComUsuario_(quem,'Aviso proteção por perfil',syncErr.message); }
        finally { CONTEXTO_SISTEMA_INTERNO_=contextoInternoAnterior; }
      }
    }
  } catch(err) { console.error('auditoriaEdicaoInstalavel_: '+err.message); }
}

/** Descarrega logins pendentes em lote; não participa do caminho crítico do login. */
function processarLoginsPendentesAgendado_() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try {
    descarregarLoginsPendentes_();
    // Aproveita a mesma passagem horaria para recolher os lastros de sessao
    // vencidos. Sem isso eles so acumulam: as Properties tem teto de tamanho, e
    // estourar o teto quebraria TODO setProperty do sistema, nao so o de sessao.
    limparLastrosVencidos_();
  } finally { lock.releaseLock(); }
}

/** Função executada pelo gatilho instalável. Não depende de sessão do Web App. */
function backupAutomaticoDiario_() {
  const lock=LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try {
    const props=PropertiesService.getScriptProperties();
    const ultimo=Number(props.getProperty('ULTIMO_BACKUP_AUTOMATICO_EM')||0);
    // Sucessão pode deixar dois gatilhos ativos por algumas horas; no máximo 1 backup automático/20h.
    if (ultimo && Date.now()-ultimo < 20*60*60*1000) return;
    criarBackupSistema_('automático diário');
    props.setProperty('ULTIMO_BACKUP_AUTOMATICO_EM',String(Date.now()));
  } catch (e) {
    registrarLog_('Erro backup automático', e.message);
    throw e;
  } finally { lock.releaseLock(); }
}

function diasDesde_(ms) {
  if (!ms) return null;
  return Math.floor((Date.now() - Number(ms)) / 86400000);
}

function diagnosticoSaudeRapida_(forcar) {
  const inicio = Date.now();
  const cache = CacheService.getScriptCache();
  if (!forcar) {
    const bruto = cache.get(CACHE_SAUDE_RAPIDA_);
    if (bruto) {
      try { const c = JSON.parse(bruto); c.cacheHit = true; c.tempoMs = Date.now() - inicio; return c; } catch(e) {}
    }
  }
  const planilha = ss_();
  const checks = [];
  let criticos = 0, avisos = 0;
  function adicionar(nome,status,detalhe){ status=String(status||'OK').toUpperCase(); if(status==='CRITICO')criticos++; if(status==='AVISO')avisos++; checks.push({nome:nome,status:status,detalhe:String(detalhe||'')}); }

  const abasDados=[ABAS.PARAMETROS,ABAS.CENTROS,ABAS.VEICULOS,ABAS.LANCAMENTOS,ABAS.ODOMETRO,ABAS.HISTORICO,ABAS.USUARIOS];
  const abasCalc=[ABAS.CENTRAL_OPERACIONAL,ABAS.RESUMO,ABAS.RATEIO,ABAS.DASHBOARD,ABAS.RELATORIOS,ABAS.CONSULTA,ABAS.CONFERENCIA,ABAS.LOG];
  const faltamDados=abasDados.filter(function(n){return !planilha.getSheetByName(n);});
  const faltamCalc=abasCalc.filter(function(n){return !planilha.getSheetByName(n);});
  adicionar('Base de dados',faltamDados.length?'CRITICO':'OK',faltamDados.length?'Faltando: '+faltamDados.join(', '):'Todas as abas essenciais estão presentes.');
  adicionar('Estrutura calculada',faltamCalc.length?'AVISO':'OK',faltamCalc.length?'Pode ser reconstruída: '+faltamCalc.join(', '):'Interfaces e relatórios principais presentes.');

  const admins=listarAdminsAtivos_();
  adicionar('Administradores',admins.length<2?'CRITICO':'OK',admins.length+' ADMIN(s) ativo(s)'+(admins.length>=2?': '+admins.join(', '):'. Cadastre pelo menos 2.'));
  const dominios=dominiosLoginPermitidos_();
  adicionar('Domínio de login',dominios.length?'OK':'AVISO',dominios.length?'Permitido(s): '+dominios.join(', ')+'.':'Sem restrição adicional de domínio; somente o cadastro interno protege o login.');
  const usuariosSheet=planilha.getSheetByName(ABAS.USUARIOS); const foraDominio=[];
  const usuariosDuplicados=[], usuariosPerfilInvalido=[], usuariosSemCredencial=[], usuariosStatusInvalido=[];
  const vistosUsuarios={};
  if(usuariosSheet&&usuariosSheet.getLastRow()>=2){
    usuariosSheet.getRange(2,1,usuariosSheet.getLastRow()-1,8).getValues().forEach(function(l){
      const email=String(l[0]||'').trim().toLowerCase(); if(!email)return;
      const perfil=String(l[2]||'').trim().toUpperCase();
      const ativo=String(l[5]||'').trim().toUpperCase();
      const troca=String(l[7]||'').trim().toUpperCase();
      if(vistosUsuarios[email]) usuariosDuplicados.push(email); else vistosUsuarios[email]=true;
      if(PERFIS_ACESSO.indexOf(perfil)===-1) usuariosPerfilInvalido.push(email);
      if(['SIM','NAO'].indexOf(ativo)===-1 || ['SIM','NAO'].indexOf(troca)===-1) usuariosStatusInvalido.push(email);
      if(ativo==='SIM' && (!String(l[3]||'').trim() || !String(l[4]||'').trim())) usuariosSemCredencial.push(email);
      if(ativo==='SIM' && !emailDominioPermitido_(email)) foraDominio.push(email);
    });
  }
  const integridadeUsuariosOk=!usuariosDuplicados.length&&!usuariosPerfilInvalido.length&&!usuariosSemCredencial.length&&!usuariosStatusInvalido.length;
  adicionar('Integridade dos usuários',integridadeUsuariosOk?'OK':'CRITICO',integridadeUsuariosOk?'Cadastros únicos, perfis/status válidos e credenciais presentes.':
    'Duplicados: '+usuariosDuplicados.length+' • perfil inválido: '+usuariosPerfilInvalido.length+' • credencial ausente: '+usuariosSemCredencial.length+' • status inválido: '+usuariosStatusInvalido.length+'.');
  adicionar('Usuários x domínio',foraDominio.length?'CRITICO':'OK',foraDominio.length?'Usuário(s) ativo(s) fora do domínio permitido: '+foraDominio.join(', '):'Todos os usuários ativos atendem à política de domínio.');

  const protecoes=planilha.getProtections(SpreadsheetApp.ProtectionType.SHEET).filter(function(p){return String(p.getDescription()||'').indexOf('Sistema de Frota — perfil — ')===0;});
  const esperadas=[ABAS.CENTRAL_OPERACIONAL,ABAS.DASHBOARD,ABAS.RESUMO,ABAS.RELATORIOS,ABAS.RATEIO,ABAS.CONSULTA,ABAS.LANCAMENTOS,ABAS.ODOMETRO,ABAS.VEICULOS,ABAS.CENTROS,ABAS.HISTORICO,ABAS.PARAMETROS,ABAS.CONFERENCIA,ABAS.USUARIOS,ABAS.LOG].filter(function(n){return !!planilha.getSheetByName(n);}).length;
  const avisoProt=protecoes.some(function(p){return p.isWarningOnly();});
  adicionar('Proteção por perfil',protecoes.length<esperadas||avisoProt?'AVISO':'OK',protecoes.length+' de '+esperadas+' folhas com proteção real. Auditoria detalhada disponível sob demanda.');

  let soma=0; const cs=planilha.getSheetByName(ABAS.CENTROS);
  if(cs&&cs.getLastRow()>=2)cs.getRange(2,2,cs.getLastRow()-1,1).getValues().forEach(function(l){soma+=Number(l[0]||0);});
  adicionar('Rateio dos centros',Math.abs(soma-1)>0.0001?'AVISO':'OK','Soma atual: '+(soma*100).toFixed(3)+'%.');

  const ls=planilha.getSheetByName(ABAS.LANCAMENTOS); const usados=ls?quantidadeLancamentosReais_():0; const capacidade=limiteLancamentosAtual_(); const uso=capacidade?usados/capacidade:0;
  adicionar('Capacidade de lançamentos',uso>=0.95?'CRITICO':(uso>=0.75?'AVISO':'OK'),usados+' de '+capacidade+' linhas ('+(uso*100).toFixed(1)+'%). Expansão automática ativa a partir de 80%.');

  // Antes do dia 25 não há depreciação exigível. Evitamos varrer toda a base de
  // lançamentos no diagnóstico rápido apenas para concluir que ela ainda está AGUARDANDO.
  let dep=null;
  try {
    const pDep=periodoAtual_();
    if (!depreciacaoLiberada_(pDep, param_('MES_REFERENCIA'))) {
      adicionar('Depreciação mensal','OK','Sem valor importado; aguardando '+formatarData_(dataUltimoDiaPeriodo_(pDep))+'. Antes disso não é pendência.');
    } else {
      dep=statusDepreciacaoMensal_();
      adicionar('Depreciação mensal',(dep.pendentes||dep.divergentes)?'AVISO':'OK',(dep.pendentes||dep.divergentes)?dep.pendentes+' pendente(s), '+dep.divergentes+' divergente(s).':'Competência regularizada.');
    }
  } catch(e) { adicionar('Depreciação mensal','AVISO','Não foi possível verificar: '+e.message); }
  const pend=contarPendenciasConferencia_(); adicionar('Pendências de conferência',pend>0?'AVISO':'OK',pend?pend+' item(ns) em aberto.':'Nenhuma pendência ativa.');
  let alertaHist=null; try{const bruto=PropertiesService.getScriptProperties().getProperty(PROP_ALERTA_INTEGRIDADE_HISTORICO_);if(bruto)alertaHist=JSON.parse(bruto);}catch(e){}
  adicionar('Integridade histórica',alertaHist?'CRITICO':'OK',alertaHist?('Edição direta detectada em período fechado ('+(alertaHist.periodos||[]).join(', ')+') • '+alertaHist.aba+'!'+alertaHist.faixa+' • '+alertaHist.quem+'. Execute a Auditoria profunda.'):'Nenhuma edição manual recente sinalizada em períodos fechados.');
  const trig=triggerBackupAtivo_(); adicionar('Backup automático',trig?'OK':'AVISO',trig?'Gatilho diário ativo na janela das '+('0'+HORA_BACKUP_AUTOMATICO_).slice(-2)+'h.':'Gatilho não encontrado.');
  const trigAudit=triggerAuditoriaEdicaoAtivo_(); adicionar('Auditoria de edição',trigAudit?'OK':'AVISO',trigAudit?'Alterações manuais em bases sensíveis são registradas no Log.':'Gatilho de auditoria não encontrado; pode ser recriado pela Saúde do Sistema.');
  const trigLogins=triggerFlushLoginsAtivo_(); adicionar('Auditoria de login',trigLogins?'OK':'AVISO',trigLogins?'Logins pendentes são consolidados automaticamente a cada hora sem atrasar a entrada.':'Gatilho horário de consolidação dos logins não encontrado.');

  const props=PropertiesService.getScriptProperties(); const ultimoMs=Number(props.getProperty('ULTIMO_BACKUP_FROTA_EM')||0); const idade=ultimoMs?diasDesde_(ultimoMs):null; const validado=props.getProperty('ULTIMO_BACKUP_FROTA_VALIDADO')==='SIM'; const versaoBkp=String(props.getProperty('ULTIMO_BACKUP_FROTA_VERSAO')||'');
  adicionar('Último backup',!ultimoMs||idade>2||!validado||versaoBkp!==VERSAO_SISTEMA?'AVISO':'OK',ultimoMs?Utilities.formatDate(new Date(ultimoMs),timezone_(),'dd/MM/yyyy HH:mm')+' • '+(validado?'validado':'sem validação registrada')+' • versão '+(versaoBkp||'não registrada'):'Nenhum backup registrado.');
  const url=ScriptApp.getService().getUrl(); adicionar('Web App',url?'OK':'AVISO',url?'Implantação acessível pelo serviço atual.':'URL do Web App não localizada; a Central Operacional continua como contingência.');
  const continuidade=admins.length>=2&&integridadeUsuariosOk&&!foraDominio.length&&trig&&trigAudit&&trigLogins&&ultimoMs&&idade<=2&&validado&&versaoBkp===VERSAO_SISTEMA&&!faltamDados.length;
  adicionar('Continuidade operacional',continuidade?'OK':'AVISO',continuidade?'Redundância mínima pronta: 2+ ADMINs, backup recente, automações e base presentes.':'Revise ADMINs, backup, gatilho ou estrutura antes de uma troca de responsável.');

  const mes=normalizarMesReferencia_(param_('MES_REFERENCIA')); const p=periodoDoMes_(mes);
  const out={versao:VERSAO_SISTEMA,estado:criticos?'CRITICO':(avisos?'ATENCAO':'OK'),criticos:criticos,avisos:avisos,checks:checks,backups:[],adminCount:admins.length,pendencias:pend,periodo:nomeDoMes_(mes)+' • '+formatarData_(p.inicio)+' a '+formatarData_(p.fim),tempoMs:Date.now()-inicio,cacheHit:false,modo:'RAPIDO'};
  try{cache.put(CACHE_SAUDE_RAPIDA_,JSON.stringify(out),CACHE_SAUDE_RAPIDA_SEGUNDOS_);}catch(e){}
  return out;
}

function diagnosticoAuditoriaProfunda_() {
  const inicio=Date.now();
  const rapido=diagnosticoSaudeRapida_(true);
  const checks=rapido.checks.slice(); let criticos=rapido.criticos, avisos=rapido.avisos;
  function adicionar(nome,status,detalhe){status=String(status||'OK').toUpperCase();if(status==='CRITICO')criticos++;if(status==='AVISO')avisos++;checks.push({nome:nome,status:status,detalhe:String(detalhe||'')});}

  let formulas={problemas:[],celulasLidas:0}; try{formulas=verificarFormulas_();}catch(e){formulas={problemas:[['Sistema','','ERRO',e.message]],celulasLidas:0};}
  const grupos=agruparErrosFormula_(formulas.problemas);
  adicionar('Auditoria de fórmulas',formulas.problemas.length?'AVISO':'OK',formulas.problemas.length?formulas.problemas.length+' célula(s) afetada(s) em '+grupos.length+' grupo(s) de causa.':'Nenhum erro em '+formulas.celulasLidas+' célula(s) verificadas.');
  const prot=auditarProtecoesPerfil_(); adicionar('Matriz de permissões',prot.ok?'OK':'CRITICO',prot.ok?'Faixas e perfis essenciais conferidos.':prot.falhas.slice(0,12).join(' • '));

  // Integridade dos IDs e duplicidades exatas por documento.
  const sheet=ss_().getSheetByName(ABAS.LANCAMENTOS); let semId=0, idsDup=0, dupDocs=0;
  const qtdAudit=quantidadeLancamentosReais_();
  if(sheet&&qtdAudit>=1){const dados=sheet.getRange(2,1,qtdAudit,12).getValues();const ids={},ass={};dados.forEach(function(l){if(!l[1])return;const id=String(l[11]||'').trim();if(!id)semId++;else{idsDup+=ids[id]?1:0;ids[id]=true;}const a=assinaturaLancamento_(l[L_.DATA],l[L_.PLACA],l[L_.TIPO],l[L_.VALOR],l[L_.DOCUMENTO],l[L_.LITROS]);if(a){dupDocs+=ass[a]?1:0;ass[a]=true;}});}
  adicionar('Integridade dos lançamentos',(semId||idsDup)?'CRITICO':(dupDocs?'AVISO':'OK'),'Sem ID: '+semId+' • IDs repetidos: '+idsDup+' • possíveis duplicidades: '+dupDocs+'.');

  const hist = auditarIntegridadeHistorico_();
  adicionar('Integridade dos períodos fechados', hist.divergencias.length ? 'CRITICO' : ((hist.semHash || hist.semFechado.length) ? 'AVISO' : 'OK'),
    hist.divergencias.length ? 'Base histórica alterada após fechamento: ' + hist.divergencias.join(', ') + '.' :
      (hist.semHash ? hist.semHash + ' período(s) sem lacre de integridade. Rode Instalar / atualizar sistema para criar baseline.' :
        (hist.semFechado.length ? 'Lacre OK, porém faltam abas congeladas para: ' + hist.semFechado.join(', ') + '.' :
          hist.verificados + ' período(s) fechado(s) conferido(s) pelo hash de lançamentos + odômetro.')));

  let backupCheck='Nenhum backup disponível para teste.'; let backupStatus='AVISO';
  try{const lista=listarBackupsSistema_(1);if(lista.length){const v=validarBackupSistema_(lista[0].id);backupStatus=v.ok?'OK':'CRITICO';backupCheck=lista[0].nome+' • '+v.mensagem;}}catch(e){backupStatus='CRITICO';backupCheck=e.message;}
  adicionar('Validação do backup mais recente',backupStatus,backupCheck);

  return {versao:VERSAO_SISTEMA,estado:criticos?'CRITICO':(avisos?'ATENCAO':'OK'),criticos:criticos,avisos:avisos,checks:checks,backups:[],adminCount:rapido.adminCount,pendencias:rapido.pendencias,periodo:rapido.periodo,tempoMs:Date.now()-inicio,cacheHit:false,modo:'PROFUNDO',gruposFormula:grupos,protecaoFalhas:prot.falhas};
}

// Compatibilidade interna: chamadas antigas recebem a versão rápida.
function diagnosticoSaudeSistema_() { return diagnosticoSaudeRapida_(false); }

function abasDadosAusentes_() {
  const planilha = ss_();
  return [ABAS.PARAMETROS, ABAS.CENTROS, ABAS.VEICULOS, ABAS.LANCAMENTOS,
    ABAS.ODOMETRO, ABAS.HISTORICO, ABAS.USUARIOS]
    .filter(function (n) { return !planilha.getSheetByName(n); });
}

/**
 * Autorreparo conservador. Se uma ABA DE DADOS desapareceu, não cria uma vazia
 * por cima do problema: interrompe e orienta a restauração de backup.
 */
function repararSistemaSeguro_() {
  const faltamDados = abasDadosAusentes_();
  if (faltamDados.length) {
    return {
      ok: false,
      mensagem: 'Reparo automático interrompido porque há aba(s) de dados ausente(s): ' +
        faltamDados.join(', ') + '. Use um backup para recuperar a base antes de reparar fórmulas.'
    };
  }

  const backup = criarBackupSistema_('antes do autorreparo');
  try {
    montarAbasDeDados_();
    montarLog_();
    montarUsuarios_();
    reconstruirRelatorios_();
    escreverConferencia_(coletarProblemas_());
    montarCentralOperacional_();
    protegerAbasCalculadas_();
    organizarAbas_();
    garantirAutomacoesSistema_();
    SpreadsheetApp.flush();
    invalidarCacheInicio_();
    registrarLog_('Autorreparo do sistema', 'V' + VERSAO_SISTEMA + ' • backup ' + backup.nome);
    return {
      ok: true,
      mensagem: 'Reparo concluído. Fórmulas, relatórios, validações e proteções foram reconstruídos sem apagar os lançamentos.',
      backup: backup,
      saude: diagnosticoSaudeSistema_()
    };
  } catch (e) {
    registrarLog_('Falha no autorreparo', e.message);
    return {
      ok: false,
      mensagem: 'O reparo encontrou um erro. Nenhum backup foi apagado. Backup de segurança criado: ' +
        backup.nome + '. Detalhe: ' + e.message,
      backup: backup
    };
  }
}

function limparEGravarValoresRestauracao_(destino, valores, colunas) {
  const linhasNecessarias = Math.max(valores.length, 2);
  garantirLinhas_(destino, linhasNecessarias + 5);
  garantirColunas_(destino, colunas);
  const limparAte = Math.max(destino.getLastRow(), linhasNecessarias);
  destino.getRange(1, 1, limparAte, colunas).clearContent();
  if (valores.length) destino.getRange(1, 1, valores.length, colunas).setValues(valores);
}

/**
 * Restaura somente a BASE OPERACIONAL no arquivo atual, preservando o URL do Web App.
 * Antes da restauração é criado automaticamente um backup de emergência do estado atual.
 */
function restaurarDadosDeBackupSemLock_(backupId) {
  const pasta = pastaBackupsSistema_();
  let encontrado = null;
  const it = pasta.getFiles();
  while (it.hasNext()) {
    const f = it.next();
    if (f.getId() === String(backupId) &&
        String(f.getName()).indexOf(PREFIXO_BACKUP_SISTEMA_) === 0) {
      encontrado = f;
      break;
    }
  }
  if (!encontrado) throw new Error('Backup não encontrado na pasta oficial do sistema.');

  const origem = SpreadsheetApp.openById(encontrado.getId());
  const atual = ss_();

  // V4.8: larguras derivadas do schema. Antes eram 12 colunas em Veículos (perdia o
  // IPVA) e Lançamentos até o Detalhe da Oficina (perdia Fornecedor e Tipo de
  // Abastecimento — e com ele o custo do tanque interno).
  const especificacoes = [
    [ABAS.CENTROS, 3],
    [ABAS.VEICULOS, TOTAL_COL_VEIC],
    [ABAS.LANCAMENTOS, TOTAL_COL_LANC],
    [ABAS.ODOMETRO, 3],
    [ABAS.HISTORICO, 6],
  ];
  // Abas que só existem a partir da V4.7.2: restauradas quando o backup as tiver.
  const opcionais = [
    [ABAS.FORNECEDORES, totalColunas_(COL_FORN)],
    [ABAS.CARGA_BOMBA, totalColunas_(COL_CARGA)],
    // V4.9: backup anterior a esta versão simplesmente não as tem.
    [ABAS.RATEIO_MENSAL, TOTAL_COL_RM],
    [ABAS.ORCAMENTO, TOTAL_COL_ORC],
    // V4.18: backup anterior a esta versão não a tem.
    [ABAS.DEPRECIACAO_MENSAL, TOTAL_COL_DM],
    // V4.51: backup anterior a esta versao nao a tem.
    [ABAS.PALETES_MENSAL, TOTAL_COL_PM],
  ].filter(function (esp) { return !!origem.getSheetByName(esp[0]); });

  // Primeiro valida o backup inteiro; só depois começa a escrever na base atual.
  especificacoes.forEach(function (esp) {
    if (!origem.getSheetByName(esp[0])) {
      throw new Error('O backup não possui a aba obrigatória "' + esp[0] + '".');
    }
  });
  const paramFonte = origem.getSheetByName(ABAS.PARAMETROS);
  if (!paramFonte) throw new Error('O backup não possui a aba Parâmetros.');

  const emergencia = criarBackupSistema_('emergência antes de restauração');

  especificacoes.concat(opcionais).forEach(function (esp) {
    const nome = esp[0];
    const fonte = origem.getSheetByName(nome);
    // Backup de versão antiga pode ser mais estreito que o schema atual.
    const colunas = Math.min(esp[1], fonte.getMaxColumns());
    const linhas = Math.max(fonte.getLastRow(), 1);
    const valores = fonte.getRange(1, 1, linhas, colunas).getValues();
    const destino = atual.getSheetByName(nome) || atual.insertSheet(nome);
    limparEGravarValoresRestauracao_(destino, valores, colunas);
    if (nome === ABAS.LANCAMENTOS) {
      // K é fórmula reconstruída e L é ID persistente. Limpamos ambos para não deixar
      // resíduos de linhas que existiam no estado atual, mas não existem no backup.
      garantirColunas_(destino, TOTAL_COL_LANC);
      const limparTecnicas = Math.max(destino.getLastRow(), linhas, 2);
      destino.getRange(1, COL_LANC.PERIODO, limparTecnicas, 2).clearContent();
      // IDs ficam em L e são dados de auditoria, não fórmula. Preserva quando o backup já os possui.
      if (fonte.getMaxColumns() >= COL_LANC.ID && linhas >= 1) {
        const ids = fonte.getRange(1, COL_LANC.ID, linhas, 1).getValues();
        destino.getRange(1, COL_LANC.ID, linhas, 1).setValues(ids).setNumberFormat('@');
      }
    }
    if (nome === ABAS.CARGA_BOMBA) {
      // R$/Litro é fórmula matricial em F1: valor copiado em F2:F a derrubaria (#REF!).
      destino.getRange(1, COL_CARGA.PRECO_LITRO, Math.max(destino.getLastRow(), 2), 1).clearContent();
    }
  });

  // Parâmetros: restaura somente a tabela de parâmetros, pois as linhas calculadas
  // são recriadas pelo instalador interno logo abaixo. Usuários NÃO são restaurados
  // pelo botão para evitar perda de acesso; a cópia integral continua guardada no Drive.
  const quantidadeParametros = PARAMETROS_PADRAO.length;
  const valoresParametros = paramFonte.getRange(LINHA_PARAM_INICIAL, 1, quantidadeParametros, 3).getValues();
  const paramDestino = atual.getSheetByName(ABAS.PARAMETROS) || atual.insertSheet(ABAS.PARAMETROS);
  paramDestino.getRange(LINHA_PARAM_INICIAL, 1, quantidadeParametros, 3).setValues(valoresParametros);

  // Reconstrói tudo que é derivado, sem depender das fórmulas salvas no backup.
  PARAM_EXEC_CACHE_ = null;
  VEICULOS_EXEC_CACHE_ = null;
  CENTROS_EXEC_CACHE_ = null;
  invalidarCacheRateioMensal_();
  invalidarCacheOrcamento_();
  garantirCapacidadeLancamentos_(quantidadeLancamentosReais_() + 1);
  montarAbasDeDados_();
  montarLog_();
  montarUsuarios_();
  reconstruirRelatorios_();
  escreverConferencia_(coletarProblemas_());
  montarCentralOperacional_();
  protegerAbasCalculadas_();
  organizarAbas_();
  SpreadsheetApp.flush();
  invalidarCacheInicio_();

  registrarLog_('Restaurar backup', encontrado.getName() + ' • emergência: ' + emergencia.nome);
  return {
    ok: true,
    mensagem: 'Base operacional restaurada a partir de ' + encontrado.getName() +
      '. Um backup de emergência do estado anterior foi criado automaticamente.',
    emergencia: emergencia,
    saude: diagnosticoSaudeSistema_()
  };
}


/** Restauração explícita é transacional; importação usa a variante semLock porque já possui lock. */
function restaurarDadosDeBackup_(backupId) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    return { ok: false, mensagem: 'Outra operação crítica está em andamento. Aguarde alguns segundos e tente novamente.' };
  }
  try {
    return restaurarDadosDeBackupSemLock_(backupId);
  } finally {
    lock.releaseLock();
  }
}

// ------------------------------ APIs Web V4

function webSaudeSistema(token, forcar) {
  exigirPerfilToken_(token, 'ADMIN');
  return diagnosticoSaudeRapida_(forcar === true);
}

function webAuditoriaProfunda(token) {
  exigirPerfilToken_(token, 'ADMIN');
  return diagnosticoAuditoriaProfunda_();
}

function webListarBackupsSistema(token, limite) {
  exigirPerfilToken_(token, 'ADMIN');
  return listarBackupsSistema_(Math.min(Number(limite || 8), 20));
}

function webCriarBackupSistema(token) {
  autorizarContextoWeb_(token, 'ADMIN');
  const backup = criarBackupSistema_('manual via Web App');
  return { ok: true, backup: backup, backups: listarBackupsSistema_(8) };
}

function webAtivarBackupAutomatico(token) {
  autorizarContextoWeb_(token, 'ADMIN');
  const a = garantirAutomacoesSistema_();
  return {
    ok: true,
    mensagem: 'Automações verificadas: backup diário ' + (a.backupAtivo ? 'ATIVO' : 'INATIVO') +
      ' • auditoria de edição ' + (a.auditoriaAtiva ? 'ATIVA' : 'INATIVA') +
      ' • consolidação de logins ' + (a.loginsAtivo ? 'ATIVA' : 'INATIVA') +
      ' • aquecimento de cache ' + (a.aquecimentoAtivo ? 'ATIVO' : 'INATIVO') +
      ' • alerta diário ' + (a.alertaAtivo ? 'ATIVO às ' + a.alertaHora + 'h' : 'INATIVO') +
      (a.alertaAtivo && !destinatariosAlerta_().length
        ? ' (sem destinatário: preencha EMAIL_ALERTAS)' : '') + '.'
  };
}

function webRepararSistema(token) {
  autorizarContextoWeb_(token, 'ADMIN');
  return repararSistemaSeguro_();
}

function webRestaurarBackup(token, backupId, confirmacao) {
  autorizarContextoWeb_(token, 'ADMIN');
  if (String(confirmacao || '').trim().toUpperCase() !== 'RESTAURAR') {
    return { ok: false, mensagem: 'Confirmação inválida. Digite RESTAURAR para prosseguir.' };
  }
  return restaurarDadosDeBackup_(backupId);
}


// ==========================================================================
// 16_Exclusoes.gs — V4.8: excluir despesa, excluir veículo e zerar o sistema
// ==========================================================================

/**
 * Regras comuns às três operações:
 *   - nada some sem rastro: despesa excluída vai inteira para a aba
 *     "Lançamentos Excluídos" com data, autor e justificativa, e tudo entra no Log;
 *   - período fechado é intocável (tem lacre SHA-256 no Histórico): para corrigir uma
 *     despesa de mês fechado é preciso reabrir o mês antes;
 *   - "zerar" sempre cria um backup validado ANTES de apagar. Sem backup, não apaga.
 */

const MIN_JUSTIFICATIVA_ = 10;
const CONFIRMACAO_ZERAR_ = 'APAGAR TUDO';

function cabecalhoExcluidos_() {
  return ['Excluído em', 'Excluído por', 'Justificativa'].concat(CABECALHOS[ABAS.LANCAMENTOS]);
}

function garantirAbaExcluidos_() {
  const planilha = ss_();
  let sheet = planilha.getSheetByName(ABAS.EXCLUIDOS);
  const cabecalho = cabecalhoExcluidos_();
  if (!sheet) {
    sheet = planilha.insertSheet(ABAS.EXCLUIDOS);
    sheet.getRange(1, 1, 1, cabecalho.length).setValues([cabecalho]);
    estilizarCabecalho_(sheet.getRange(1, 1, 1, cabecalho.length));
    sheet.setFrozenRows(1);
    sheet.setTabColor('#9B9694');
    [150, 190, 320].forEach(function (l, i) { sheet.setColumnWidth(i + 1, l); });
    try { protegerFolhaPerfil_(sheet, ABAS.EXCLUIDOS, emailsUsuariosAtivosPorPerfil_(['ADMIN']), []); }
    catch (e) { console.error('proteção Excluídos: ' + e.message); }
  }
  garantirColunas_(sheet, cabecalho.length);
  return sheet;
}

/** Localiza um lançamento pelo ID. Devolve { linha, valores } ou null. */
function localizarLancamentoPorId_(id) {
  const alvo = String(id || '').trim().toUpperCase();
  if (!alvo) return null;
  const sheet = aba_(ABAS.LANCAMENTOS);
  const n = quantidadeLancamentosReais_();
  if (n < 1) return null;
  const ids = sheet.getRange(2, COL_LANC.ID, n, 1).getDisplayValues();
  for (let i = ids.length - 1; i >= 0; i--) {
    if (String(ids[i][0] || '').trim().toUpperCase() === alvo) {
      const linha = i + 2;
      return { linha: linha, valores: sheet.getRange(linha, 1, 1, TOTAL_COL_LANC).getValues()[0] };
    }
  }
  return null;
}

/**
 * Remove uma linha de Lançamentos SEM deleteRow: sobe as linhas de baixo uma casa e
 * limpa a última. deleteRow encolheria as faixas das fórmulas (A2:A20000 viraria
 * A2:A19999) e, a cada exclusão, a capacidade ficaria uma linha menor. A coluna J
 * (Período) não é tocada porque é fórmula matricial.
 */
function removerLinhaLancamento_(sheet, linha) {
  const ultima = ultimaLinhaLancamentoReal_();
  const blocos = [[1, COL_LANC.PERIODO - 1], [COL_LANC.PERIODO + 1, TOTAL_COL_LANC - COL_LANC.PERIODO]];
  blocos.forEach(function (b) {
    const colIni = b[0], largura = b[1];
    if (largura < 1) return;
    if (linha < ultima) {
      const abaixo = sheet.getRange(linha + 1, colIni, ultima - linha, largura);
      sheet.getRange(linha, colIni, ultima - linha, largura).setValues(abaixo.getValues());
    }
    sheet.getRange(ultima, colIni, 1, largura).clearContent();
  });
}

/** Datas iguais no calendário (ignora hora). */
function mesmoDia_(a, b) {
  return a instanceof Date && b instanceof Date &&
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/**
 * Exclui UMA despesa, com justificativa obrigatória. Uso interno: quem chama já
 * validou o perfil (OPERADOR ou ADMIN).
 */
function excluirLancamento_(id, justificativa, opcoes) {
  const motivo = String(justificativa || '').trim().replace(/\s+/g, ' ').slice(0, 500);
  if (motivo.length < MIN_JUSTIFICATIVA_) {
    return { ok: false, mensagem: 'Escreva uma justificativa com pelo menos ' + MIN_JUSTIFICATIVA_ +
      ' caracteres (ex.: "valor digitado errado, NF 123 é de R$ 150,00").' };
  }
  const semLock = opcoes && opcoes.semLock === true;
  const lock = LockService.getScriptLock();
  if (!semLock && !lock.tryLock(15000)) {
    return { ok: false, mensagem: 'Outra operação está em andamento. Tente novamente em alguns segundos.' };
  }
  try {
    let achado = String(id || '').trim() ? localizarLancamentoPorId_(id) : null;
    // V4.8: linha sem ID (gravação interrompida) é localizada pela linha + placa + data.
    if (!achado && opcoes && opcoes.ref && opcoes.ref.linha) {
      const r = opcoes.ref;
      const sh = aba_(ABAS.LANCAMENTOS);
      const nl = Number(r.linha);
      if (Number.isInteger(nl) && nl >= 2 && nl <= ultimaLinhaLancamentoReal_()) {
        const v0 = sh.getRange(nl, 1, 1, TOTAL_COL_LANC).getValues()[0];
        if (normalizaPlaca_(v0[L_.PLACA]) === normalizaPlaca_(r.placa) &&
            formatarData_(v0[L_.DATA]) === String(r.data || '') && !String(v0[L_.ID] || '').trim()) {
          achado = { linha: nl, valores: v0 };
        }
      }
    }
    if (!achado) return { ok: false, mensagem: 'Lançamento não encontrado' + (id ? ': ' + id : '') + '. Atualize a tela e tente de novo.' };
    const v = achado.valores;
    const data = v[L_.DATA];
    const periodo = periodoAtual_();
    if (data instanceof Date && data < periodo.inicio) {
      return { ok: false, mensagem: 'Este lançamento é de ' + formatarData_(data) +
        ', de um período já fechado (' + mesCompetenciaDaData_(data) + '). Períodos fechados têm lacre de ' +
        'integridade: reabra o mês (Fechamento → Reabrir mês anterior) antes de corrigir.' };
    }

    const sheet = aba_(ABAS.LANCAMENTOS);
    const excluidos = garantirAbaExcluidos_();
    const quem = emailContextoAtual_();
    const registro = v.slice();
    registro[L_.PERIODO] = mesCompetenciaDaData_(data);
    excluidos.getRange(excluidos.getLastRow() + 1, 1, 1, 3 + registro.length)
      .setValues([[new Date(), quem, motivo].concat(registro)]);
    excluidos.getRange(excluidos.getLastRow(), 1).setNumberFormat('dd/mm/yyyy hh:mm:ss');
    excluidos.getRange(excluidos.getLastRow(), 4).setNumberFormat('dd/mm/yyyy');

    // Leitura de KM que acompanhou o abastecimento: só é removida quando não há
    // dúvida de qual é (um único abastecimento e uma única leitura nesse dia/placa).
    let avisoKm = '';
    let odometroRemovido = null;
    const tipo = String(v[L_.TIPO] || '');
    const placaAlvo = normalizaPlaca_(v[L_.PLACA]);
    if (TIPOS_COMBUSTIVEL.indexOf(tipo) !== -1 && data instanceof Date) {
      const outrosAbast = lerLancamentos_().filter(function (l) {
        return String(l[L_.ID]) !== String(v[L_.ID]) && normalizaPlaca_(l[L_.PLACA]) === placaAlvo &&
          TIPOS_COMBUSTIVEL.indexOf(String(l[L_.TIPO])) !== -1 && mesmoDia_(l[L_.DATA], data);
      }).length;
      const odo = aba_(ABAS.ODOMETRO);
      const leituras = [];
      if (odo.getLastRow() >= 2) {
        lerOdometro_().forEach(function (o, i) {
          if (normalizaPlaca_(o[1]) === placaAlvo && mesmoDia_(o[0], data)) leituras.push({ linha: i + 2, km: o[2] });
        });
      }
      if (outrosAbast === 0 && leituras.length === 1) {
        odometroRemovido = { data: data, placa: v[L_.PLACA], km: leituras[0].km };
        odo.deleteRow(leituras[0].linha);
        // Critico aqui: logo abaixo o tanque e revalorizado e o Resumo recalculado,
        // e os dois leem o odometro. Com o cache de antes da exclusao, o KM
        // removido continuaria contando.
        invalidarCacheOdometro_();
        avisoKm = ' A leitura de KM ' + leituras[0].km + ' desse dia também foi removida.';
      } else if (leituras.length) {
        avisoKm = ' Há ' + leituras.length + ' leitura(s) de KM nesse dia para a placa; confira a aba ' +
          ABAS.ODOMETRO + ' se alguma era deste abastecimento.';
      }
    }

    removerLinhaLancamento_(sheet, achado.linha);
    SpreadsheetApp.flush();

    // V4.8: abastecimento do tanque interno excluído = os litros VOLTAM ao estoque (o
    // saldo é calculado das cargas menos as saídas). Os abastecimentos internos feitos
    // depois dele são revalorizados, porque o custo médio do tanque muda.
    let avisoEstoque = '';
    const produtoTanque = produtoDoTipo_(tipo);
    const litrosExcluidos = Number(v[L_.LITROS]) || 0;
    if (produtoTanque && litrosExcluidos > 0 &&
        tipoAbastecimentoDe_(tipo, v[L_.TIPO_ABASTECIMENTO]) === ABASTECIMENTO_INTERNO) {
      invalidarCacheLancamentos_();
      const rec = (opcoes && opcoes.semRecalculoTanque === true) ? { alterados: 0 }
        : recalcularAbastecimentosInternos_(produtoTanque, data instanceof Date ? data : null);
      invalidarCacheLancamentos_();
      const tanque = estadoTanque_(produtoTanque, null);
      avisoEstoque = ' ' + litrosExcluidos.toFixed(3).replace('.', ',') + ' L voltaram ao estoque de ' + produtoTanque +
        ' (saldo agora ' + tanque.litros.toFixed(3).replace('.', ',') + ' L).' +
        (rec.alterados ? ' ' + rec.alterados + ' abastecimento(s) interno(s) posteriores revalorizado(s).' : '');
    }
    registrarLog_('Excluir lançamento', (String(v[L_.ID] || '') || 'linha ' + achado.linha + ' sem ID') + ' • ' + v[L_.PLACA] + ' • ' + tipo + ' • R$ ' +
      (Number(v[L_.VALOR]) || 0).toFixed(2) + ' • motivo: ' + motivo);
    invalidarCacheInicio_();
    if (!(opcoes && opcoes.semResumo === true)) atualizarResumoSeguro_();
    return {
      ok: true,
      mensagem: 'Lançamento ' + (v[L_.ID] || 'sem ID') + ' (' + v[L_.PLACA] + ' • ' + (tipo || 'sem tipo') + ' • R$ ' +
        (Number(v[L_.VALOR]) || 0).toFixed(2).replace('.', ',') + ') excluído. ' +
        'Uma cópia ficou na aba "' + ABAS.EXCLUIDOS + '".' + avisoKm + avisoEstoque,
      valores: v, odometroRemovido: odometroRemovido,
    };
  } finally {
    if (!semLock) lock.releaseLock();
  }
}

/**
 * V4.8: CORRIGIR um lançamento. Feito como "exclui o original (com a justificativa, na
 * trilha de auditoria) + grava o corrigido", reaproveitando TODAS as validações da
 * gravação normal (período, KM, NF, tanque, natureza de oficina...). Se o corrigido for
 * recusado, o original é restaurado exatamente como estava.
 */
function corrigirLancamento_(id, ref, dados, justificativa) {
  const motivo = String(justificativa || '').trim().replace(/\s+/g, ' ').slice(0, 500);
  if (motivo.length < MIN_JUSTIFICATIVA_) {
    return { ok: false, mensagem: 'Escreva o motivo da correção com pelo menos ' + MIN_JUSTIFICATIVA_ + ' caracteres.' };
  }
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { ok: false, mensagem: 'Outra operação está em andamento. Tente novamente.' };
  try {
    const r1 = excluirLancamento_(id, 'Correção: ' + motivo,
      { semLock: true, semResumo: true, semRecalculoTanque: true, ref: ref });
    if (!r1.ok) return r1;
    const original = r1.valores;
    const novo = {};
    Object.keys(dados || {}).forEach(function (k) { novo[k] = dados[k]; });
    // O original já saiu; o mesmo documento não é duplicidade.
    novo.permitirDuplicado = true;
    if (!String(novo.observacao || '').trim()) novo.observacao = String(original[L_.OBSERVACAO] || '');
    invalidarCacheLancamentos_();
    const r2 = salvarLancamento_(novo, { semLock: true });
    if (!r2.ok) {
      // Desfaz: o original volta exatamente como estava (mesmo ID). Pelo dono
      // único, que confere — dizer "o original foi mantido" sem conferir era
      // prometer o contrário do que podia ter acontecido.
      const sheet = aba_(ABAS.LANCAMENTOS);
      const volta = gravarBlocoLancamentos_(sheet, [original.slice(0, TOTAL_COL_LANC)]);
      if (!volta.ok) {
        return { ok: false, mensagem: 'A correção falhou (' + r2.mensagem + ') e o ' +
          'lançamento original NÃO voltou para a base: ' + volta.mensagem +
          ' Anote o ID ' + String(original[L_.ID] || '') + ' e me mostre esta mensagem.' };
      }
      if (r1.odometroRemovido) {
        const odo = aba_(ABAS.ODOMETRO);
        const lo = odo.getLastRow() + 1;
        odo.getRange(lo, 1, 1, 3).setValues([[r1.odometroRemovido.data, r1.odometroRemovido.placa, r1.odometroRemovido.km]]);
        invalidarCacheOdometro_();
      }
      const exc = ss_().getSheetByName(ABAS.EXCLUIDOS);
      if (exc && exc.getLastRow() >= 2) exc.deleteRow(exc.getLastRow());
      invalidarCacheLancamentos_();
      return { ok: false, mensagem: 'Correção não aplicada (o lançamento original foi mantido): ' + r2.mensagem };
    }
    // Estoque/custo do tanque: revaloriza a partir da data mais antiga envolvida.
    const dOrig = original[L_.DATA];
    const dNova = parseDataIsoEstrita_(novo.data);
    const desde = dOrig instanceof Date && (!dNova || dOrig < dNova) ? dOrig : dNova;
    let extraTanque = '';
    [produtoDoTipo_(original[L_.TIPO]), produtoDoTipo_(novo.tipo)]
      .filter(function (p, i, arr) { return p && arr.indexOf(p) === i; })
      .forEach(function (p) {
        invalidarCacheLancamentos_();
        const rec = recalcularAbastecimentosInternos_(p, desde);
        invalidarCacheLancamentos_();
        const t = estadoTanque_(p, null);
        extraTanque += ' Estoque de ' + p + ': ' + t.litros.toFixed(3).replace('.', ',') + ' L' +
          (rec.alterados ? ' (' + rec.alterados + ' abastecimento(s) revalorizado(s))' : '') + '.';
      });
    invalidarCacheInicio_();
    atualizarResumoSeguro_();
    registrarLog_('Corrigir lançamento', (original[L_.ID] || 'sem ID') + ' -> ' + r2.id + ' • motivo: ' + motivo);
    return { ok: true, id: r2.id,
      mensagem: 'Lançamento corrigido. Novo registro: ' + r2.id + ' (o original ' + (original[L_.ID] || 'sem ID') +
        ' ficou em "' + ABAS.EXCLUIDOS + '" com o motivo).' + extraTanque };
  } finally {
    lock.releaseLock();
  }
}

function webCorrigirLancamento(token, id, ref, dados, justificativa) {
  autorizarContextoWeb_(token, ['OPERADOR', 'ADMIN']);
  return corrigirLancamento_(id, ref, dados, justificativa);
}

/** Leitura de KM do veículo naquele dia, quando houver exatamente uma (para pré-preencher a correção). */
/**
 * Indice de odometro por placa+dia, construido numa passagem so.
 *
 * Mesmo motivo do IPVA: a tela de correcao chama isto para ate 300 lancamentos,
 * e cada chamada varria os 8 mil registros de odometro. Medido: 1,15 s.
 *
 * A regra de negocio e preservada exatamente — o KM so vale quando ha UMA
 * leitura daquela placa naquele dia. Duas leituras sao ambiguas e devolvem ''
 * como antes, entao o indice guarda a contagem, nao so o valor.
 */
let ODOMETRO_INDICE_EXEC_ = null;

function indiceOdometroPorPlacaDia_() {
  const fonte = lerOdometro_();
  if (ODOMETRO_INDICE_EXEC_ && ODOMETRO_INDICE_EXEC_.fonte === fonte) return ODOMETRO_INDICE_EXEC_.mapa;
  const mapa = {};
  fonte.forEach(function (o) {
    const d = o[0];
    if (!(d instanceof Date)) return;
    const chave = '#' + normalizaPlaca_(o[1]) + '|' +
      d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
    const atual = mapa[chave];
    if (atual) { atual.quantas++; return; }
    mapa[chave] = { quantas: 1, km: o[2] };
  });
  ODOMETRO_INDICE_EXEC_ = { fonte: fonte, mapa: mapa };
  return mapa;
}

function kmDoDia_(placa, data) {
  if (!(data instanceof Date)) return '';
  const chave = '#' + normalizaPlaca_(placa) + '|' +
    data.getFullYear() + '-' + data.getMonth() + '-' + data.getDate();
  const achado = indiceOdometroPorPlacaDia_()[chave];
  if (!achado || achado.quantas !== 1) return '';
  return Number(achado.km) || '';
}

/** Lançamentos do período aberto (e futuros), para a tela de correção/exclusão. */
function lancamentosParaCorrecao_(filtros) {
  const f = filtros || {};
  const periodo = periodoAtual_();
  let placa = '';
  if (f.veiculo && String(f.veiculo).trim() && String(f.veiculo).trim() !== 'TODOS') {
    const rv = resolverVeiculo_(f.veiculo, false);
    if (!rv.ok) return { colunas: [], linhas: [], mensagem: rv.mensagem };
    placa = normalizaPlaca_(rv.veiculo.placa);
  }
  const termo = String(f.termo || '').trim().toUpperCase();
  const dados = lerLancamentos_().filter(function (l) {
    const d = l[L_.DATA];
    if (!(d instanceof Date) || d < periodo.inicio) return false;
    if (placa && normalizaPlaca_(l[L_.PLACA]) !== placa) return false;
    if (termo) {
      const texto = [l[L_.ID], l[L_.TIPO], l[L_.DOCUMENTO], l[L_.OBSERVACAO], l[L_.DETALHE_OFICINA],
        l[L_.FORNECEDOR]].join(' ').toUpperCase();
      if (texto.indexOf(termo) === -1) return false;
    }
    return true;
  }).sort(function (a, b) { return b[L_.DATA] - a[L_.DATA]; }).slice(0, 300);
  return {
    periodo: formatarData_(periodo.inicio) + ' a ' + formatarData_(periodo.fim),
    itens: dados.map(function (l) {
      return {
        id: String(l[L_.ID] || ''), linha: l.linhaPlanilha, data: formatarData_(l[L_.DATA]), placa: String(l[L_.PLACA] || ''),
        tipo: String(l[L_.TIPO] || '') || '⚠ incompleto (sem tipo)', litros: Number(l[L_.LITROS]) || 0, valor: Number(l[L_.VALOR]) || 0,
        documento: String(l[L_.DOCUMENTO] || ''),
        detalhe: String(l[L_.DETALHE_OFICINA] || l[L_.OBSERVACAO] || ''),
        dataIso: l[L_.DATA] instanceof Date ? Utilities.formatDate(l[L_.DATA], timezone_(), 'yyyy-MM-dd') : '',
        tipoOriginal: String(l[L_.TIPO] || ''),
        observacao: String(l[L_.OBSERVACAO] || ''),
        naturezaOficina: String(l[L_.NATUREZA_OFICINA] || ''),
        detalheOficina: String(l[L_.DETALHE_OFICINA] || ''),
        fornecedor: String(l[L_.FORNECEDOR] || ''),
        tipoAbastecimento: tipoAbastecimentoDe_(l[L_.TIPO], l[L_.TIPO_ABASTECIMENTO]),
        km: kmDoDia_(l[L_.PLACA], l[L_.DATA]),
      };
    }),
  };
}

function webLancamentosCorrecao(token, filtros) {
  exigirPerfilToken_(token, ['OPERADOR', 'ADMIN']);
  return lancamentosParaCorrecao_(filtros);
}

function webExcluirLancamento(token, id, justificativa, ref) {
  autorizarContextoWeb_(token, ['OPERADOR', 'ADMIN']);
  return excluirLancamento_(id, justificativa, ref ? { ref: ref } : null);
}

/** Últimas exclusões (auditoria), para a tela do Web App. */
function webLancamentosExcluidos(token, limite) {
  exigirPerfilToken_(token, ['OPERADOR', 'ADMIN']);
  const sheet = ss_().getSheetByName(ABAS.EXCLUIDOS);
  if (!sheet || sheet.getLastRow() < 2) return { colunas: [], linhas: [] };
  const qtd = Math.min(Math.max(Number(limite) || 30, 1), 200);
  const ultima = sheet.getLastRow();
  const ini = Math.max(2, ultima - qtd + 1);
  const dados = sheet.getRange(ini, 1, ultima - ini + 1, 3 + TOTAL_COL_LANC).getValues().reverse();
  return {
    colunas: [col_('Excluído em'), col_('Por'), col_('Justificativa'), col_('Data'), col_('Placa'),
      col_('Tipo'), col_('Valor', 'moeda'), col_('ID')],
    linhas: dados.map(function (l) {
      const b = 3;
      return [l[0] instanceof Date ? Utilities.formatDate(l[0], timezone_(), 'dd/MM/yyyy HH:mm') : String(l[0]),
        l[1], l[2], formatarData_(l[b + L_.DATA]), l[b + L_.PLACA], l[b + L_.TIPO],
        Number(l[b + L_.VALOR]) || 0, l[b + L_.ID]];
    }),
  };
}

/** Menu da planilha: pede ID e justificativa. */
function excluirLancamentoPlanilha() {
  exigirExecucaoOperacional_();
  const ui = SpreadsheetApp.getUi();
  const rId = ui.prompt('Excluir lançamento',
    'Informe o ID do lançamento (coluna "ID Lançamento", ex.: LAN-20260924-ABC123DEF0).\n' +
    'Use "Lançamentos → Mostrar/ocultar colunas técnicas" para ver os IDs.', ui.ButtonSet.OK_CANCEL);
  if (rId.getSelectedButton() !== ui.Button.OK) return;
  const id = rId.getResponseText().trim();
  const achado = localizarLancamentoPorId_(id);
  if (!achado) { alerta_('Excluir lançamento', 'Lançamento não encontrado: ' + id); return; }
  const v = achado.valores;
  const rMotivo = ui.prompt('Justificativa obrigatória',
    'Lançamento: ' + formatarData_(v[L_.DATA]) + ' • ' + v[L_.PLACA] + ' • ' + v[L_.TIPO] + ' • R$ ' +
    (Number(v[L_.VALOR]) || 0).toFixed(2) + '\n\nPor que esta despesa está sendo excluída?', ui.ButtonSet.OK_CANCEL);
  if (rMotivo.getSelectedButton() !== ui.Button.OK) return;
  const r = excluirLancamento_(id, rMotivo.getResponseText());
  alerta_(r.ok ? 'Lançamento excluído' : 'Exclusão não realizada', r.mensagem);
}

// ------------------------------------------------------------ excluir veículo

/**
 * Exclui um veículo do cadastro.
 *   - sem lançamentos/leituras: sai direto;
 *   - com lançamentos SÓ no período aberto: exige apagarLancamentos=true, e cada um
 *     vai para "Lançamentos Excluídos" com a mesma justificativa;
 *   - com lançamentos em período fechado: recusa (o histórico lacrado depende dele).
 *     Nesse caso o caminho é INATIVAR, que tira o veículo da operação sem apagar nada.
 */
function excluirVeiculo_(placaOuPatrimonio, justificativa, apagarLancamentos) {
  const motivo = String(justificativa || '').trim().replace(/\s+/g, ' ').slice(0, 500);
  if (motivo.length < MIN_JUSTIFICATIVA_) {
    return { ok: false, mensagem: 'Escreva uma justificativa com pelo menos ' + MIN_JUSTIFICATIVA_ + ' caracteres.' };
  }
  const rv = resolverVeiculo_(placaOuPatrimonio, false);
  if (!rv.ok) return { ok: false, mensagem: rv.mensagem };
  const placa = rv.veiculo.placa;
  const alvo = normalizaPlaca_(placa);

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { ok: false, mensagem: 'Outra operação está em andamento. Tente novamente.' };
  try {
    const periodo = periodoAtual_();
    const doVeiculo = lerLancamentos_().filter(function (l) { return normalizaPlaca_(l[L_.PLACA]) === alvo; });
    const fechados = doVeiculo.filter(function (l) {
      return !(l[L_.DATA] instanceof Date) || l[L_.DATA] < periodo.inicio;
    });
    if (fechados.length) {
      return { ok: false, temHistorico: true, mensagem: 'O veículo ' + placa + ' tem ' + fechados.length +
        ' lançamento(s) em períodos já fechados, que fazem parte do histórico lacrado. Ele não pode ser ' +
        'excluído — use "Situação: INATIVO" no cadastro: ele sai da operação e dos formulários, mas o ' +
        'histórico continua correto.' };
    }
    // Leitura de KM de período fechado também entra no lacre do Histórico.
    const odoCheck = aba_(ABAS.ODOMETRO);
    const leiturasFechadas = odoCheck.getLastRow() < 2 ? 0 : odoCheck.getRange(2, 1, odoCheck.getLastRow() - 1, 2)
      .getValues().filter(function (o) {
        return normalizaPlaca_(o[1]) === alvo && o[0] instanceof Date && o[0] < periodo.inicio;
      }).length;
    if (leiturasFechadas) {
      return { ok: false, temHistorico: true, mensagem: 'O veículo ' + placa + ' tem ' + leiturasFechadas +
        ' leitura(s) de KM em períodos fechados. Para preservar o histórico, use "Situação: INATIVO" em vez de excluir.' };
    }
    if (doVeiculo.length && apagarLancamentos !== true) {
      return { ok: false, precisaConfirmarLancamentos: true, quantidade: doVeiculo.length,
        mensagem: 'O veículo ' + placa + ' tem ' + doVeiculo.length + ' lançamento(s) no período aberto. ' +
          'Para excluí-lo, confirme que esses lançamentos também devem ser excluídos (ficam registrados em "' +
          ABAS.EXCLUIDOS + '").' };
    }
    doVeiculo.forEach(function (l) {
      const r = excluirLancamento_(l[L_.ID], 'Exclusão do veículo ' + placa + ': ' + motivo,
        { semLock: true, semResumo: true });
      if (!r.ok) throw new Error('Falha ao excluir o lançamento ' + l[L_.ID] + ': ' + r.mensagem);
      invalidarCacheLancamentos_();
    });

    // Leituras de odômetro do veículo (sem lançamento fechado, não há histórico a preservar).
    const odo = aba_(ABAS.ODOMETRO);
    let leituras = 0;
    if (odo.getLastRow() >= 2) {
      const vals = odo.getRange(2, 2, odo.getLastRow() - 1, 1).getValues();
      for (let i = vals.length - 1; i >= 0; i--) {
        if (normalizaPlaca_(vals[i][0]) === alvo) { odo.deleteRow(i + 2); leituras++; }
      }
      if (leituras) invalidarCacheOdometro_();
    }

    const sheet = aba_(ABAS.VEICULOS);
    const placas = sheet.getRange(2, COL_VEIC.PLACA, Math.max(sheet.getLastRow() - 1, 1), 1).getValues();
    let removidos = 0;
    for (let i = placas.length - 1; i >= 0; i--) {
      if (normalizaPlaca_(placas[i][0]) === alvo) { sheet.deleteRow(i + 2); removidos++; }
    }
    if (!removidos) return { ok: false, mensagem: 'Veículo não encontrado na aba ' + ABAS.VEICULOS + '.' };
    garantirLinhas_(sheet, LIMITE_VEICULOS);

    VEICULOS_EXEC_CACHE_ = null;
    invalidarCacheInicio_();
    registrarLog_('Excluir veículo', placa + ' • ' + doVeiculo.length + ' lançamento(s) e ' + leituras +
      ' leitura(s) removidos • motivo: ' + motivo);
    atualizarResumoSeguro_();
    return { ok: true, mensagem: 'Veículo ' + placa + ' excluído.' +
      (doVeiculo.length ? ' ' + doVeiculo.length + ' lançamento(s) movido(s) para "' + ABAS.EXCLUIDOS + '".' : '') +
      (leituras ? ' ' + leituras + ' leitura(s) de KM removida(s).' : '') };
  } finally {
    lock.releaseLock();
  }
}

function webExcluirVeiculo(token, placa, justificativa, apagarLancamentos) {
  autorizarContextoWeb_(token, 'ADMIN');
  return excluirVeiculo_(placa, justificativa, apagarLancamentos === true);
}

function excluirVeiculoPlanilha() {
  exigirExecucaoMutacao_();
  const ui = SpreadsheetApp.getUi();
  const rPlaca = ui.prompt('Excluir veículo', 'Placa/ID ou Código Patrimônio do veículo:', ui.ButtonSet.OK_CANCEL);
  if (rPlaca.getSelectedButton() !== ui.Button.OK) return;
  const rMotivo = ui.prompt('Justificativa obrigatória', 'Por que o veículo está sendo excluído?', ui.ButtonSet.OK_CANCEL);
  if (rMotivo.getSelectedButton() !== ui.Button.OK) return;
  let r = excluirVeiculo_(rPlaca.getResponseText(), rMotivo.getResponseText(), false);
  if (!r.ok && r.precisaConfirmarLancamentos) {
    const c = ui.alert('Excluir também os lançamentos?', r.mensagem + '\n\nSIM = excluir o veículo e esses lançamentos.',
      ui.ButtonSet.YES_NO);
    if (c !== ui.Button.YES) return;
    r = excluirVeiculo_(rPlaca.getResponseText(), rMotivo.getResponseText(), true);
  }
  alerta_(r.ok ? 'Veículo excluído' : 'Exclusão não realizada', r.mensagem);
}

// ------------------------------------------------------------ zerar o sistema

/**
 * Apaga as informações da planilha para recomeçar do zero.
 *   escopo 'movimento': lançamentos, odômetro, cargas da bomba, histórico, abas
 *                       "Fechado ...", pendências e lançamentos excluídos.
 *   escopo 'tudo'     : o anterior + veículos, centros de custo e fornecedores.
 * Nunca apaga: Usuários (senão ninguém entra), Parâmetros e o Log de Atividade (que
 * registra quem zerou). Um backup validado é criado antes; se falhar, nada é apagado.
 */
function zerarSistema_(escopo, confirmacao, opcoes) {
  if (String(confirmacao || '').trim().toUpperCase() !== CONFIRMACAO_ZERAR_) {
    return { ok: false, mensagem: 'Confirmação não confere. Digite exatamente: ' + CONFIRMACAO_ZERAR_ };
  }
  const tudo = escopo === 'tudo';
  // 'valores': apaga o movimento e zera os valores do cadastro dos veículos, mantendo
  // os veículos (placa, descrição, categoria, centro, patrimônio e situação).
  const zerarValores = escopo === 'valores';
  const limparLog = !!(opcoes && opcoes.limparLog === true);
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return { ok: false, mensagem: 'Outra operação crítica está em andamento. Tente novamente.' };
  let backup;
  try {
    try { backup = criarBackupSistema_('antes de zerar o sistema (' + (tudo ? 'tudo' : 'movimento') + ')'); }
    catch (e) {
      // A cópia é criada ANTES da conferência. Se só a conferência falhou (atraso do
      // Drive em disponibilizar a cópia), o backup existe e pode seguir.
      const preservada = /Cópia preservada: (.+?)\.?$/.exec(String(e.message || ''));
      if (!preservada) return { ok: false, mensagem: 'Nada foi apagado: não foi possível criar o backup obrigatório. ' + e.message };
      backup = { nome: preservada[1] + ' (conferência automática pendente)' };
    }

    const planilha = ss_();
    function limparLinhas(nome, colunas) {
      const sheet = planilha.getSheetByName(nome);
      if (!sheet || sheet.getMaxRows() < 2) return;
      colunas.forEach(function (c) {
        sheet.getRange(2, c[0], sheet.getMaxRows() - 1, c[1]).clearContent();
      });
    }
    // Lançamentos: tudo menos a coluna J (fórmula matricial do Período).
    limparLinhas(ABAS.LANCAMENTOS, [[1, COL_LANC.PERIODO - 1],
      [COL_LANC.PERIODO + 1, TOTAL_COL_LANC - COL_LANC.PERIODO]]);
    limparLinhas(ABAS.ODOMETRO, [[1, 3]]);
    // Carga na bomba: tudo menos a coluna F (R$/Litro, fórmula).
    limparLinhas(ABAS.CARGA_BOMBA, [[1, COL_CARGA.PRECO_LITRO - 1],
      [COL_CARGA.PRECO_LITRO + 1, Math.max(totalColunas_(COL_CARGA) - COL_CARGA.PRECO_LITRO, 1)]]);
    limparLinhas(ABAS.HISTORICO, [[1, 6]]);
    // A depreciação da competência é MOVIMENTO, como o lançamento: sai junto
    // com os lançamentos. Mantê-la faria o mês zerado voltar a depreciar.
    limparLinhas(ABAS.DEPRECIACAO_MENSAL, [[1, TOTAL_COL_DM]]);
    // Palete e MEDICAO do mes, como a depreciacao da competencia: sai junto
    // com os lancamentos. Mantido, o mes zerado voltaria a ratear por ele.
    limparLinhas(ABAS.PALETES_MENSAL, [[1, TOTAL_COL_PM]]);
    limparLinhas(ABAS.EXCLUIDOS, [[1, 3 + TOTAL_COL_LANC]]);
    if (zerarValores) {
      const veic = planilha.getSheetByName(ABAS.VEICULOS);
      const qtdVeic = veic ? veic.getLastRow() - 1 : 0;
      if (qtdVeic > 0) {
        const colunasValor = [COL_VEIC.DEPRECIACAO, COL_VEIC.EMPLACAMENTO, COL_VEIC.SEGURO, COL_VEIC.BONUS,
          COL_VEIC.PRECO_COMBUSTIVEL, COL_VEIC.IPVA];
        const placasVeic = veic.getRange(2, COL_VEIC.PLACA, qtdVeic, 1).getValues();
        colunasValor.forEach(function (c) {
          veic.getRange(2, c, qtdVeic, 1).setValues(placasVeic.map(function (l) {
            return [String(l[0] || '').trim() ? 0 : ''];
          }));
        });
      }
    }
    if (tudo) {
      limparLinhas(ABAS.VEICULOS, [[1, TOTAL_COL_VEIC]]);
      limparLinhas(ABAS.CENTROS, [[1, 3]]);
      limparLinhas(ABAS.FORNECEDORES, [[1, totalColunas_(COL_FORN)]]);
      // Rateio e orçamento acompanham os centros: são configuração, não movimento.
      // No escopo "só movimento" eles ficam, como fica o próprio cadastro de centros.
      limparLinhas(ABAS.RATEIO_MENSAL, [[1, TOTAL_COL_RM]]);
      limparLinhas(ABAS.ORCAMENTO, [[1, TOTAL_COL_ORC]]);
    }
    let fechadas = 0;
    planilha.getSheets().forEach(function (sheet) {
      const nome = sheet.getName();
      if (/^Fechado\s+/i.test(nome) || (limparLog && /^Log Arquivo\s+/i.test(nome)) ||
          /^Fórmulas com Erro$/i.test(nome)) {
        planilha.deleteSheet(sheet); fechadas++;
      }
    });
    if (limparLog) limparLinhas(ABAS.LOG, [[1, 4]]);
    SpreadsheetApp.flush();

    // Recomeça no período que contém hoje.
    const contexto = CONTEXTO_SISTEMA_INTERNO_;
    CONTEXTO_SISTEMA_INTERNO_ = true;
    try {
      limparPeriodoLivre_();
      gravarParam_('MES_REFERENCIA', mesReferenciaSugeridoHoje_());
      VEICULOS_EXEC_CACHE_ = null; CENTROS_EXEC_CACHE_ = null; PARAM_EXEC_CACHE_ = null;
      invalidarCacheFornecedores_(); invalidarCacheLancamentos_();
      invalidarCacheRateioMensal_(); invalidarCacheOrcamento_();
      try { PropertiesService.getScriptProperties().deleteProperty(PROP_ALERTA_INTEGRIDADE_HISTORICO_); } catch (e) {}
      if (tudo) migrarCentroAcParaAdmCentral_(); // recria o centro ADM Central
      reconstruirRelatorios_();
      escreverConferencia_(coletarProblemas_());
      montarCentralOperacional_();
    } finally {
      CONTEXTO_SISTEMA_INTERNO_ = contexto;
    }
    invalidarCacheInicio_();
    const rotuloEscopo = tudo ? 'tudo (inclui cadastros)'
      : (zerarValores ? 'movimento + valores do cadastro (veículos mantidos)' : 'somente movimento');
    registrarLog_('ZERAR SISTEMA', rotuloEscopo +
      (limparLog ? ' + log' : '') + ' • ' + fechadas + ' aba(s) removida(s) • backup ' + backup.nome);

    // Conferência do resultado: diz exatamente o que ficou, em vez de só "zerado".
    const restam = {
      lancamentos: quantidadeLancamentosReais_(),
      odometro: Math.max((planilha.getSheetByName(ABAS.ODOMETRO) || { getLastRow: function () { return 1; } }).getLastRow() - 1, 0),
      veiculos: Math.max(aba_(ABAS.VEICULOS).getLastRow() - 1, 0),
    };
    const avisoCadastro = escopo === 'movimento' && restam.veiculos > 0
      ? ' Os ' + restam.veiculos + ' veículos foram mantidos; por isso o Resumo ainda mostra o seguro ' +
        'mensal do cadastro. Para zerar isso também, use a opção TUDO.'
      : '';
    return {
      ok: restam.lancamentos === 0, backup: backup, restam: restam,
      mensagem: (restam.lancamentos === 0 ? 'Sistema zerado (' : 'ATENÇÃO: ainda restaram ' + restam.lancamentos +
        ' lançamento(s) (') + rotuloEscopo + '). ' +
        'Lançamentos: ' + restam.lancamentos + ' • leituras de KM: ' + restam.odometro + ' • veículos: ' + restam.veiculos + '. ' +
        'Competência aberta: ' + nomeDoMes_(mesReferenciaSugeridoHoje_()) + '.' + avisoCadastro +
        ' Backup criado antes: ' + backup.nome + ' (restaurável em Saúde do sistema).',
    };
  } finally {
    lock.releaseLock();
  }
}

function webZerarSistema(token, escopo, confirmacao, limparLog) {
  autorizarContextoWeb_(token, 'ADMIN');
  return zerarSistema_(escopoZerar_(escopo), confirmacao, { limparLog: limparLog === true });
}

function escopoZerar_(escopo) {
  return ['tudo', 'movimento', 'valores'].indexOf(escopo) !== -1 ? escopo : 'valores';
}

/** Menu da planilha. */
function zerarSistemaPlanilha() {
  exigirExecucaoMutacao_();
  const ui = SpreadsheetApp.getUi();
  const escolha = ui.prompt('Zerar o sistema',
    'Esta ação APAGA as informações da planilha para recomeçar. Um backup é criado antes.\n\n' +
    '1 = ZERAR VALORES e manter os veículos (apaga lançamentos, KM, bomba, histórico e fechamentos; ' +
    'zera depreciação, seguro, IPVA, bônus e preço do cadastro)\n' +
    '2 = apagar só o movimento (mantém os valores do cadastro)\n' +
    '3 = apagar TUDO, inclusive veículos, centros e fornecedores\n\nDigite 1, 2 ou 3:',
    ui.ButtonSet.OK_CANCEL);
  if (escolha.getSelectedButton() !== ui.Button.OK) return;
  const opcao = escolha.getResponseText().trim();
  const escopo = { '1': 'valores', '2': 'movimento', '3': 'tudo' }[opcao];
  if (!escopo) { alerta_('Zerar o sistema', 'Opção inválida. Nada foi apagado.'); return; }
  const r = ui.prompt('Confirmação', 'Para confirmar, digite exatamente: ' + CONFIRMACAO_ZERAR_, ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const res = zerarSistema_(escopo, r.getResponseText());
  alerta_(res.ok ? 'Sistema zerado' : 'Nada foi apagado', res.mensagem);
}

/** Gateway da Central de Controle (HTML vinculado à planilha). */
function acaoZerarSistema(escopo, confirmacao, limparLog) {
  if (!execucaoTemPlanilhaAtiva_()) throw new Error('Esta ação só funciona com a planilha aberta: use o menu 🚚 Sistema de Frota dentro da planilha (o botão Executar do editor não abre telas).');
  exigirExecucaoMutacao_();
  const r = zerarSistema_(escopoZerar_(escopo), confirmacao, { limparLog: limparLog === true });
  return r.mensagem;
}


// ------------------------------------------------------------ alterar período (V4.8)

/** Menu da planilha: troca o período aberto (MES_REFERENCIA) para qualquer AAAA-MM. */
function alterarPeriodoPlanilha() {
  exigirExecucaoMutacao_();
  const ui = SpreadsheetApp.getUi();
  const atual = normalizarMesReferencia_(param_('MES_REFERENCIA'));
  const r = ui.prompt('Alterar período aberto',
    'Período atual: ' + atual + ' (' + nomeDoMes_(atual) + ').\n\nNovo período no formato AAAA-MM (ex.: 2026-09):',
    ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  let novo;
  try { novo = normalizarMesReferencia_(r.getResponseText().trim()); }
  catch (e) { alerta_('Alterar período', 'Período inválido. Use o formato AAAA-MM.'); return; }
  gravarParam_('MES_REFERENCIA', novo);
  reconstruirRelatorios_();
  montarCentralOperacional_();
  invalidarCacheInicio_();
  registrarLog_('Alterar período aberto', atual + ' -> ' + novo);
  const p = periodoAtual_();
  alerta_('Período alterado', 'Período aberto: ' + nomeDoMes_(novo) + ' (' + formatarData_(p.inicio) + ' a ' +
    formatarData_(p.fim) + ').' + (ss_().getSheetByName('Fechado ' + novo)
      ? '\n\nAtenção: este mês já tinha sido fechado.' : ''));
}


/** Menu da planilha: período com data inicial e final livres. */
function definirPeriodoLivrePlanilha() {
  exigirExecucaoMutacao_();
  const ui = SpreadsheetApp.getUi();
  const p = periodoAtual_();
  function lerData(titulo, atual) {
    const r = ui.prompt(titulo, 'Digite a data no formato dd/mm/aaaa (atual: ' + formatarData_(atual) + ').\n' +
      'Deixe em branco e clique OK para voltar ao período padrão (dia de corte).', ui.ButtonSet.OK_CANCEL);
    if (r.getSelectedButton() !== ui.Button.OK) return null;
    const t = r.getResponseText().trim();
    if (!t) return '';
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
    if (!m) return 'invalida';
    return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  }
  const ini = lerData('Data inicial do período', p.inicio);
  if (ini === null) return;
  if (ini === '') { const v = voltarPeriodoPadrao_(); alerta_('Período', v.mensagem); return; }
  const fim = lerData('Data final do período', p.fim);
  if (fim === null) return;
  if (ini === 'invalida' || fim === 'invalida' || fim === '') { alerta_('Período', 'Data inválida. Use dd/mm/aaaa.'); return; }
  const r = definirPeriodoLivre_(ini, fim);
  alerta_(r.ok ? 'Período alterado' : 'Período não alterado', r.mensagem);
}


// ==========================================================================
// 17_CorrecaoBomba.gs — V4.8: corrigir/excluir carga e ajustar estoque do tanque
// ==========================================================================

/**
 * Carga lançada errada (quantidade, valor, produto, data ou NF) muda o custo médio do
 * tanque, e com ele o valor de TODO abastecimento interno feito depois dela. Por isso
 * toda correção termina com recalcularAbastecimentosInternos_(): os abastecimentos
 * internos do período ABERTO são revalorizados pelo custo médio correto. Meses
 * fechados não são tocados (têm lacre de integridade).
 */
const PREFIXO_AJUSTE_ESTOQUE_ = 'AJUSTE-ESTOQUE';

function ehAjusteEstoque_(documento) {
  return String(documento || '').trim().toUpperCase().indexOf(PREFIXO_AJUSTE_ESTOQUE_) === 0;
}

/** Relê uma carga pela linha e confere se é a mesma que a tela mostrou. */
function cargaPorLinha_(linha, original) {
  const sheet = aba_(ABAS.CARGA_BOMBA);
  const n = Number(linha);
  if (!Number.isInteger(n) || n < 2 || n > sheet.getLastRow()) return null;
  const v = sheet.getRange(n, 1, 1, totalColunas_(COL_CARGA)).getValues()[0];
  if (original) {
    const mesmoDoc = String(v[COL_CARGA.DOCUMENTO - 1] || '').trim() === String(original.documento || '').trim();
    const mesmoProd = String(v[COL_CARGA.PRODUTO - 1] || '').trim().toUpperCase() === String(original.produto || '').trim().toUpperCase();
    const d = v[COL_CARGA.DATA - 1];
    const mesmaDataCarga = d instanceof Date && Utilities.formatDate(d, timezone_(), 'yyyy-MM-dd') === String(original.data || '');
    if (!mesmoDoc || !mesmoProd || !mesmaDataCarga) return null;
  }
  return { sheet: sheet, linha: n, valores: v };
}

/**
 * Revaloriza os abastecimentos INTERNOS do período aberto de um produto, refazendo a
 * média móvel do tanque do início ao fim (mesma regra de estadoTanque_).
 */
function recalcularAbastecimentosInternos_(produto, desde) {
  const limiteData = desde instanceof Date && !isNaN(desde.getTime())
    ? new Date(desde.getFullYear(), desde.getMonth(), desde.getDate()) : null;
  const alvo = String(produto || '').trim().toUpperCase();
  const periodo = periodoAtual_();
  const sheet = aba_(ABAS.LANCAMENTOS);
  const n = quantidadeLancamentosReais_();
  const movimentos = [];
  lerCargasBomba_().forEach(function (c) {
    if (String(c[COL_CARGA.PRODUTO - 1] || '').trim().toUpperCase() !== alvo) return;
    movimentos.push({ data: c[COL_CARGA.DATA - 1], entrada: true, ordem: 0,
      litros: Number(c[COL_CARGA.QUANTIDADE - 1]) || 0, valor: Number(c[COL_CARGA.VALOR - 1]) || 0 });
  });
  const valores = n > 0 ? sheet.getRange(2, 1, n, TOTAL_COL_LANC).getValues() : [];
  valores.forEach(function (l, i) {
    if (!String(l[L_.PLACA] || '').trim()) return;
    if (produtoDoTipo_(l[L_.TIPO]) !== alvo) return;
    if (tipoAbastecimentoDe_(l[L_.TIPO], l[L_.TIPO_ABASTECIMENTO]) !== ABASTECIMENTO_INTERNO) return;
    const data = l[L_.DATA];
    const litros = Number(l[L_.LITROS]) || 0;
    if (!(data instanceof Date) || isNaN(data.getTime()) || litros <= 0) return;
    movimentos.push({ data: data, entrada: false, ordem: i + 1, litros: litros, indice: i });
  });
  movimentos.sort(function (a, b) {
    if (a.data - b.data !== 0) return a.data - b.data;
    if (a.entrada !== b.entrada) return a.entrada ? -1 : 1;
    return a.ordem - b.ordem;
  });

  let litros = 0, valor = 0, custoMedio = 0;
  // Mesma regra de `estadoTanque_`: o litro sai pelo preco da ULTIMA carga.
  // Este laco e a segunda copia da simulacao do tanque; as duas cobram pelo
  // mesmo criterio, senao o valor gravado na hora e o valor que o recalculo
  // poe no lugar seriam diferentes. `conferir_bomba_ultimo_preco.js` guarda
  // isso com uma regra estatica.
  let precoLitro = 0;
  const colValor = valores.map(function (l) { return [l[L_.VALOR]]; });
  let alterados = 0, diferenca = 0;
  movimentos.forEach(function (m) {
    if (m.entrada) {
      litros += m.litros; valor += m.valor;
      if (litros > 0.0001) custoMedio = valor / litros; else { litros = 0; valor = 0; }
      precoLitro = precoLitroCarga_(m.litros, m.valor) || precoLitro;
      return;
    }
    const d = m.data;
    // Só o que foi gravado pela bomba (origem "Interno" explícita), no período aberto e a
    // partir da data da carga corrigida. Lançamentos antigos sem origem marcada (valor
    // digitado antes do controle da bomba) nunca são alterados.
    const explicito = String(valores[m.indice][L_.TIPO_ABASTECIMENTO] || '').trim().toUpperCase() ===
      ABASTECIMENTO_INTERNO.toUpperCase();
    if (explicito && (!limiteData || d >= limiteData) && d >= periodo.inicio && d <= periodo.fim && precoLitro > 0) {
      const novo = Math.round(m.litros * precoLitro * 100) / 100;
      const antigo = Number(colValor[m.indice][0]) || 0;
      if (Math.abs(novo - antigo) >= 0.005) {
        colValor[m.indice][0] = novo;
        alterados++; diferenca += novo - antigo;
      }
    }
    if (litros <= 0) return;
    const consumidos = Math.min(m.litros, litros);
    valor -= consumidos * custoMedio;
    litros -= consumidos;
    if (litros <= 0.0001) { litros = 0; valor = 0; }
  });
  if (alterados) sheet.getRange(2, COL_LANC.VALOR, n, 1).setValues(colValor);
  return { alterados: alterados, diferenca: Math.round(diferenca * 100) / 100 };
}

function finalizarCorrecaoBomba_(produtos, acao, detalhe, desde) {
  invalidarCacheLancamentos_();
  let alterados = 0, diferenca = 0;
  produtos.filter(function (p, i) { return p && produtos.indexOf(p) === i; }).forEach(function (p) {
    const r = recalcularAbastecimentosInternos_(p, desde);
    alterados += r.alterados; diferenca += r.diferenca;
  });
  invalidarCacheInicio_();
  atualizarResumoSeguro_();
  registrarLog_(acao, detalhe + (alterados ? ' • ' + alterados + ' abastecimento(s) interno(s) revalorizado(s), dif. R$ ' +
    diferenca.toFixed(2) : ''));
  const tanques = produtos.filter(function (p, i) { return p && produtos.indexOf(p) === i; }).map(function (p) {
    const e = estadoTanque_(p, null);
    return p + ': saldo ' + e.litros.toFixed(3).replace('.', ',') + ' L, litro a R$ ' +
      e.precoLitro.toFixed(4).replace('.', ',') + ' (última carga)';
  }).join(' • ');
  return (alterados
    ? ' ' + alterados + ' abastecimento(s) interno(s) do período aberto foram revalorizados (diferença total R$ ' +
      diferenca.toFixed(2).replace('.', ',') + ').'
    : ' Nenhum abastecimento interno do período aberto precisou ser revalorizado.') + ' ' + tanques + '.';
}

function validarJustificativa_(justificativa) {
  const motivo = String(justificativa || '').trim().replace(/\s+/g, ' ').slice(0, 300);
  return motivo.length >= MIN_JUSTIFICATIVA_ ? motivo : null;
}

/** Corrige uma carga já registrada. */
function webEditarCargaBomba(token, linha, original, dados, justificativa) {
  autorizarContextoWeb_(token, ['OPERADOR', 'ADMIN']);
  const motivo = validarJustificativa_(justificativa);
  if (!motivo) return { ok: false, mensagem: 'Escreva a justificativa da correção (mínimo ' + MIN_JUSTIFICATIVA_ + ' caracteres).' };
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return { ok: false, mensagem: 'Outra operação está em andamento. Tente novamente.' };
  try {
    const c = cargaPorLinha_(linha, original);
    if (!c) return { ok: false, mensagem: 'A carga mudou ou não foi encontrada. Atualize a tela e tente de novo.' };
    const ajuste = ehAjusteEstoque_(c.valores[COL_CARGA.DOCUMENTO - 1]);
    const data = parseDataIsoEstrita_((dados && dados.data) || '');
    const produto = String((dados && dados.produto) || '').trim().toUpperCase();
    const quantidade = Number((dados && dados.quantidade) || 0);
    const valor = Number((dados && dados.valor) || 0);
    const documento = ajuste ? String(c.valores[COL_CARGA.DOCUMENTO - 1]) : String((dados && dados.documento) || '').trim().slice(0, 160);
    const erros = [];
    if (!data) erros.push('Data inválida.');
    if (PRODUTOS_BOMBA.indexOf(produto) === -1) erros.push('Produto inválido.');
    if (!isFinite(quantidade) || (ajuste ? quantidade === 0 : quantidade <= 0)) erros.push('Quantidade inválida.');
    if (!isFinite(valor) || (!ajuste && valor <= 0)) erros.push('Valor inválido.');
    if (!documento) erros.push('Informe a NF.');
    if (erros.length) return { ok: false, mensagem: erros.join(' ') };

    const antes = c.valores.slice();
    const produtoAntes = String(antes[COL_CARGA.PRODUTO - 1] || '').trim().toUpperCase();
    const obsAnterior = String(antes[COL_CARGA.OBSERVACAO - 1] || '').trim();
    const nota = 'Corrigido em ' + Utilities.formatDate(new Date(), timezone_(), 'dd/MM/yyyy') + ' por ' +
      emailContextoAtual_() + ': ' + motivo;
    c.sheet.getRange(c.linha, COL_CARGA.DATA, 1, COL_CARGA.VALOR).setValues([[data, documento, produto, quantidade, valor]]);
    c.sheet.getRange(c.linha, COL_CARGA.OBSERVACAO).setValue((obsAnterior ? obsAnterior + ' | ' : '') + nota);
    const detalhe = 'linha ' + c.linha + ' • antes: ' + formatarData_(antes[COL_CARGA.DATA - 1]) + ' ' + produtoAntes + ' ' +
      antes[COL_CARGA.QUANTIDADE - 1] + ' L R$ ' + antes[COL_CARGA.VALOR - 1] + ' NF ' + antes[COL_CARGA.DOCUMENTO - 1] +
      ' • depois: ' + formatarData_(data) + ' ' + produto + ' ' + quantidade + ' L R$ ' + valor + ' NF ' + documento +
      ' • motivo: ' + motivo;
    const dataAntes = antes[COL_CARGA.DATA - 1];
    const desde = dataAntes instanceof Date && dataAntes < data ? dataAntes : data;
    const extra = finalizarCorrecaoBomba_([produtoAntes, produto], 'Corrigir carga da bomba', detalhe, desde);
    return { ok: true, mensagem: 'Carga corrigida.' + extra };
  } finally { lock.releaseLock(); }
}

/** Exclui uma carga (a linha some; o Log guarda os dados e o motivo). */
function webExcluirCargaBomba(token, linha, original, justificativa) {
  autorizarContextoWeb_(token, ['OPERADOR', 'ADMIN']);
  const motivo = validarJustificativa_(justificativa);
  if (!motivo) return { ok: false, mensagem: 'Escreva a justificativa da exclusão (mínimo ' + MIN_JUSTIFICATIVA_ + ' caracteres).' };
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return { ok: false, mensagem: 'Outra operação está em andamento. Tente novamente.' };
  try {
    const c = cargaPorLinha_(linha, original);
    if (!c) return { ok: false, mensagem: 'A carga mudou ou não foi encontrada. Atualize a tela e tente de novo.' };
    const v = c.valores;
    const produto = String(v[COL_CARGA.PRODUTO - 1] || '').trim().toUpperCase();
    // Sobe as linhas de baixo sem tocar na coluna F (R$/Litro é fórmula matricial).
    const ultima = c.sheet.getLastRow();
    [[1, COL_CARGA.PRECO_LITRO - 1], [COL_CARGA.PRECO_LITRO + 1, totalColunas_(COL_CARGA) - COL_CARGA.PRECO_LITRO]]
      .forEach(function (b) {
        if (b[1] < 1) return;
        if (c.linha < ultima) {
          c.sheet.getRange(c.linha, b[0], ultima - c.linha, b[1])
            .setValues(c.sheet.getRange(c.linha + 1, b[0], ultima - c.linha, b[1]).getValues());
        }
        c.sheet.getRange(ultima, b[0], 1, b[1]).clearContent();
      });
    const detalhe = formatarData_(v[COL_CARGA.DATA - 1]) + ' • ' + produto + ' • ' + v[COL_CARGA.QUANTIDADE - 1] +
      ' L • R$ ' + v[COL_CARGA.VALOR - 1] + ' • NF ' + v[COL_CARGA.DOCUMENTO - 1] + ' • motivo: ' + motivo;
    const extra = finalizarCorrecaoBomba_([produto], 'Excluir carga da bomba', detalhe, v[COL_CARGA.DATA - 1]);
    return { ok: true, mensagem: 'Carga excluída (' + detalhe + ').' + extra };
  } finally { lock.releaseLock(); }
}

/**
 * Ajuste de estoque: o operador mede o tanque e informa o saldo REAL. A diferença entra
 * como uma movimentação "AJUSTE-ESTOQUE" ao custo médio vigente, então corrige os
 * litros sem mudar o preço médio do tanque.
 */
function webAjustarEstoqueBomba(token, produto, saldoReal, dataIso, justificativa) {
  autorizarContextoWeb_(token, ['OPERADOR', 'ADMIN']);
  const motivo = validarJustificativa_(justificativa);
  if (!motivo) return { ok: false, mensagem: 'Escreva a justificativa do ajuste (mínimo ' + MIN_JUSTIFICATIVA_ + ' caracteres).' };
  const prod = String(produto || '').trim().toUpperCase();
  if (PRODUTOS_BOMBA.indexOf(prod) === -1) return { ok: false, mensagem: 'Produto inválido.' };
  const real = Number(String(saldoReal).replace(',', '.'));
  if (!isFinite(real) || real < 0) return { ok: false, mensagem: 'Informe o saldo real medido (litros, zero ou mais).' };
  const data = parseDataIsoEstrita_(dataIso || '') || parseDataIsoEstrita_(Utilities.formatDate(new Date(), timezone_(), 'yyyy-MM-dd'));
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return { ok: false, mensagem: 'Outra operação está em andamento. Tente novamente.' };
  try {
    invalidarCacheLancamentos_();
    const e = estadoTanque_(prod, data);
    const diferenca = Math.round((real - e.litros) * 1000) / 1000;
    if (Math.abs(diferenca) < 0.001) return { ok: true, mensagem: 'O saldo do sistema já é ' + real.toFixed(3).replace('.', ',') + ' L. Nada a ajustar.' };
    if (!(e.precoLitro > 0) && diferenca > 0) {
      return { ok: false, mensagem: 'O tanque de ' + prod + ' ainda não tem preço de litro (nenhuma carga com valor). ' +
        'Para entrada de produto, registre a carga com a NF.' };
    }
    // Pelo mesmo criterio do abastecimento: um ajuste valorizado pela media
    // e um abastecimento valorizado pela ultima carga sairiam do mesmo
    // tanque a precos diferentes.
    const valorAjuste = Math.round(diferenca * e.precoLitro * 100) / 100;
    const sheet = aba_(ABAS.CARGA_BOMBA);
    const linha = Math.max(sheet.getLastRow() + 1, 2);
    garantirLinhas_(sheet, linha);
    sheet.getRange(linha, COL_CARGA.DATA, 1, COL_CARGA.VALOR)
      .setValues([[data, PREFIXO_AJUSTE_ESTOQUE_, prod, diferenca, valorAjuste]]);
    sheet.getRange(linha, COL_CARGA.OBSERVACAO).setValue('Ajuste de estoque por ' + emailContextoAtual_() +
      ': saldo do sistema ' + e.litros.toFixed(3) + ' L, medido ' + real.toFixed(3) + ' L • ' + motivo);
    sheet.getRange(linha, COL_CARGA.DATA).setNumberFormat('dd/mm/yyyy');
    const extra = finalizarCorrecaoBomba_([prod], 'Ajuste de estoque da bomba',
      prod + ' • ' + e.litros.toFixed(3) + ' L -> ' + real.toFixed(3) + ' L (' + (diferenca > 0 ? '+' : '') +
      diferenca.toFixed(3) + ' L, R$ ' + valorAjuste.toFixed(2) + ') • motivo: ' + motivo, data);
    return { ok: true, mensagem: 'Estoque de ' + prod + ' ajustado de ' + e.litros.toFixed(3).replace('.', ',') + ' L para ' +
      real.toFixed(3).replace('.', ',') + ' L (' + (diferenca > 0 ? '+' : '') + diferenca.toFixed(3).replace('.', ',') + ' L).' + extra };
  } finally { lock.releaseLock(); }
}
