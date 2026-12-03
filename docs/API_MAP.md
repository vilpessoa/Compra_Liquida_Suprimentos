# Mapa de APIs e integrações — Compra Líquida (Suprimentos)

**Documento de referência para internalização.** Descreve o que existe no código em 2026-11-28, em
`src/lib/ports`, `src/lib/adapters`, `src/app/api`, `src/lib/procurement`, `src/lib/quote`, `src/lib/engines`
e nos repositórios oficiais em `.rfb/` (commits fixados em `scripts/rfb-sources.lock`).

Convenções deste documento:

- **Só o que o código faz.** Campos, códigos e variáveis foram lidos nos arquivos citados. Nada foi inventado.
- **[SUPOSIÇÃO]** marca o que é premissa do código e não foi validado contra um sistema real (ex.: contrato do
  provedor de NF-e).
- Nos exemplos de payload, `<...>` é um placeholder. Não há valores tributários nos exemplos.
- Obrigatoriedade de campos da entrada vem da **tipagem TypeScript** (ou do zod, nas rotas do portal). As validações
  do motor oficial (Bean Validation, códigos `VAL-*`/`REG-*`/`VSN-*`) não foram reproduzidas aqui; o portal repassa
  o corpo ao motor sem essa validação.

---

## 1. Arquitetura (Ports & Adapters)

```mermaid
flowchart LR
  subgraph UI["UI (Next.js, cliente)"]
    EQ["/equalizador<br/>(compra-form, importar-proposta,<br/>ncm-combobox, classificacao-select)"]
    HOOK["use-health.ts + site-footer<br/>GET /api/health"]
    AUD["/auditoria-nfe<br/>(auditar-nfe, consultar-nfe)"]
    DAN["/danfse<br/>(renderer rfb-wasm no navegador)"]
  end

  subgraph ROTAS["Rotas /api (runtime Node)"]
    R_HEALTH["GET /api/health"]
    R_CALC["POST /api/calcular"]
    R_SIMP["POST /api/simples"]
    R_EQ["POST /api/equalizar"]
    R_AUD["POST /api/auditar-nfe"]
    R_CONS["POST /api/consultar-nfe"]
    R_PARSE["POST /api/parse-quote"]
    R_REF["GET /api/referencia/*"]
  end

  REG["getAdapters()<br/>registry.ts + env.ts<br/>(escolha por variável de ambiente)"]

  subgraph PORTS["Ports (src/lib/ports)"]
    P_TAX["TaxEnginePort"]
    P_SIMP["SimplesEnginePort"]
    P_REF["ReferenceDataPort"]
    P_XML["XmlValidatorPort"]
    P_NFE["NfeConsultaPort"]
    P_QUOTE["QuoteExtractorPort<br/>FileTextExtractorPort"]
    P_DANFSE["DanfseRendererPort"]
  end

  subgraph ADAPT_LOCAL["Adapters locais (sem rede)"]
    A_LRTC["local-rtc<br/>LocalRtcEngine (TS)"]
    A_LSN["local<br/>LocalSimplesEngine (TS)"]
    A_SNAP["snapshot<br/>SnapshotReferenceData"]
    A_XSD["xsd-oficial-rfb<br/>XsdXmlValidator"]
    A_HEUR["heuristic<br/>HeuristicQuoteExtractor"]
    A_FILE["PDF / DOCX / XLSX / CSV"]
  end

  subgraph ADAPT_OFIC["Motores oficiais RFB (containers internos)"]
    A_RRHTTP["rfb-http<br/>RfbRtcHttpEngine"]
    A_SNHTTP["rfb-http<br/>RfbHttpSimplesEngine"]
    A_REFSTUB["rfb-http<br/>RfbHttpReferenceData<br/>(STUB: lança erro)"]
    A_DANFHTTP["rfb-http<br/>HttpDanfseRenderer"]
  end

  subgraph ADAPT_EXT["Provedores externos (opcionais)"]
    A_NFE["nfe-consulta-rest<br/>GenericRestNfeConsulta"]
    A_ANTH["anthropic<br/>AnthropicQuoteExtractor"]
    A_OAI["openai-compatible<br/>OpenAICompatibleQuoteExtractor"]
    A_WASM["rfb-wasm (no navegador)<br/>WasmDanfseRenderer"]
  end

  HOOK --> R_HEALTH
  EQ --> R_EQ
  EQ --> R_PARSE
  AUD --> R_AUD
  AUD --> R_CONS
  DAN --> A_WASM
  EQ --> R_REF

  R_HEALTH --> REG
  R_CALC --> P_TAX
  R_SIMP --> P_SIMP
  R_EQ --> P_TAX
  R_EQ --> P_SIMP
  R_EQ --> P_REF
  R_AUD --> P_XML
  R_AUD --> P_TAX
  R_CONS --> P_NFE
  R_PARSE --> P_QUOTE
  R_REF --> P_REF

  P_TAX --> A_LRTC
  P_TAX --> A_RRHTTP
  P_SIMP --> A_LSN
  P_SIMP --> A_SNHTTP
  P_REF --> A_SNAP
  P_REF --> A_REFSTUB
  P_XML --> A_XSD
  P_NFE --> A_NFE
  P_QUOTE --> A_ANTH
  P_QUOTE --> A_OAI
  P_QUOTE --> A_HEUR
  P_QUOTE --> A_FILE
  P_DANFSE --> A_WASM
  P_DANFSE -.-> A_DANFHTTP

  REG -.-> P_TAX
  REG -.-> P_SIMP
  REG -.-> P_REF
  REG -.-> P_XML
  REG -.-> P_NFE
  REG -.-> P_QUOTE
```

Observações sobre o diagrama:

- **DANFSe:** a tela `/danfse` (`src/components/danfse/danfse-page.tsx`) chama `createDanfseRenderer()` por import dinâmico, no navegador. O adapter padrão `rfb-wasm` roda ali. O adapter `rfb-http` não tem consumidor. O port não faz parte de `Adapters` (`registry.ts`).
- **UI (estado em 2026-11-28, com alterações ainda não commitadas em `src/`):** existe a página `/equalizador`
  (`src/app/equalizador/`). Ela consome `GET /api/health`, `GET /api/referencia/ufs`, `GET /api/referencia/municipios`,
  `GET /api/referencia/ncm-nbs`, `GET /api/referencia/classificacoes`, `POST /api/parse-quote` e `POST /api/equalizar`. A página `/auditoria-nfe` consome `POST /api/auditar-nfe` e `POST /api/consultar-nfe`. A página `/danfse` gera o PDF no navegador, sem rota `/api`.
  **Ainda sem consumidor na UI:** `POST /api/calcular` e `POST /api/simples`. São rotas de repasse aos motores, sem tela de cálculo bruto.
- **Dependências do cliente:** `src/components/shared/api.ts` é um cliente `fetch` fino. Por regra do arquivo, nenhum motor
  nem dado oficial é importado no cliente.
- **Armazenamento no navegador:** o equalizador grava `{ form, resultado }` em `sessionStorage`
  (`src/components/equalizador/equalizador-page.tsx`, via `src/components/shared/session.ts`). Isso inclui dados de
  fornecedores e valores digitados. Não há `localStorage` no código.
- **Registry:** `getAdapters()` monta **todos** os adapters a cada chamada (com cache por assinatura das variáveis). Um valor
  inválido em qualquer variável de `VARS` quebra todas as rotas que chamam `getAdapters()` (ver §6.1).

---

## 2. Tabela-resumo de integrações

Legenda da coluna "Dados que saem do ambiente": **nenhum** = processamento local no processo Node/navegador.

| Port | Adapter padrão | Adapter alternativo | Variáveis de ambiente (nome — obrigatoriedade — padrão) | Endpoint externo | Dados que saem do ambiente (privacidade / LGPD) | Como substituir |
|---|---|---|---|---|---|---|
| `TaxEnginePort` | `local-rtc` (`LocalRtcEngine`, port TS do motor oficial) | `rfb-http` (`RfbRtcHttpEngine`, repasse 1:1) | `TAX_ENGINE` — não — `local`<br>`RTC_API_URL` — obrigatória se `TAX_ENGINE=rfb-http` — sem padrão (exemplo do código: `http://localhost:8080/api`) | `POST {RTC_API_URL}/calculadora/observabilidade/regime-geral`<br>`POST {RTC_API_URL}/calculadora/regime-geral` | Local: **nenhum**. `rfb-http`: a operação (NCM/NBS, CST, cClassTrib, valores, município, UF, tpDoc, itens) vai ao host de `RTC_API_URL`. Se o host for externo, sai do ambiente. | `TAX_ENGINE=rfb-http` + `RTC_API_URL` apontando para o motor interno. Novo motor: implementar `TaxEnginePort` (§7). |
| `SimplesEnginePort` | `local` (`LocalSimplesEngine`) | `rfb-http` (`RfbHttpSimplesEngine`) | `SIMPLES_ENGINE` — não — `local`<br>`RTC_SIMPLES_API_URL` — obrigatória se `SIMPLES_ENGINE=rfb-http` — sem padrão (exemplo: `http://localhost:8082/api`) | `POST {RTC_SIMPLES_API_URL}/calculadora/observabilidade/simples-nacional`<br>`POST .../simples-nacional/nao-assistido`<br>`GET .../calculadora/simples-nacional/atividades[/{codigo}]` | Local: **nenhum**. `rfb-http`: CNPJ/CRT/atividade (cAtivSN), valores e alíquotas efetivas declaradas vão ao host configurado. | `SIMPLES_ENGINE=rfb-http` + `RTC_SIMPLES_API_URL`. Novo motor: implementar `SimplesEnginePort`. |
| `ReferenceDataPort` | `snapshot` (`SnapshotReferenceData`, lê `src/data/rtc/*.json`) | `rfb-http` (`RfbHttpReferenceData`) — **STUB**: todos os métodos rejeitam com `ReferenceDataRfbHttpNaoImplementadoError` | `REFERENCE_DATA` — não — `snapshot`<br>`RTC_API_URL` — obrigatória se `REFERENCE_DATA=rfb-http` (a criação falha sem ela) | Nenhum no padrão. O stub documenta `/dados-abertos/*` mas **não chama** nada. | **Nenhum** no padrão (dados oficiais versionados no repositório). | Manter `snapshot` (recomendado) ou implementar o stub (§6.3). |
| `XmlValidatorPort` | `xsd-oficial-rfb` (`XsdXmlValidator`, `xmllint-wasm`, XSDs em `public/xsd/`) | — (não há alternativa) | nenhuma | Nenhum | **Nenhum**: XML validado em memória, sem rede. | Nova implementação com a mesma interface. |
| `NfeConsultaPort` | `nfe-consulta-nao-configurada` (`NotConfiguredNfeConsulta`) quando faltar uma das variáveis | `nfe-consulta-rest` (`GenericRestNfeConsulta`) | `NFE_API_URL` — não (par com a chave) — sem padrão<br>`NFE_API_KEY` — não (par com a URL) — sem padrão | `GET {NFE_API_URL}/nfe/{chave44}` — **[SUPOSIÇÃO] contrato do provedor** (§5.6) | Chave de acesso (44 dígitos) na URL; API key no cabeçalho `Authorization: Bearer`. O XML recebido volta ao portal. | Ajustar `NFE_API_URL`/`NFE_API_KEY` e, se o provedor usar outro contrato, `NFE_API_PATH`, `NFE_API_AUTH_HEADER`, `NFE_API_AUTH_PREFIX`, `NFE_API_TIMEOUT_MS` (§6.4); ou criar novo adapter. |
| `QuoteExtractorPort` | `heuristic` (`HeuristicQuoteExtractor`, regex, sem rede) quando `LLM_PROVIDER=none` ou sem chave | `anthropic` (`AnthropicQuoteExtractor`) e `openai-compatible` (`OpenAICompatibleQuoteExtractor`, inclui Azure OpenAI) | `LLM_PROVIDER` — não — `anthropic` se houver `LLM_API_KEY`, senão `none`<br>`LLM_API_KEY` — obrigatória para IA — sem padrão<br>`LLM_MODEL` — não para `anthropic` (padrão `claude-sonnet-5-5`); **obrigatória** para `openai-compatible`<br>`LLM_BASE_URL` — não para `anthropic`; **obrigatória** para `openai-compatible` (https, exceto localhost) | `anthropic`: SDK `@anthropic-ai/sdk` (`messages.create`, base padrão do SDK ou `LLM_BASE_URL`).<br>`openai-compatible`: `POST {LLM_BASE_URL}/chat/completions` | **Texto integral da proposta** (até 150.000 caracteres) + prompt de sistema vão ao provedor/gateway. Se o endpoint for externo, dado comercial e possivelmente dados de fornecedor (CNPJ, nome) saem do ambiente. Retenção depende do provedor (não controlada pelo código). | `LLM_PROVIDER=none` (heurística, sem rede) ou gateway interno via `LLM_BASE_URL` com `openai-compatible`. Novo extrator: implementar `QuoteExtractorPort`. |
| `FileTextExtractorPort` | `PdfTextExtractor`, `XlsxTextExtractor`, `CsvTextExtractor`, `DocxTextExtractor` (bibliotecas locais) | — | nenhuma | Nenhum | **Nenhum**. Limite de 5 MiB por arquivo (`TAMANHO_MAXIMO_BYTES`). | Incluir novo extrator em `EXTRATORES_DE_ARQUIVO` (`src/lib/quote/file-extractors.ts`). |
| `DanfseRendererPort` | `rfb-wasm` (`WasmDanfseRenderer`, roda no navegador com `public/wasm/danfse.wasm`) | `rfb-http` (`HttpDanfseRenderer`, chama o serviço Go oficial) | `NEXT_PUBLIC_DANFSE_RENDERER` — não — `wasm` (**variável pública**, vai ao bundle do cliente)<br>`NEXT_PUBLIC_DANFSE_API_URL` — obrigatória se `rfb-http` (**pública**) | `rfb-http`: `POST {NEXT_PUBLIC_DANFSE_API_URL}/api/danfse?canhoto=...` (serviço Go oficial). `rfb-wasm`: nenhum. | `rfb-wasm`: **nenhum** (o XML fica no navegador). `rfb-http`: o **XML da NFS-e** (prestador, tomador, valores) é enviado **diretamente do navegador** ao host configurado. | Consumido pela tela `/danfse` (padrão). Para internalizar: `NEXT_PUBLIC_DANFSE_RENDERER=rfb-http` e host interno. |

Ports que são apenas tipos (sem integração própria): `common.ts` (`Resultado`, `Indeterminado`, `Proveniencia`),
`rtc-dto.ts` (re-exporta os tipos oficiais de `src/lib/engines/rtc/official-types.ts`) e os tipos de
`simples-engine.ts` (re-exportam `src/lib/engines/simples/official-types.ts`).

---

## 3. APIs internas (`/api/*`)

Todas as rotas: `runtime = "nodejs"`, `dynamic = "force-dynamic"`, `maxDuration = 60` (exceto `health`, `referencia/*`, que
não declaram `maxDuration`; ver arquivos), respostas com `Cache-Control: no-store`.

**Convenção de erro** (`src/app/api/_lib/http.ts`): `{ "erro": { "codigo": "...", "mensagem": "...", "campo"?: "...", "detalhes"?: [{ "campo", "mensagem" }] } }`.
`POST /api/parse-quote` segue o mesmo formato (códigos `ENTRADA_INVALIDA`, `CORPO_GRANDE_DEMAIS`, `TIPO_NAO_SUPORTADO`, `ERRO_INTERNO`).

**Erros comuns (vindos de `_lib/http.ts`)**

| HTTP | `codigo` | Quando |
|---|---|---|
| 400 | `ENTRADA_INVALIDA` | Falha de validação zod (`detalhes` com o caminho do campo). |
| 400 | `JSON_INVALIDO` / `CORPO_ILEGIVEL` | Corpo não é JSON ou não pôde ser lido. |
| 413 | `CORPO_GRANDE_DEMAIS` | Corpo acima do limite (padrão 2 MiB em `lerJson`). |
| 415 | `TIPO_NAO_SUPORTADO` | `Content-Type` não é `application/json` (quando exigido). |
| 422 | `<codigo de domínio>` | `ErroEntrada` (regra de negócio de entrada; ver lista por rota). |
| 501 | `MOTOR_LOCAL_NAO_VALIDADO` | `MotorLocalNaoValidadoError` em rotas que repassam o motor (`/api/calcular`, `/api/simples`). |
| 500 | `ERRO_INTERNO` | Falha inesperada. Só o **nome** do erro é logado (`console.error`). |

### 3.1 `GET /api/health`

- **Arquivo:** `src/app/api/health/route.ts`. **Ports:** todos (via `getAdapters()`).
- **Propósito:** informar quais adapters estão ativos e a proveniência da base. Não expõe segredos.
- **Entrada:** nenhuma.
- **Saída 200:**
  ```json
  {
    "status": "ok",
    "adapters": {
      "motorRegimeRegular": "<taxEngine.id>",
      "motorSimples": "<simplesEngine.id>",
      "dadosReferencia": "<referenceData.id>",
      "validadorXml": "<xmlValidator.id>",
      "consultaNfe": { "id": "<nfeConsulta.id>", "configurado": <true|false> },
      "extratorPropostas": { "id": "<anthropic|openai-compatible|heuristic>", "tipo": "<ia|heuristica>" }
    },
    "proveniencia": { "fonte": "ReceitaFederal/calculadora-rtc-regime-regular", "versao": "<sha>+base:<VRBD_VERSAO_BASE_DADO>", "adapter": "snapshot" }
  }
  ```
  `proveniencia` vem de `SnapshotReferenceData` quando `REFERENCE_DATA=snapshot`. Com `rfb-http` (stub), `versao` é `"nao-implementado"`.
- **Erros:** 503 `CONFIGURACAO_INVALIDA` (mensagem sem URLs, `https?://...` trocado por `<url>`), quando `getAdapters()` falha.
- **Consumidor na UI:** `src/components/shared/use-health.ts` e `src/components/layout/site-footer.tsx`.

### 3.2 `POST /api/calcular`

- **Arquivo:** `src/app/api/calcular/route.ts`. **Port:** `TaxEnginePort` (`taxEngine.calcularObservabilidade` / `calcularRegimeGeral`). **Consumidor na UI:** nenhum.
- **Propósito:** repassar a operação **no formato oficial** ao motor do regime regular (local ou oficial) e devolver o status
  HTTP, o corpo e os headers do motor.
- **Query:** `modo` — opcional. `observabilidade` (padrão) ou `regime-geral`. Outro valor → 400 `MODO_INVALIDO`.
- **Entrada:** corpo JSON = `OperacaoInput` (tipo oficial, `src/lib/engines/rtc/official-types.ts`). A rota só verifica que é um objeto (não array).

  | Campo | Tipo | Obrigatório (pela tipagem) | Observação |
  |---|---|---|---|
  | `id` | string | sim | identificador da operação (logado pelo motor oficial só em DEBUG) |
  | `versao` | string | sim | versão do leiaute enviada pelo chamador (não validada pelo portal) |
  | `dhFatoGerador` | string \| null | não | data/hora do fato gerador |
  | `dataHoraEmissao` | string \| null | não | |
  | `municipio` | number | sim | código IBGE do município (destino/local de incidência) |
  | `uf` | string \| null | não | |
  | `tpDoc` | number \| null | não | tipo de documento (o portal usa 55 = NF-e e 91 = NFS-e) |
  | `gCompraGov` | `{ tpEnteGov: 1..6, tpOperGov?: 1..5 \| null }` \| null | não | compra governamental |
  | `itens` | `ItemOperacaoInput[]` | sim | |

  `ItemOperacaoInput`: `numero` (number, sim), `cst` (string, sim), `cClassTrib` (string, sim), `ncm`/`nbs` (string \| null),
  `baseCalculo`, `quantidade` (number \| string \| null), `unidade` (string \| null), `impostoSeletivo` (`{cst, cClassTribIS, baseCalculo, quantidade?, unidade?, impostoInformado?}` \| null),
  `tributacaoRegular` (`{cst, cClassTrib}` \| null), `gComponentesBC` (objeto de componentes \| null; **não suportado pelo motor local**, ver §6.2),
  `aliquotasNominais` (`{cbs?, ibsEstadual?, ibsMunicipal?, impostoSeletivo?: {adValorem?, adRem?}}` \| null).

- **Saída:** status e corpo **idênticos ao motor**; headers repassados (`x-calc-app-version`, `x-calc-db-version`, `x-warning-dados-simulados`, quando presentes).
  - `modo=observabilidade` (200): `ObservabilidadeROCDomain` (`objetos[]` com `estadoItem`, `tribCalc`, `erros`; `total`).
  - `modo=regime-geral` (200): `ROCDomain` (`objetos[]` com `calculoSimulado`).
  - Erros de negócio do motor (400/404/422): `ProblemDetailBody` (`type`, `title`, `status`, `detail`, `instance`, `timestamp`, `errors[]`).
- **Erros do portal:** 400 `MODO_INVALIDO`, 400 `ENTRADA_INVALIDA` (corpo não é objeto), 400 `JSON_INVALIDO`, 413, 415, 501 `MOTOR_LOCAL_NAO_VALIDADO`, 500 `ERRO_INTERNO`.
- **Exemplo de payload** (placeholders):
  ```json
  {
    "id": "<id-da-operacao>",
    "versao": "<versao-do-leiaute>",
    "dhFatoGerador": "<AAAA-MM-DDThh:mm:ss-03:00>",
    "municipio": "<codigo-IBGE-do-municipio>",
    "uf": "<UF>",
    "tpDoc": "<55 para NF-e | 91 para NFS-e>",
    "itens": [
      {
        "numero": 1,
        "ncm": "<NCM-8-digitos>",
        "cst": "<CST>",
        "cClassTrib": "<cClassTrib>",
        "baseCalculo": "<valor-decimal>",
        "quantidade": "<quantidade>",
        "unidade": "<unidade>"
      }
    ]
  }
  ```
  Obs.: o placeholder `"tpDoc"` é um número no contrato; aqui está entre aspas apenas para indicar o valor a preencher.

### 3.3 `POST /api/simples`

- **Arquivo:** `src/app/api/simples/route.ts`. **Port:** `SimplesEnginePort`. **Consumidor na UI:** nenhum.
- **Propósito:** repassar a operação do Simples Nacional ao motor (local ou oficial).
- **Query:** `contrato` — `nao-assistido` (padrão) ou `classico`. Outro valor → 400 `CONTRATO_INVALIDO`.
- **Entrada:**
  - `contrato=nao-assistido` → `OperacaoSimplesNaoAssistidaInput`: `id?`, `versao?`, `data?` (AAAA-MM-DD), `tpDoc?`, `CRT?`, `tpRegimeIBSCBS?`, `opSimpNac?`, `regApIBSCBSSN?`, `regApTribSN?`, `tpEnteGov?`, `aliquotasEfetivas?` (`{fatorR?, impedimentoSublimite?, anexoI?, anexoII?, anexoIII?, anexoIV?, anexoV?}`; anexos com `pCBSSN`/`pIBSSN` e, em III–V, `semRedistribuicaoISS`), `itens?` (`ItemSimplesUnificadoInput`: `numero?`, `cAtivSN?`, `cClassTrib?`, `ncm?`/`NCM?`, `nbs?`/`NBS?`, `baseCalculo?`, `valorImpostoSeletivo?`, `tribISSQN?`, `tpRetISSQN?`, `tpBM?`).
  - `contrato=classico` → `OperacaoSimplesInput` (alíquotas por item, `pIBSSN`/`pCBSSN` em `ItemSimplesInput`). O próprio código marca este contrato como OBSOLETO, mas ativo (ver `conformance/README.md`).
  - Todos os campos são opcionais no tipo; a obrigatoriedade efetiva é a do motor oficial (`VSN-*`).
- **Saída:** status e corpo do motor (`ObservabilidadeSimplesDomain` 200, ou `ProblemDetail`). Para `nao-assistido`, o corpo traz `resolucaoAliquotas` (regra, anexo, motivo por item) e `objetos[]` com `estadoItem` (`CALCULADO`, `NAO_CALCULADO`, `NAO_IMPLEMENTADO`, `INCONSISTENCIA_ENTRADA`, `FALHA_TECNICA`) e `motivoEstado`.
- **Erros do portal:** 400 `CONTRATO_INVALIDO`, 400 `ENTRADA_INVALIDA`, 400/413/415, 501 `MOTOR_LOCAL_NAO_VALIDADO`, 500.
- **Exemplo de payload** (`nao-assistido`, placeholders):
  ```json
  {
    "id": "<id-da-operacao>",
    "data": "<AAAA-MM-DD>",
    "tpDoc": "<tpDoc>",
    "CRT": "<CRT>",
    "tpRegimeIBSCBS": "<tpRegimeIBSCBS>",
    "aliquotasEfetivas": {
      "fatorR": <true|false>,
      "anexoI": { "pCBSSN": "<aliquota-efetiva-CBS-declarada>", "pIBSSN": "<aliquota-efetiva-IBS-declarada>" }
    },
    "itens": [
      { "numero": 1, "cAtivSN": "<codigo-atividade-SN>", "cClassTrib": "<cClassTrib>", "NCM": "<NCM-8-digitos>", "baseCalculo": "<valor-decimal>" }
    ]
  }
  ```
  O conteúdo de `aliquotasEfetivas` é **informado pelo comprador** a partir da declaração do fornecedor (ADR-005).

### 3.4 `POST /api/equalizar`

- **Arquivo:** `src/app/api/equalizar/route.ts`. **Ports:** `TaxEnginePort`, `SimplesEnginePort`, `ReferenceDataPort` (via `equalizar()` em `src/lib/procurement/equalizador.ts`). **Consumidor na UI:** `src/components/equalizador/equalizador-page.tsx`.
- **Propósito:** comparar de 1 a 3 propostas pelo custo líquido, com cálculo oficial por item, crédito recuperável e ranking.
- **Entrada:** `EntradaEqualizador` (zod `entradaEqualizadorSchema`, `src/lib/procurement/schema.ts`; objeto `strict`).

  | Campo | Tipo | Obrigatório | Observação |
  |---|---|---|---|
  | `dataFatoGerador` | string | sim | `AAAA-MM-DD`; inválida → 422 `DATA_INVALIDA` |
  | `compradorRegime` | `"REGULAR" \| "SIMPLES_NACIONAL"` | sim | |
  | `compradorUf` | string (2) | sim | deve bater com a UF do município (422 `MUNICIPIO_FORA_DA_UF`) |
  | `compradorMunicipioIbge` | integer | sim | destino = local de incidência do IBS; inexistente → 422 `MUNICIPIO_NAO_ENCONTRADO` |
  | `finalidadeUsoConsumoPessoal` | boolean | sim | `FINALIDADE_OBRIGATORIA` se ausente no domínio |
  | `aliquotasNominaisInformadas` | objeto opcional | não | chaves `cbs`, `ibsUf`, `ibsMun`, `isAdValorem`, `isAdRem`; cada uma `{ valor: decimal (string ou number), citacao: string }`. Citação mínima de 5 caracteres (422 `CITACAO_OBRIGATORIA`). Com fato gerador ≤ 2026 → 422 `ALIQUOTAS_NOMINAIS_NAO_ADMITIDAS_2026` |
  | `propostas` | array 1..3 | sim | `PROPOSTAS_INVALIDAS` fora do intervalo |

  Cada `propostas[i]`: `fornecedor` (string, min 1), `cnpj?`, `uf` (2), `regime` (`REGULAR`/`SIMPLES_NACIONAL`), `aliquotasEfetivasSimples?` (`{cbs, ibs, referencia}`; `referencia` obrigatória; formato inválido → 422 `ALIQUOTA_SIMPLES_INVALIDA`), `itens` (array 1..990; vazio → 422 `ITENS_OBRIGATORIOS`).

  Cada `itens[j]` (strict): `ncm?`, `nbs?` (**exatamente um** dos dois → 422 `NCM_NBS_EXCLUSIVOS`), `cst`, `cClassTrib` (`CST_INVALIDO`, `CCLASSTRIB_INVALIDO`), `descricao` (min 1), `quantidade` (> 0; `QUANTIDADE_INVALIDA`), `unidade` (`UNIDADE_OBRIGATORIA`), `valorOperacao` (sem CBS/IBS, não negativo; `VALOR_INVALIDO`), `impostoSeletivo?` (`{cst, cClassTribIS, baseCalculo, quantidade?, unidade?, impostoInformado?}`), `tributacaoRegular?` (`{cst, cClassTrib}`), `cAtivSN?`.

- **Saída 200:** `ResultadoEqualizador` + `proveniencia` (de `referenceData.proveniencia()`).
  - `propostas[]` (`ResultadoProposta`): `status` (`OK` | `INDETERMINADO` | `COM_RESSALVA`), `indeterminacoes[]` (`{codigo, mensagem, acao?, item?}`), `ressalvas[]`, `avisos[]`, `valores` (`ValoresProposta`: `valorOperacao`, `cbs`, `ibsUf`, `ibsMun`, `ibsTotal`, `is`, `tributosSomadosAoPreco`, `totalDesembolsado`, `creditoRecuperavel`, `creditoCondicionado`, `custoLiquido`) ou `null`, `itens[]` (`ItemResultado`), `proveniencia`.
  - `ranking`: `{ disponivel: true, criterio: "MELHOR_OPCAO_FINANCEIRA", posicoes[], melhores[], empateNoPrimeiro, savingMelhorVsPior, excluidas[] }` ou `{ disponivel: false, motivo, codigo }`.
- **Erros:** 400 `ENTRADA_INVALIDA` (zod); 422 com `codigo` de domínio: `DATA_INVALIDA`, `REGIME_INVALIDO`, `FINALIDADE_OBRIGATORIA`, `PROPOSTAS_INVALIDAS`, `MUNICIPIO_FORA_DA_UF`, `MUNICIPIO_NAO_ENCONTRADO`, `ITENS_OBRIGATORIOS`, `NCM_NBS_EXCLUSIVOS`, `NCM_INVALIDO`, `NBS_INVALIDO`, `CST_INVALIDO`, `CCLASSTRIB_INVALIDO`, `UNIDADE_OBRIGATORIA`, `QUANTIDADE_INVALIDA`, `VALOR_INVALIDO`, `CITACAO_OBRIGATORIA`, `ALIQUOTA_INVALIDA`, `ALIQUOTA_SIMPLES_INVALIDA`, `ALIQUOTAS_NOMINAIS_NAO_ADMITIDAS_2026`, `REGRA_CAMPO_DESCONTINUADO`. Dentro da rotina, indeterminações (inclusive `MOTOR_LOCAL_NAO_VALIDADO`, `MOTOR_INDISPONIVEL`, `MOTOR_REJEITOU_OPERACAO`) aparecem como `INDETERMINADO` no resultado (200), não como erro HTTP.
- **Análise de fornecedores (Fase 2, WP10; ADR-006).** Todos os campos abaixo são **opcionais** (retrocompatível; `strict`). Nada é estimado: o que não for determinável vem como a string `INDETERMINADO` (nunca zero), com `motivo`/`acao`. Os blocos novos **não alteram** `status`, `valores` nem o `ranking`.

  Entrada nova:

  | Onde | Campo | Observação |
  |---|---|---|
  | raiz | `regraClassificacao?` | `{ limiteDiferencaCustoLiquidoPercentual?: decimal (pontos percentuais sobre o custo líquido da melhor proposta do ranking), limiteImpactoAnual?: decimal (R$/ano, diferença de custo líquido projetada), criticidadesQueExigemNegociacao?: ("ALTA"\|"MEDIA"\|"BAIXA")[] }`. Sem regra, ou sem nenhum critério → `classificacao: null` com `classificacaoMotivo: "regra não configurada"`. Limite inválido → 422 `REGRA_CLASSIFICACAO_INVALIDA`. Campo antigo `limiteDiferencaCreditoPercentual` (descontinuado) → 422 `REGRA_CAMPO_DESCONTINUADO`, sem conversão silenciosa (use `limiteDiferencaCustoLiquidoPercentual`) |
  | proposta | `simularHibrido?` | boolean; só fornecedor do Simples (422 `HIBRIDO_SOMENTE_SIMPLES`) |
  | proposta | `precoRenegociadoHibrido?` | array de valores UNITÁRIOS (sem CBS/IBS) na ordem de `itens`, `null` mantém o proposto; exige `simularHibrido` (422 `PRECO_RENEGOCIADO_SEM_SIMULACAO`, `PRECO_RENEGOCIADO_TAMANHO`, `PRECO_RENEGOCIADO_INVALIDO`) |
  | proposta | `volumeAnualEstimado?` | R$/ano, > 0, mesma base do valor da operação (sem CBS/IBS); 422 `VOLUME_ANUAL_INVALIDO` |
  | proposta | `criticidade?` | `ALTA` \| `MEDIA` \| `BAIXA` |
  | proposta | `decisaoComprador?`, `justificativaDecisao?` | `NEGOCIAR` \| `APOIAR` \| `MONITORAR` \| `SUBSTITUIR`. Justificativa (mín. 5 caracteres) obrigatória se SUBSTITUIR, se difere da sugestão ou se não há sugestão (422 `JUSTIFICATIVA_DECISAO_OBRIGATORIA`) |
  | proposta | `verificacaoFiscalComprador?` | `{ fonte, data (AAAA-MM-DD) }`; apenas ecoado (422 `DATA_VERIFICACAO_INVALIDA`) |

  Saída nova por `propostas[]` (sempre presentes; `null` quando não se aplicam, ex.: `simulacaoHibrida` sem `simularHibrido`):
  - `comparacaoRegime` (fornecedor regular OK: obtido = regular = crédito da própria proposta, diferença `"0.00"` e `0.0000`, motivo "fornecedor já apura IBS/CBS no regime regular — diferença por regime nula por definição"; regular INDETERMINADO segue INDETERMINADO): `{ status, rotulo: "Diferença de crédito por regime", creditoObtido, creditoRegimeRegular, diferencaCredito, diferencaPercentualSobreValor, valorOperacaoBase, observacao, custoLiquidoAtual?, custoLiquidoRegimeRegularMesmoValor?, origemAliquotasRegimeRegular, motivo?, acao? }`. `observacao`: "Diferença de crédito não é economia: o fornecedor do regime regular destaca CBS/IBS por fora do preço. Compare o custo líquido." Os dois custos líquidos (atual × regime regular com o mesmo valor da operação) vêm lado a lado. `creditoRegimeRegular` = crédito que o comprador teria se o fornecedor apurasse IBS/CBS no regime regular (mesma operação, mesma regra de crédito, via `TaxEnginePort`); `diferencaCredito = regular − obtido`; percentual sobre o valor da operação, 4 casas. Lado Simples indeterminado (2026, sem alíquotas efetivas, VSN-015…) → obtido e diferença `INDETERMINADO`.
  - `simulacaoHibrida` (com `simularHibrido`): `{ status, indeterminacoes[], enquadramentoOficial, rotuloPreco, precoRenegociadoInformado, valorOperacao, tributosDestacados, totalDesembolsado, creditoRecuperavel, creditoCondicionado, custoLiquido, cenarioAtual, ganhoCredito, deltaCustoLiquido, valorOperacaoEquilibrio, rotuloValorOperacaoEquilibrio, compradorSemCredito, impactoFornecedor: "NAO_DETERMINAVEL", mensagemImpactoFornecedor, ressalvas[], avisos[], avisoSituacaoFiscal }`. `valorOperacaoEquilibrio` = custoLiquidoAtual × (valorOperacaoHíbrido ÷ custoLiquidoHíbrido), só com saídas do motor, rotulado "aproximação linear — confirme informando esse preço renegociado (o portal recalcula com o motor oficial)" (premissa de proporcionalidade; centavos podem divergir); `INDETERMINADO` se algum termo for indeterminado ou zero. Sem preço renegociado, `rotuloPreco` = "mesmo valor da operação proposto — ajuste se o fornecedor renegociar". Fato gerador antes da vigência do enquadramento oficial (2027-01-01) → `INDETERMINADO` (`REGIME_HIBRIDO_NAO_VIGENTE_NA_DATA`).
  - `impacto`: `{ status, motivo?, criticidade, creditoRecuperavelCotacao, diferencaCreditoRegime (INFORMATIVA, não é critério; null se fornecedor regular), diferencaCustoLiquidoVsMelhor, volumeAnualEstimado, fatorProjecao, projecaoAnual: { rotulo: "projeção linear a partir desta cotação", creditoRecuperavelAnual, diferencaCreditoRegimeAnual } }`. Sem volume, `fatorProjecao` e `projecaoAnual` são `null`. `diferencaCustoLiquidoVsMelhor` (base do gatilho NEGOCIAR) = `{ status: "OK"\|"NAO_AVALIADO", motivo?, melhor: {indice, fornecedor, custoLiquido}\|null, custoLiquidoProposta, diferenca (R$), percentual (% sobre o custo líquido da melhor, 4 casas), motivoPercentual?, projecaoAnual: { rotulo, diferencaAnual }\|null (só com volume) }`: custo líquido da proposta − o da melhor do ranking (a melhor tem `0.00`); só existe com ranking comparável e a proposta nele, senão `NAO_AVALIADO` com o motivo do ranking.
  - `classificacao` (APOIAR só se o híbrido foi simulado, OK e `deltaCustoLiquido < 0`; ganho de crédito isolado nunca apoia. NEGOCIAR por custo líquido: diferença % ≥ limite, ou diferença anual projetada ≥ `limiteImpactoAnual`, ou criticidade listada com diferença > 0; critério sem base aparece como "não avaliado: <motivo>"; a diferença de crédito por regime não é critério): `{ sugerida: "NEGOCIAR"\|"APOIAR"\|"MONITORAR"\|null, motivoSemSugestao?, justificativa[], regraAplicada, substituirRequerConfirmacao: true, decisaoComprador?, justificativaDecisao? }` ou `null` (ver `classificacaoMotivo`). SUBSTITUIR nunca é sugerido. `decisaoComprador` (nível da proposta) ecoa a decisão mesmo sem regra.
  - `avisoSituacaoFiscal` (crédito > 0): "Crédito sujeito à quitação do IBS/CBS pelo fornecedor — situação fiscal não verificada por este portal." + `fundamentacaoCreditoCondicionado` (texto literal e `id` da tabela oficial `FUNDAMENTACAO_LEGAL`, ou `null`) e `verificacaoFiscalComprador` ecoada com o rótulo "informado pelo comprador, não verificado pelo portal".
  - Arquivos: `regime-comparado.ts`, `simples-hibrido.ts`, `impacto.ts`, `classificacao.ts`, `situacao-fiscal.ts`, orquestrados por `analise-fornecedor.ts` (chamado por `equalizar()`); o cálculo regular é injetado, sem importar motor.
- **Exemplo de payload** (placeholders):
  ```json
  {
    "dataFatoGerador": "<AAAA-MM-DD>",
    "compradorRegime": "REGULAR",
    "compradorUf": "<UF>",
    "compradorMunicipioIbge": "<codigo-IBGE>",
    "finalidadeUsoConsumoPessoal": false,
    "aliquotasNominaisInformadas": {
      "cbs": { "valor": "<pontos-percentuais>", "citacao": "<ato-legal-de-origem>" }
    },
    "propostas": [
      {
        "fornecedor": "<razao-social>",
        "cnpj": "<CNPJ-do-fornecedor>",
        "uf": "<UF>",
        "regime": "REGULAR",
        "itens": [
          {
            "ncm": "<NCM-8-digitos>",
            "cst": "<CST>",
            "cClassTrib": "<cClassTrib>",
            "descricao": "<descricao-do-item>",
            "quantidade": "<quantidade>",
            "unidade": "<unidade>",
            "valorOperacao": "<valor-unitario-sem-CBS-IBS>"
          }
        ]
      }
    ]
  }
  ```

### 3.5 `POST /api/auditar-nfe`

- **Arquivo:** `src/app/api/auditar-nfe/route.ts`. **Ports:** `XmlValidatorPort` (`validar(xml, "nfe")`), `TaxEnginePort` (`calcularObservabilidade`, via `auditarNfe()`). **Consumidor na UI:** `src/components/auditoria/auditoria-page.tsx`.
- **Propósito:** validar uma NF-e contra o XSD oficial, extrair o item, **recalcular pelo motor oficial** e comparar com o que o emitente declarou.
- **Entrada (duas formas):**
  - `multipart/form-data`: campo `file` (XML; até 5 MiB, `LIMITE_BYTES_XML = 5*1024*1024`) e, opcional, `aliquotas` (string JSON com `aliquotasNominaisInformadas`, validada por `aliquotasNominaisSchema`).
  - `application/json`: `{ "xml": "<string>", "aliquotasNominaisInformadas"?: {...} }` (zod `entradaAuditoriaSchema`, `strict`). Limite do corpo: 5 MiB + 512 KiB.
  - Outro `Content-Type` → 415 `TIPO_NAO_SUPORTADO`.
- **Saída 200:** `ResultadoAuditoria` (`src/lib/procurement/auditoria.ts`):
  - `statusGeral`: `CONFORME` | `DIVERGENTE` | `NAO_VERIFICAVEL`; `motivoStatusGeral`.
  - `xsd`: `{ valido, erros[], schema }` (`schema` ex.: `nfe/nota.xsd` ou `nfe/grupo.xsd`). `estruturaValida: boolean` = `xsd.valido`. **XML fora do XSD não bloqueia a auditoria:** vira o achado `ESTRUTURA_FORA_DO_LEIAUTE` (`{ codigo, mensagem, erros[] }`, com os erros do xmllint, até 50) e a auditoria dos valores (parser, insensível à ordem dos elementos) continua; os itens decidem `CONFORME`/`DIVERGENTE`/`NAO_VERIFICAVEL`. Só XML ilegível pelo parser (malformado, sem `infNFe`) é `NAO_VERIFICAVEL` sem itens.
  - `chave`: `{ presente, chave?, tamanhoValido?, dvValido?, dvInformado?, dvCalculado? }`; `achados[]` (ex.: DV inválido).
  - `documento`: `{ mod?, dhEmi?, emitenteCnpj?, emitenteCrt?, destinatarioUf? }` ou `null`.
  - `fatoGerador`: `{ data, campo: "ide/dhEmi", ano }`; `incidencia`: `{ municipio, campo: "entrega/cMun" | "dest/enderDest/cMun" | "ide/cMunFGIBS" | null, explicacao }`.
  - `itens[]` (`ItemAuditoria`): `status` (`CONFORME` | `DIVERGENTE` | `NAO_VERIFICAVEL`), `modo` (`COMPARACAO_PLENA` | `ALIQUOTA_INFORMADA_PELO_USUARIO` | `VERIFICACAO_ARITMETICA`), `origemAliquotas`, `motivo`, `entrada` (ncm, cst, cClassTrib, vBC), `tributos` (comparação xml × oficial por CBS, IBS-UF, IBS-Mun, IS, com Δ), `divergencias[]`, `memoriaCalculo`, `composicaoBase?` (informativa, só quando `vBC` difere de `vProd`: `vProd`, `vICMS`, `vPIS`, `vCOFINS`, `vBC`, `diferencaVBCMenosVProd`, `nota: "composição não verificada pelo portal"`; **não** é regra validada, o endpoint oficial de base unificada não foi portado; gera também o achado informativo `BASE_IBSCBS_DIFERE_DE_VPROD`).
  - `totais`: `{ comparados, divergencias[] }`; `proveniencia`: `{ adapter, versaoBase, versaoMotor }`.
- **Regras declaradas no código:** o município de incidência do IBS segue a precedência `entrega/cMun` → `dest/enderDest/cMun` → `ide/cMunFGIBS` (sem fallback para `ide/cMunFG`). Emitente do Simples (CRT 1, 2 ou 4) → `NAO_VERIFICAVEL`. Tolerância zero: qualquer diferença numérica é `DIVERGENTE`.
- **Erros:** 400 `ARQUIVO_OBRIGATORIO` (sem campo `file`), 400 `MULTIPART_INVALIDO`, 400 `JSON_INVALIDO` (campo `aliquotas`), 400 `ENTRADA_INVALIDA`; 413 `ARQUIVO_GRANDE_DEMAIS`; 415 `TIPO_NAO_SUPORTADO`; 422 `ALIQUOTAS_NOMINAIS_NAO_ADMITIDAS_2026`; **503 `VALIDADOR_XSD_INDISPONIVEL`** (XSDs ilegíveis ou `xmllint-wasm` não carregou; `ValidadorXsdIndisponivelError`). Em produção (Vercel) os XSDs de `public/xsd` e o `xmllint.wasm` só existem na função se rastreados: `next.config.ts` declara `outputFileTracingIncludes` para `/api/auditar-nfe`. Falhas inesperadas (500 `ERRO_INTERNO`) registram no log nome, `code`, mensagem (≤200 chars, sem quebras) e a 1ª linha de stack, nunca o XML. XML malformado, sem `infNFe` ou com DOCTYPE **não gera erro HTTP**: o parser (`ErroParseNfe`) é capturado e devolve `statusGeral: "NAO_VERIFICAVEL"` com a causa (`XML_VAZIO`, `XML_MUITO_GRANDE`, `DTD_NAO_PERMITIDO`, `XML_MALFORMADO`, `RAIZ_DESCONHECIDA`, `INFNFE_NAO_ENCONTRADO`, `LOTE_NAO_SUPORTADO`, `ELEMENTO_REPETIDO`, `ID_INVALIDO`).
- **Exemplo de payload** (JSON, placeholders):
  ```json
  {
    "xml": "<conteudo-XML-da-NF-e>",
    "aliquotasNominaisInformadas": {
      "cbs": { "valor": "<pontos-percentuais>", "citacao": "<ato-legal-de-origem>" }
    }
  }
  ```

### 3.6 `POST /api/consultar-nfe`

- **Arquivo:** `src/app/api/consultar-nfe/route.ts`. **Port:** `NfeConsultaPort` (`configurado()`, `consultarXml(chave)`). **Consumidor na UI:** `src/components/auditoria/auditoria-page.tsx`.
- **Propósito:** validar a chave de acesso e, se houver provedor configurado, buscar o XML pela chave.
- **Entrada:** `{ "chave": "<44 dígitos>" }` (zod `strict`, `chave` string min 1, limite 16 KiB).
- **Validação local antes da consulta:** tamanho 44 dígitos (400 `CHAVE_TAMANHO_INVALIDO`) e DV módulo 11 (422 `CHAVE_DV_INVALIDO`, com `dvInformado`/`dvCalculado` na mensagem).
- **Saída 200:**
  - Sem provedor (`NFE_API_URL`/`NFE_API_KEY` ausentes): `{ "configurado": false, "chave", "mensagem" }`.
  - Com provedor: `{ "configurado": true, "chave", "status": "OK", "xml": "<XML>" }` ou `{ "configurado": true, "chave", "status": "INDETERMINADO", "codigo", "mensagem", "acao"? }`.
  - Códigos de `INDETERMINADO` do adapter: `CHAVE_INVALIDA`, `CONSULTA_INDISPONIVEL`, `NFE_NAO_ENCONTRADA`, `CONSULTA_NAO_AUTORIZADA`, `CONSULTA_FALHOU`, `RESPOSTA_INVALIDA` (ver §5.6).
- **Erros:** 400 `ENTRADA_INVALIDA`, 400 `CHAVE_TAMANHO_INVALIDO`, 422 `CHAVE_DV_INVALIDO`, 500 `ERRO_INTERNO`.
- **Exemplo:** `{ "chave": "<chave-de-acesso-44-digitos>" }`.

### 3.7 `GET /api/referencia/ufs`

- **Arquivo:** `src/app/api/referencia/ufs/route.ts`. **Port:** `ReferenceDataPort.listarUfs()`. **Consumidor na UI:** `equalizador-page.tsx`.
- **Entrada:** nenhuma.
- **Saída 200:** `{ "ufs": [{ "codigo": <number>, "sigla": "<UF>", "nome": "<nome>" }], "proveniencia": {...} }`.
- **Erros:** 500 `ERRO_INTERNO` (ex.: `REFERENCE_DATA=rfb-http` com stub).

### 3.8 `GET /api/referencia/municipios`

- **Arquivo:** `src/app/api/referencia/municipios/route.ts`. **Port:** `ReferenceDataPort.listarUfs()`, `listarMunicipios(uf)`. **Consumidor na UI:** `compra-form.tsx`.
- **Query:** `uf` — obrigatória, 2 letras (convertida para maiúsculas).
- **Saída 200:** `{ "uf", "municipios": [{ "codigoIbge": <number>, "nome", "uf" }], "proveniencia" }`.
- **Erros:** 400 `UF_OBRIGATORIA`; 404 `UF_NAO_ENCONTRADA` (UF fora da tabela oficial); 500.

### 3.9 `GET /api/referencia/ncm-nbs`

- **Arquivo:** `src/app/api/referencia/ncm-nbs/route.ts`. **Port:** `ReferenceDataPort.buscarNcmNbs(termo, data, limite, tipo)`. **Consumidor na UI:** `ncm-combobox.tsx`, `importar-proposta.tsx`.
- **Query:**
  - `q` — obrigatória, mínimo 2 caracteres (código ou descrição; sem acento na comparação de descrição).
  - `data` — obrigatória, `AAAA-MM-DD` (vigência na data; sem data padrão).
  - `tipo` — opcional: `NCM` ou `NBS`.
  - `limite` — opcional, 1..100 (padrão 20).
- **Saída 200:** `{ "itens": [{ "codigo", "descricao", "tipo", "completo", "inicioVigencia"?, "fimVigencia"? }], "data", "proveniencia" }`. `completo` = NCM com 8 dígitos ou NBS com 9.
- **Erros:** 400 `TERMO_OBRIGATORIO`, 400 `DATA_INVALIDA`, 400 `TIPO_INVALIDO`, 500.

### 3.10 `GET /api/referencia/classificacoes`

- **Arquivo:** `src/app/api/referencia/classificacoes/route.ts`. **Port:** `ReferenceDataPort.classificacoesPorNcmNbs(codigo, data)`. **Consumidor na UI:** `classificacao-select.tsx`.
- **Query:** `codigo` — obrigatório (NCM 8 dígitos ou NBS 9 dígitos); `data` — obrigatória, `AAAA-MM-DD`.
- **Saída 200:** `ClassificacoesVinculadas`:
  - `{ "status": "OK", "codigo", "tipo": "NCM" | "NBS", "tpDoc": 55 | 91, "data", "classificacoes": ClassificacaoTributaria[], "proveniencia" }`
  - `{ "status": "INDETERMINADO", "codigo", "mensagem", "acao" }` (bloqueia a decisão na UI).
  - Cada `ClassificacaoTributaria`: `cClassTrib`, `cst`, `descricao`, `tipoAliquota`, `nomenclatura`, `percentuaisReducao {cbs, ibsUf, ibsMun}`, `flagsCredito`, `fundamentacaoLegal[]`, `exigeGrupoTributacaoRegular`, `calculoImplementado` (`false` = ajuste/monofasia não implementado pelo motor oficial), vigência.
- **Erros:** 400 `CODIGO_OBRIGATORIO`, 400 `DATA_INVALIDA`, 500.

### 3.11 `POST /api/parse-quote`

- **Arquivo:** `src/app/api/parse-quote/route.ts`. **Ports:** `QuoteExtractorPort` (via `createQuoteExtractor()`), `FileTextExtractorPort` (via `extrairTextoDeArquivo`). **Consumidor na UI:** `importar-proposta.tsx` (arquivo por `multipart` e texto por JSON).
- **Propósito:** extrair campos estruturados de uma proposta comercial (fornecedor, CNPJ, UF, regime, itens). **A LLM só propõe; a pós-validação em código decide** (ADR-004).
- **Entrada (duas formas):**
  - `multipart/form-data`, campo `file`: `.pdf`, `.xlsx`/`.xls`, `.csv`, `.docx`; até 5 MiB.
  - `application/json`: `{ "texto": "<texto da proposta>" }`; até 500.000 caracteres.
  - Outro `Content-Type` → 415.
- **Saída 200:**
  ```json
  {
    "adapter": { "id": "anthropic | openai-compatible | heuristic", "tipo": "ia | heuristica", "rotulo": "IA | Heurística local" },
    "proposta": {
      "fornecedor": { "valor", "trecho" }, "cnpj": { "valor", "trecho" }, "uf": { "valor", "trecho" },
      "regimeTributario": { "valor", "trecho" },
      "itens": [ { "descricao", "ncm", "nbs", "quantidade", "unidade", "valorUnitario" } ],
      "avisos": [ "..." ]
    },
    "textoExtraido": "<texto, truncado em 20.000 caracteres com marcador>"
  }
  ```
  Cada campo preenchido traz `trecho` (cópia literal do documento). Campo sem evidência fica `null`. `adapter.tipo` vira `heuristica` quando a IA falhou (`AVISO_IA_INDISPONIVEL` em `avisos`).
- **Erros:** formato padrão `{ "erro": { "codigo", "mensagem" } }`: 400 (corpo inválido, campo `file` ausente, JSON sem `texto`), 413 (arquivo > 5 MiB ou texto > 500.000 caracteres), 415 (tipo não suportado), 500 (`Falha interna ao processar a proposta.`). Códigos `ArquivoInvalidoError` usam 400, 413 ou 415.
- **Exemplo:** `{ "texto": "<texto-copiado-da-proposta>" }`.

---

## 4. Motores oficiais (APIs externas)

Os três repositórios oficiais estão em `.rfb/` no SHA do `scripts/rfb-sources.lock`. As rotas abaixo foram lidas nos controllers e nos YAML de configuração.

### 4.1 Motor oficial — regime regular (`calculadora-rtc-regime-regular` @ `f1eebd7`, app 1.7.2)

- **Context-path:** `/api` (`server.servlet.context-path` em `application-offline.yml`).
- **Porta padrão:** `8080` (`server.port`). **Management** (health e métricas): `9101`. A exposição é `health, prometheus`, com `prometheus` mapeado para `/metrics` (base `/`).
- **Perfil:** `offline` (lê `./calculadora/db/calculadora-pro.db` em modo somente leitura, `mode=ro`).
- **Jar:** `api-regime-geral.jar` (artefato `target/`).
- **Não há Dockerfile** no repositório oficial (verificado): a imagem precisa ser criada pela equipe que internaliza.

**Endpoints usados pelo portal (mapeamento 1:1 com o port):**

| Port (método) | Endpoint oficial | Controller (arquivo) | Corpo / resposta |
|---|---|---|---|
| `TaxEnginePort.calcularObservabilidade(operacao)` | `POST /api/calculadora/observabilidade/regime-geral` | `ObservabilidadeController` (`@RequestMapping("calculadora/observabilidade")` + `"regime-geral"`) | Req.: `OperacaoInput`. Resp.: 200 `ObservabilidadeROCDomain` (erros por item) ou 400/404/422 `ProblemDetailBody`. Headers: `x-calc-app-version`, `x-calc-db-version`, `x-warning-dados-simulados`. |
| `TaxEnginePort.calcularRegimeGeral(operacao)` | `POST /api/calculadora/regime-geral` | `CalculadoraTributoController` (`@RequestMapping("calculadora")` + `"regime-geral"`) | Req.: `OperacaoInput`. Resp.: 200 `ROCDomain` ou erro `ProblemDetailBody`. Primeiro erro de item falha a requisição inteira (comportamento do motor). |

Mapeamento de status: o adapter `RfbRtcHttpEngine` devolve **o status HTTP e o corpo exatamente como vieram** (`{status, body, headers}`). Só falha de transporte ou corpo não-JSON vira exceção (`"Resposta não-JSON do motor RTC"`). Timeout padrão do adapter: 30 s.

**Endpoints oficiais NÃO usados pelo portal** (listados para o inventário de internalização; controllers em `calculadora-rtc-regime-regular/src/main/java/br/gov/serpro/rtc/api/controller/`):

- `GET /api/versao/status` (perfil offline; `VersaoOfflineController`) — compara a versão local com a online (ver §8).
- `calculadora/base-calculo/*` (`BaseCalculoController`), `calculadora/pedagio` (`PedagioController`), `calculadora/xml/*` (`XMLController`), `calculadora/nfse/*` (`NfseController`), `dados-abertos/*` (`DadosAbertosController`), `DownloadController`, `GET calculadora/observabilidade/erros` (`ObservabilidadeController`).

### 4.2 Motor oficial — Simples Nacional (`calculadora-rtc-simples-nacional` @ `a926d5a`, app 1.0.2)

- **Context-path:** `/api`. **Porta padrão:** `8082`. **Management:** `9103` (`health, prometheus`).
- **Perfil:** `offline`, mesmo banco `calculadora-pro.db` gerado com a pasta `flyway/` do regime regular (`README` do repositório).
- **Não há Dockerfile** (verificado).

| Port (método) | Endpoint oficial | Controller | Observações |
|---|---|---|---|
| `SimplesEnginePort.calcularClassico(op)` | `POST /api/calculadora/observabilidade/simples-nacional` | `SimplesNacionalController` (`@RequestMapping("calculadora/observabilidade/simples-nacional")`) | Req.: `OperacaoSimplesInput`. Resp.: `ObservabilidadeSimplesDomain` ou `ProblemDetail`. |
| `SimplesEnginePort.calcularNaoAssistido(op)` | `POST /api/calculadora/observabilidade/simples-nacional/nao-assistido` | `SimplesNacionalController` (`@PostMapping(value="nao-assistido")`) | Req.: `OperacaoSimplesNaoAssistidaInput` (com `aliquotasEfetivas`). Resp.: idem. |
| `SimplesEnginePort.listarAtividades(consulta)` | `GET /api/calculadora/simples-nacional/atividades?data=&anexos=&tpDoc=&cClassTrib=` | `AtividadeSimplesController` (`@RequestMapping("calculadora/simples-nacional/atividades")`) | `data` obrigatório (ISO-8601 date). `anexos` repetível. Resp.: `AtividadeSimplesDomain[]`. |
| `SimplesEnginePort.buscarAtividade(codigo, consulta)` | `GET /api/calculadora/simples-nacional/atividades/{codigo}?data=&tpDoc=&cClassTrib=` | idem (`@GetMapping("{codigo}")`) | `data` obrigatório. Sem `anexos`. 404 corpo `""` (o adapter preserva o corpo vazio). |

Mapeamento de status: `RfbHttpSimplesEngine` repassa status e corpo (corpo vazio → `""`), e copia os headers `x-calc-*` em `headers` com nome em maiúsculas. Não há timeout explícito no adapter (usa o `fetch` padrão). Falha de rede propaga como exceção.

Também existe `GET /api/calculadora/observabilidade/simples-nacional/erros?codigo=` (não usado).

### 4.3 Serviço oficial DANFSe (`calculadora-rtc-gerador-danfse` @ `8d79e6b`, Go 1.27)

- **Fonte:** `.rfb/calculadora-rtc-gerador-danfse/api/swagger/swagger.yaml` (Swagger 2.0) e `internal/controller/router.go`.
- **Porta padrão:** `8080` (`SERVER_PORT`). **Atenção:** o mesmo padrão `8080` do motor de regime regular; ao rodar os dois no mesmo host, defina `SERVER_PORT` para um dos dois.
- **Container:** `Dockerfile` oficial (`golang:1.27.1` → `alpine`, `EXPOSE 8080`, `TZ=America/Sao_Paulo`).
- **CORS:** `AllowOrigins: ["*"]`, métodos `POST, OPTIONS` (`router.go`).
- **Limite de corpo:** `XML_MAX_SIZE_BYTES` (padrão 5 MiB; teto 32 MiB).

| Port (método) | Endpoint oficial | Contrato |
|---|---|---|
| `DanfseRendererPort.gerarPdf(xml, {canhoto})` (adapter `rfb-http`) | `POST {base}/api/danfse?canhoto=<true\|false>` | Req.: corpo = XML bruto da NFS-e (raiz `NFSe`), `Content-Type: application/xml`. Query `stc` (`0`=Válida, `1`=Substituída, `2`=Cancelada; **padrão 0**) — o adapter **não envia `stc`**. Resp.: 200 `application/pdf`; erro: `{ "sucesso": false, "mensagem": "...", "content"? }` (Swagger documenta 400). |

Saúde (não usado pelo portal): `GET /health/live` (liveness) e `GET /health/ready` (503 durante graceful shutdown). Telemetria OTLP é opcional (`OTEL_SDK_DISABLED=true` por padrão).

Não há no adapter nenhum header de autenticação: o serviço oficial não exige autenticação no código lido.

### 4.4 Consulta de NF-e — contrato **SUPOSTO** (`GenericRestNfeConsulta`)

- **Não há equivalente oficial** nos controllers lidos (regime regular e Simples não expõem consulta de NF-e por chave). O contrato abaixo é do código do portal, **[SUPOSIÇÃO]** de um provedor REST.
- `GET {NFE_API_URL}/nfe/{chave}` (caminho padrão `"/nfe/{chave}"`; o construtor aceita `caminho`, mas `createNfeConsulta()` não repassa esse parâmetro).
- Cabeçalhos: `Authorization: Bearer <NFE_API_KEY>` (`cabecalhoAuth` e `prefixoAuth` só configuráveis pelo construtor), `Accept: application/xml, text/xml`.
- Timeout: 15 s (`AbortSignal.timeout`).
- Respostas esperadas (conforme o adapter):

| Resposta do provedor | Resultado do port |
|---|---|
| 200 com corpo XML (inicia com `<`) | `{ status: "OK", xml }` |
| 200 sem XML | `INDETERMINADO` `RESPOSTA_INVALIDA` |
| 404 | `INDETERMINADO` `NFE_NAO_ENCONTRADA` |
| 401 / 403 | `INDETERMINADO` `CONSULTA_NAO_AUTORIZADA` (ação: verificar `NFE_API_KEY`) |
| Outro status não 2xx | `INDETERMINADO` `CONSULTA_FALHOU` |
| Falha de rede ou timeout | `INDETERMINADO` `CONSULTA_INDISPONIVEL` |
| Chave com tamanho ≠ 44 | `INDETERMINADO` `CHAVE_INVALIDA` |

A chave é normalizada antes da consulta; o DV não é verificado pelo adapter (a rota `consultar-nfe` já verifica o DV antes).

### 4.5 LLM — Anthropic (`AnthropicQuoteExtractor`)

- **Endpoint:** o SDK `@anthropic-ai/sdk` chama a API de Mensagens (`messages.create`). `baseURL` = `LLM_BASE_URL` quando definida; caso contrário, o padrão do SDK. **Não há validação de https** para `anthropic`.
- **Modelo padrão:** `MODELO_PADRAO = "claude-sonnet-5-5"` (`src/lib/quote/llm-extractors.ts`). **Confirme esse ID no provedor antes de implantar**: não foi possível verificá-lo a partir do repositório.
- **Parâmetros fixos:** `max_tokens: 16000`, `system: SYSTEM_PROMPT`, uma única `tool` `registrar_proposta` com `strict: true` e `input_schema: SCHEMA_PROPOSTA`, `tool_choice: {type: "tool", name: "registrar_proposta"}`, timeout 30 s (`LLM_TIMEOUT_MS`), `maxRetries: 0`.
- **Entrada:** texto truncado em 150.000 caracteres, envolto em `<documento>...</documento>`.
- **Pós-processamento:** `stop_reason === "max_tokens"` → erro; sem `tool_use` → erro. Qualquer erro cai na heurística com `AVISO_IA_INDISPONIVEL` (sem detalhes do erro, por privacidade).
- **Mapeamento port ↔ provedor:** `QuoteExtractorPort.extrair(texto)` → chamada acima → `SaidaLlm` (zod) → `posValidarProposta` (valida `trecho` literal, CNPJ com DV, UF, NCM/NBS rotulados). Não há endpoint oficial equivalente.

### 4.6 LLM — OpenAI-compatível (`OpenAICompatibleQuoteExtractor`, inclui Azure OpenAI e gateways)

- **Endpoint:** `POST {LLM_BASE_URL}/chat/completions`. Se a URL tiver query (ex.: `?api-version=` do Azure), ela é preservada (`urlChatCompletions`).
- **Validação:** `LLM_BASE_URL` deve ser `https`, exceto `localhost`, `127.0.0.1` e `[::1]`.
- **Cabeçalhos:** `content-type: application/json`, `authorization: Bearer <LLM_API_KEY>`, `api-key: <LLM_API_KEY>` (para Azure). Os dois são enviados sempre.
- **Corpo:** `{ model: LLM_MODEL, messages: [system, user], response_format: { type: "json_schema", json_schema: { name: "proposta_comercial", strict: true, schema: SCHEMA_PROPOSTA } } }`.
- **Resposta esperada:** `choices[0].message.content` com JSON (remove cercas ```` ```json ````). `finish_reason === "length"` ou conteúdo vazio → erro → heurística.
- **Timeout:** 30 s (`AbortController`). Erro HTTP → `HTTP <status>` → heurística.
- **Mapeamento:** não há endpoint oficial; o contrato é o do padrão de chat completions do provedor **[SUPOSIÇÃO de compatibilidade]**.

---

## 5. Matriz de substituição

Para cada port: interface **copiada do código** e checklist de implementação.

### 5.1 `TaxEnginePort` (`src/lib/ports/tax-engine.ts`)

```ts
export interface TaxEngineCallOptions {
  /**
   * `scheme://host` usado nas URLs `type` dos erros (o motor oficial deriva do Host da requisição).
   * Só afeta o adapter local; o padrão é `http://localhost`.
   */
  baseUrl?: string;
}

export interface TaxEnginePort {
  /** Identificador do adapter: "local-rtc" | "rfb-http". */
  readonly id: string;
  /** POST /calculadora/observabilidade/regime-geral (prioritário: erros por item, HTTP 200). */
  calcularObservabilidade(operacao: OperacaoInput, opts?: TaxEngineCallOptions): Promise<RtcHttpResponse>;
  /** POST /calculadora/regime-geral (primeiro erro falha a requisição inteira). */
  calcularRegimeGeral(operacao: OperacaoInput, opts?: TaxEngineCallOptions): Promise<RtcHttpResponse>;
}
```

Tipos de `OperacaoInput` e `RtcHttpResponse`: `src/lib/ports/rtc-dto.ts` → `src/lib/engines/rtc/official-types.ts`.

### 5.2 `SimplesEnginePort` (`src/lib/ports/simples-engine.ts`)

```ts
export interface SimplesEnginePort {
  readonly id: string;

  /** `POST /calculadora/observabilidade/simples-nacional` (contrato clássico, alíquotas por item). */
  calcularClassico(op: OperacaoSimplesInput): Promise<RespostaObservabilidade>;

  /** `POST /calculadora/observabilidade/simples-nacional/nao-assistido` (linha `aliquotasEfetivas`). */
  calcularNaoAssistido(op: OperacaoSimplesNaoAssistidaInput): Promise<RespostaObservabilidade>;

  /** `GET /calculadora/simples-nacional/atividades`. */
  listarAtividades(consulta: ConsultaAtividades): Promise<RespostaAtividades>;

  /** `GET /calculadora/simples-nacional/atividades/{codigo}` (404 => corpo `""`). */
  buscarAtividade(codigo: string, consulta: Omit<ConsultaAtividades, "anexos">): Promise<RespostaAtividade>;
}
```

### 5.3 `ReferenceDataPort` (`src/lib/ports/reference-data.ts`)

```ts
export interface ReferenceDataPort {
  readonly id: string;
  proveniencia(): Proveniencia;
  buscarNcmNbs(termo: string, data: string, limite?: number, tipo?: "NCM" | "NBS"): Promise<NcmNbs[]>;
  obterNcmNbs(codigo: string, data: string): Promise<NcmNbs | null>;
  /**
   * cClassTrib vinculadas ao NCM (8 dígitos) / NBS (9 dígitos) na data, pela MESMA regra do motor oficial
   * (ProcessamentoItemService: vínculo com o tipo de DFe + nomenclatura aplicável + anexos NCM/NBS e exceções).
   * INDETERMINADO = bloqueio na UI.
   */
  classificacoesPorNcmNbs(codigo: string, data: string): Promise<ClassificacoesVinculadas>;
  obterClassificacao(cClassTrib: string, data: string): Promise<ClassificacaoTributaria | null>;
  listarUfs(): Promise<Uf[]>;
  listarMunicipios(uf: string): Promise<Municipio[]>;
  obterMunicipio(codigoIbge: number): Promise<Municipio | null>;
}
```

Tipos auxiliares (`NcmNbs`, `ClassificacaoTributaria`, `ClassificacoesVinculadas`, `Uf`, `Municipio`): mesmo arquivo.

### 5.4 `XmlValidatorPort` (`src/lib/ports/xml-validator.ts`)

```ts
export interface XmlValidationResult { valido: boolean; erros: string[]; schema: string }
/** Validação de XML contra os XSDs oficiais. */
export interface XmlValidatorPort {
  readonly id: string;
  validar(xml: string, tipo: "nfe" | "nfse"): Promise<XmlValidationResult>;
}
```

### 5.5 `NfeConsultaPort` (`src/lib/ports/nfe-consulta.ts`)

```ts
import type { Indeterminado } from "./common";
/** Consulta de NF-e por chave de acesso em serviço externo (SEFAZ/provedor). */
export interface NfeConsultaPort {
  readonly id: string;
  configurado(): boolean;
  consultarXml(chave: string): Promise<{ status: "OK"; xml: string } | Indeterminado>;
}
```

### 5.6 `QuoteExtractorPort` e `FileTextExtractorPort` (`src/lib/ports/quote-extractor.ts`)

```ts
export interface QuoteExtractorPort {
  readonly id: string;
  extrair(texto: string): Promise<PropostaExtraida>;
}
export interface FileTextExtractorPort {
  readonly id: string;
  suporta(mime: string, nome: string): boolean;
  extrairTexto(arquivo: { nome: string; mime: string; bytes: Uint8Array }): Promise<string>;
}
```

Regra do port (comentário no arquivo): o extrator **nunca infere valores**; campo ausente vira `null`; campo preenchido traz `trecho`.

### 5.7 `DanfseRendererPort` (`src/lib/ports/danfse-renderer.ts`)

```ts
/** Geração do DANFSe (PDF) a partir do XML da NFS-e, conforme NT 008 SE/CGNFSe. */
export interface DanfseRendererPort {
  readonly id: string;
  gerarPdf(xml: string, opcoes?: { canhoto?: boolean }): Promise<Uint8Array>;
}
```

### 5.8 Checklist para implementar um novo adapter

1. **Escolha o port** e leia o comentário de contrato do arquivo em `src/lib/ports/`. Respeite a regra de **não inventar**: se o dado não puder ser determinado, retorne `INDETERMINADO` (com `codigo`, `mensagem`, `acao`) em vez de valor presumido.
2. **Crie o arquivo** em `src/lib/adapters/<port>/<nome>.ts`, com `readonly id` distinto e a interface completa (TypeScript não deve compilar com métodos faltando).
3. **Preencha a proveniência** (`fonte`, `versao`, `adapter`) em todo resultado que a exige (`Resultado<T>`).
4. **Erros de negócio não são exceções:** devolva a resposta do motor (status + corpo) como o `rfb-http` faz. Exceções ficam para falha de transporte e para `MotorLocalNaoValidadoError` (que vira 501 nas rotas de cálculo bruto).
5. **Registre a escolha** no `index.ts` do diretório: use `envChoice<Kind>("NOME_ENV", ["opcao1", "opcao2"], "padrao")` (ver `src/lib/adapters/tax-engine/index.ts`). Se a variável for nova, inclua-a no array `VARS` de `src/lib/adapters/registry.ts` (é ela que invalida o cache de `getAdapters()`).
6. **Variáveis:** nomeie a variável, documente-a em `.env.example`, na tabela da §2 e no `README.md`. Só use `NEXT_PUBLIC_` se o adapter rodar no navegador (ela vai ao bundle). **Segredos nunca** em `NEXT_PUBLIC_`.
7. **Testes unitários:** injete `fetchImpl` (como em `RfbRtcHttpEngine`/`GenericRestNfeConsulta`) e cubra status 200, 4xx, 5xx, timeout e corpo não-JSON. Atualize `src/lib/adapters/registry.test.ts` para a nova escolha.
8. **Conformidade (gate):** o corpus atual testa **os motores locais diretamente**. Para validar um novo adapter `TaxEnginePort`/`SimplesEnginePort` contra o corpus, é preciso parametrizar `conformance/regime-regular.test.ts` e `conformance/simples.test.ts` para chamar o port (hoje importam `processarObservabilidade`/`calcularRegimeGeral` e `LocalSimplesEngine`). A alteração fica fora deste escopo (`conformance/**`). Procedimento depois da parametrização:
   - subir os motores oficiais (`conformance/setup-official.sh`) ou o servidor do novo adapter;
   - `npm run conformance` (equivale a `vitest run conformance`). **Atenção:** o teste reescreve `conformance/RELATORIO-*.md` ao final de uma execução completa;
   - exigir 100% de aprovação no corpus (critério atual: `reprovadas 0`, `não validadas 0`).
   - Para comparação em tempo real: `npx tsx conformance/differential.ts --n=5000 --seed=2026` (usa `RTC_API_URL` e `RTC_SIMPLES_API_URL`, com padrões `http://localhost:8080/api` e `http://localhost:8082/api`).
9. **Teste de regra de nomenclatura e vínculo** (para `ReferenceDataPort`): o teste `src/lib/adapters/reference-data/snapshot-reference-data.test.ts` confronta a composição com o próprio motor; replique esse padrão.
10. **Atualize a documentação:** esta matriz, `.env.example`, `README.md` e `docs/INTERNALIZACAO.md`.

---

## 6. Limitações e pontos de atenção (encontrados no código)

### 6.1 Configuração inválida derruba todas as rotas
`getAdapters()` cria **todos** os adapters a cada chamada. Um valor inválido de `TAX_ENGINE`, `SIMPLES_ENGINE` ou `LLM_PROVIDER` (outros que os permitidos) lança erro para **todas** as rotas que chamam `getAdapters()`. Essas rotas respondem **500 `ERRO_INTERNO`** (o `tratarExcecao` não reconhece a exceção de configuração), enquanto `/api/health` responde **503 `CONFIGURACAO_INVALIDA`**. Em `envChoice`, o valor inválido gera erro; em `createQuoteExtractor`, valor desconhecido de `LLM_PROVIDER` não quebra, cai na heurística com aviso.

### 6.2 Base de cálculo por componentes (`gComponentesBC`) não é calculada localmente
`COMBINACOES_NAO_VALIDADAS` (`src/lib/engines/rtc/unsupported.ts`) catalogou o grupo `gComponentesBC` no item. Com ele, `LocalRtcEngine` lança `MotorLocalNaoValidadoError`. Em `/api/calcular`, a resposta é **501**. Nas rotas `equalizar` e `auditar-nfe`, a condição vira `INDETERMINADO` (`MOTOR_LOCAL_NAO_VALIDADO`). Para cobrir isso, use `TAX_ENGINE=rfb-http`.

### 6.3 `REFERENCE_DATA=rfb-http` é um stub
A criação do adapter exige `RTC_API_URL`. Depois disso, **todas** as chamadas rejeitam com `ReferenceDataRfbHttpNaoImplementadoError`, que não é `ErroEntrada`. Como resultado, as rotas `/api/referencia/*` e `/api/equalizar` respondem **500 `ERRO_INTERNO`**. Não use essa opção em produção.

### 6.4 Contrato do provedor NF-e configurável por variáveis
`createNfeConsulta()` aceita `NFE_API_PATH` (padrão `/nfe/{chave}`), `NFE_API_AUTH_HEADER` (padrão `Authorization`), `NFE_API_AUTH_PREFIX` (padrão `Bearer `) e `NFE_API_TIMEOUT_MS` (padrão 15000). O contrato padrão continua sendo uma suposição (§4.4) e precisa ser validado com o provedor real; a resposta ainda deve trazer o XML no corpo.

### 6.5 `DanfseRendererPort`: `rfb-http` sem consumidor e sem `stc`
- A tela `/danfse` usa o renderer `rfb-wasm` por padrão. O `.wasm` (~28 MB) é servido de `public/wasm` com cache `immutable` (`next.config.ts`) e carregado no navegador. O adapter `rfb-http` não tem consumidor no código atual.
- `HttpDanfseRenderer` não envia `stc`; o serviço usa `0` (Válida). NFS-e substituída (1) ou cancelada (2) não é gerada por essa via.

### 6.6 Formato de erro em `/api/parse-quote` (resolvido)
A rota passou a usar o mesmo formato das demais: `{ "erro": { codigo, mensagem } }`.

### 6.7 Motores oficiais contatam a internet no modo offline
Nos dois motores oficiais, `VersaoOfflineService` consulta uma URL de versão no evento `ApplicationReadyEvent` (regime regular: até 3 tentativas com backoff de 2 s; ver também `docs/INTERNALIZACAO.md` §6.3). O padrão aponta para `https://piloto-cbs.tributos.gov.br/...`. A variável é `VERSAO_OFFLINE_URL` no regime regular e `VERSAO_URL` no Simples (**nomes diferentes**). Em rede corporativa sem acesso à internet, o motor sobe com avisos de falha, mas não para. Defina a variável para um endereço interno ou bloqueie a saída (§8).

### 6.8 Alíquotas de 2026 da base oficial
`docs/DADOS_OFICIAIS.md` registra que `ALIQUOTA_REFERENCIA` tem apenas CBS, IBS-UF e IBS-Mun de 2026 e que essas são "alíquotas de teste" do banco oficial. Para fato gerador em 2026, o motor usa essas alíquotas. **Antes de qualquer uso decisório, confirme com a equipe responsável o status desses valores.** Este documento não os valida.

### 6.9 Conformidade e `npm test`
`vitest.config.ts` inclui `conformance/**/*.test.ts`. Assim, **`npm test` também executa o corpus e reescreve** `conformance/RELATORIO-*.md`. Mantenha os relatórios versionados e confira o `git diff` depois de rodar.

### 6.10 Nenhuma autenticação nas rotas
Não há `middleware.ts` nem verificação de identidade em `src/app/api/**`. Qualquer cliente que alcance o servidor consegue chamar as rotas. Isso inclui `POST /api/parse-quote`, que usa a chave `LLM_API_KEY` e gera custo no provedor, e `POST /api/consultar-nfe`, que usa `NFE_API_KEY`. Em ambiente corporativo, a proteção precisa vir de SSO/proxy reverso à frente do portal.

### 6.11 Rotas sem consumidor na UI
`POST /api/calcular` e `POST /api/simples` existem e estão testados (`route.test.ts`), mas nenhuma tela os chama hoje. São rotas de repasse para integrações futuras. As demais rotas são usadas pelas telas `/equalizador` e `/auditoria-nfe`.

### 6.12 Dados no navegador
O equalizador grava `{ form, resultado }` em `sessionStorage` (chave `CHAVE_SESSAO`). O conteúdo inclui fornecedor, CNPJ, itens e valores digitados. Esses dados ficam no navegador até o fim da aba. Não há `localStorage`.

---

## 7. Fontes lidas

- Ports: `src/lib/ports/{common,danfse-renderer,index,nfe-consulta,quote-extractor,reference-data,rtc-dto,simples-engine,tax-engine,xml-validator}.ts`
- Adapters: `src/lib/adapters/{registry,env}.ts` e `*/index.ts`, `*/rfb-http*.ts`, `*/local*.ts`, `xml-validator/xsd-validator.ts`, `nfe-consulta/{generic-rest,not-configured}.ts`, `danfse/{http-danfse-renderer,wasm-danfse-renderer}.ts`, `reference-data/snapshot-reference-data.ts`
- Rotas: `src/app/api/**/route.ts` e `src/app/api/_lib/http.ts`
- Domínio: `src/lib/procurement/{schema,tipos,equalizador,auditoria}.ts`, `src/lib/quote/{index,llm-extractors,file-extractors,validation,heuristic-extractor}.ts`, `src/lib/nfe/{chave-acesso,parser}.ts`
- Motores locais: `src/lib/engines/rtc/{official-types,unsupported,errors}.ts`, `src/lib/engines/simples/{official-types}.ts`
- Cliente da UI: `src/components/shared/{api,api-types,use-health,session}.ts`; auditoria `src/components/auditoria/*`; danfse `src/components/danfse/danfse-page.tsx`; equalizador `src/components/equalizador/{equalizador-page,compra-form,importar-proposta,ncm-combobox,classificacao-select,estado}.ts(x)`; layout `src/components/layout/*`, `src/app/{layout,page}.tsx`, `src/app/equalizador/page.tsx`, `src/app/auditoria-nfe/page.tsx`, `src/app/danfse/page.tsx`
- Documentação e conformidade: `docs/adr/ADR-005-aliquotas-pos-2026-e-simples.md`, `docs/DADOS_OFICIAIS.md`, `conformance/README.md`, `conformance/RELATORIO-*.md`, `conformance/setup-official.sh`, `scripts/{rfb-sources.lock,fetch-rfb-sources.sh,build-danfse-wasm.sh}`
- Oficial: `.rfb/calculadora-rtc-regime-regular/src/main/java/.../controller/*.java`, `application-offline.yml`; `.rfb/calculadora-rtc-simples-nacional/...`; `.rfb/calculadora-rtc-gerador-danfse/{api/swagger/swagger.yaml,internal/controller/router.go,README.md,Dockerfile}`
- Ativos: `public/wasm/danfse.meta.json`, `public/xsd/README.md`, `next.config.ts`, `package.json`
