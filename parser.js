/* Leitor da planilha EMBARQUE EXPEDIÇÃO.
 * Transforma as abas CARGAS GERAL, CP2 CARGA-N, Nao mexer CARGA CP2 e CARGA FLV
 * numa lista única de "entregas" (uma por loja dentro de cada viagem).
 * Funciona no navegador (window.Expedicao) e no Node (module.exports). */
(function (root) {
  'use strict';

  // Tabela de apoio (aba APOIO): número curto da loja -> código da loja.
  const CODIGOS_PADRAO = {
    LJ1: 19, LJ2: 27, LJ3: 35, LJ4: 43, LJ5: 51, LJ6: 60, LJ7: 78, LJ8: 86, LJ9: 94, LJ10: 108,
    LJ11: 116, LJ12: 124, LJ13: 132, LJ14: 140, LJ15: 159, LJ16: 167, LJ17: 175, LJ18: 183, LJ19: 191,
    CB1: 3506, CB2: 3514, CB3: 3522, CB4: 3530, CB5: 3549, CB6: 3557, CB7: 3565, CB8: 3573, CB9: 3581,
    CP1: 2003, CP2: 2011, FLV: 1554
  };

  // Frota própria (planilha DistanciaxFrotaXMotoristas, aba Frota Detalhada).
  // Chave = 7 primeiros caracteres da placa do cavalo/caminhão, sem espaço nem hífen.
  const FROTA_PADRAO = [
    ['MCZ2627-QHC8466', 28, 'Carga seca carreta'], ['MFK7349-SXG6B33', 28, 'Carga seca carreta'],
    ['MFO1149-QII9473', 28, 'Carga seca carreta'], ['MGT3791-RYU7G13', 28, 'Carga seca carreta'],
    ['MJN5822-SXG6B43', 28, 'Carga seca carreta'], ['MAC1727-MBU5605', 28, 'Carga seca carreta'],
    ['QIG8584-QIV7832', 28, 'Carga seca carreta'], ['RLK4D62-RLI0I64', 28, 'Carga seca carreta'],
    ['RXS4A91-RYK3D44', 28, 'Carga seca carreta'],
    ['QHK-4E72', 20, 'Frigor\u00edfico caminh\u00e3o'], ['QHK-4492', 20, 'Frigor\u00edfico caminh\u00e3o'], ['TPQ9G27', 20, 'Frigor\u00edfico caminh\u00e3o'],
    ['SXO2D45', 20, 'Frigor\u00edfico caminh\u00e3o'], ['SXO2C05', 20, 'Frigor\u00edfico caminh\u00e3o'], ['QJR-7415', 20, 'Frigor\u00edfico caminh\u00e3o'],
    ['MJF-7378', 18, 'Frigor\u00edfico caminh\u00e3o'], ['MHM-1657', 18, 'Frigor\u00edfico caminh\u00e3o'], ['RYS4G50', 16, 'Frigor\u00edfico caminh\u00e3o'],
    ['SXK9F20', 14, 'Frigor\u00edfico caminh\u00e3o'],
    ['MBI1011-MFA9213', 24, 'Frigor\u00edfico carreta'], ['MBP3776-MFT4312', 24, 'Frigor\u00edfico carreta'],
    ['MMC6327-MLW2257', 26, 'Frigor\u00edfico carreta'], ['QIM1043-MKZ6729', 26, 'Frigor\u00edfico carreta'],
    ['RYH8B57', 16, 'Carga seca caminh\u00e3o'], ['SXN4J64', 18, 'Carga seca caminh\u00e3o'], ['RXT8H90', 18, 'Carga seca caminh\u00e3o'],
    ['RXZ8F20', 18, 'Carga seca caminh\u00e3o'], ['MJE-6535', 18, 'Carga seca caminh\u00e3o'], ['RXN4A50', 18, 'Carga seca caminh\u00e3o']
  ];
  const MOTORISTAS_PADRAO = ['ADEMIR', 'AZENIR', 'CARLOS', 'CHIMELLER', 'CLEBER', 'CRISTIANO', 'DJAIME', 'EDERSON', 'EDIO',
    'EDUARDO', 'ERMERSON', 'FELIPE', 'FELIPE CAETANO', 'FERNANDO', 'GABRIEL', 'GABRIELA', 'GETULIO', 'GIOVANE I', 'GIOVANE R',
    'GIOVANI', 'JURANDI', 'LEANDRO', 'MARCELO', 'MARCOS', 'MAXOEL', 'PATRICIA', 'PAULO', 'RICARDO', 'ROGERIO', 'ROMARIO',
    'ROSINEI', 'RUDINEI', 'TEIXEIRA', 'THALYS', 'VILMAR', 'VILTON', 'ZECAO'];

  const chavePlaca = p => String(p || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7);
  const normNome = n => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();

  function montarFrota(lista, motoristas) {
    const veiculos = {};
    lista.forEach(([placa, cap, tipo]) => { veiculos[chavePlaca(placa)] = { placa: String(placa).trim(), cap, tipo }; });
    return { veiculos, motoristas: new Set(motoristas.map(normNome).filter(m => m && m !== 'TERCEIRO')) };
  }

  /* Lê a planilha de frota: aba "Frota Detalhada" (blocos Placa/Capacidade lado a lado, tipo na linha 1)
   * e aba "Motoristas Ativos". Devolve null se não for esse arquivo. */
  function lerFrota(rowsPorAba) {
    const nomes = Object.keys(rowsPorAba);
    const norm = n => normNome(n);
    const aFrota = nomes.find(n => norm(n).includes('FROTA DETALHADA'));
    if (!aFrota) return null;
    const rows = rowsPorAba[aFrota];
    const lista = [];
    let tipos = [];
    rows.forEach(r => {
      if (!r) return;
      r.forEach((v, c) => {
        const t = txt(v);
        if (/^placa$/i.test(t)) return;
        if (typeof r[c + 1] === 'number' && RE_PLACA.test(t)) {
          lista.push([t, r[c + 1], tipos[c] || '']);
        } else if (t && !/capacidade/i.test(t) && typeof v === 'string' && !RE_PLACA.test(t) && !r.some(x => typeof x === 'number')) {
          tipos[c] = t.charAt(0) + t.slice(1).toLowerCase();
        }
      });
    });
    const aMot = nomes.find(n => norm(n).includes('MOTORISTA'));
    const mot = aMot ? rowsPorAba[aMot].map(r => r && r[0]).filter(Boolean) : MOTORISTAS_PADRAO;
    const km = lerKm(rowsPorAba);
    return lista.length ? { lista, motoristas: mot, km } : null;
  }

  // Meses em que a carga seca (CARGAS GERAL) sem placa e sem motorista conta como terceiro
  const TERCEIRO_SEM_PLACA_MESES = ['2026-08'];

  // Distância ida+volta e cidade por loja (aba "KM Loja": LOJA nn e COMBO nn = CBn)
  const KM_PADRAO = {
    LJ1: [6, 'I\u00e7ara'], LJ2: [68, 'Ararangu\u00e1'], LJ3: [72, 'Ararangu\u00e1'], LJ4: [120, 'Sombrio'], LJ5: [22, 'Crici\u00fama'],
    LJ6: [108, 'Tubar\u00e3o'], LJ7: [360, 'S\u00e3o Jos\u00e9'], LJ8: [680, 'Joinville'], LJ9: [644, 'Blumenau'], LJ10: [348, 'Palho\u00e7a'],
    LJ11: [31, 'Crici\u00fama'], LJ12: [368, 'S\u00e3o Jos\u00e9'], LJ13: [100, 'Tubar\u00e3o'], LJ14: [683, 'Joinville'], LJ15: [720, 'Jaragu\u00e1 do Sul'],
    LJ16: [500, 'Itaja\u00ed'], LJ17: [40, 'Morro da Fuma\u00e7a'], LJ18: [392, 'Florian\u00f3polis'], LJ19: [200, 'Imbituba'],
    CB1: [67, 'Ararangu\u00e1'], CB2: [350, 'Palho\u00e7a'], CB3: [7, 'I\u00e7ara'], CB4: [360, 'S\u00e3o Jos\u00e9'], CB5: [104, 'Tubar\u00e3o'],
    CB6: [120, 'Sombrio'], CB7: [31, 'Crici\u00fama'], CB8: [66, 'Forquilhinha'], CB9: [170, 'Bra\u00e7o do Norte'], CB10: [5, 'I\u00e7ara']
  };
  // Tipo de veículo que atende cada loja (cadastro do usuário); as demais são Carreta
  const TRUCK_PADRAO = ['LJ2', 'LJ5', 'LJ6', 'LJ13', 'LJ17', 'LJ19'];

  /* L\u00ea a aba "KM Loja": Destino (LOJA 01 / COMBO 01), Distancia, Cidade. */
  function lerKm(rowsPorAba) {
    const nome = Object.keys(rowsPorAba).find(n => /KM\s*LOJA/i.test(n));
    if (!nome) return null;
    const km = {};
    rowsPorAba[nome].forEach(r => {
      if (!r) return;
      const m = String(r[0] || '').trim().toUpperCase().match(/^(LOJA|COMBO)\s*0*(\d{1,2})$/);
      if (!m || typeof r[1] !== 'number') return;
      km[(m[1] === 'LOJA' ? 'LJ' : 'CB') + (+m[2])] = [r[1], String(r[2] || '').trim()];
    });
    return Object.keys(km).length ? km : null;
  }

  const RE_PLACA = /^[A-Z]{3}\s*-?\s*\d[A-Z0-9]\d{2}/i;

  function excelDate(v) {
    if (typeof v === 'number' && v > 20000 && v < 80000) {
      const d = new Date(Math.round((v - 25569) * 86400000));
      return d.toISOString().slice(0, 10);
    }
    if (v instanceof Date && !isNaN(v)) {
      const d = new Date(v.getTime() + 12 * 3600000);
      return d.toISOString().slice(0, 10);
    }
    if (typeof v === 'string') {
      const m = v.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
      if (m) {
        const y = m[3].length === 2 ? '20' + m[3] : m[3];
        return y + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
      }
    }
    return null;
  }

  function excelTime(v) {
    if (typeof v === 'number' && v >= 0 && v < 1) {
      const min = Math.round(v * 1440);
      return String(Math.floor(min / 60) % 24).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0');
    }
    if (typeof v === 'string') return v.trim();
    return '';
  }

  function txt(v) {
    if (v === null || v === undefined) return '';
    if (typeof v === 'number') return String(v);
    return String(v).trim();
  }

  // Normaliza um destino escrito à mão: "cb02" -> CB2, "7" -> LJ7, "cpi" -> CP1...
  function normDestino(tok) {
    const t = tok.toUpperCase().replace(/\s+/g, '').replace(/\.$/, '');
    if (!t) return null;
    let m;
    if ((m = t.match(/^(?:CB|BC|C\.B)0?(\d{1,2})$/)) && +m[1] >= 1 && +m[1] <= 10) return 'CB' + (+m[1]);
    if (t === 'CBI') return 'CB1';
    if ((m = t.match(/^(?:LJ|L)?0?(\d{1,2})$/))) {
      const n = +m[1];
      return n >= 1 && n <= 40 ? 'LJ' + n : null;
    }
    if (/^(CP0?1|CPI|CO1)$/.test(t)) return 'CP1';
    if (/^CP0?2$/.test(t)) return 'CP2';
    if (t === 'FLV') return 'FLV';
    if (/^(DC|D|DCA|DOCA)0?1$/.test(t)) return 'DOCA1';
    return 'OUTRO:' + tok.trim().toUpperCase();
  }

  function tipoDestino(d) {
    if (/^(LJ|CB)\d+$/.test(d)) return 'loja';
    if (/^(CP1|CP2|FLV|DOCA1)$/.test(d)) return 'transferencia';
    return 'outros';
  }

  function nomeDestino(d) {
    if (d.startsWith('LJ')) return 'Loja ' + d.slice(2);
    if (d.startsWith('OUTRO:')) return d.slice(6);
    if (d === 'DOCA1') return 'Doca 1';
    return d;
  }

  // Lista de destinos: "7+CB2", "CB2 / 10", "4+ cb6" ...
  function splitDestinos(raw) {
    const s = txt(raw);
    if (!s) return { itens: [], valido: false };
    let partes = s.split(/\s*[+\/,]\s*/);
    // "CB2-10" (hífen entre duas lojas)
    if (partes.length === 1 && /^\s*\S+\s*-\s*\S+\s*$/.test(s)) {
      const p = s.split('-');
      if (p.every(x => { const d = normDestino(x); return d && tipoDestino(d) === 'loja'; })) partes = p;
    }
    partes = partes.filter(p => p.trim() !== '');
    const itens = partes.map(normDestino).filter(Boolean);
    return { itens, valido: itens.length > 0 && itens.length === partes.length };
  }

  // Quantidades: "21+7", "25+" (incompleto), "28PL", "?"...
  function splitQtd(raw) {
    if (raw === null || raw === undefined || raw === '') return { nums: [], incompleto: false, texto: '' };
    if (typeof raw === 'number') {
      return Number.isInteger(raw) && raw >= 0 && raw < 200
        ? { nums: [raw], incompleto: false, texto: '' }
        : { nums: [], incompleto: false, texto: String(raw) };
    }
    const s = String(raw).trim();
    if (!s) return { nums: [], incompleto: false, texto: '' };
    const partes = s.split(/\s*[+\/]\s*/);
    const nums = [];
    let texto = '';
    let incompleto = false;
    partes.forEach((p, i) => {
      const t = p.trim();
      if (t === '') { if (i === partes.length - 1 && i > 0) incompleto = true; return; }
      const m = t.match(/^(\d{1,3})\s*(pl|pls|paletes?)?$/i);
      if (m) nums.push(+m[1]);
      else { texto += (texto ? ' ' : '') + t; if (/^\?$/.test(t)) incompleto = true; }
    });
    return { nums, incompleto, texto };
  }

  function ehTerceiro(placa, mot) {
    const p = placa.toUpperCase();
    const m = mot.toUpperCase();
    return /TER(C|$)|TTERC/.test(m) || /TERC/.test(p) || /-\s*T\s*$/.test(p) || /^T\//.test(p);
  }

  /* Distribui uma lista de quantidades entre os destinos da viagem.
   * Regra: a ordem das quantidades segue a ordem das lojas (7+CB2 / 21+7 -> LJ7=21, CB2=7). */
  function distribuir(destinos, q) {
    const out = [];
    const alertas = [];
    const nd = destinos.length;
    const nq = q.nums.length;
    if (nq === 0) return { out, alertas };
    if (nd === nq) {
      destinos.forEach((d, i) => out.push({ destino: d, qtd: q.nums[i] }));
      if (q.incompleto && nd > 1) alertas.push('quantidade marcada como incompleta');
    } else if (nd === 1) {
      out.push({ destino: destinos[0], qtd: q.nums.reduce((a, b) => a + b, 0) });
      alertas.push(nq > 1 ? 'mais quantidades que lojas; somadas para a loja' : '');
    } else if (nq === 1 && q.incompleto) {
      out.push({ destino: destinos[0], qtd: q.nums[0] });
      alertas.push('s\u00f3 a 1\u00aa loja tem quantidade ("' + q.nums[0] + '+")');
    } else {
      // A planilha não diz a divisão: reparte igualmente entre as lojas (estimativa,
      // a sobra vai para as primeiras) para cada loja ter seu número. Fica em "Para conferir".
      const total = q.nums.reduce((a, b) => a + b, 0);
      const base = Math.floor(total / nd);
      destinos.forEach((d, i) => out.push({ destino: d, qtd: base + (i < total % nd ? 1 : 0), estimado: true }));
      alertas.push(nd + ' lojas para ' + nq + ' quantidade(s); ' + total + ' paletes divididos igualmente (estimativa)');
    }
    if (q.incompleto && nd !== nq && !(nq === 1 && nd > 1)) alertas.push('quantidade incompleta');
    return { out, alertas: alertas.filter(Boolean) };
  }

  function acharAba(wb, testes) {
    const nomes = wb.SheetNames;
    // Aceita espaços a mais, acentos, maiúsculas/minúsculas e "CP02" no lugar de "CP2"
    const norm = n => String(n).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
      .replace(/\s+/g, ' ').trim().replace(/\bCP0+2\b/g, 'CP2');
    for (const t of testes) {
      const achou = nomes.find(n => t(norm(n)));
      if (achou) return achou;
    }
    return null;
  }

  /* Acha as abas da planilha de embarque pelos nomes, com toler\u00e2ncia a varia\u00e7\u00f5es. */
  function escolherAbas(nomes) {
    const wbLike = { SheetNames: nomes || [] };
    return {
      abaGeral: acharAba(wbLike, [n => n === 'CARGAS GERAL', n => n.includes('CARGAS GERAL'), n => n.includes('CARGA GERAL')]),
      abaCp2: acharAba(wbLike, [n => n.startsWith('CP2 CARGA'), n => n.includes('CP2') && n.includes('CARGA') && !n.includes('MEXER')]),
      abaFlv: acharAba(wbLike, [n => n === 'CARGA FLV', n => n.includes('CARGA FLV'), n => n.includes('FLV') && n.includes('CARGA')]),
      abaApoio: acharAba(wbLike, [n => n === 'APOIO', n => n.includes('APOIO')])
    };
  }

  function lerApoio(rows) {
    const mapa = Object.assign({}, CODIGOS_PADRAO);
    if (!rows) return mapa;
    for (const r of rows) {
      const cod = r[8], loj = r[9];
      if (typeof cod === 'number' && loj !== null && loj !== undefined) {
        const d = normDestino(String(loj));
        if (d && !d.startsWith('OUTRO:')) mapa[d] = cod;
      }
    }
    return mapa;
  }

  /* rowsPorAba: { nomeDaAba: [[...linha], ...] } (sheet_to_json com header:1, raw:true) */
  // Cor de preenchimento vermelha (linha marcada como "não carregou")
  function ehVermelho(rgb) {
    const m = /^(?:FF)?([0-9A-F]{2})([0-9A-F]{2})([0-9A-F]{2})$/i.exec(String(rgb || ''));
    if (!m) return false;
    const [r, g, b] = m.slice(1).map(h => parseInt(h, 16));
    return r >= 200 && g <= 90 && b <= 90;
  }

  /* cores: { nomeDaAba: [cor de fundo da coluna LOJA por linha] } (opcional). */
  function processar(rowsPorAba, nomesAbas, frotaCfg, cores) {
    const FROTA = frotaCfg ? montarFrota(frotaCfg.lista, frotaCfg.motoristas) : montarFrota(FROTA_PADRAO, MOTORISTAS_PADRAO);
    const wbLike = { SheetNames: nomesAbas || Object.keys(rowsPorAba) };
    // Só vale a aba que foi de fato carregada (evita "reading 'length'" com nome diferente)
    const carregada = n => (n && rowsPorAba[n] ? n : null);
    const ab = escolherAbas(wbLike.SheetNames);
    const abaGeral = carregada(ab.abaGeral), abaCp2 = carregada(ab.abaCp2), abaFlv = carregada(ab.abaFlv), abaApoio = carregada(ab.abaApoio);
    const abaCp2Ant = null;

    const codigos = lerApoio(abaApoio && rowsPorAba[abaApoio]);
    // Código de loja digitado no lugar do número (ex.: "27" = código da Loja 2).
    // Só vale para códigos acima de 19, que não se confundem com o número de uma loja.
    const porCodigo = {};
    Object.entries(codigos).forEach(([d, cod]) => { if (+cod > 19 && /^(LJ|CB)\d+$/.test(d)) porCodigo['LJ' + cod] = d; });
    const lojaReal = d => (/^LJ\d+$/.test(d) && !codigos[d] && porCodigo[d]) || d;
    // Linha com a célula LOJA pintada de vermelho não conta (em todas as abas)
    const vermelha = (aba, i) => !!(cores && cores[aba] && ehVermelho(cores[aba][i]));
    // Regra fixa: não vai para "Para conferir"
    const descartarVermelha = () => {};
    const entregas = [];
    const alertas = [];
    const resumoAbas = [];
    let viagemId = 0;

    function registrar(base, destinos, qtds, extras) {
      // qtds: { CD: splitQtd, CP2: ..., FLV: ... }; extras: entregas já com loja definida
      const id = base.viagem || ++viagemId;
      const alertasViagem = [];
      let algum = false;
      for (const origem of Object.keys(qtds)) {
        const q = qtds[origem];
        if (!q || q.nums.length === 0) continue;
        // Quantidade absurda (ex.: uma data digitada na coluna de paletes, 45542): n\u00e3o conta, vai para conferir
        if (q.nums.some(x => x > 500)) {
          alertas.push({ data: base.data, aba: base.aba, linha: base.linha, lojas: base.lojasTexto, qtd: base.qtdTexto,
            motivo: origem + ': quantidade ' + q.nums.filter(x => x > 500).join(', ') + ' parece data ou erro de digita\u00e7\u00e3o; n\u00e3o foi contada' });
          continue;
        }
        const { out, alertas: al } = distribuir(destinos, q);
        al.forEach(a => alertasViagem.push(origem + ': ' + a));
        lancar(out, origem);
      }
      lancar(extras || [], null);
      function lancar(lista, origemPadrao) {
        lista.forEach(o => {
          // CP1 não é considerado
          if (o.destino === 'CP1') return;
          o = Object.assign({}, o, { destino: lojaReal(o.destino) });
          const origem = o.origem || origemPadrao;
          if (!o.extra) algum = true;
          entregas.push({ extra: !!o.extra,
            viagem: id, data: base.data, aba: base.aba, linha: base.linha, origem,
            destino: o.destino, estimado: !!o.estimado, tipo: tipoDestino(o.destino),
            qtd: o.qtd, frota: base.frota, veiculo: base.veiculo, placa: base.placa, motorista: base.motorista,
            lojasTexto: base.lojasTexto, qtdTexto: base.qtdTexto, obs: o.obs || base.obs || '', regiao: base.regiao || '', semViagem: !!base.semViagem
          });
        });
      }
      if (alertasViagem.length) {
        alertas.push({ data: base.data, aba: base.aba, linha: base.linha, lojas: base.lojasTexto,
          qtd: base.qtdTexto, motivo: alertasViagem.join('; ') });
      }
      return algum;
    }

    /* Própria: placa da lista da frota (com capacidade), outra placa sem marca de terceiro
     *   (frota antiga) ou motorista da casa.
     * Terceiro: marcado como terceiro (motorista TERCEIRO, placa -T ou T/).
     * Não informado: sem placa reconhecível e sem motorista (ex.: "CARGA SAI DE PALHOÇA"). */
    function frotaDe(placa, mot) {
      if (FROTA.veiculos[chavePlaca(placa)]) return { frota: 'propria', veiculo: chavePlaca(placa) };
      if (ehTerceiro(placa, mot)) return { frota: 'terceiro', veiculo: '' };
      if (RE_PLACA.test(placa) || FROTA.motoristas.has(normNome(mot)) || mot) return { frota: 'propria', veiculo: '' };
      return { frota: 'nao_inf', veiculo: '' };
    }

    // ---------- CARGAS GERAL (saídas do CD) ----------
    if (abaGeral) {
      const rows = rowsPorAba[abaGeral];
      let n = 0, semQtd = 0;
      for (let i = 1; i < rows.length; i++) {
        const r = rows[i];
        const data = excelDate(r[0]);
        if (!data) continue;
        // Linha deslocada: placa em LOJAS (I), loja em CD (J), quantidade em CP2 (K) e o resto
        // uma coluna à direita (motorista em S). Ex.: 19/09/2025.
        const o = (!txt(r[6]) && RE_PLACA.test(txt(r[8])) && !RE_PLACA.test(txt(r[9])) && splitDestinos(r[9]).valido) ? 1 : 0;
        const c = k => r[k + o];
        let lojasRaw = c(8), placa = o ? txt(r[8]) : txt(r[6]);
        const cdRaw = c(9);
        if (txt(lojasRaw) === '' && txt(cdRaw) === '') continue;
        if (vermelha(abaGeral, i)) { if (txt(cdRaw)) descartarVermelha(abaGeral, i, data, lojasRaw, cdRaw); continue; }
        // Linha com placa e loja trocadas de coluna
        if (RE_PLACA.test(txt(lojasRaw)) && splitDestinos(placa).valido) {
          const tmp = placa; placa = txt(lojasRaw); lojasRaw = tmp;
        }
        const mot = txt(c(17));
        const base = {
          data, aba: abaGeral, linha: i + 1, placa, motorista: mot, ...frotaDe(placa, mot),
          lojasTexto: txt(lojasRaw), qtdTexto: txt(cdRaw)
        };
        if (o) base.obs = 'linha com colunas deslocadas (lida a partir da coluna J)';
        // Agosto/2026: carga seca sem placa e sem motorista foi feita por terceiro (informado pelo usuário)
        if (base.frota === 'nao_inf' && TERCEIRO_SEM_PLACA_MESES.includes(data.slice(0, 7))) base.frota = 'terceiro';
        const dest = splitDestinos(lojasRaw);
        const qCD = splitQtd(cdRaw);
        const qCP2 = splitQtd(c(10));
        const qFLV = splitQtd(c(11));
        const obs = [qCD.texto, qCP2.texto, qFLV.texto].filter(Boolean).join(' \u00b7 ');
        base.obs = [base.obs, obs].filter(Boolean).join(' \u00b7 ');
        if (!dest.valido) {
          if (qCD.nums.length) {
            alertas.push({ data, aba: abaGeral, linha: i + 1, lojas: base.lojasTexto, qtd: base.qtdTexto,
              motivo: 'destino n\u00e3o reconhecido; linha ignorada' });
          }
          continue;
        }
        if (qCD.nums.length === 0) {
          semQtd++;
          continue;
        }
        // Daqui sai só o volume do CD. CP2 e FLV são lidos das abas próprias,
        // então números nas colunas CP2/FLV ficam só como observação.
        if (qCP2.nums.length) base.obs = (base.obs ? base.obs + ' \u00b7 ' : '') + 'CP2 ' + txt(c(10));
        if (qFLV.nums.length) base.obs = (base.obs ? base.obs + ' \u00b7 ' : '') + 'FLV ' + txt(c(11));
        // "complemento flv": conta como CD aqui, uma vez só. A mesma carga aparece na coluna CD
        // do caminhão FLV, que por isso não soma no total.
        if (/comp.*flv|flv.*comp/i.test(qCP2.texto + ' ' + qFLV.texto)) {
          base.obs = 'complemento FLV (contado aqui como CD)';
          base.semViagem = true;   // vai no caminh\u00e3o do FLV: soma paletes, n\u00e3o conta como viagem
        }
        if (registrar(base, dest.itens, { CD: qCD })) n++;
      }
      resumoAbas.push({ aba: abaGeral, viagens: n, ignoradas: semQtd, papel: 'Volume CD (s\u00f3 a coluna CD)' });
    }

    // ---------- CP2 ----------
    const datasCp2Novo = new Set();
    function lerCp2(aba, cLoja, cQtd, cPlaca, cMot) {
      const rows = rowsPorAba[aba];
      let n = 0;
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const data = excelDate(r[0]);
        if (!data) continue;
        if (aba === abaCp2Ant && datasCp2Novo.has(data)) continue;
        const lojasRaw = r[cLoja];
        if (txt(lojasRaw) === '') continue;
        if (vermelha(aba, i)) { if (txt(r[cQtd])) descartarVermelha(aba, i, data, lojasRaw, r[cQtd]); continue; }
        const dest = splitDestinos(lojasRaw);
        const q = splitQtd(r[cQtd]);
        const placa = txt(r[cPlaca]), mot = txt(r[cMot]);
        if (!dest.valido) {
          if (q.nums.length) alertas.push({ data, aba, linha: i + 1, lojas: txt(lojasRaw), qtd: txt(r[cQtd]), motivo: 'destino n\u00e3o reconhecido; linha ignorada' });
          continue;
        }
        if (!q.nums.length) continue;
        if (aba === abaCp2) datasCp2Novo.add(data);
        const base = { data, aba, linha: i + 1, placa, motorista: mot, ...frotaDe(placa, mot),
          lojasTexto: txt(lojasRaw), qtdTexto: txt(r[cQtd]), obs: q.texto };
        if (registrar(base, dest.itens, { CP2: q })) n++;
      }
      resumoAbas.push({ aba, viagens: n, ignoradas: 0, papel: aba === abaCp2 ? 'Expedi\u00e7\u00e3o CP2 (atual)' : 'Expedi\u00e7\u00e3o CP2 (hist\u00f3rico, s\u00f3 datas que n\u00e3o est\u00e3o na aba atual)' });
    }
    if (abaCp2) lerCp2(abaCp2, 17, 18, 19, 24);

    // CP02: a quantidade de paletes vem da coluna "Quant. P. Fat." (E) do bloco da esquerda
    // (loja na coluna B). Viagens, placa e frota continuam vindo do bloco de expedição: o
    // faturado da loja no dia é repartido entre as viagens dela, na proporção do QUANT de
    // cada uma (inteiros, pelo maior resto). Loja faturada sem viagem: entra como placa em
    // branco, sem contar viagem. Viagem sem faturado: fica com 0 palete.
    if (abaCp2) {
      const fat = new Map();   // data|loja -> paletes faturados
      rowsPorAba[abaCp2].forEach(r => {
        const data = excelDate(r[0]);
        if (!data || typeof r[4] !== 'number' || r[1] === null || r[1] === undefined) return;
        const d = normDestino(String(r[1]));
        if (!d || d.startsWith('OUTRO:')) return;   // Total-Pl-Lj, Reg-..., etc.
        const k = data + '|' + lojaReal(d);
        fat.set(k, (fat.get(k) || 0) + r[4]);
      });
      const grupos = new Map();
      entregas.forEach(e => {
        if (e.aba !== abaCp2 || e.origem !== 'CP2' || e.extra) return;
        const k = e.data + '|' + e.destino;
        (grupos.get(k) || grupos.set(k, []).get(k)).push(e);
      });
      grupos.forEach((lista, k) => {
        const f = fat.get(k) || 0;
        const tot = lista.reduce((a, e) => a + e.qtd, 0);
        const partes = lista.map(e => (tot ? e.qtd / tot : 1 / lista.length) * f);
        const inteiros = partes.map(Math.floor);
        let sobra = f - inteiros.reduce((a, b) => a + b, 0);
        partes.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (sobra > 0) { inteiros[i]++; sobra--; } });
        lista.forEach((e, i) => {
          e.qtdExpedicao = e.qtd;
          e.qtd = inteiros[i];
          e.obs = [e.obs, 'faturado ' + f + ' (expedi\u00e7\u00e3o ' + tot + ')'].filter(Boolean).join(' \u00b7 ');
        });
        fat.delete(k);
      });
      fat.forEach((f, k) => {
        if (!f) return;
        const [data, dest] = k.split('|');
        entregas.push({ extra: false, viagem: ++viagemId, data, aba: abaCp2, linha: 0, origem: 'CP2', destino: dest, estimado: false,
          tipo: tipoDestino(dest), qtd: f, frota: 'nao_inf', veiculo: '', placa: '', motorista: '', lojasTexto: dest, qtdTexto: String(f),
          obs: 'faturado sem viagem na expedi\u00e7\u00e3o', regiao: '', semViagem: true });
      });
    }
    // A aba "Nao mexer CARGA CP2" não é usada: o CP2 vem só da CP2 CARGA-N.

    // ---------- CARGA FLV ----------
    // Bloco de expedição: L=LOJA, M=FLV, N=CD, Q=PLACA, R=MOT.
    // "6+CD" com "14+4": loja 6 recebe 14 FLV e 4 CD.
    // "13-CD+17" com "8-5+5": loja 13 recebe 8 FLV e 5 CD; loja 17 recebe 5 FLV.
    // Bloco Norte (sem placa): linhas seguidas da mesma faixa de cor são UM caminhão; a linha
    // com o número na coluna T (K) ou o total na coluna PL (P) fecha o caminhão.
    // Linhas pintadas de vermelho na LOJA: carregou diferente da CARGAS GERAL, contam normalmente.
    if (abaFlv) {
      const rows = rowsPorAba[abaFlv];
      const corFlv = (cores && cores[abaFlv]) || [];
      let n = 0, vermelhas = 0;
      let grupo = null;
      let regiao = '', dataRegiao = '', diaAtual = '', vistoPlaca = false;
      const fecharGrupo = (r, i) => {
        if (!grupo) return;
        const pl = typeof r[15] === 'number' ? r[15] : null;
        if (pl !== null && grupo.total > pl) {
          alertas.push({ data: grupo.data, aba: abaFlv, linha: grupo.linhaIni, lojas: grupo.lojas.join(' / '), qtd: String(grupo.total),
            motivo: 'caminh\u00e3o FLV soma ' + grupo.total + ' paletes (FLV + CD), acima do PL ' + pl + ' (linhas ' + grupo.linhaIni + '\u2013' + (i + 1) + ')' });
        }
        grupo = null;
      };
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const data = excelDate(r[0]);
        if (!data) continue;
        // Cabeçalho de bloco: "PREVISAO FLV POR PALETES REGIAO NORTE" / "... REGIAO SUL"
        const cab = normNome(txt(r[1]));
        if (/REGIAO\s+NORTE/.test(cab)) { regiao = 'norte'; dataRegiao = data; grupo = null; continue; }
        if (data !== diaAtual) { diaAtual = data; vistoPlaca = false; }
        if (/REGIAO\s+SUL/.test(cab)) { regiao = 'sul'; dataRegiao = data; vistoPlaca = true; grupo = null; continue; }
        if (dataRegiao !== data) { regiao = ''; }
        const lojasTxt = txt(r[11]);
        if (!lojasTxt) { grupo = null; continue; }
        const fecha = typeof r[15] === 'number' || typeof r[10] === 'number';
        // Na CARGA FLV o vermelho N\u00c3O descarta: quer dizer que carregou diferente da CARGAS GERAL.
        const vermelhaFlv = ehVermelho(corFlv[i]);
        if (vermelhaFlv) vermelhas++;
        const flvTxt = txt(r[12]);
        // Na coluna PLACA do bloco Norte às vezes vai uma anotação ("CARGA DIRETO LOJA")
        const placaTxt = txt(r[16]), mot = txt(r[17]);
        const ehPlaca = RE_PLACA.test(placaTxt) || /TERC|-\s*T\s*$|^T\//i.test(placaTxt);
        const placa = ehPlaca ? placaTxt : '';
        const nota = ehPlaca ? '' : placaTxt;
        const tokens = lojasTxt.split(/\s*\+\s*/).filter(Boolean);
        const qtdTokens = flvTxt === '' ? [] : flvTxt.split(/\s*\+\s*/);
        const destinos = [], flv = [], cdExtra = [];
        let valido = true, cdPendente = 0;
        tokens.forEach((tk, k) => {
          const qt = (qtdTokens[k] || '').trim();
          if (/^CD$/i.test(tk.trim())) {
            const v = parseInt(qt, 10);
            if (isNaN(v)) return;
            if (destinos.length) cdExtra.push({ destino: destinos[destinos.length - 1], qtd: v });
            else cdPendente += v;
            return;
          }
          const [lj, marca] = tk.split(/\s*-\s*/);
          const d = normDestino(lj);
          if (!d || d.startsWith('OUTRO:')) { valido = false; return; }
          destinos.push(d);
          if (cdPendente) { cdExtra.push({ destino: d, qtd: cdPendente }); cdPendente = 0; }
          const [qF, qC] = qt.split(/\s*-\s*/);
          const vF = parseInt(qF, 10);
          flv.push(isNaN(vF) ? 0 : vF);
          const vC = parseInt(qC, 10);
          if (marca && /CD/i.test(marca) && !isNaN(vC)) cdExtra.push({ destino: d, qtd: vC });
        });
        if (!valido || !destinos.length) { if (fecha) grupo = null; continue; }
        const base = { data, aba: abaFlv, linha: i + 1, placa, motorista: mot, ...frotaDe(placa, mot),
          lojasTexto: lojasTxt, qtdTexto: flvTxt + (txt(r[13]) ? ' | CD ' + txt(r[13]) : '') };
        const semPlaca = !placa && !mot;
        // Início do bloco Sul: primeira linha com placa/motorista ou com letra na coluna K
        // (no Norte a coluna K só tem o número do caminhão).
        if (!semPlaca || (typeof r[10] === 'string' && r[10].trim() && isNaN(+r[10]))) vistoPlaca = true;
        // Região: pelo título do bloco quando existe (a partir de 01/06/2026). Sem título, o bloco
        // sem placa que abre o dia é o Norte e, da primeira linha com placa em diante, é o Sul
        // (confere com o título em 923 de 924 linhas de jun-out/2026).
        const reg = regiao || (vistoPlaca ? 'sul' : 'norte');
        base.regiao = reg;
        // Sem placa, a frota sai da região: Norte é terceiro, Sul é frota própria.
        if (reg === 'norte') { base.frota = 'terceiro'; base.veiculo = ''; }
        else if (semPlaca) { base.frota = 'propria'; base.veiculo = ''; }
        if (semPlaca) {
          if (!grupo || grupo.data !== data) { grupo = { id: ++viagemId, data, linhaIni: i + 1, total: 0, lojas: [] }; n++; }
          base.viagem = grupo.id;
        } else grupo = null;
        // Mais números que lojas (ex.: "CB4" com "7+2"): deixa a regra geral decidir
        const qF = qtdTokens.length > tokens.length ? splitQtd(flvTxt)
          : { nums: flv.some(x => x > 0) ? flv : [], incompleto: false, texto: '' };
        // Só o volume FLV. Os paletes de CD que vão junto ("-CD", coluna CD) já estão na CARGAS GERAL.
        const cdCol = splitQtd(r[13]).nums.reduce((a, x) => a + x, 0) + cdExtra.reduce((a, x) => a + x.qtd, 0);
        // Coluna CD do caminhão FLV = complemento, já contado como CD pela CARGAS GERAL.
        // No Norte (sem placa) aparece à parte (origem COMP, fora do total) só para referência.
        let extras = [];
        if (semPlaca && cdCol) {
          extras = cdExtra.map(x => ({ origem: 'COMP', extra: true, destino: x.destino, qtd: x.qtd, obs: 'complemento (coluna CD)' }));
          extras = extras.concat(distribuir(destinos, splitQtd(r[13])).out.map(o => Object.assign({ origem: 'COMP', extra: true, obs: 'complemento (coluna CD)' }, o)));
        }
        base.obs = [vermelhaFlv ? 'vermelho: carregou diferente da carga geral' : '', nota, cdCol ? (semPlaca ? 'complemento ' + cdCol + ' (coluna CD; contado como CD pela CARGAS GERAL)' : 'CD junto na carga: ' + cdCol + ' (contado pela CARGAS GERAL)') : ''].filter(Boolean).join(' \u00b7 ');
        const ok = registrar(base, destinos, { FLV: qF }, extras);
        if (semPlaca) {
          grupo.total += qF.nums.reduce((a, x) => a + x, 0) + cdCol;
          grupo.lojas.push(lojasTxt);
          if (fecha) fecharGrupo(r, i);
        } else if (ok) n++;
      }
      resumoAbas.push({ aba: abaFlv, viagens: n, ignoradas: 0, vermelhas, papel: 'Volume FLV (s\u00f3 a coluna FLV; vermelho = carregou diferente da carga geral, conta)' });
    }

    // Placa fora da lista da frota e sem marca de terceiro: só é própria se o motorista for da casa
    // (lista de motoristas ou quem dirige com frequência os veículos da lista) ou se a placa já foi
    // dirigida várias vezes por motoristas da casa (frota antiga, placa digitada errada). Senão, terceiro.
    {
      const MIN = 3;
      const viagensPor = (filtro, chave) => {
        const m = new Map();
        entregas.forEach(e => { if (!filtro(e)) return; const k = chave(e); if (!k) return; (m.get(k) || m.set(k, new Set()).get(k)).add(e.viagem); });
        return m;
      };
      const casa = new Set(FROTA.motoristas);
      viagensPor(e => !!e.veiculo, e => normNome(e.motorista)).forEach((v, k) => { if (v.size >= MIN) casa.add(k); });
      casa.delete('TERCEIRO');
      const foraLista = e => e.frota === 'propria' && !e.veiculo && RE_PLACA.test(e.placa || '');
      const placasCasa = new Set();
      viagensPor(e => foraLista(e) && casa.has(normNome(e.motorista)), e => chavePlaca(e.placa)).forEach((v, k) => { if (v.size >= MIN) placasCasa.add(k); });
      entregas.forEach(e => {
        if (foraLista(e) && !casa.has(normNome(e.motorista)) && !placasCasa.has(chavePlaca(e.placa))) e.frota = 'terceiro';
      });
    }

    entregas.sort((a, b) => a.data < b.data ? -1 : a.data > b.data ? 1 : a.viagem - b.viagem);
    alertas.sort((a, b) => a.data < b.data ? -1 : a.data > b.data ? 1 : 0);
    return { entregas, alertas, codigos, resumoAbas, veiculos: FROTA.veiculos, frotaCarregada: !!frotaCfg, abas: { abaGeral, abaCp2, abaCp2Ant, abaFlv, abaApoio } };
  }

  const api = { processar, escolherAbas, lerFrota, lerKm, KM_PADRAO, TRUCK_PADRAO, chavePlaca, splitDestinos, splitQtd, normDestino, nomeDestino, tipoDestino, ehTerceiro, distribuir, excelDate, excelTime };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Expedicao = api;
})(typeof window !== 'undefined' ? window : this);
