/* EXEMPLO · DADOS FICTÍCIOS · só para visualizar como o diário fica preenchido. */
window.DIARIO_EX = {
 "meta": {
  "versao": "exemplo",
  "atualizado_em": "22/09/2026 (fictício)",
  "conta": "EXEMPLO · dados fictícios"
 },
 "config": {
  "capital_inicial": 3000,
  "risco_por_op_pct": 1.0,
  "stop_diario_pct": 2.0,
  "stop_mensal_pct": 6.0,
  "teto_diario_pct": 2.0,
  "max_ops_dia": 3,
  "ir_pct": 20,
  "irrf_pct": 1,
  "ativos": {
   "WIN": {
    "nome": "Mini índice",
    "contrato": "WINZ26",
    "ponto": 0.2,
    "custo_contrato": 0.5
   },
   "WDO": {
    "nome": "Mini dólar",
    "contrato": "WDOZ26",
    "ponto": 10.0,
    "custo_contrato": 2.08
   }
  },
  "criterios_real": {
   "min_ops": 60,
   "aderencia_pct": 90,
   "fator_lucro": 1.3,
   "dd_max_pct": 10,
   "min_ops_por_setup": 20
  },
  "feriados": [
   "2026-11-20",
   "2026-12-24",
   "2026-12-25",
   "2026-12-31"
  ],
  "checklist": [
   "Só opero setup registrado",
   "Stop sempre enviado como ordem",
   "Parar após 2 stops seguidos",
   "Risco por operação dentro do limite (1%)"
  ]
 },
 "setups": [
  {
   "id": "S1",
   "nome": "Varredura + CHoCH + retorno",
   "status": "em_teste",
   "resumo": "Reversão: o preço varre liquidez (PDH/PDL, EQH/EQL, extremo da abertura ou zona HTF), perde a força, dá CHoCH no 5min com displacement e retorna ao FVG/OB. Stop além do extremo da varredura. Alvo: liquidez interna e depois o outro lado do range."
  },
  {
   "id": "S2",
   "nome": "BOS + pullback em OB/FVG",
   "status": "em_teste",
   "resumo": "Continuação a favor do viés HTF: BOS no 5min, pullback ao OB/FVG que originou o movimento, em desconto (compra) ou premium (venda). Stop além da zona. Alvo: topo/fundo anterior e depois a zona HTF."
  },
  {
   "id": "S3",
   "nome": "Faixa de abertura (09:00–09:30)",
   "status": "em_teste",
   "resumo": "Rompimento da faixa de abertura com reteste da borda, ou falso rompimento que volta para dentro da faixa. Stop do outro lado do reteste (ou além do pavio da varredura). Alvo: múltiplos da faixa ou zona HTF."
  }
 ],
 "agenda": [
  {
   "data": "2026-11-04",
   "hora_brt": "18:30",
   "evento": "Decisão do Copom (Selic atual 13,75%), depois do fechamento",
   "peso": "Alto"
  },
  {
   "data": "2026-11-05",
   "hora_brt": "09:00",
   "evento": "Produção industrial (IBGE, set)",
   "peso": "Médio"
  },
  {
   "data": "2026-11-05",
   "hora_brt": "10:30",
   "evento": "Pedidos de seguro-desemprego (EUA)",
   "peso": "Médio"
  },
  {
   "data": "2026-11-06",
   "hora_brt": "10:30",
   "evento": "Payroll dos EUA (out)",
   "peso": "Alto"
  },
  {
   "data": "2026-11-09",
   "hora_brt": "08:30",
   "evento": "Boletim Focus (BCB)",
   "peso": "Médio"
  },
  {
   "data": "2026-11-10",
   "hora_brt": "08:00",
   "evento": "Ata do Copom",
   "peso": "Alto"
  },
  {
   "data": "2026-11-10",
   "hora_brt": "10:30",
   "evento": "CPI dos EUA (out)",
   "peso": "Alto"
  },
  {
   "data": "2026-11-12",
   "hora_brt": "09:00",
   "evento": "IPCA (out) · conferir data no IBGE",
   "peso": "Alto"
  },
  {
   "data": "2026-11-13",
   "hora_brt": "09:00",
   "evento": "Vendas no varejo (IBGE)",
   "peso": "Médio"
  },
  {
   "data": "2026-11-13",
   "hora_brt": "10:30",
   "evento": "PPI dos EUA",
   "peso": "Médio"
  },
  {
   "data": "2026-11-17",
   "hora_brt": "09:00",
   "evento": "IBC-Br (set)",
   "peso": "Baixo"
  },
  {
   "data": "2026-11-18",
   "hora_brt": "16:00",
   "evento": "Ata do FOMC (reunião de 27–28/out)",
   "peso": "Médio"
  },
  {
   "data": "2026-11-20",
   "hora_brt": null,
   "evento": "B3 FECHADA (Consciência Negra)",
   "peso": null
  },
  {
   "data": "2026-11-26",
   "hora_brt": "09:00",
   "evento": "IPCA-15 (nov) · EUA em Thanksgiving: liquidez menor",
   "peso": "Médio"
  },
  {
   "data": "2026-11-27",
   "hora_brt": "08:00",
   "evento": "IGP-M (nov) · EUA com pregão encurtado",
   "peso": "Baixo"
  },
  {
   "data": "2026-11-30",
   "hora_brt": null,
   "evento": "Rolar o WDO: WDOZ26 vence em 01/12, usar WDOF27",
   "peso": null
  },
  {
   "data": "2026-12-01",
   "hora_brt": null,
   "evento": "Vencimento do WDOZ26",
   "peso": null
  },
  {
   "data": "2026-12-04",
   "hora_brt": "10:30",
   "evento": "Payroll dos EUA (nov)",
   "peso": "Alto"
  },
  {
   "data": "2026-12-09",
   "hora_brt": "16:00",
   "evento": "Decisão do FOMC (14:00 ET)",
   "peso": "Alto"
  },
  {
   "data": "2026-12-09",
   "hora_brt": "18:30",
   "evento": "Decisão do Copom, depois do fechamento",
   "peso": "Alto"
  },
  {
   "data": "2026-12-10",
   "hora_brt": "10:30",
   "evento": "CPI dos EUA (nov)",
   "peso": "Alto"
  },
  {
   "data": "2026-12-15",
   "hora_brt": "08:00",
   "evento": "Ata do Copom (prevista)",
   "peso": "Médio"
  },
  {
   "data": "2026-12-16",
   "hora_brt": null,
   "evento": "Vencimento do WINZ26: usar WING27",
   "peso": null
  },
  {
   "data": "2026-12-24",
   "hora_brt": null,
   "evento": "B3 FECHADA (Véspera de Natal)",
   "peso": null
  },
  {
   "data": "2026-12-25",
   "hora_brt": null,
   "evento": "B3 FECHADA (Natal)",
   "peso": null
  },
  {
   "data": "2026-12-30",
   "hora_brt": "16:00",
   "evento": "Ata do FOMC de dezembro (prevista)",
   "peso": "Médio"
  },
  {
   "data": "2026-12-31",
   "hora_brt": null,
   "evento": "B3 FECHADA (Véspera de Ano Novo)",
   "peso": null
  }
 ],
 "dias": [
  {
   "data": "2026-09-01",
   "vies": "COMPRA",
   "confianca": "média",
   "invalidacao": "Fechamento 5min abaixo do último fundo (exemplo)",
   "resumo_pre": "**Exemplo.** Cenário externo misto; zonas HTF marcadas; atenção à abertura de Nova York.",
   "plano": "- Zona de interesse: discount do range\n- Setups candidatos: S1 e S2\n- Evitar entrar 5 min antes de dados",
   "resultado_vies": "errou"
  },
  {
   "data": "2026-09-02",
   "vies": "COMPRA",
   "confianca": "alta",
   "invalidacao": "Fechamento 5min abaixo do último fundo (exemplo)",
   "resumo_pre": "**Exemplo.** Cenário externo misto; zonas HTF marcadas; atenção à abertura de Nova York.",
   "plano": "- Zona de interesse: discount do range\n- Setups candidatos: S1 e S2\n- Evitar entrar 5 min antes de dados",
   "resultado_vies": "acertou"
  },
  {
   "data": "2026-09-03",
   "vies": "COMPRA",
   "confianca": "média",
   "invalidacao": "Fechamento 5min abaixo do último fundo (exemplo)",
   "resumo_pre": "**Exemplo.** Cenário externo misto; zonas HTF marcadas; atenção à abertura de Nova York.",
   "plano": "- Zona de interesse: discount do range\n- Setups candidatos: S1 e S2\n- Evitar entrar 5 min antes de dados",
   "resultado_vies": "acertou"
  },
  {
   "data": "2026-09-04",
   "vies": "COMPRA",
   "confianca": "alta",
   "invalidacao": "Fechamento 5min abaixo do último fundo (exemplo)",
   "resumo_pre": "**Exemplo.** Cenário externo misto; zonas HTF marcadas; atenção à abertura de Nova York.",
   "plano": "- Zona de interesse: discount do range\n- Setups candidatos: S1 e S2\n- Evitar entrar 5 min antes de dados",
   "resultado_vies": "acertou"
  },
  {
   "data": "2026-09-08",
   "vies": "COMPRA",
   "confianca": "média",
   "invalidacao": "Fechamento 5min abaixo do último fundo (exemplo)",
   "resumo_pre": "**Exemplo.** Cenário externo misto; zonas HTF marcadas; atenção à abertura de Nova York.",
   "plano": "- Zona de interesse: discount do range\n- Setups candidatos: S1 e S2\n- Evitar entrar 5 min antes de dados",
   "resultado_vies": "parcial",
   "sem_operacao_motivo": "Sem setup válido"
  },
  {
   "data": "2026-09-09",
   "vies": "COMPRA",
   "confianca": "média",
   "invalidacao": "Fechamento 5min abaixo do último fundo (exemplo)",
   "resumo_pre": "**Exemplo.** Cenário externo misto; zonas HTF marcadas; atenção à abertura de Nova York.",
   "plano": "- Zona de interesse: discount do range\n- Setups candidatos: S1 e S2\n- Evitar entrar 5 min antes de dados",
   "resultado_vies": "errou"
  },
  {
   "data": "2026-09-10",
   "vies": "VENDA",
   "confianca": "média",
   "invalidacao": "Fechamento 5min abaixo do último fundo (exemplo)",
   "resumo_pre": "**Exemplo.** Cenário externo misto; zonas HTF marcadas; atenção à abertura de Nova York.",
   "plano": "- Zona de interesse: discount do range\n- Setups candidatos: S1 e S2\n- Evitar entrar 5 min antes de dados",
   "resultado_vies": "acertou"
  },
  {
   "data": "2026-09-11",
   "vies": "VENDA",
   "confianca": "alta",
   "invalidacao": "Fechamento 5min abaixo do último fundo (exemplo)",
   "resumo_pre": "**Exemplo.** Cenário externo misto; zonas HTF marcadas; atenção à abertura de Nova York.",
   "plano": "- Zona de interesse: discount do range\n- Setups candidatos: S1 e S2\n- Evitar entrar 5 min antes de dados",
   "resultado_vies": "acertou"
  },
  {
   "data": "2026-09-14",
   "vies": "COMPRA",
   "confianca": "baixa",
   "invalidacao": "Fechamento 5min abaixo do último fundo (exemplo)",
   "resumo_pre": "**Exemplo.** Cenário externo misto; zonas HTF marcadas; atenção à abertura de Nova York.",
   "plano": "- Zona de interesse: discount do range\n- Setups candidatos: S1 e S2\n- Evitar entrar 5 min antes de dados",
   "resultado_vies": "errou"
  },
  {
   "data": "2026-09-15",
   "vies": "VENDA",
   "confianca": "alta",
   "invalidacao": "Fechamento 5min abaixo do último fundo (exemplo)",
   "resumo_pre": "**Exemplo.** Cenário externo misto; zonas HTF marcadas; atenção à abertura de Nova York.",
   "plano": "- Zona de interesse: discount do range\n- Setups candidatos: S1 e S2\n- Evitar entrar 5 min antes de dados",
   "resultado_vies": "acertou"
  },
  {
   "data": "2026-09-16",
   "vies": "INDECISAO",
   "confianca": "baixa",
   "invalidacao": "Fechamento 5min abaixo do último fundo (exemplo)",
   "resumo_pre": "**Exemplo.** Cenário externo misto; zonas HTF marcadas; atenção à abertura de Nova York.",
   "plano": "- Zona de interesse: discount do range\n- Setups candidatos: S1 e S2\n- Evitar entrar 5 min antes de dados",
   "resultado_vies": "n/a",
   "sem_operacao_motivo": "Sem setup válido"
  },
  {
   "data": "2026-09-17",
   "vies": "COMPRA",
   "confianca": "baixa",
   "invalidacao": "Fechamento 5min abaixo do último fundo (exemplo)",
   "resumo_pre": "**Exemplo.** Cenário externo misto; zonas HTF marcadas; atenção à abertura de Nova York.",
   "plano": "- Zona de interesse: discount do range\n- Setups candidatos: S1 e S2\n- Evitar entrar 5 min antes de dados",
   "resultado_vies": "errou"
  },
  {
   "data": "2026-09-18",
   "vies": "COMPRA",
   "confianca": "média",
   "invalidacao": "Fechamento 5min abaixo do último fundo (exemplo)",
   "resumo_pre": "**Exemplo.** Cenário externo misto; zonas HTF marcadas; atenção à abertura de Nova York.",
   "plano": "- Zona de interesse: discount do range\n- Setups candidatos: S1 e S2\n- Evitar entrar 5 min antes de dados",
   "resultado_vies": "parcial"
  },
  {
   "data": "2026-09-21",
   "vies": "COMPRA",
   "confianca": "baixa",
   "invalidacao": "Fechamento 5min abaixo do último fundo (exemplo)",
   "resumo_pre": "**Exemplo.** Cenário externo misto; zonas HTF marcadas; atenção à abertura de Nova York.",
   "plano": "- Zona de interesse: discount do range\n- Setups candidatos: S1 e S2\n- Evitar entrar 5 min antes de dados",
   "resultado_vies": "errou"
  },
  {
   "data": "2026-09-22",
   "vies": "COMPRA",
   "confianca": "alta",
   "invalidacao": "Fechamento 5min abaixo do último fundo (exemplo)",
   "resumo_pre": "**Exemplo.** Cenário externo misto; zonas HTF marcadas; atenção à abertura de Nova York.",
   "plano": "- Zona de interesse: discount do range\n- Setups candidatos: S1 e S2\n- Evitar entrar 5 min antes de dados",
   "resultado_vies": "acertou",
   "zonas": [
    {
     "ativo": "WIN",
     "preco": 144500,
     "tipo": "topo",
     "forca": "forte",
     "htf": true
    },
    {
     "ativo": "WIN",
     "preco": 143200,
     "tipo": "topo",
     "forca": "medio",
     "htf": false
    },
    {
     "ativo": "WIN",
     "preco": 141000,
     "tipo": "fundo",
     "forca": "forte",
     "htf": true
    },
    {
     "ativo": "WIN",
     "preco": 139800,
     "tipo": "fundo",
     "forca": "medio",
     "htf": true
    },
    {
     "ativo": "WDO",
     "preco": 5400,
     "tipo": "topo",
     "forca": "forte",
     "htf": true
    },
    {
     "ativo": "WDO",
     "preco": 5360,
     "tipo": "topo",
     "forca": "fraco",
     "htf": false
    },
    {
     "ativo": "WDO",
     "preco": 5300,
     "tipo": "fundo",
     "forca": "forte",
     "htf": false
    },
    {
     "ativo": "WDO",
     "preco": 5260,
     "tipo": "fundo",
     "forca": "medio",
     "htf": true
    }
   ],
   "pre_texto": "## Cenário\n**Exemplo fictício.** Futuros de NY firmes e dólar global mais fraco.\n- Brasil: juros futuros em queda\n- Agenda: nada de peso antes das 11:30 BRT\n\n## Plano\nBuscar S2 a favor do viés; S1 apenas em varredura clara.",
   "cenarios": {
    "ativo": "WIN",
    "referencia": 142100,
    "faixa": { "de": 141800, "ate": 142400, "rotulo": "faixa de abertura (exemplo)" },
    "base": {   /* FICTÍCIO: candles de 5 min do pregão anterior, gerados por conta (09:00–18:25), sem relação com mercado real */
     "data": "2026-09-21", "ativo": "WIN", "origem": "estudo",
     "m5": (function () {
      var velas = [], ant = 141700, N = 113;
      for (var i = 0; i <= N; i++) {
       var c = Math.round(141700 + 400 * (i / N) + 700 * Math.sin(i / 7) * (1 - i / N));   // termina em 142.100, a referência do dia
       var o = ant;
       velas.push([540 + 5 * i, o, Math.max(o, c) + 25 + Math.round(Math.abs(Math.sin(i * 1.7)) * 30), Math.min(o, c) - 25 - Math.round(Math.abs(Math.cos(i * 1.3)) * 30), c]);
       ant = c;
      }
      return velas;
     })()
    },
    "lista": [
     {
      "id": "alta", "nome": "Alta", "direcao": "alta", "peso": "principal",
      "condicao": "2 fechamentos 5min acima de 142.400 sem retorno",
      "nivel_condicao": 142400,
      "entrada": "S2 no retorno ao topo da faixa (exemplo)",
      "projecao": {
       "passos": [
        { "t": 550, "preco": 142000, "tipo": "varredura", "texto": "varre 142.000 e devolve" },
        { "t": 565, "preco": 142250, "tipo": "choch", "texto": "ChoCh no 5min" },
        { "t": 580, "preco": 142450, "tipo": "bos", "texto": "fecha acima de 142.400" },
        { "t": 595, "preco": 142340, "tipo": "retorno", "texto": "retorno ao OB" },
        { "t": 600, "preco": 142370, "tipo": "entrada", "texto": "S2 no OB" },
        { "t": 660, "preco": 143200, "tipo": "alvo", "texto": "alvo 1" }
       ],
       "zonas": [
        { "t1": 585, "t2": 615, "de": 142300, "ate": 142400, "tipo": "ob_demanda", "texto": "OB" },
        { "t1": 570, "t2": 590, "de": 142400, "ate": 142480, "tipo": "fvg", "texto": "FVG" }
       ]
      },
      "alvos": [{ "preco": 143200, "rotulo": "+800 pts · R$ 160" }, { "preco": 144500, "rotulo": "+2.100 pts · R$ 420" }],
      "invalida": { "preco": 141800, "texto": "fechamento 5min abaixo de 141.800" }
     },
     {
      "id": "baixa", "nome": "Baixa", "direcao": "baixa", "peso": "improvavel",
      "condicao": "2 fechamentos 5min abaixo de 141.800 sem recuperar",
      "nivel_condicao": 141800,
      "entrada": "S1 se varrer o fundo e devolver (exemplo)",
      "projecao": {
       "passos": [
        { "t": 550, "preco": 142400, "tipo": "varredura", "texto": "varre 142.400 e devolve" },
        { "t": 565, "preco": 142000, "tipo": "choch", "texto": "ChoCh no 5min" },
        { "t": 580, "preco": 141750, "tipo": "bos", "texto": "fecha abaixo de 141.800" },
        { "t": 595, "preco": 141890, "tipo": "retorno", "texto": "retorno ao OB" },
        { "t": 600, "preco": 141860, "tipo": "entrada", "texto": "S1 no retorno" },
        { "t": 660, "preco": 141000, "tipo": "alvo", "texto": "alvo 1" }
       ],
       "zonas": [
        { "t1": 585, "t2": 615, "de": 141850, "ate": 141950, "tipo": "ob_oferta", "texto": "OB" }
       ]
      },
      "alvos": [{ "preco": 141000, "rotulo": "−800 pts · R$ 160" }, { "preco": 139800, "rotulo": "−2.000 pts · R$ 400" }],
      "invalida": { "preco": 142400, "texto": "fechamento 5min acima de 142.400" }
     },
     {
      "id": "indefinido", "nome": "Indefinido", "direcao": "neutro",
      "condicao": "esperar 2 velas de 5min fechadas dentro da faixa",
      "nivel_condicao": 141800,
      "entrada": "só retorno com gatilho (exemplo)",
      "alvos": [{ "preco": 142400, "rotulo": "topo da faixa" }]
     }
    ]
   }
  }
 ],
 "operacoes": [
  {
   "id": "ex01",
   "data": "2026-09-01",
   "ativo": "WIN",
   "direcao": "COMPRA",
   "setup": "nenhum",
   "hora_entrada": "09:00",
   "hora_saida": "09:25",
   "preco_entrada": 141900,
   "stop_inicial": 141780,
   "alvos": [
    142080,
    142260
   ],
   "preco_saida": 142120,
   "contratos": 1,
   "motivos_entrada": [
    "Entrada por impulso, sem checklist"
   ],
   "motivo_saida": "Alvo atingido",
   "contexto_htf": "Exemplo: viés compra no 60min",
   "estado_emocional": 4,
   "erros": [
    "entrada sem setup"
   ],
   "nota_execucao": "C",
   "prints": [
    {
     "arquivo": "prints/2026-09-01/0900_WIN_entrada.png",
     "legenda": "Entrada WIN 09:00"
    },
    {
     "arquivo": "prints/2026-09-01/0925_WIN_saida.png",
     "legenda": "Saída 09:25"
    }
   ],
   "obs": "Registro fictício de exemplo.",
   "seguiu_regras": false
  },
  {
   "id": "ex02",
   "data": "2026-09-01",
   "ativo": "WIN",
   "direcao": "COMPRA",
   "setup": "S3",
   "hora_entrada": "09:15",
   "hora_saida": "09:40",
   "preco_entrada": 143140,
   "stop_inicial": 142990,
   "alvos": [
    143365,
    143590
   ],
   "preco_saida": 142990,
   "contratos": 1,
   "motivos_entrada": [
    "Faixa 09:00–09:30 definida",
    "Fechamento 5min fora da faixa",
    "Reteste da borda sem voltar para dentro"
   ],
   "motivo_saida": "Stop atingido",
   "contexto_htf": "Exemplo: viés compra no 60min",
   "estado_emocional": 5,
   "erros": [],
   "nota_execucao": "B",
   "prints": [
    {
     "arquivo": "prints/2026-09-01/0915_WIN_entrada.png",
     "legenda": "Entrada WIN 09:15"
    },
    {
     "arquivo": "prints/2026-09-01/0940_WIN_saida.png",
     "legenda": "Saída 09:40"
    }
   ],
   "obs": "Registro fictício de exemplo."
  },
  {
   "id": "ex03",
   "data": "2026-09-02",
   "ativo": "WDO",
   "direcao": "COMPRA",
   "setup": "S3",
   "hora_entrada": "17:25",
   "hora_saida": "17:50",
   "preco_entrada": 5331.5,
   "stop_inicial": 5328.5,
   "alvos": [
    5336.0,
    5340.5
   ],
   "preco_saida": 5328.5,
   "contratos": 1,
   "motivos_entrada": [
    "Faixa 09:00–09:30 definida",
    "Fechamento 5min fora da faixa",
    "Reteste da borda sem voltar para dentro"
   ],
   "motivo_saida": "Stop atingido",
   "contexto_htf": "Exemplo: viés compra no 60min",
   "estado_emocional": 2,
   "erros": [],
   "nota_execucao": "B",
   "prints": [
    {
     "arquivo": "prints/2026-09-02/1725_WDO_entrada.png",
     "legenda": "Entrada WDO 17:25"
    },
    {
     "arquivo": "prints/2026-09-02/1750_WDO_saida.png",
     "legenda": "Saída 17:50"
    }
   ],
   "obs": "Registro fictício de exemplo."
  },
  {
   "id": "ex04",
   "data": "2026-09-02",
   "ativo": "WIN",
   "direcao": "COMPRA",
   "setup": "S2",
   "hora_entrada": "15:50",
   "hora_saida": "16:15",
   "preco_entrada": 142220,
   "stop_inicial": 142070,
   "alvos": [
    142445,
    142670
   ],
   "preco_saida": 142635,
   "contratos": 1,
   "motivos_entrada": [
    "BOS no 5min a favor do viés",
    "Pullback ao OB que originou o BOS",
    "Preço em desconto do range"
   ],
   "motivo_saida": "Alvo atingido",
   "contexto_htf": "Exemplo: viés compra no 60min",
   "estado_emocional": 3,
   "erros": [],
   "nota_execucao": "A",
   "prints": [
    {
     "arquivo": "prints/2026-09-02/1550_WIN_entrada.png",
     "legenda": "Entrada WIN 15:50"
    },
    {
     "arquivo": "prints/2026-09-02/1615_WIN_saida.png",
     "legenda": "Saída 16:15"
    }
   ],
   "obs": "Registro fictício de exemplo."
  },
  {
   "id": "ex05",
   "data": "2026-09-02",
   "ativo": "WIN",
   "direcao": "COMPRA",
   "setup": "S2",
   "hora_entrada": "11:10",
   "hora_saida": "11:35",
   "preco_entrada": 142480,
   "stop_inicial": 142330,
   "alvos": [
    142705,
    142930
   ],
   "preco_saida": 142870,
   "contratos": 1,
   "motivos_entrada": [
    "BOS no 5min a favor do viés",
    "Pullback ao OB que originou o BOS",
    "Preço em desconto do range"
   ],
   "motivo_saida": "Alvo atingido",
   "contexto_htf": "Exemplo: viés compra no 60min",
   "estado_emocional": 2,
   "erros": [
    "entrada antecipada"
   ],
   "nota_execucao": "C",
   "prints": [
    {
     "arquivo": "prints/2026-09-02/1110_WIN_entrada.png",
     "legenda": "Entrada WIN 11:10"
    },
    {
     "arquivo": "prints/2026-09-02/1135_WIN_saida.png",
     "legenda": "Saída 11:35"
    }
   ],
   "obs": "Registro fictício de exemplo."
  },
  {
   "id": "ex06",
   "data": "2026-09-03",
   "ativo": "WIN",
   "direcao": "VENDA",
   "setup": "S2",
   "hora_entrada": "17:15",
   "hora_saida": "17:40",
   "preco_entrada": 141780,
   "stop_inicial": 141890,
   "alvos": [
    141615,
    141450
   ],
   "preco_saida": 141595,
   "contratos": 1,
   "motivos_entrada": [
    "BOS no 5min a favor do viés",
    "Pullback ao OB que originou o BOS",
    "Preço em desconto do range"
   ],
   "motivo_saida": "Alvo atingido",
   "contexto_htf": "Exemplo: viés compra no 60min",
   "estado_emocional": 4,
   "erros": [
    "saída precoce"
   ],
   "nota_execucao": "C",
   "prints": [],
   "obs": "Registro fictício de exemplo."
  },
  {
   "id": "ex07",
   "data": "2026-09-03",
   "ativo": "WIN",
   "direcao": "COMPRA",
   "setup": "S3",
   "hora_entrada": "11:15",
   "hora_saida": "11:40",
   "preco_entrada": 141980,
   "stop_inicial": 141840,
   "alvos": [
    142190,
    142400
   ],
   "preco_saida": 141840,
   "contratos": 1,
   "motivos_entrada": [
    "Faixa 09:00–09:30 definida",
    "Fechamento 5min fora da faixa",
    "Reteste da borda sem voltar para dentro"
   ],
   "motivo_saida": "Stop atingido",
   "contexto_htf": "Exemplo: viés compra no 60min",
   "estado_emocional": 5,
   "erros": [],
   "nota_execucao": "B",
   "prints": [
    {
     "arquivo": "prints/2026-09-03/1115_WIN_entrada.png",
     "legenda": "Entrada WIN 11:15"
    },
    {
     "arquivo": "prints/2026-09-03/1140_WIN_saida.png",
     "legenda": "Saída 11:40"
    }
   ],
   "obs": "Registro fictício de exemplo."
  },
  {
   "id": "ex08",
   "data": "2026-09-04",
   "ativo": "WIN",
   "direcao": "COMPRA",
   "setup": "S2",
   "hora_entrada": "16:40",
   "hora_saida": "17:05",
   "preco_entrada": 141800,
   "stop_inicial": 141670,
   "alvos": [
    141995,
    142190
   ],
   "preco_saida": 141670,
   "contratos": 1,
   "motivos_entrada": [
    "BOS no 5min a favor do viés",
    "Pullback ao OB que originou o BOS",
    "Preço em desconto do range"
   ],
   "motivo_saida": "Stop atingido",
   "contexto_htf": "Exemplo: viés compra no 60min",
   "estado_emocional": 4,
   "erros": [],
   "nota_execucao": "B",
   "prints": [],
   "obs": "Registro fictício de exemplo."
  },
  {
   "id": "ex09",
   "data": "2026-09-04",
   "ativo": "WIN",
   "direcao": "COMPRA",
   "setup": "S2",
   "hora_entrada": "14:50",
   "hora_saida": "15:15",
   "preco_entrada": 143100,
   "stop_inicial": 142950,
   "alvos": [
    143325,
    143550
   ],
   "preco_saida": 143425,
   "contratos": 1,
   "motivos_entrada": [
    "BOS no 5min a favor do viés",
    "Pullback ao OB que originou o BOS",
    "Preço em desconto do range"
   ],
   "motivo_saida": "Alvo atingido",
   "contexto_htf": "Exemplo: viés compra no 60min",
   "estado_emocional": 4,
   "erros": [
    "operou em notícia"
   ],
   "nota_execucao": "C",
   "prints": [
    {
     "arquivo": "prints/2026-09-04/1450_WIN_entrada.png",
     "legenda": "Entrada WIN 14:50"
    },
    {
     "arquivo": "prints/2026-09-04/1515_WIN_saida.png",
     "legenda": "Saída 15:15"
    }
   ],
   "obs": "Registro fictício de exemplo.",
   "seguiu_regras": false
  },
  {
   "id": "ex10",
   "data": "2026-09-09",
   "ativo": "WIN",
   "direcao": "COMPRA",
   "setup": "S2",
   "hora_entrada": "09:55",
   "hora_saida": "10:20",
   "preco_entrada": 142340,
   "stop_inicial": 142190,
   "alvos": [
    142565,
    142790
   ],
   "preco_saida": 142690,
   "contratos": 1,
   "motivos_entrada": [
    "BOS no 5min a favor do viés",
    "Pullback ao OB que originou o BOS",
    "Preço em desconto do range"
   ],
   "motivo_saida": "Alvo atingido",
   "contexto_htf": "Exemplo: viés compra no 60min",
   "estado_emocional": 2,
   "erros": [],
   "nota_execucao": "A",
   "prints": [],
   "obs": "Registro fictício de exemplo."
  },
  {
   "id": "ex11",
   "data": "2026-09-09",
   "ativo": "WIN",
   "direcao": "VENDA",
   "setup": "S1",
   "hora_entrada": "10:25",
   "hora_saida": "10:50",
   "preco_entrada": 142420,
   "stop_inicial": 142520,
   "alvos": [
    142270,
    142120
   ],
   "preco_saida": 142520,
   "contratos": 1,
   "motivos_entrada": [
    "Varreu PDL e fechou de volta dentro",
    "CHoCH no 5min com displacement",
    "Retorno ao FVG em desconto"
   ],
   "motivo_saida": "Stop atingido",
   "contexto_htf": "Exemplo: viés compra no 60min",
   "estado_emocional": 2,
   "erros": [],
   "nota_execucao": "B",
   "prints": [
    {
     "arquivo": "prints/2026-09-09/1025_WIN_entrada.png",
     "legenda": "Entrada WIN 10:25"
    },
    {
     "arquivo": "prints/2026-09-09/1050_WIN_saida.png",
     "legenda": "Saída 10:50"
    }
   ],
   "obs": "Registro fictício de exemplo."
  },
  {
   "id": "ex12",
   "data": "2026-09-10",
   "ativo": "WIN",
   "direcao": "VENDA",
   "setup": "S2",
   "hora_entrada": "11:55",
   "hora_saida": "12:20",
   "preco_entrada": 142820,
   "stop_inicial": 142950,
   "alvos": [
    142625,
    142430
   ],
   "preco_saida": 142950,
   "contratos": 1,
   "motivos_entrada": [
    "BOS no 5min a favor do viés",
    "Pullback ao OB que originou o BOS",
    "Preço em desconto do range"
   ],
   "motivo_saida": "Stop atingido",
   "contexto_htf": "Exemplo: viés venda no 60min",
   "estado_emocional": 4,
   "erros": [],
   "nota_execucao": "B",
   "prints": [
    {
     "arquivo": "prints/2026-09-10/1155_WIN_entrada.png",
     "legenda": "Entrada WIN 11:55"
    },
    {
     "arquivo": "prints/2026-09-10/1220_WIN_saida.png",
     "legenda": "Saída 12:20"
    }
   ],
   "obs": "Registro fictício de exemplo."
  },
  {
   "id": "ex13",
   "data": "2026-09-11",
   "ativo": "WIN",
   "direcao": "VENDA",
   "setup": "S2",
   "hora_entrada": "10:20",
   "hora_saida": "10:45",
   "preco_entrada": 142220,
   "stop_inicial": 142370,
   "alvos": [
    141995,
    141770
   ],
   "preco_saida": 141810,
   "contratos": 1,
   "motivos_entrada": [
    "BOS no 5min a favor do viés",
    "Pullback ao OB que originou o BOS",
    "Preço em desconto do range"
   ],
   "motivo_saida": "Alvo atingido",
   "contexto_htf": "Exemplo: viés venda no 60min",
   "estado_emocional": 3,
   "erros": [],
   "nota_execucao": "A",
   "prints": [
    {
     "arquivo": "prints/2026-09-11/1020_WIN_entrada.png",
     "legenda": "Entrada WIN 10:20"
    },
    {
     "arquivo": "prints/2026-09-11/1045_WIN_saida.png",
     "legenda": "Saída 10:45"
    }
   ],
   "obs": "Registro fictício de exemplo."
  },
  {
   "id": "ex14",
   "data": "2026-09-11",
   "ativo": "WIN",
   "direcao": "COMPRA",
   "setup": "nenhum",
   "hora_entrada": "09:30",
   "hora_saida": "10:55",
   "preco_entrada": 143240,
   "stop_inicial": 143100,
   "alvos": [
    143450,
    143660
   ],
   "preco_saida": 143100,
   "contratos": 1,
   "motivos_entrada": [
    "Entrada por impulso, sem checklist"
   ],
   "motivo_saida": "Stop atingido",
   "contexto_htf": "Exemplo: viés venda no 60min",
   "estado_emocional": 3,
   "erros": [
    "operou em notícia",
    "entrada sem setup"
   ],
   "nota_execucao": "C",
   "prints": [
    {
     "arquivo": "prints/2026-09-11/0930_WIN_entrada.png",
     "legenda": "Entrada WIN 09:30"
    },
    {
     "arquivo": "prints/2026-09-11/1055_WIN_saida.png",
     "legenda": "Saída 10:55"
    }
   ],
   "obs": "Registro fictício de exemplo.",
   "seguiu_regras": false
  },
  {
   "id": "ex15",
   "data": "2026-09-14",
   "ativo": "WIN",
   "direcao": "COMPRA",
   "setup": "S2",
   "hora_entrada": "09:30",
   "hora_saida": "10:55",
   "preco_entrada": 142080,
   "stop_inicial": 141960,
   "alvos": [
    142260,
    142440
   ],
   "preco_saida": 141960,
   "contratos": 1,
   "motivos_entrada": [
    "BOS no 5min a favor do viés",
    "Pullback ao OB que originou o BOS",
    "Preço em desconto do range"
   ],
   "motivo_saida": "Stop atingido",
   "contexto_htf": "Exemplo: viés compra no 60min",
   "estado_emocional": 5,
   "erros": [],
   "nota_execucao": "B",
   "prints": [
    {
     "arquivo": "prints/2026-09-14/0930_WIN_entrada.png",
     "legenda": "Entrada WIN 09:30"
    },
    {
     "arquivo": "prints/2026-09-14/1055_WIN_saida.png",
     "legenda": "Saída 10:55"
    }
   ],
   "obs": "Registro fictício de exemplo."
  },
  {
   "id": "ex16",
   "data": "2026-09-14",
   "ativo": "WDO",
   "direcao": "COMPRA",
   "setup": "S1",
   "hora_entrada": "09:30",
   "hora_saida": "10:55",
   "preco_entrada": 5335.0,
   "stop_inicial": 5332.0,
   "alvos": [
    5339.5,
    5344.0
   ],
   "preco_saida": 5328.5,
   "contratos": 1,
   "motivos_entrada": [
    "Varreu PDL e fechou de volta dentro",
    "CHoCH no 5min com displacement",
    "Retorno ao FVG em desconto"
   ],
   "motivo_saida": "Stop atingido (stop movido: perda maior que o planejado)",
   "contexto_htf": "Exemplo: viés compra no 60min",
   "estado_emocional": 4,
   "erros": [
    "stop movido"
   ],
   "nota_execucao": "C",
   "prints": [
    {
     "arquivo": "prints/2026-09-14/0930_WDO_entrada.png",
     "legenda": "Entrada WDO 09:30"
    },
    {
     "arquivo": "prints/2026-09-14/1055_WDO_saida.png",
     "legenda": "Saída 10:55"
    }
   ],
   "obs": "Registro fictício de exemplo.",
   "seguiu_regras": false
  },
  {
   "id": "ex17",
   "data": "2026-09-14",
   "ativo": "WIN",
   "direcao": "COMPRA",
   "setup": "S3",
   "hora_entrada": "09:55",
   "hora_saida": "10:20",
   "preco_entrada": 143140,
   "stop_inicial": 143040,
   "alvos": [
    143290,
    143440
   ],
   "preco_saida": 143040,
   "contratos": 1,
   "motivos_entrada": [
    "Faixa 09:00–09:30 definida",
    "Fechamento 5min fora da faixa",
    "Reteste da borda sem voltar para dentro"
   ],
   "motivo_saida": "Stop atingido",
   "contexto_htf": "Exemplo: viés compra no 60min",
   "estado_emocional": 2,
   "erros": [],
   "nota_execucao": "B",
   "prints": [
    {
     "arquivo": "prints/2026-09-14/0955_WIN_entrada.png",
     "legenda": "Entrada WIN 09:55"
    },
    {
     "arquivo": "prints/2026-09-14/1020_WIN_saida.png",
     "legenda": "Saída 10:20"
    }
   ],
   "obs": "Registro fictício de exemplo."
  },
  {
   "id": "ex18",
   "data": "2026-09-15",
   "ativo": "WDO",
   "direcao": "VENDA",
   "setup": "nenhum",
   "hora_entrada": "10:15",
   "hora_saida": "10:40",
   "preco_entrada": 5323.5,
   "stop_inicial": 5325.5,
   "alvos": [
    5320.5,
    5317.5
   ],
   "preco_saida": 5328.0,
   "contratos": 1,
   "motivos_entrada": [
    "Entrada por impulso, sem checklist"
   ],
   "motivo_saida": "Stop atingido (stop movido: perda maior que o planejado)",
   "contexto_htf": "Exemplo: viés venda no 60min",
   "estado_emocional": 2,
   "erros": [
    "stop movido",
    "entrada sem setup"
   ],
   "nota_execucao": "C",
   "prints": [
    {
     "arquivo": "prints/2026-09-15/1015_WDO_entrada.png",
     "legenda": "Entrada WDO 10:15"
    },
    {
     "arquivo": "prints/2026-09-15/1040_WDO_saida.png",
     "legenda": "Saída 10:40"
    }
   ],
   "obs": "Registro fictício de exemplo.",
   "seguiu_regras": false
  },
  {
   "id": "ex19",
   "data": "2026-09-15",
   "ativo": "WIN",
   "direcao": "VENDA",
   "setup": "S1",
   "hora_entrada": "17:00",
   "hora_saida": "17:25",
   "preco_entrada": 141980,
   "stop_inicial": 142090,
   "alvos": [
    141815,
    141650
   ],
   "preco_saida": 141715,
   "contratos": 1,
   "motivos_entrada": [
    "Varreu PDL e fechou de volta dentro",
    "CHoCH no 5min com displacement",
    "Retorno ao FVG em desconto"
   ],
   "motivo_saida": "Alvo atingido",
   "contexto_htf": "Exemplo: viés venda no 60min",
   "estado_emocional": 3,
   "erros": [],
   "nota_execucao": "A",
   "prints": [],
   "obs": "Registro fictício de exemplo."
  },
  {
   "id": "ex20",
   "data": "2026-09-17",
   "ativo": "WIN",
   "direcao": "COMPRA",
   "setup": "S1",
   "hora_entrada": "10:05",
   "hora_saida": "10:30",
   "preco_entrada": 142480,
   "stop_inicial": 142360,
   "alvos": [
    142660,
    142840
   ],
   "preco_saida": 142360,
   "contratos": 1,
   "motivos_entrada": [
    "Varreu PDL e fechou de volta dentro",
    "CHoCH no 5min com displacement",
    "Retorno ao FVG em desconto"
   ],
   "motivo_saida": "Stop atingido",
   "contexto_htf": "Exemplo: viés compra no 60min",
   "estado_emocional": 3,
   "erros": [],
   "nota_execucao": "B",
   "prints": [
    {
     "arquivo": "prints/2026-09-17/1005_WIN_entrada.png",
     "legenda": "Entrada WIN 10:05"
    },
    {
     "arquivo": "prints/2026-09-17/1030_WIN_saida.png",
     "legenda": "Saída 10:30"
    }
   ],
   "obs": "Registro fictício de exemplo."
  },
  {
   "id": "ex21",
   "data": "2026-09-17",
   "ativo": "WIN",
   "direcao": "COMPRA",
   "setup": "nenhum",
   "hora_entrada": "11:05",
   "hora_saida": "11:30",
   "preco_entrada": 142320,
   "stop_inicial": 142190,
   "alvos": [
    142515,
    142710
   ],
   "preco_saida": 142190,
   "contratos": 1,
   "motivos_entrada": [
    "Entrada por impulso, sem checklist"
   ],
   "motivo_saida": "Stop atingido",
   "contexto_htf": "Exemplo: viés compra no 60min",
   "estado_emocional": 3,
   "erros": [
    "entrada sem setup"
   ],
   "nota_execucao": "C",
   "prints": [
    {
     "arquivo": "prints/2026-09-17/1105_WIN_entrada.png",
     "legenda": "Entrada WIN 11:05"
    },
    {
     "arquivo": "prints/2026-09-17/1130_WIN_saida.png",
     "legenda": "Saída 11:30"
    }
   ],
   "obs": "Registro fictício de exemplo.",
   "seguiu_regras": false
  },
  {
   "id": "ex22",
   "data": "2026-09-18",
   "ativo": "WIN",
   "direcao": "COMPRA",
   "setup": "S3",
   "hora_entrada": "15:20",
   "hora_saida": "15:45",
   "preco_entrada": 143040,
   "stop_inicial": 142920,
   "alvos": [
    143220,
    143400
   ],
   "preco_saida": 143280,
   "contratos": 1,
   "motivos_entrada": [
    "Faixa 09:00–09:30 definida",
    "Fechamento 5min fora da faixa",
    "Reteste da borda sem voltar para dentro"
   ],
   "motivo_saida": "Alvo atingido",
   "contexto_htf": "Exemplo: viés compra no 60min",
   "estado_emocional": 3,
   "erros": [],
   "nota_execucao": "A",
   "prints": [
    {
     "arquivo": "prints/2026-09-18/1520_WIN_entrada.png",
     "legenda": "Entrada WIN 15:20"
    },
    {
     "arquivo": "prints/2026-09-18/1545_WIN_saida.png",
     "legenda": "Saída 15:45"
    }
   ],
   "obs": "Registro fictício de exemplo."
  },
  {
   "id": "ex23",
   "data": "2026-09-18",
   "ativo": "WIN",
   "direcao": "COMPRA",
   "setup": "S1",
   "hora_entrada": "17:00",
   "hora_saida": "17:25",
   "preco_entrada": 141700,
   "stop_inicial": 141600,
   "alvos": [
    141850,
    142000
   ],
   "preco_saida": 141990,
   "contratos": 1,
   "motivos_entrada": [
    "Varreu PDL e fechou de volta dentro",
    "CHoCH no 5min com displacement",
    "Retorno ao FVG em desconto"
   ],
   "motivo_saida": "Alvo atingido",
   "contexto_htf": "Exemplo: viés compra no 60min",
   "estado_emocional": 4,
   "erros": [],
   "nota_execucao": "A",
   "prints": [
    {
     "arquivo": "prints/2026-09-18/1700_WIN_entrada.png",
     "legenda": "Entrada WIN 17:00"
    },
    {
     "arquivo": "prints/2026-09-18/1725_WIN_saida.png",
     "legenda": "Saída 17:25"
    }
   ],
   "obs": "Registro fictício de exemplo."
  },
  {
   "id": "ex24",
   "data": "2026-09-18",
   "ativo": "WDO",
   "direcao": "COMPRA",
   "setup": "S1",
   "hora_entrada": "15:10",
   "hora_saida": "15:35",
   "preco_entrada": 5329.0,
   "stop_inicial": 5326.5,
   "alvos": [
    5332.8,
    5336.5
   ],
   "preco_saida": 5326.5,
   "contratos": 1,
   "motivos_entrada": [
    "Varreu PDL e fechou de volta dentro",
    "CHoCH no 5min com displacement",
    "Retorno ao FVG em desconto"
   ],
   "motivo_saida": "Stop atingido",
   "contexto_htf": "Exemplo: viés compra no 60min",
   "estado_emocional": 2,
   "erros": [
    "overtrade"
   ],
   "nota_execucao": "C",
   "prints": [
    {
     "arquivo": "prints/2026-09-18/1510_WDO_entrada.png",
     "legenda": "Entrada WDO 15:10"
    },
    {
     "arquivo": "prints/2026-09-18/1535_WDO_saida.png",
     "legenda": "Saída 15:35"
    }
   ],
   "obs": "Registro fictício de exemplo.",
   "seguiu_regras": false
  },
  {
   "id": "ex25",
   "data": "2026-09-21",
   "ativo": "WIN",
   "direcao": "VENDA",
   "setup": "S2",
   "hora_entrada": "12:15",
   "hora_saida": "12:40",
   "preco_entrada": 142460,
   "stop_inicial": 142580,
   "alvos": [
    142280,
    142100
   ],
   "preco_saida": 142580,
   "contratos": 1,
   "motivos_entrada": [
    "BOS no 5min a favor do viés",
    "Pullback ao OB que originou o BOS",
    "Preço em desconto do range"
   ],
   "motivo_saida": "Stop atingido",
   "contexto_htf": "Exemplo: viés compra no 60min",
   "estado_emocional": 4,
   "erros": [],
   "nota_execucao": "B",
   "prints": [
    {
     "arquivo": "prints/2026-09-21/1215_WIN_entrada.png",
     "legenda": "Entrada WIN 12:15"
    },
    {
     "arquivo": "prints/2026-09-21/1240_WIN_saida.png",
     "legenda": "Saída 12:40"
    }
   ],
   "obs": "Registro fictício de exemplo."
  },
  {
   "id": "ex26",
   "data": "2026-09-21",
   "ativo": "WIN",
   "direcao": "VENDA",
   "setup": "S3",
   "hora_entrada": "14:00",
   "hora_saida": "14:25",
   "preco_entrada": 142120,
   "stop_inicial": 142220,
   "alvos": [
    141970,
    141820
   ],
   "preco_saida": 142220,
   "contratos": 1,
   "motivos_entrada": [
    "Faixa 09:00–09:30 definida",
    "Fechamento 5min fora da faixa",
    "Reteste da borda sem voltar para dentro"
   ],
   "motivo_saida": "Stop atingido",
   "contexto_htf": "Exemplo: viés compra no 60min",
   "estado_emocional": 3,
   "erros": [],
   "nota_execucao": "B",
   "prints": [
    {
     "arquivo": "prints/2026-09-21/1400_WIN_entrada.png",
     "legenda": "Entrada WIN 14:00"
    },
    {
     "arquivo": "prints/2026-09-21/1425_WIN_saida.png",
     "legenda": "Saída 14:25"
    }
   ],
   "obs": "Registro fictício de exemplo."
  },
  {
   "id": "ex27",
   "data": "2026-09-22",
   "ativo": "WDO",
   "direcao": "COMPRA",
   "setup": "S3",
   "hora_entrada": "11:35",
   "hora_saida": "12:00",
   "preco_entrada": 5312.0,
   "stop_inicial": 5309.5,
   "alvos": [
    5315.8,
    5319.5
   ],
   "preco_saida": 5317.0,
   "contratos": 1,
   "motivos_entrada": [
    "Faixa 09:00–09:30 definida",
    "Fechamento 5min fora da faixa",
    "Reteste da borda sem voltar para dentro"
   ],
   "motivo_saida": "Alvo atingido",
   "contexto_htf": "Exemplo: viés compra no 60min",
   "estado_emocional": 2,
   "erros": [],
   "nota_execucao": "A",
   "prints": [],
   "obs": "Registro fictício de exemplo."
  },
  {
   "id": "ex28",
   "data": "2026-09-22",
   "ativo": "WIN",
   "direcao": "VENDA",
   "setup": "S2",
   "hora_entrada": "11:45",
   "hora_saida": "12:10",
   "preco_entrada": 141860,
   "stop_inicial": 141960,
   "alvos": [
    141710,
    141560
   ],
   "preco_saida": 141960,
   "contratos": 1,
   "motivos_entrada": [
    "BOS no 5min a favor do viés",
    "Pullback ao OB que originou o BOS",
    "Preço em desconto do range"
   ],
   "motivo_saida": "Stop atingido",
   "contexto_htf": "Exemplo: viés compra no 60min",
   "estado_emocional": 5,
   "erros": [],
   "nota_execucao": "B",
   "prints": [
    {
     "arquivo": "prints/2026-09-22/1145_WIN_entrada.png",
     "legenda": "Entrada WIN 11:45"
    },
    {
     "arquivo": "prints/2026-09-22/1210_WIN_saida.png",
     "legenda": "Saída 12:10"
    }
   ],
   "obs": "Registro fictício de exemplo."
  }
 ],
 "alertas": [
  {
   "data": "2026-09-01",
   "hora_brt": "09:00",
   "setup": "nenhum",
   "ativo": "WIN",
   "nivel": 3,
   "executado": true,
   "obs": "Alertado e executado"
  },
  {
   "data": "2026-09-01",
   "hora_brt": "09:15",
   "setup": "S3",
   "ativo": "WIN",
   "nivel": 3,
   "executado": true,
   "obs": "Alertado e executado"
  },
  {
   "data": "2026-09-01",
   "hora_brt": "15:15",
   "setup": "S2",
   "ativo": "WIN",
   "nivel": 3,
   "executado": false,
   "resultado_hipotetico_pontos": 300,
   "obs": "Estava no stop diário"
  },
  {
   "data": "2026-09-02",
   "hora_brt": "17:25",
   "setup": "S3",
   "ativo": "WDO",
   "nivel": 3,
   "executado": true,
   "obs": "Alertado e executado"
  },
  {
   "data": "2026-09-02",
   "hora_brt": "15:50",
   "setup": "S2",
   "ativo": "WIN",
   "nivel": 3,
   "executado": true,
   "obs": "Alertado e executado"
  },
  {
   "data": "2026-09-02",
   "hora_brt": "11:10",
   "setup": "S2",
   "ativo": "WIN",
   "nivel": 3,
   "executado": true,
   "obs": "Alertado e executado"
  },
  {
   "data": "2026-09-03",
   "hora_brt": "17:15",
   "setup": "S2",
   "ativo": "WIN",
   "nivel": 3,
   "executado": true,
   "obs": "Alertado e executado"
  },
  {
   "data": "2026-09-03",
   "hora_brt": "11:15",
   "setup": "S3",
   "ativo": "WIN",
   "nivel": 3,
   "executado": true,
   "obs": "Alertado e executado"
  },
  {
   "data": "2026-09-03",
   "hora_brt": "11:30",
   "setup": "S1",
   "ativo": "WIN",
   "nivel": 2,
   "executado": false,
   "resultado_hipotetico_pontos": 150,
   "obs": "Notícia em 3 min"
  },
  {
   "data": "2026-09-03",
   "hora_brt": "09:30",
   "setup": "S3",
   "ativo": "WIN",
   "nivel": 3,
   "executado": false,
   "resultado_hipotetico_pontos": 210,
   "obs": "Notícia em 3 min"
  },
  {
   "data": "2026-09-04",
   "hora_brt": "16:40",
   "setup": "S2",
   "ativo": "WIN",
   "nivel": 3,
   "executado": true,
   "obs": "Alertado e executado"
  },
  {
   "data": "2026-09-04",
   "hora_brt": "14:50",
   "setup": "S2",
   "ativo": "WIN",
   "nivel": 3,
   "executado": true,
   "obs": "Alertado e executado"
  },
  {
   "data": "2026-09-04",
   "hora_brt": "11:15",
   "setup": "S1",
   "ativo": "WIN",
   "nivel": 2,
   "executado": false,
   "resultado_hipotetico_pontos": -130,
   "obs": "Estava no stop diário"
  },
  {
   "data": "2026-09-08",
   "hora_brt": "09:10",
   "setup": "S2",
   "ativo": "WIN",
   "nivel": 2,
   "executado": false,
   "resultado_hipotetico_pontos": 180,
   "obs": "Estava no stop diário"
  },
  {
   "data": "2026-09-09",
   "hora_brt": "09:55",
   "setup": "S2",
   "ativo": "WIN",
   "nivel": 3,
   "executado": true,
   "obs": "Alertado e executado"
  },
  {
   "data": "2026-09-09",
   "hora_brt": "10:25",
   "setup": "S1",
   "ativo": "WIN",
   "nivel": 3,
   "executado": true,
   "obs": "Alertado e executado"
  },
  {
   "data": "2026-09-09",
   "hora_brt": "14:25",
   "setup": "S3",
   "ativo": "WIN",
   "nivel": 3,
   "executado": false,
   "resultado_hipotetico_pontos": 150,
   "obs": "Ficou de fora por medo"
  },
  {
   "data": "2026-09-10",
   "hora_brt": "11:55",
   "setup": "S2",
   "ativo": "WIN",
   "nivel": 3,
   "executado": true,
   "obs": "Alertado e executado"
  },
  {
   "data": "2026-09-11",
   "hora_brt": "10:20",
   "setup": "S2",
   "ativo": "WIN",
   "nivel": 3,
   "executado": true,
   "obs": "Alertado e executado"
  },
  {
   "data": "2026-09-11",
   "hora_brt": "09:30",
   "setup": "nenhum",
   "ativo": "WIN",
   "nivel": 3,
   "executado": true,
   "obs": "Alertado e executado"
  },
  {
   "data": "2026-09-14",
   "hora_brt": "09:30",
   "setup": "S2",
   "ativo": "WIN",
   "nivel": 3,
   "executado": true,
   "obs": "Alertado e executado"
  },
  {
   "data": "2026-09-14",
   "hora_brt": "09:30",
   "setup": "S1",
   "ativo": "WDO",
   "nivel": 3,
   "executado": true,
   "obs": "Alertado e executado"
  },
  {
   "data": "2026-09-14",
   "hora_brt": "09:55",
   "setup": "S3",
   "ativo": "WIN",
   "nivel": 3,
   "executado": true,
   "obs": "Alertado e executado"
  },
  {
   "data": "2026-09-15",
   "hora_brt": "10:15",
   "setup": "nenhum",
   "ativo": "WDO",
   "nivel": 3,
   "executado": true,
   "obs": "Alertado e executado"
  },
  {
   "data": "2026-09-15",
   "hora_brt": "17:00",
   "setup": "S1",
   "ativo": "WIN",
   "nivel": 3,
   "executado": true,
   "obs": "Alertado e executado"
  },
  {
   "data": "2026-09-15",
   "hora_brt": "15:45",
   "setup": "S3",
   "ativo": "WIN",
   "nivel": 2,
   "executado": false,
   "resultado_hipotetico_pontos": 150,
   "obs": "Notícia em 3 min"
  },
  {
   "data": "2026-09-16",
   "hora_brt": "11:10",
   "setup": "S3",
   "ativo": "WIN",
   "nivel": 2,
   "executado": false,
   "resultado_hipotetico_pontos": 150,
   "obs": "Notícia em 3 min"
  },
  {
   "data": "2026-09-17",
   "hora_brt": "10:05",
   "setup": "S1",
   "ativo": "WIN",
   "nivel": 3,
   "executado": true,
   "obs": "Alertado e executado"
  },
  {
   "data": "2026-09-17",
   "hora_brt": "11:05",
   "setup": "nenhum",
   "ativo": "WIN",
   "nivel": 3,
   "executado": true,
   "obs": "Alertado e executado"
  },
  {
   "data": "2026-09-18",
   "hora_brt": "15:20",
   "setup": "S3",
   "ativo": "WIN",
   "nivel": 3,
   "executado": true,
   "obs": "Alertado e executado"
  },
  {
   "data": "2026-09-18",
   "hora_brt": "17:00",
   "setup": "S1",
   "ativo": "WIN",
   "nivel": 3,
   "executado": true,
   "obs": "Alertado e executado"
  },
  {
   "data": "2026-09-18",
   "hora_brt": "15:10",
   "setup": "S1",
   "ativo": "WDO",
   "nivel": 3,
   "executado": true,
   "obs": "Alertado e executado"
  },
  {
   "data": "2026-09-18",
   "hora_brt": "11:30",
   "setup": "S2",
   "ativo": "WIN",
   "nivel": 3,
   "executado": false,
   "resultado_hipotetico_pontos": 150,
   "obs": "Notícia em 3 min"
  },
  {
   "data": "2026-09-18",
   "hora_brt": "09:40",
   "setup": "S1",
   "ativo": "WIN",
   "nivel": 3,
   "executado": false,
   "resultado_hipotetico_pontos": 180,
   "obs": "Sem checklist completo"
  },
  {
   "data": "2026-09-21",
   "hora_brt": "12:15",
   "setup": "S2",
   "ativo": "WIN",
   "nivel": 3,
   "executado": true,
   "obs": "Alertado e executado"
  },
  {
   "data": "2026-09-21",
   "hora_brt": "14:00",
   "setup": "S3",
   "ativo": "WIN",
   "nivel": 3,
   "executado": true,
   "obs": "Alertado e executado"
  },
  {
   "data": "2026-09-21",
   "hora_brt": "09:10",
   "setup": "S3",
   "ativo": "WIN",
   "nivel": 2,
   "executado": false,
   "resultado_hipotetico_pontos": -110,
   "obs": "Ficou de fora por medo"
  },
  {
   "data": "2026-09-22",
   "hora_brt": "11:35",
   "setup": "S3",
   "ativo": "WDO",
   "nivel": 3,
   "executado": true,
   "obs": "Alertado e executado"
  },
  {
   "data": "2026-09-22",
   "hora_brt": "11:45",
   "setup": "S2",
   "ativo": "WIN",
   "nivel": 3,
   "executado": true,
   "obs": "Alertado e executado"
  },
  {
   "data": "2026-09-22",
   "hora_brt": "15:25",
   "setup": "S2",
   "ativo": "WIN",
   "nivel": 3,
   "executado": false,
   "resultado_hipotetico_pontos": -110,
   "obs": "Ficou de fora por medo"
  }
 ],
 "estudos": [
  {
   "semana": 1,
   "tema": "Estrutura: swings, HH/HL/LH/LL, BOS × CHoCH",
   "periodo": "04–10/11",
   "exercicio": "Marcar 10 BOS/CHoCH no WIN 5min",
   "status": "concluida"
  },
  {
   "semana": 2,
   "tema": "Liquidez: EQH/EQL, PDH/PDL, sweeps, inducement",
   "periodo": "11–17/11",
   "exercicio": "Achar 5 sweeps e o que veio depois",
   "status": "concluida"
  },
  {
   "semana": 3,
   "tema": "Order Blocks, FVG e breaker",
   "periodo": "18–24/11",
   "exercicio": "Marcar OB/FVG de 5 movimentos",
   "status": "concluida"
  },
  {
   "semana": 4,
   "tema": "Premium/discount e viés HTF",
   "periodo": "25/11–01/12",
   "exercicio": "Definir o viés diário 5 dias seguidos antes da abertura",
   "status": "em_andamento"
  },
  {
   "semana": 5,
   "tema": "Horários: abertura, dados dos EUA, Nova York, fechamento",
   "periodo": "02–08/12",
   "exercicio": "Mapear a volatilidade por horário",
   "status": "pendente"
  },
  {
   "semana": 6,
   "tema": "Intermercado: WIN × S&P/minério/DI; WDO × DXY/emergentes",
   "periodo": "09–15/12",
   "exercicio": "Diário de correlações",
   "status": "pendente"
  },
  {
   "semana": 7,
   "tema": "Gerenciamento e psicologia: R, sequência de perdas, drawdown",
   "periodo": "16–22/12",
   "exercicio": "Simular sequências de 5 perdas",
   "status": "pendente"
  },
  {
   "semana": 8,
   "tema": "Revisão geral e decisão sobre a conta real",
   "periodo": "23–31/12",
   "exercicio": "Relatório de aderência",
   "status": "pendente"
  }
 ],
 "videos": [
  {
   "data": "2026-09-22",
   "titulo": "Revisão da semana 3 (exemplo)",
   "periodo": "15/09 a 22/09",
   "recorte": "só perdas",
   "resumo": "Exemplo de vídeo explicativo. **Erro mais comum:** entrada antecipada.\n- Padrão: entradas antes do fechamento do 5min"
  }
 ],
 "licoes": [
  {
   "data": "2026-09-14",
   "texto": "Mover o stop transformou perda de 1R em 2,2R. Nunca mover o stop para longe.",
   "evidencia_n": 1,
   "status": "hipótese"
  },
  {
   "data": "2026-09-22",
   "texto": "S2 a favor do viés HTF rendeu mais que S1 contra a tendência.",
   "evidencia_n": 12,
   "status": "confirmada"
  }
 ]
};
