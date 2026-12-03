# ADR-002 — Snapshot oficial da base RFB (dados gerados, não digitados)

**Status:** aceita (registro retroativo das decisões do código, em 2026-11-28)

## Contexto
As tabelas de NCM/NBS, classificações tributárias (cClassTrib), situações tributárias, alíquotas, redutores,
UF e municípios precisam estar corretas para o cálculo. A Receita Federal publica essas tabelas como migrações
Flyway em SQL, no repositório `calculadora-rtc-regime-regular` (fonte única de dados). O repositório
`calculadora-rtc-simples-nacional` reutiliza a pasta `flyway/` do regime regular. Digitar esses dados à mão
seria uma fonte de erro e de divergência com o motor oficial.

## Decisão
1. **Commits fixados** em `scripts/rfb-sources.lock` (três repositórios: DANFSe, regime regular e Simples Nacional).
2. **`scripts/fetch-rfb-sources.sh`** clona (ou faz `checkout`) nesses SHAs em `.rfb/`. É idempotente e aborta se o
   SHA obtido não for o do lock.
3. **`scripts/extract-rtc-data.ts`** aplica as migrações (`B0001` + `V0002`…`V0073`, mais os callbacks
   `beforeMigrate`/`afterMigrate`) em um SQLite em memória (`better-sqlite3`). Os SQL são executados **sem edição**,
   e o resultado é exportado em JSON por domínio para `src/data/rtc/`.
4. **Formato:** decimais como texto (`CAST(... AS TEXT)`), para não perder precisão. Nomes de tabela e coluna
   originais.
5. **Rastreabilidade:** `src/data/rtc/meta.json` registra SHA e data de cada fonte, SHA-256 de cada SQL aplicado e
   SHA-256 de cada JSON gerado.
6. **Testes:** `scripts/extract-rtc-data.test.ts` confere hashes, contagens, ordem das migrações e que cada literal
   da base aparece nos SQL aplicados.
7. **Atualização:** alterar SHA e data no lock → `bash scripts/fetch-rfb-sources.sh` → `npm run extract:rtc` →
   regenerar o corpus (`conformance/generate-corpus.ts`) → `npm run conformance` como gate.

## Consequências
- (+) Dados reproduzíveis e auditáveis. Qualquer divergência de SHA ou hash é detectada.
- (+) O snapshot é lido pelo motor local e pelo `SnapshotReferenceData`, sem chamada de rede.
- (−) `VERSAO_BASE_DADO.VRBD_DATA` vem de `datetime('now')` em 11 migrações. Por isso `versao-base.json` e o hash
  dele mudam a cada extração. Os demais JSON são determinísticos.
- (−) A base traz alíquotas de 2026 que `docs/DADOS_OFICIAIS.md` descreve como "alíquotas de teste". Não há
  alíquotas após 2026 (ADR-005).
- (−) A base não contém Anexos I–V, faixas ou Fator R do Simples Nacional (LC 123). O Simples recebe as alíquotas
  efetivas informadas pelo comprador (ADR-005).
- (−) `SnapshotReferenceData` espelha em TypeScript a composição do vínculo NCM/NBS↔cClassTrib, porque as funções
  correspondentes do motor oficial são privadas. O teste `snapshot-reference-data.test.ts` confronta o resultado com o
  próprio motor.
