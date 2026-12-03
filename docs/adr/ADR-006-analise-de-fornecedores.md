# ADR-006 — Análise de fornecedores no Equalizador (regime, híbrido, impacto, classificação)

**Status:** aceita (decisões do responsável pelo produto, 2026-11-30; implementação WP10)

## Contexto
Compradores usam o Equalizador para decidir. A Fase 2 amplia só o Equalizador (sem módulo de portfólio) com cinco pontos de
análise de fornecedores. Regra geral herdada: **nada é inventado, presumido ou estimado**; o que não é determinável vira
`INDETERMINADO` com motivo e ação, e nunca é tratado como zero.

## Decisões

### 1. Simples híbrido: quem calcula é o motor do regime regular (achado SOMENTE_RECEITA)
Verificado no Java oficial (`ReceitaFederal/calculadora-rtc-simples-nacional@a926d5a`, `scripts/rfb-sources.lock`) e na tabela
oficial do snapshot (`src/data/rtc/simples-nacional.json`):

- `CodigoRegimeApuracaoSimplesEnum.java:28-32` — `SOMENTE_RECEITA`: "Optou pelo regime regular do IBS e da CBS: só a receita
  bruta, sem cálculo de tributos (CRT 1 ou 2 + tpRegimeIBSCBS 1; NFS-e 3+3 e 4+3)".
- `SimplesNacionalCalculoService.java:170-178` — regime com `getCalculaTributos() == false` ⇒ item `NAO_CALCULADO`, motivo
  `REGIME_SOMENTE_RECEITA` ("o evento leva só a receita bruta"); o regime tem precedência.
- `ProcessadorItemSimples.java:294-295` e `CalculoSimplesUnificadoService.java:70-72` — nesse regime nem `cAtivSN` nem
  alíquotas são exigidas, e a fonte de alíquotas não é consultada.
- `RegimeCalculoSimplesEnum.java:17-19` — o endpoint clássico rejeita `tpRegimeIBSCBS=1`; `:28-31` — para CRT=2, o IBS é
  declarado pelo emitente no `gIBSCBS` da nota (regime regular).
- Snapshot: `ENQUADRAMENTO_REGIME_SIMPLES_NACIONAL` — CRT 1 ou 2 com `ERSN_TPREGIMEIBSCBS=1` e NFS-e com `opSimpNac` 3/4 +
  `regApIBSCBSSN=3` levam a `RASN_ID` 5; `REGIME_APURACAO_SIMPLES_NACIONAL` linha 5 = `SOMENTE_RECEITA`,
  `RASN_IN_CALCULA_TRIBUTOS = 0`, vigência a partir de 2027-01-01.

Consequência: no híbrido o fornecedor **destaca CBS/IBS pelo regime regular, por fora do preço**, e o cálculo é feito pelo
`TaxEnginePort`. O portal localiza o regime no snapshot pela coluna `RASN_IN_CALCULA_TRIBUTOS = 0` e pelas linhas de
enquadramento que apontam para ele: **nenhum código é digitado no fonte**. Fato gerador anterior à vigência do enquadramento
oficial ⇒ cenário `INDETERMINADO` (`REGIME_HIBRIDO_NAO_VIGENTE_NA_DATA`).

O preço do cenário é o **mesmo valor da operação proposto** (rótulo obrigatório "mesmo valor da operação proposto — ajuste
se o fornecedor renegociar"), salvo `precoRenegociadoHibrido` informado pelo comprador (valor unitário por item). O portal
nunca estima preço. O impacto no custo do fornecedor (DAS × regime regular) é `NAO_DETERMINAVEL`: exige dados do fornecedor.

### 2. Diferença de crédito por regime
Para proposta de fornecedor do Simples, a mesma operação (itens, NCM/NBS, CST/cClassTrib, quantidade, valor, data, município
do comprador e, a partir de 2027, as alíquotas nominais informadas) é calculada como regime regular, com a **mesma regra de
crédito** (`credito.ts`). `diferencaCredito = crédito regular − crédito obtido`. Lado indeterminado ⇒ diferença
`INDETERMINADO`. Fornecedor já do regime regular (proposta OK): obtido = regular = crédito da própria proposta, diferença `0.00` "por definição" (a classificação avalia normalmente, tipicamente MONITORAR); proposta regular INDETERMINADA segue INDETERMINADA. Comprador sem direito a crédito (Simples ou uso/consumo pessoal) ⇒ 0 nos dois lados, por regra.

Extras do cenário híbrido: `valorOperacaoEquilibrio` = custoLiquidoAtual × (valorOperacaoHíbrido ÷ custoLiquidoHíbrido), calculado só
com saídas do motor (premissa: custo líquido proporcional ao valor da operação; o arredondamento por tributo pode gerar
diferença de centavos), rotulado como aproximação linear a confirmar informando esse preço renegociado; `INDETERMINADO` se algum
termo for indeterminado ou zero. A comparação de regime traz `observacao` ("Diferença de crédito não é economia…") e os custos
líquidos atual e do regime regular com o mesmo valor, lado a lado.

### 3. Projeção anual: linear
`projeção anual = métrica da cotação × (volumeAnualEstimado ÷ valor total da operação da cotação)`, rotulada "projeção linear
a partir desta cotação". Não considera sazonalidade, mudança de preço, mix nem alíquotas de outros anos. Só existe com volume
informado; sem ele, `null`. O volume é tratado na mesma base do valor da operação (sem CBS/IBS).

### 4. Classificação configurável (revisada na Fase 3: gatilho por custo líquido)
Regra vem na requisição (`regraClassificacao`); o portal não embute limites. Sem regra ou sem critério preenchido:
`classificacao: null`, "regra não configurada".

**Por que mudou.** O gatilho de NEGOCIAR usava a diferença de crédito por regime (Simples × regular). Diferença de crédito não é
economia: um fornecedor do Simples com custo líquido MENOR que o regular saía "Negociar". Passou a usar o custo líquido.
A diferença de crédito por regime continua no resultado (`comparacaoRegime`, `impacto.diferencaCreditoRegime`) como
**informativa** e não é critério.

**Métrica.** `impacto.diferencaCustoLiquidoVsMelhor` = custo líquido da proposta − custo líquido da melhor proposta do
`ranking` (R$ e % sobre o custo líquido da melhor, 4 casas); a melhor tem 0. Projeção anual = diferença × (volumeAnual ÷ valor da
operação da cotação), só com volume informado, rotulada "projeção linear a partir desta cotação". Só existe quando a API devolve
ranking comparável e a proposta consta nele; caso contrário `status: "NAO_AVALIADO"` com o motivo do ranking.

**Regra configurável.** `limiteDiferencaCustoLiquidoPercentual` (substitui `limiteDiferencaCreditoPercentual`), `limiteImpactoAnual`,
`criticidadesQueExigemNegociacao`. O campo antigo, se enviado, gera 422 `REGRA_CAMPO_DESCONTINUADO` (nunca é convertido em silêncio:
a base mudou, o limite precisa ser reavaliado).

**Precedência.** **APOIAR** (Simples, híbrido simulado e OK, **Δ custo líquido < 0**: o híbrido reduz o custo líquido do comprador no
preço simulado; ganho de crédito isolado nunca justifica APOIAR, pois CBS/IBS por fora do preço podem piorar o custo — ex.: Simples 950,00
em 2027, crédito 11,15 → 84,56, custo líquido 938,85 → 950,00, Δ +11,15, não apoia) →
**NEGOCIAR** (diferença de custo líquido % ≥ limite, ou diferença anual projetada ≥ `limiteImpactoAnual`, ou criticidade listada com
diferença de custo líquido > 0) →
**MONITORAR** (nenhum critério atendido e ao menos um avaliado). Critério sem base (sem ranking comparável, sem volume, sem
criticidade) vira a linha "não avaliado: <motivo>"; se nenhum critério pôde ser avaliado, sem sugestão, com motivo.
Caso de referência (2027): proposta regular 950,00 (custo líquido 950,00) e Simples 950,00 (custo líquido 938,85): o Simples é a melhor
(diferença 0, não é NEGOCIAR por custo); a regular excede a melhor em R$ 11,15 = 1,1876% e, com limite de 1%, é NEGOCIAR.
**SUBSTITUIR nunca é sugerido**: é julgamento ("sem alternativa viável"), e só existe por `decisaoComprador` com
`justificativaDecisao`, obrigatória também quando a decisão difere da sugestão ou não há sugestão. A saída registra a regra
aplicada, cada critério com valores e limites, e a decisão.

### 5. Situação fiscal: pendente
Sem integração. Toda proposta com crédito > 0 recebe o aviso "Crédito sujeito à quitação do IBS/CBS pelo fornecedor —
situação fiscal não verificada por este portal." A fundamentação legal só é citada se constar literalmente em
`src/data/rtc/fundamentacoes-legais.json`: foi localizado o `FDLG_ID` 194 ("Art. 47 … poderá apropriar créditos do IBS e da
CBS quando ocorrer a extinção … dos débitos relativos às operações em que seja adquirente"), reproduzido sem interpretação.
A verificação feita pelo comprador (`verificacaoFiscalComprador`) é apenas ecoada ("informado pelo comprador, não verificado
pelo portal") e não altera cálculo. O port `FornecedorSituacaoFiscalPort` (CND / consulta Simples por CNPJ) fica registrado em
`docs/INTERNALIZACAO.md`, aguardando provedor.

## Consequências
- Os blocos novos não alteram `status`, `valores` nem o `ranking` existentes; campos novos são opcionais.
- Cada cenário híbrido ou comparação extra custa uma chamada adicional ao motor regular (memoizada por proposta).
- Pendente (validação do responsável): conformance diferencial com cenários híbridos contra o motor oficial em Java.
