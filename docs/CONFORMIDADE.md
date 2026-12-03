# Conformidade do motor local com o motor oficial da RFB

Este documento consolida os resultados de conformidade entre os motores **locais** (TypeScript, em
`src/lib/engines/`) e os motores **oficiais** da Receita Federal, e explica o que fica fora do escopo e como reproduzir.

Os números abaixo foram conferidos em dois lugares: nos relatórios gerados (`conformance/RELATORIO-*.md`) e na
contagem direta dos arquivos do corpus (`conformance/corpus/`, lida sem executar a suíte). A suíte não foi rodada
novamente para este documento, porque ela reescreve os relatórios.

## 1. Resultados

| Conjunto | Requisições | Itens enviados | Resultado | Evidência |
|---|---:|---:|---|---|
| Regime regular (corpus golden master) | 711 | 13.995 | **698/698 idênticas** ao motor oficial (100%); 0 reprovadas; 0 não validadas; 13 fora do escopo | `conformance/RELATORIO-regime-regular.md` |
| Simples Nacional (corpus golden master) | 1.817 | 10.255 | **1.817/1.817 idênticas** (100%); 0 reprovadas; 0 não suportadas | `conformance/RELATORIO-simples.md` |
| Diferencial (fuzz), motor local × motor oficial rodando | 5.000 (seed 2026) | — | **5.000/5.000 idênticas**; 0 divergentes; 0 recusadas | `conformance/README.md`, seção "Teste diferencial" |
| Diferencial, rodada menor | 500 (seed 1) | — | 500/500 idênticas | citado em `conformance/README.md`; **não há relatório salvo** |

- **Versões do motor oficial usadas no corpus:** regime regular `1.7.2`; Simples Nacional `1.0.2` (SHA
  `a926d5a`); base de dados `V0073` (73 migrações Flyway oficiais). Registradas em `meta.motor` e em
  `conformance/corpus/manifest.json`.
- **Corpus total:** 2.528 requisições em 59 arquivos (58 lotes mais `manifest.json`), com 23.720 itens. Por código de
  status: regime regular HTTP 200×600, 422×77, 404×21, 400×13; Simples HTTP 200×1.766, 422×49, 404×1, 400×1.
- **Escopo das origens do corpus:** tabelas oficiais, literais dos testes e exemplos oficiais, e parâmetros de teste
  (bases de cálculo, alíquotas nominais de teste e datas de fronteira). Os parâmetros de teste não são dado tributário
  e estão identificados em `conformance/README.md`.

## 2. Critérios de comparação

- **Comparação por igualdade profunda** entre o `response` do corpus e a saída do motor local, após as normalizações do
  `conformance/README.md`:
  1. campos `timestamp` viram `"<TIMESTAMP>"`;
  2. listas de erros `VAL-*` são comparadas sem depender da ordem (o motor usa um `Set`);
  3. casos `naoDeterministico` (`POST /regime-geral` com vários itens inválidos, em que o motor devolve o primeiro erro
     que terminar) comparam o status HTTP e o tipo do erro, e não o corpo inteiro.
- **Header** `x-warning-dados-simulados` também é conferido (campo `warn`).
- **Nenhum caso é ajustado para passar.** Divergência aparece como falha no relatório.

## 3. O que fica fora do escopo do motor local

### 3.1 Endpoints não portados
Não estão no corpus nem nos ports:
- `calculadora/pedagio` (9 requisições do corpus, classificadas como "fora do escopo" no relatório);
- `calculadora/base-calculo/base-calculo-unificada` e `base-calculo-unificada-nfse` (4 requisições, "fora do escopo");
- geração e validação de XML (`/xml/**`), NFS-e (`/nfse/**`), `dados-abertos`, `base-calculo/is-mercadorias`,
  `cbs-ibs-mercadorias`, `GET observabilidade/erros` e o endpoint assistido do Simples.

No total, o relatório do regime regular marca 13 requisições como fora do escopo.

### 3.2 Combinações que o motor local recusa
- **`gComponentesBC`** (base de cálculo por componentes, `BaseCalculoUnificadaService`) no item: o motor local lança
  `MotorLocalNaoValidadoError`. Essa condição está catalogada em `src/lib/engines/rtc/unsupported.ts`. Não há caso do
  corpus que a exercite, então o status da conformidade para ela é "não validado".
- **O relatório de regime regular registra 0 não validadas**, porque nenhum caso do corpus cai nessa condição.

### 3.3 Itens cujo cálculo ainda não é implementado pelo motor oficial
Não são uma falha do port. São um estado devolvido pelo próprio motor oficial, que o port reproduz:
- **`CAL-007` / `NAO_IMPLEMENTADO`:** 1.834 itens do corpus de regime regular. São cClassTrib cujo tratamento tem
  ajuste ou monofasia (`TRTR_IN_POSSUI_AJUSTE`), ainda não implementados no motor oficial. **O port não calcula esses
  itens.** Ele devolve o mesmo estado que o motor oficial.
- **Simples `VSN-027`** ("cClassTrib sem tratamento implementado no cálculo do Simples Nacional", `src/lib/engines/simples/codigos.ts`): 90 itens `NAO_IMPLEMENTADO`. É a mesma categoria do `CAL-007` (tratamento não implementado), no motor do Simples.

### 3.4 Dados que o motor oficial não contém (e que o portal não inventa)
- Alíquotas após 2026 (`ALIQUOTA_PADRAO` vazia; `ALIQUOTA_REFERENCIA` só para 2026). Para fato gerador em 2027 ou
  depois, o cálculo exige alíquotas nominais informadas pelo comprador com citação (ADR-005).
- Anexos I–V, faixas e Fator R do Simples Nacional. O motor recebe as alíquotas efetivas como entrada.

### 3.5 Escopo do corpus em relação aos ports
- O corpus testa **os motores de cálculo** (`TaxEnginePort` e `SimplesEnginePort`, via motores locais).
- Não testa `ReferenceDataPort` diretamente. A composição do vínculo NCM/NBS↔cClassTrib é testada em
  `src/lib/adapters/reference-data/snapshot-reference-data.test.ts`.
- Não testa `XmlValidatorPort`, `DanfseRendererPort`, `NfeConsultaPort` nem `QuoteExtractorPort`.

## 4. Comportamento de recusa

Quando o motor local não consegue garantir fidelidade ao oficial, ele **recusa** em vez de devolver um número
possivelmente divergente.

| Onde | Comportamento |
|---|---|
| `POST /api/calcular` e `POST /api/simples` | Exceção `MotorLocalNaoValidadoError` → **HTTP 501**, `codigo: "MOTOR_LOCAL_NAO_VALIDADO"`. A mensagem orienta a usar o motor oficial (`TAX_ENGINE=rfb-http` / `SIMPLES_ENGINE=rfb-http`) ou a bloquear a decisão. |
| `POST /api/equalizar` e `POST /api/auditar-nfe` | A condição vira um resultado `INDETERMINADO` com `codigo: "MOTOR_LOCAL_NAO_VALIDADO"` e `acao` (usar o motor oficial ou bloquear). A resposta é HTTP 200. |
| Adapter `rfb-http` | Não recusa por fidelidade: repassa a resposta do motor oficial como ela veio. |

A recusa só existe no adapter local. Quem usa `TAX_ENGINE=rfb-http` ou `SIMPLES_ENGINE=rfb-http` recebe a resposta
do motor oficial hospedado.

## 5. Como reproduzir

### 5.1 Verificação offline (não precisa dos motores oficiais no ar)
Os testes de conformidade leem o corpus, que é o golden master, e rodam o motor local sobre ele.

```bash
npm run conformance      # equivale a: vitest run conformance
```

**Atenção:** ao final de uma execução completa, o teste **reescreve** `conformance/RELATORIO-regime-regular.md` e
`conformance/RELATORIO-simples.md`. Confira o `git diff` depois.

Para depurar um lote, use o filtro `RTC_ONLY=<trecho-do-nome>`. Com filtro, o relatório não é gerado.

`npm test` também executa `conformance/**/*.test.ts` (ver `vitest.config.ts`), então também reescreve os relatórios.

### 5.2 Regenerar o corpus (precisa dos motores oficiais no ar)

```bash
export JAVA_HOME=<JDK 25>
export RFB_REGIME_SRC=<checkout de calculadora-rtc-regime-regular>   # somente leitura
export RFB_SN_SRC=<checkout de calculadora-rtc-simples-nacional>      # somente leitura
conformance/setup-official.sh          # copia para conformance/work/, gera o SQLite (flyway:migrate), compila e sobe as APIs
npx tsx conformance/generate-corpus.ts # regrava conformance/corpus/** (RFB_REGIME_SRC lê testes e docs oficiais)
conformance/stop-official.sh           # para as APIs
```

- Portas: regime regular `http://localhost:8080/api` (management 9101); Simples `http://localhost:8082/api` (management 9103).
  O gerador aceita `RFB_REGIME_URL` e `RFB_SN_URL` para outras portas.
- Opções: `--only=<trecho>` (regrava só alguns lotes), `--out=<dir>`, `--dry` (só conta).
- A geração é determinística (três execuções seguidas dão o mesmo resultado, byte a byte).

### 5.3 Diferencial (fuzz) contra os motores oficiais no ar

```bash
npx tsx conformance/differential.ts --n=5000 --seed=2026
```

Usa `RTC_API_URL` (padrão `http://localhost:8080/api`) e `RTC_SIMPLES_API_URL` (padrão `http://localhost:8082/api`).
As requisições partem das estruturas do corpus e recebem bases, quantidades, datas, alíquotas nominais e alíquotas
efetivas sorteadas. Não há relatório salvo do diferencial: o resultado é a saída do terminal.

### 5.4 Pré-requisitos
- JDK 25 (`JAVA_HOME`) e acesso ao Maven Wrapper dos repositórios oficiais (ele baixa dependências na primeira execução).
- Fontes oficiais em `.rfb/` no SHA do lock (`bash scripts/fetch-rfb-sources.sh`).
- Banco gerado com `./mvnw flyway:migrate` a partir da pasta `flyway/` do regime regular (o `setup-official.sh` faz isso).

## 6. Limitações deste documento
- Os resultados valem para as versões do lock e do corpus (regime `1.7.2`, Simples `1.0.2`, base `V0073`). Atualizar o
  lock exige regenerar o corpus e rodar a conformidade de novo.
- O relatório de conformidade mede equivalência **numérica e de contrato** para os casos do corpus. Não mede a qualidade
  da regra de negócio do portal (ex.: a escolha de cClassTrib pelo comprador).
- A ausência de divergência no corpus não cobre combinações que o corpus não contém. O diferencial amostra essa lacuna,
  mas com 5.000 requisições sorteadas.
