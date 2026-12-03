# Compra Líquida — Suprimentos

Ferramenta de apoio à decisão de compra com **CBS/IBS** (reforma tributária). Compara propostas de fornecedores pelo
custo líquido, audita NF-e e gera o DANFSe, usando os **motores oficiais da Receita Federal** e dados oficiais versionados.

## Visão do produto

| Módulo | Página | O que faz | Estado no código |
|---|---|---|---|
| **Equalizador de propostas** | `/equalizador` (parecer em `/equalizador/parecer`) | Compara até 3 propostas pelo custo líquido. Calcula, por item, CBS/IBS/IS pelo motor, crédito recuperável e ranking. Importa propostas em PDF, DOCX, XLSX, CSV ou texto. | UI e APIs prontas. Importação por IA depende de configuração (ver abaixo). |
| **Auditoria de NF-e** | `/auditoria-nfe` | Valida o XML contra o XSD oficial, extrai o item, **recalcula pelo motor oficial** e compara com o que o emitente declarou. Consulta por chave quando há provedor configurado. | UI e APIs prontas. A consulta por chave só funciona com `NFE_API_URL` e `NFE_API_KEY` (contrato do provedor ainda a validar). |
| **DANFSe** | `/danfse` | Gera o PDF do DANFSe a partir do XML da NFS-e com o **gerador oficial** (Go compilado para WebAssembly, rodando no navegador). | UI pronta. O serviço Go oficial também é suportado como alternativa. |

A página `/` redireciona para `/equalizador`.

## Princípios

- **Nenhum dado inventado.** Um valor vem de fonte oficial ou da entrada do usuário, com citação quando for alíquota.
  Quando algo não pode ser determinado, o resultado é `INDETERMINADO` com o motivo e a ação recomendada.
- **Bloqueio quando indeterminado.** A UI não toma a decisão correspondente.
- **IA só propõe.** A extração de propostas por LLM passa por pós-validação em código: cada campo precisa de um trecho
  literal do documento, e CNPJ, UF e NCM/NBS são conferidos (ADR-004). Sem IA, uma heurística local assume.
- **Motor local conferido contra o oficial.** Corpus de conformidade: regime regular **698/698** e Simples Nacional
  **1817/1817** requisições idênticas ao motor oficial. Quando o motor local não garante fidelidade, ele recusa (HTTP 501)
  em vez de devolver um número possivelmente divergente. Detalhes em `docs/CONFORMIDADE.md`.
- **Dados oficiais com origem fixada.** A base é gerada das migrações SQL oficiais, em SHAs fixados em
  `scripts/rfb-sources.lock` (ADR-002).
- **Sem retenção no servidor.** O código não grava arquivos nem banco. O equalizador guarda o formulário no
  `sessionStorage` do navegador, que é apagado ao fechar a aba.

## Stack

- **Aplicação:** Next.js 15.5.29 (App Router), React 19.1, TypeScript, Tailwind CSS 4, zod 4.
- **Domínio:** motor TypeScript do regime regular e do Simples Nacional (`src/lib/engines`), `decimal.js`, `fast-xml-parser`,
  `xmllint-wasm` (validação XSD).
- **Leitura de arquivos:** `pdf-parse`, `mammoth` (DOCX), `xlsx`.
- **IA (opcional):** `@anthropic-ai/sdk`, ou endpoint compatível com OpenAI (inclui Azure e gateways).
- **DANFSe:** código Go oficial compilado para WebAssembly (`public/wasm/`). Serviço Go opcional.
- **Testes e conformidade:** Vitest 5; `better-sqlite3` para o extrator de dados e para o gerador do corpus.
- **Motores oficiais (fora deste repositório):** Java 25 (regime regular e Simples Nacional) e Go 1.27 (DANFSe).

## Como rodar

```bash
npm i
npm run dev
```

Abra `http://localhost:3000`. Sem nenhuma variável de ambiente, o portal usa os **motores locais**, a **heurística** para
extração de propostas e deixa a **consulta de NF-e não configurada**. Não é preciso nenhum motor oficial rodando.

> `npm i` baixa `xlsx` de `https://cdn.sheetjs.com/...` (declarado em `package.json`). Em rede sem acesso a esse host, a
> instalação falha.

## Scripts

| Comando | Efeito |
|---|---|
| `npm run dev` | Servidor de desenvolvimento (`next dev`). |
| `npm run build` | Build de produção (`next build`). |
| `npm run start` | Servidor de produção (`next start`). |
| `npm run lint` | ESLint. |
| `npm run typecheck` | `tsc --noEmit`. |
| `npm test` | Roda a suíte completa do Vitest (`src/`, `scripts/` e `conformance/`). **Atenção:** a parte de conformance reescreve `conformance/RELATORIO-*.md`. |
| `npm run conformance` | Só o corpus de conformidade (`vitest run conformance`). Também reescreve os relatórios. |
| `npm run extract:rtc` | Regera `src/data/rtc/*.json` a partir de `.rfb/` (requer `bash scripts/fetch-rfb-sources.sh` antes). |
| `npm run build:wasm` | Recompila o DANFSe oficial para `public/wasm/` (requer Go 1.27). |

## Configuração

Todas as variáveis estão comentadas em [`.env.example`](.env.example). Principais:

| Variável | Padrão | Uso |
|---|---|---|
| `TAX_ENGINE` | `local` | `local` ou `rfb-http` (motor oficial do regime regular, em `RTC_API_URL`). |
| `SIMPLES_ENGINE` | `local` | `local` ou `rfb-http` (motor oficial do Simples, em `RTC_SIMPLES_API_URL`). |
| `REFERENCE_DATA` | `snapshot` | Dados de referência versionados. (`rfb-http` é stub: não use.) |
| `LLM_PROVIDER` | `anthropic` se houver `LLM_API_KEY`; senão `none` | `anthropic`, `openai-compatible` ou `none` (heurística). |
| `LLM_API_KEY`, `LLM_MODEL`, `LLM_BASE_URL` | — | Provedor de IA. Chave só no servidor. |
| `NFE_API_URL`, `NFE_API_KEY` | — | Provedor de consulta de NF-e. As duas juntas. |
| `NEXT_PUBLIC_DANFSE_RENDERER` | `wasm` | `wasm` (no navegador) ou `rfb-http` (serviço Go). **Variável pública.** |
| `NEXT_PUBLIC_DANFSE_API_URL` | — | Obrigatória só com `rfb-http`. **Variável pública.** |

## Deploy na Vercel

1. **Variáveis:** configure no projeto. Com os padrões, o portal roda sem motores externos. Para usar motores oficiais em
   `rfb-http`, `RTC_API_URL` e `RTC_SIMPLES_API_URL` precisam ser alcançáveis **a partir da Vercel**. Hosts internos
   normalmente não são. Nesse caso, hospede o portal dentro da rede (ver `docs/INTERNALIZACAO.md`).
2. **Runtime:** as rotas `/api` usam `runtime = "nodejs"`. Não as converta para Edge.
3. **Artefato DANFSe em `public/`:** `public/wasm/danfse.wasm` tem **29.113.949 bytes (~28 MB)** e é servido como arquivo
   estático. Ele é versionado no repositório porque a Vercel não tem Go para recompilá-lo. Antes do deploy, confirme no
   seu plano os limites de tamanho de arquivo estático e o consumo de transferência. O `next.config.ts` aplica cache
   `immutable` de um ano em `/wasm/*`.
4. **`xlsx`:** é instalado de uma URL de CDN (ver "Como rodar"). Garanta acesso a esse host no build.
5. **Pacotes externos ao bundle:** `pdf-parse`, `mammoth`, `xlsx` e `xmllint-wasm` estão em `serverExternalPackages` (`next.config.ts`).
6. **Segredos:** `LLM_API_KEY` e `NFE_API_KEY` são só de servidor. Não use o prefixo `NEXT_PUBLIC_`.

## Documentação

| Documento | Conteúdo |
|---|---|
| [`docs/API_MAP.md`](docs/API_MAP.md) | Arquitetura Ports & Adapters, tabela de integrações, cada rota `/api`, motores oficiais, matriz de substituição e limitações. |
| [`docs/openapi.yaml`](docs/openapi.yaml) | OpenAPI 3.1 das rotas `/api` do portal. |
| [`docs/INTERNALIZACAO.md`](docs/INTERNALIZACAO.md) | Roteiro para ambiente corporativo: motores em containers, variáveis, IA, NF-e, LGPD, observabilidade e checklist. |
| [`docs/CONFORMIDADE.md`](docs/CONFORMIDADE.md) | Resultados do corpus e do diferencial, o que fica fora do escopo e como reproduzir. |
| [`docs/DADOS_OFICIAIS.md`](docs/DADOS_OFICIAIS.md) | Origem e formato dos dados oficiais em `src/data/rtc/`. |
| [`docs/adr/`](docs/adr/) | Decisões de arquitetura: ADR-001 (ports e adapters), ADR-002 (snapshot oficial), ADR-003 (DANFSe em WebAssembly), ADR-004 (IA com pós-validação), ADR-005 (alíquotas pós-2026 e Simples). |
| [`conformance/README.md`](conformance/README.md) | Corpus golden master e como gerá-lo. |
| [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) | Licenças dos repositórios oficiais e das dependências npm. |

## Estrutura

```
src/app/            páginas (/equalizador, /auditoria-nfe, /danfse) e rotas /api
src/components/     telas por módulo e componentes compartilhados
src/lib/ports/      contratos (interfaces) dos motores, dados, provedores e extratores
src/lib/adapters/   implementações dos contratos e escolha por variável de ambiente
src/lib/engines/    motores locais (regime regular e Simples Nacional)
src/lib/procurement/ equalizador, auditoria de NF-e, ranking e crédito
src/lib/quote/      extração de propostas (IA e heurística) e leitura de arquivos
src/data/rtc/       dados oficiais gerados (versionados)
conformance/        corpus golden master e testes de conformidade
scripts/            fetch e extração dos dados oficiais; build do DANFSe em WebAssembly
public/wasm/        DANFSe oficial compilado (danfse.wasm, wasm_exec.js)
public/xsd/         XSDs oficiais de NF-e e NFS-e
.rfb/               fontes oficiais clonadas (ignorado pelo git; ver scripts/fetch-rfb-sources.sh)
```

## Avisos legais

As licenças dos componentes de terceiros estão em [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md). Os repositórios
oficiais da Receita Federal são MIT. Este repositório não declara, por enquanto, a licença do próprio projeto.
