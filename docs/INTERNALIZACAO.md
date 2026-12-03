# Roteiro de internalização em ambiente corporativo

Este roteiro leva o Compra Líquida para uma infraestrutura interna, com os motores oficiais da Receita Federal rodando
em containers próprios e o portal apontando para eles **somente por variáveis de ambiente**. Os detalhes de cada
integração estão em `docs/API_MAP.md`. A evidência de conformidade está em `docs/CONFORMIDADE.md`.

Ao final há uma lista de **decisões pendentes** que dependem da área responsável, não do código.

---

## 1. Topologia alvo

```
 Navegador (rede interna)
      │  HTTPS (proxy/SSO)
      ▼
 Portal Next.js (Node, `next start`)  ───── LLM_BASE_URL ──► gateway de IA interno   (opcional)
      │  │
      │  └── NFE_API_URL ───────────────► provedor de NF-e interno (opcional, contrato a validar)
      │
      ├── RTC_API_URL ──────────────────► motor regime regular  (container, :8080/api, mgmt :9101)
      ├── RTC_SIMPLES_API_URL ──────────► motor Simples        (container, :8082/api, mgmt :9103)
      └── (opcional; só com NEXT_PUBLIC_DANFSE_RENDERER=rfb-http) NEXT_PUBLIC_DANFSE_API_URL ──► DANFSe Go (container)

 Saída para a internet: NENHUMA, exceto o que for configurado explicitamente (ver §6.3).
```

- **Por que o portal não roda na Vercel neste cenário:** os motores ficam em rede interna, e a Vercel não alcança esses
  hosts. O portal precisa rodar dentro da mesma rede. Ele usa rotas em runtime Node (`runtime = "nodejs"`).
- O `public/wasm/danfse.wasm` (~28 MB) é servido como estático pelo próprio Next.js. Nenhum servidor extra é necessário
  para o caminho padrão (`rfb-wasm`).

---

## 2. Pré-requisitos

| Item | Versão / observação | Fonte |
|---|---|---|
| Node.js | Compatível com Next 15.5.29 (`package.json`) | `package.json` |
| JDK | **25** (regime regular e Simples) | READMEs oficiais |
| Maven | Não é preciso instalar: o Maven Wrapper baixa a versão. **Exige acesso ao repositório Maven** (proxy ou espelho interno) na primeira execução | READMEs oficiais |
| Go | **1.27** (só para recompilar o `.wasm` ou o serviço DANFSe) | `calculadora-rtc-gerador-danfse/go.mod`, `scripts/build-danfse-wasm.sh` |
| Docker | Para containers. **Os repositórios Java não têm Dockerfile**; o do DANFSe tem | verificado nos repositórios |
| Acesso ao GitHub (ou espelho) | Para `scripts/fetch-rfb-sources.sh`. Use `RFB_BASE_URL` para apontar para um espelho interno | `scripts/fetch-rfb-sources.sh` |

---

## 3. Passo a passo

### 3.1 Obter as fontes oficiais nos SHAs do lock

```bash
cd <raiz-do-repositorio>
RFB_BASE_URL=<espelho-interno-do-GitHub> bash scripts/fetch-rfb-sources.sh   # sem RFB_BASE_URL usa https://github.com/ReceitaFederal
```

O script é idempotente. Ele aborta se o SHA obtido for diferente do lock. Os três repositórios ficam em `.rfb/`, que
está no `.gitignore`.

### 3.2 Motor oficial do regime regular

```bash
cd .rfb/calculadora-rtc-regime-regular
./mvnw flyway:migrate -Dflyway.configFiles=./flyway/flyway-pro.conf --batch-mode --errors   # gera ./calculadora/db/calculadora-pro.db
./mvnw clean package
java -Dspring.profiles.active=offline -jar target/api-regime-geral.jar
```

- O perfil `offline` lê o banco em modo somente leitura (`mode=ro`). **Sem o banco gerado, a aplicação não inicia.**
- Porta: `8080` com context-path `/api`. Management: `9101` (`/health` e `/metrics`).
- Para containers, o banco deve ir em volume somente leitura (ou ser gerado no build da imagem).
- Para produção, a equipe precisa escrever o Dockerfile. O repositório oficial não traz um.

### 3.3 Motor oficial do Simples Nacional

```bash
cd .rfb/calculadora-rtc-simples-nacional
cp -r ../calculadora-rtc-regime-regular/flyway ./flyway          # o README manda usar a mesma pasta flyway/
./mvnw flyway:migrate -Dflyway.configFiles=./flyway/flyway-pro.conf --batch-mode --errors
./mvnw clean package
java -Dspring.profiles.active=offline -jar target/api-simples-nacional.jar
```

- Porta: `8082` com context-path `/api`. Management: `9103`.
- O script `conformance/setup-official.sh` faz esses passos para os dois motores, mas **inicia os jars com `nohup`** e é
  pensado para ambiente de teste. Não use como serviço de produção.

### 3.4 Serviço DANFSe (Go)

```bash
cd .rfb/calculadora-rtc-gerador-danfse
docker build -t danfse-go .
docker run -p 8081:8080 -e SERVER_PORT=8080 danfse-go:latest   # ajuste a porta do host
```

- O Dockerfile oficial usa `EXPOSE 8080`. **Conflito de porta padrão:** o serviço DANFSe (Go) e o motor do regime regular
  usam `8080` ao mesmo tempo. No DANFSe, a porta vem de `SERVER_PORT` (`.rfb/calculadora-rtc-gerador-danfse/internal/config/env.go`,
  padrão 8080); defina, por exemplo, `SERVER_PORT=8081` e ajuste o mapeamento. No motor Java, o
  `application-offline.yml` fixa `server.port: 8080` (Simples: `8082`); para mudá-lo use o mecanismo padrão do Spring Boot
  (`SERVER_PORT` no ambiente ou `--server.port=...`), que **não foi exercitado neste trabalho**. Alternativa sem alterar
  nada: mapear portas distintas no host (`-p 8081:8080`).
- Saúde: `GET /health/live` e `GET /health/ready`.
- Variáveis: `SERVER_PORT` (8080), `LOG_LEVEL` (`info`), `XML_MAX_SIZE_BYTES` (5 MiB; teto 32 MiB). Telemetria OTLP é
  opt-in (`OTEL_SDK_DISABLED=true` por padrão).
- Este serviço só é necessário se `NEXT_PUBLIC_DANFSE_RENDERER=rfb-http` for definido. Por padrão, a tela `/danfse` gera o PDF no navegador (`rfb-wasm`) e não usa este serviço (ver
  `docs/API_MAP.md` §6.5).

### 3.5 Variáveis de ambiente do portal

Configure no ambiente do servidor (secret manager ou arquivo fora do repositório). A lista completa e comentada está em
`.env.example`.

```bash
# Motor oficial do regime regular (repasse 1:1)
TAX_ENGINE=rfb-http
RTC_API_URL=http://<motor-regime-interno>:8080/api       # inclua o context-path /api

# Motor oficial do Simples Nacional (repasse 1:1)
SIMPLES_ENGINE=rfb-http
RTC_SIMPLES_API_URL=http://<motor-simples-interno>:8082/api

# Dados de referência: manter o snapshot versionado (rfb-http é STUB, não usar)
REFERENCE_DATA=snapshot

# Extração de propostas: escolha UMA das opções
#   a) sem IA (heurística local, sem rede):
LLM_PROVIDER=none
#   b) gateway interno compatível com OpenAI (exige https, exceto localhost):
# LLM_PROVIDER=openai-compatible
# LLM_BASE_URL=https://<gateway-interno>/v1
# LLM_MODEL=<modelo-disponivel-no-gateway>
# LLM_API_KEY=<segredo-no-secret-manager>

# Consulta de NF-e: deixe vazio até o contrato do provedor ser validado (docs/API_MAP.md §4.4)
# NFE_API_URL=
# NFE_API_KEY=

# DANFSe: a tela /danfse usa o padrão (wasm). Defina só para usar o serviço Go (rfb-http).
# NEXT_PUBLIC_DANFSE_RENDERER=rfb-http
# NEXT_PUBLIC_DANFSE_API_URL=http://<danfse-interno>:8081
```

**Rollback sem alterar código:** volte `TAX_ENGINE=local` e `SIMPLES_ENGINE=local`. Os motores locais estão
verificados contra o corpus (`docs/CONFORMIDADE.md`). Reinicie o processo do portal depois de mudar as variáveis.

### 3.6 Build e execução do portal

```bash
npm ci
npm run build
npm run start            # next start, porta padrão 3000
```

O portal precisa de Node no runtime (as rotas `/api` declaram `runtime = "nodejs"`). Não use Edge.

### 3.7 Verificação pós-deploy (smoke test)

1. **Saúde do portal:**
   ```bash
   curl -s http://<portal>/api/health
   ```
   Esperado: `motorRegimeRegular: "rfb-http"`, `motorSimples: "rfb-http"`, `dadosReferencia: "snapshot"`,
   `extratorPropostas.tipo` conforme a opção escolhida, e `proveniencia.versao` com o SHA do lock.
2. **Saúde dos motores** (management):
   ```bash
   curl -s http://<motor-regime-interno>:9101/health
   curl -s http://<motor-simples-interno>:9103/health
   ```
3. **Caso do corpus:** escolha um `request` de `conformance/corpus/regime-regular/` e envie ao portal. Compare o status e
   o corpo com o `response` do corpus. Diferenças em `timestamp` e nas URLs `type` dos erros são esperadas: as
   normalizações estão em `conformance/README.md`.

### 3.8 Atualização da base oficial (quando a RFB publicar nova versão)

1. Altere **SHA e data** em `scripts/rfb-sources.lock`.
2. `bash scripts/fetch-rfb-sources.sh`
3. `npm run extract:rtc` (regera `src/data/rtc/*.json` e `meta.json`).
4. `npx vitest run scripts` (confere `meta.json` × JSON × SQL fonte).
5. Atualize os motores oficiais no mesmo SHA (§3.2 e §3.3) e regere o corpus:
   `conformance/setup-official.sh` seguido de `npx tsx conformance/generate-corpus.ts`.
6. **Gate de conformidade:** `npm run conformance`. Só siga se o relatório continuar com 100% de aprovação e zero
   reprovações. Revise o `git diff` dos relatórios.
7. Atualize `docs/CONFORMIDADE.md` com os novos números e versões.

Atenção: `VERSAO_BASE_DADO.VRBD_DATA` muda a cada extração (ver `docs/DADOS_OFICIAIS.md`). Esperar diferença em
`versao-base.json` e no hash dele no `meta.json` é normal.

---

## 4. Inteligência artificial

| Opção | Quando usar | O que sai do ambiente |
|---|---|---|
| `LLM_PROVIDER=none` | Padrão seguro. Sem IA, a extração usa a heurística local (regex). Campos sem evidência ficam vazios | Nada |
| `openai-compatible` + gateway **interno** | Quando a área de IA oferecer um gateway com política de retenção definida | Texto da proposta (até 150.000 caracteres) e prompt, para o gateway |
| `anthropic` | Só com aprovação formal de uso do provedor e com `LLM_BASE_URL` apontando para um proxy interno, se houver | Texto da proposta, para o provedor (ou proxy) |

Pontos obrigatórios:

- **Retenção zero no provedor ou gateway.** O código do portal não grava nada, mas **não controla a retenção do provedor**.
  Isso precisa estar em contrato ou na configuração do gateway.
- **Modelo padrão:** `claude-sonnet-5-5` (`MODELO_PADRAO` em `src/lib/quote/llm-extractors.ts`). Confirme que o ID existe
  no provedor ou no gateway antes de implantar. Se o ID não existir, a chamada falha e o portal cai na heurística com aviso.
- **`ANTHROPIC_BASE_URL` é lida pelo SDK.** Com `LLM_PROVIDER=anthropic` e sem `LLM_BASE_URL`, o SDK usa
  `process.env.ANTHROPIC_BASE_URL` e, se ela não existir, `https://api.anthropic.com`. Defina a variável explicitamente
  no ambiente, para evitar surpresa.
- **Pós-validação:** cada valor extraído é confrontado com o trecho literal do documento (ADR-004). Mesmo assim, a tela
  deve mostrar o trecho junto com o valor para conferência humana.

---

## 5. Consulta de NF-e e provedor (SEFAZ)

- **O portal não consulta a SEFAZ diretamente.** A consulta passa por um provedor, configurado por `NFE_API_URL` e
  `NFE_API_KEY`.
- **O contrato do provedor é uma suposição** (`docs/API_MAP.md` §4.4): `GET {NFE_API_URL}/nfe/{chave}` com
  `Authorization: Bearer <chave>`, resposta `application/xml`. Não há equivalente oficial nos repositórios da RFB lidos.
- **Caminho, cabeçalho, prefixo e timeout são configuráveis** por `NFE_API_PATH`, `NFE_API_AUTH_HEADER`,
  `NFE_API_AUTH_PREFIX` e `NFE_API_TIMEOUT_MS` (§6.4 do `API_MAP`). Se o provedor não devolver o XML no corpo,
  é preciso escrever um novo adapter (checklist em `docs/API_MAP.md` §5.8).
- **Sem provedor, o fluxo continua funcionando:** o usuário anexa o XML manualmente na auditoria (`POST /api/auditar-nfe`).
  A tela `/auditoria-nfe` envia o XML para `POST /api/auditar-nfe`. A consulta por chave aparece como não configurada enquanto `NFE_API_URL` e `NFE_API_KEY` estiverem vazias.

---

## 6. Segurança e LGPD

### 6.1 Dados tratados e destinos

| Fluxo | Dados | Destino | Persistência no portal |
|---|---|---|---|
| Navegador → `/api/parse-quote` | Proposta (fornecedor, CNPJ, valores, itens), texto ou arquivo | Processo Node do portal | Nenhuma (o código não grava em disco nem em banco) |
| Navegador → `/api/equalizar` | Propostas e operação de compra | Processo Node do portal → motores (`RTC_API_URL`, `RTC_SIMPLES_API_URL`) | Nenhuma no servidor. **No navegador:** `sessionStorage` (ver §6.2) |
| Navegador → `/api/auditar-nfe` (tela `/auditoria-nfe`) | XML da NF-e (emitente, destinatário, valores) | Processo Node → motor regime regular | Nenhuma: o código declara "não gravado nem logado" |
| Portal → `LLM_BASE_URL` | Texto da proposta | Gateway ou provedor de IA | Depende do provedor (§4) |
| Portal → `NFE_API_URL` | Chave de acesso e API key | Provedor de NF-e | Depende do provedor |
| Navegador → `NEXT_PUBLIC_DANFSE_API_URL` (se usado) | XML da NFS-e (prestador, tomador) | Serviço DANFSe | Serviço DANFSe; ver §6.4 |
| Motor oficial → `piloto-cbs.tributos.gov.br` (ver §6.3) | Requisição GET de versão | Internet pública | Não aplicável |

### 6.2 Armazenamento no navegador
- **Não há `localStorage`** no código.
- O equalizador usa **`sessionStorage`** (chave `CHAVE_SESSAO`, `src/components/equalizador/equalizador-page.tsx`) para restaurar
  o formulário e o último resultado. Os dados ficam até o fim da aba. Se a política exigir, desative essa restauração ou
  limpe o `sessionStorage` ao sair.
- Nenhum outro armazenamento do navegador foi encontrado.

### 6.3 Saídas para a internet
Os **motores oficiais** consultam uma URL de versão no startup (`ApplicationReadyEvent`), com até 3 tentativas e backoff
de 2 s. O padrão é `https://piloto-cbs.tributos.gov.br/...`. Além disso, `GET /api/versao/status` (perfil offline) faz a
mesma comparação sob demanda.
- Regime regular: variável **`VERSAO_OFFLINE_URL`**. Simples Nacional: variável **`VERSAO_URL`** (nomes diferentes).
- Em rede sem internet, o motor sobe com aviso de falha. Mesmo assim, **aponte as variáveis para um endereço interno**
  ou bloqueie a saída, para não deixar tentativas pendentes.

### 6.4 Serviço DANFSe
- O CORS está configurado com `AllowOrigins: "*"` (`router.go`). Qualquer página em qualquer origem consegue enviar XML
  ao serviço, se alcançar a rede. Em rede interna, restrinja no proxy ou no firewall.
- O serviço não exige autenticação no código lido. Proteja pela rede ou por proxy.

### 6.5 Logs
- **Portal:** só registra o **nome** do erro (`console.error`), nunca o conteúdo. Isso é verificado por leitura de código
  (`src/app/api/_lib/http.ts`, `parse-quote/route.ts`).
- **Motores Java:** o `ROC ID` (identificador da operação) é logado em DEBUG. Mantenha o nível INFO em produção
  (`application-offline.yml`: `br.gov.serpro.rtc: INFO`).
- **DANFSe (Go):** `LOG_LEVEL=info` por padrão. Os campos dos logs de requisição não foram auditados em detalhe. Revise
  antes de enviar os logs para um agregador.
- **Não há biblioteca de log estruturado nem de APM** nas dependências do portal (`package.json`).

### 6.6 Autenticação, autorização e limite de taxa
Proteção mínima **opt-in** (não altera a demonstração quando as variáveis não estão definidas):

- `PORTAL_ACCESS_TOKEN`: se definido, o `middleware.ts` exige em `/api/*` o cabeçalho `Authorization: Bearer <token>` ou o
  cookie httpOnly `cl_acesso`; as páginas redirecionam para `/acesso`. A tela `/acesso` valida o token em
  `POST /api/acesso` e grava o cookie (httpOnly, `SameSite=Lax`, `Secure` em produção, 8 h; `DELETE /api/acesso` sai).
  O cookie guarda `HMAC-SHA256(token, "cl-acesso-v1")`, nunca o token em claro. A comparação é em tempo constante. O token
  não é registrado em log. Respostas negadas: 401 `{ erro: { codigo: "ACESSO_NEGADO" } }`.
- `RATE_LIMIT_PER_MIN`: limite por IP (primeiro valor de `x-forwarded-for`, ou "desconhecido") em `/api/parse-quote` e
  `/api/consultar-nfe`, com resposta 429 `LIMITE_EXCEDIDO` e `Retry-After`. Janela fixa de 60 s **em memória**: na Vercel
  (serverless) cada instância tem o seu contador, então o limite é aproximado e por instância. O IP só é confiável atrás de
  um proxy que defina `x-forwarded-for`.

**O que essa proteção cobre:** impede uso anônimo casual das rotas e das páginas com um segredo compartilhado, e reduz o
abuso da rota de IA (custo por chamada).

**O que NÃO cobre:** identidade individual (um único token para todos, sem usuários, papéis ou trilha de auditoria por
pessoa); revogação por usuário (só trocando o token, o que invalida os cookies); proteção global contra força bruta (`/api/acesso` tem limite fixo de 10 tentativas por minuto por IP,
sempre ativo com a proteção ligada, mas o contador é por instância); limite de taxa global entre instâncias; as rotas `/wasm` e `/xsd`, `/_next` e o favicon
(isentos por serem estáticos); TLS e cabeçalhos de segurança (responsabilidade do proxy). **Para produção corporativa,
coloque o portal atrás de SSO ou de um proxy reverso que autentique o usuário** e aplique rate limit/WAF globais.

### 6.7 Segredos
- `LLM_API_KEY` e `NFE_API_KEY` são **somente de servidor**. Não use `NEXT_PUBLIC_`.
- Após o build, confirme que nenhuma chave aparece no bundle do cliente:
  ```bash
  grep -rl "LLM_API_KEY\|NFE_API_KEY" .next/static || echo "ok: nenhum segredo no bundle"
  ```
- As mensagens de erro de `/api/health` não mostram valores, só nomes de variáveis, e trocam URLs por `<url>`.

### 6.8 Limites e tempos de espera
| Rota / chamada | Limite de entrada | Tempo máximo |
|---|---|---|
| `POST /api/calcular` e `/api/simples` | Corpo 2 MiB | `maxDuration = 60` s (rota). Adapter `rfb-http` do regime: 30 s |
| `POST /api/parse-quote` | Arquivo 5 MiB; texto 500.000 caracteres | 60 s (rota); LLM 30 s; sem LLM, heurística |
| `POST /api/auditar-nfe` | XML 5 MiB | 60 s |
| `POST /api/consultar-nfe` | Corpo 16 KiB | Provedor: 15 s |
| Adapter `rfb-http` do Simples | — | **Sem timeout explícito** (usa o `fetch` padrão). Lacuna a corrigir (ver §8) |

### 6.9 Cabeçalhos e cache
As rotas enviam `Cache-Control: no-store`. A rota `/wasm/*` tem cache `immutable` de um ano (`next.config.ts`), porque o
nome do arquivo não muda sem recompilação.

### 6.10 Validar um motor corporativo pelo corpus
Os testes do corpus aceitam `CONFORMANCE_TARGET=local` (padrão: motores locais) ou `ports` (usa `createTaxEngine()` e
`createSimplesEngine()`, respeitando `TAX_ENGINE`/`RTC_API_URL` e `SIMPLES_ENGINE`/`RTC_SIMPLES_API_URL`):

```bash
TAX_ENGINE=rfb-http RTC_API_URL=http://rtc.interno:8080/api \
SIMPLES_ENGINE=rfb-http RTC_SIMPLES_API_URL=http://simples.interno:8082/api \
CONFORMANCE_TARGET=ports npx vitest run conformance
```

Os relatórios `conformance/RELATORIO-*.md` indicam o alvo e o adapter usados. Com adapters locais o resultado deve seguir em
100%. Rode só contra um ambiente de teste (são milhares de requisições) e restaure os relatórios com `git checkout` se não
quiser versioná-los.

---

## 7. Observabilidade

| Componente | Sinal disponível | Como usar |
|---|---|---|
| Portal | `GET /api/health` (adapters ativos, proveniência) | Monitor de disponibilidade. Falha = 503 `CONFIGURACAO_INVALIDA` |
| Portal | Status HTTP das rotas e `console.error` com o nome do erro | Alertar em 5xx (`ERRO_INTERNO`) |
| Portal | Código `MOTOR_LOCAL_NAO_VALIDADO` (501 em `/api/calcular`/`/api/simples`; `INDETERMINADO` em `/api/equalizar`) | Indica uso do motor local em caso não validado. Acompanhar a taxa |
| Motor regime regular | `GET :9101/health`, `GET :9101/metrics` (Prometheus) | Coletar métricas. Alertar se `health` não for `UP` |
| Motor Simples | `GET :9103/health`, `GET :9103/metrics` | Idem |
| DANFSe (Go) | `GET /health/live`, `GET /health/ready`; OTLP opt-in | Probes de orquestrador. Habilitar OTLP só para um collector interno |
| Resposta dos motores | Headers `x-calc-app-version` e `x-calc-db-version` | **Registre-os em cada cálculo** para a trilha de auditoria (versão do motor e da base que produziram o número) |
| Portal | Proveniência em `/api/health` e nas respostas (`proveniencia.versao` = SHA + base) | Registrar na trilha de auditoria |

---

## 8. Lacunas técnicas conhecidas (para o backlog)

1. ~~Timeout no adapter `rfb-http` do Simples~~ — resolvido (30 s, erro explícito ao estourar).
2. **Configuração inválida derruba todas as rotas** (500 `ERRO_INTERNO` em vez de 503). Ver `docs/API_MAP.md` §6.1.
3. ~~Formato de erro diferente em `/api/parse-quote`~~ — resolvido (formato padrão).
4. ~~Caminho e cabeçalho do provedor de NF-e fixos~~ — resolvido (`NFE_API_PATH`, `NFE_API_AUTH_HEADER`, `NFE_API_AUTH_PREFIX`, `NFE_API_TIMEOUT_MS`).
5. ~~Testes de conformidade ligados aos motores locais~~ — resolvido: `CONFORMANCE_TARGET=ports` roda o corpus contra os
   ports (§6.10).
6. **DANFSe `rfb-http` sem `stc`** no adapter HTTP, e sem consumidor (a tela usa o padrão `rfb-wasm`). Ver `docs/API_MAP.md` §6.5.
7. **`REFERENCE_DATA=rfb-http` é stub**, mas a variável é aceita pela configuração. Ver §6.3 do `API_MAP`.

---

## 9. Checklist de go-live

- [ ] Fontes oficiais obtidas nos SHAs do lock (`scripts/fetch-rfb-sources.sh`).
- [ ] Motores oficiais rodando em containers internos, com `profile=offline` e banco gerado (read-only).
- [ ] `TAX_ENGINE=rfb-http` e `SIMPLES_ENGINE=rfb-http` configurados e verificados por `GET /api/health`.
- [ ] Smoke test com um caso do corpus (§3.7) feito e anotado.
- [ ] `npm run conformance` com 100% de aprovação na versão implantada.
- [ ] `VERSAO_OFFLINE_URL` e `VERSAO_URL` apontando para endereço interno, ou saída bloqueada (§6.3).
- [ ] Saída para internet bloqueada no firewall, exceto os destinos aprovados (LLM, NF-e, se houver).
- [ ] Decisão sobre IA registrada (§4), com ID do modelo confirmado e retenção definida em contrato.
- [ ] Autenticação (SSO ou proxy) à frente do portal (§6.6); `PORTAL_ACCESS_TOKEN` só como proteção mínima.
- [ ] Rate limit na rota de IA, se exposta (`RATE_LIMIT_PER_MIN` é por instância; preferir o proxy).
- [ ] CORS do DANFSe restrito, se o serviço for usado (§6.4).
- [ ] `LLM_API_KEY` / `NFE_API_KEY` fora do bundle (§6.7).
- [ ] `sessionStorage` do equalizador aceito pela área de segurança, ou desativado (§6.2).
- [ ] Coleta de métricas e alertas configurados (§7).
- [ ] `x-calc-app-version` e `x-calc-db-version` registrados na trilha de auditoria.
- [ ] Plano de rollback testado (`TAX_ENGINE=local`, `SIMPLES_ENGINE=local`).
- [ ] Dockerfiles dos motores regime regular e Simples escritos e revisados.

---

## 10. Decisões pendentes (dependem da área responsável)

1. **Modelo de IA:** qual provedor, qual gateway, qual modelo, e a política de retenção. Confirmar o ID padrão
   `claude-sonnet-5-5`.
2. **Provedor de NF-e:** existe um provedor aprovado? Se sim, o contrato real precisa ser conferido com a documentação dele
   antes de se usar o adapter atual.
3. **Alíquotas de 2026 da base oficial:** `docs/DADOS_OFICIAIS.md` as descreve como "alíquotas de teste". Confirme com a
   equipe tributária o status desses valores antes de qualquer uso decisório.
4. **Hospedagem do portal:** dentro da rede interna (recomendado para este cenário) ou outra. A Vercel não alcança hosts
   internos.
5. **Licenças:** as dependências Go compiladas no `danfse.wasm` (ex.: `github.com/carlos7ags/folio`) e as dependências
   Maven dos motores oficiais não foram verificadas neste trabalho. Ver `THIRD_PARTY_NOTICES.md`.
6. **Versionamento do `.env.example`:** o `.gitignore` tem `.env*`, que também ignora `.env.example`. Ajuste com uma exceção
   (`!.env.example`) antes de commitar.
7. **Espelho interno:** Maven, npm e GitHub precisam de espelhos para o build em rede isolada.
8. **`FornecedorSituacaoFiscalPort` (pendente, aguardando provedor):** o Equalizador não verifica a regularidade fiscal do
   fornecedor. Hoje toda proposta com crédito > 0 mostra o aviso "Crédito sujeito à quitação do IBS/CBS pelo fornecedor —
   situação fiscal não verificada por este portal", e o comprador pode registrar a verificação que fez fora do portal
   (`verificacaoFiscalComprador`, apenas ecoada). Para automatizar, é preciso definir o provedor de **CND** (certidão
   negativa/positiva com efeitos de negativa) e de **consulta de opção/situação no Simples Nacional por CNPJ**, e então
   criar o port `FornecedorSituacaoFiscalPort` em `src/lib/ports/` com adapters em `src/lib/adapters/` (padrão ADR-001) e
   a variável de ambiente correspondente. Sem provedor aprovado, nada é consultado nem presumido (ADR-006).
9. **Citação legal da regra "comprador do Simples sem crédito":** o Equalizador trata o comprador optante pelo Simples como
   sem direito a crédito de IBS/CBS, mas a base legal (artigo/lei complementar) ainda **aguarda validação tributária**. Nenhum
   artigo é citado até a confirmação.
10. **Consulta de CND e da situação no Simples Nacional por CNPJ:** aguarda a definição do provedor (ver item 8). Nada é
    consultado automaticamente.
