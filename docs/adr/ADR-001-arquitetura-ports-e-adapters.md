# ADR-001 — Arquitetura hexagonal (Ports & Adapters)

**Status:** aceita (registro das decisões já presentes no código, em 2026-11-28; sem decisão nova)

## Contexto
O portal depende de motores tributários oficiais da Receita Federal (regime regular, Simples Nacional e
DANFSe), de dados oficiais, de um provedor opcional de consulta de NF-e e de um provedor opcional de LLM.
A internalização em ambiente corporativo exige trocar cada uma dessas integrações (por exemplo, o motor local
pelo motor oficial hospedado internamente) **sem alterar a regra de negócio**. Também é obrigatório que nenhum
valor tributário seja presumido.

## Decisão
1. **Contratos em `src/lib/ports/`.** Interfaces TypeScript: `TaxEnginePort`, `SimplesEnginePort`,
   `ReferenceDataPort`, `XmlValidatorPort`, `NfeConsultaPort`, `QuoteExtractorPort`, `FileTextExtractorPort`,
   `DanfseRendererPort`.
2. **Implementações em `src/lib/adapters/<port>/`** (e `src/lib/quote/` para extração de propostas). A regra de
   domínio (`src/lib/procurement/`, `src/lib/quote/validation.ts`) depende apenas dos ports.
3. **Escolha por variável de ambiente.** `getAdapters()` (`src/lib/adapters/registry.ts`) e o `index.ts` de cada
   port usam `envChoice(...)`. Os padrões são locais e offline, com duas exceções: a extração de propostas usa a
   heurística quando não há chave de LLM, e a consulta de NF-e fica "não configurada" sem URL e chave.
4. **Só as rotas `/api` chamam `getAdapters()`.** A UI conversa com o backend por `fetch`
   (`src/components/shared/api.ts`) e não importa motor nem dado oficial.
5. **Contrato oficial preservado.** O port do motor recebe o `OperacaoInput` oficial e devolve
   `RtcHttpResponse` (status, corpo e headers do motor). Assim, trocar o motor local pelo oficial não muda o
   contrato exposto em `/api/calcular` e `/api/simples`.
6. **Resultado com indeterminação.** Ports que podem não determinar um valor retornam `Resultado<T>` = `OK` ou
   `INDETERMINADO` (com `codigo`, `mensagem` e `acao`). A UI bloqueia a decisão correspondente. Isso implementa a
   regra "nenhum dado inventado".

## Consequências
- (+) Troca de motor, dado, provedor de NF-e ou de LLM por variável de ambiente. O adapter oficial é repasse 1:1.
- (+) Adapters de rede recebem `fetchImpl` injetado, o que permite testes sem rede.
- (−) Duas implementações do motor (local e oficial) que precisam permanecer equivalentes. A garantia vem do corpus
  de conformidade (`docs/CONFORMIDADE.md`), mas hoje esse corpus testa os motores locais diretamente, e não os
  ports (ver `docs/API_MAP.md` §5.8).
- (−) Configuração inválida de uma variável afeta todas as rotas que chamam `getAdapters()` (ver `docs/API_MAP.md` §6.1).
- (−) O adapter `rfb-http` do DANFSe não tem consumidor. A tela `/danfse` usa o adapter `rfb-wasm` (`docs/API_MAP.md` §6.5).
