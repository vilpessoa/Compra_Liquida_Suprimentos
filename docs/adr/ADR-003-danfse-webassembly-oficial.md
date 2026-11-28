# ADR-003 — DANFSe via WebAssembly oficial

**Status:** aceita (registro retroativo das decisões do código, em 2026-11-28)

## Contexto
O DANFSe oficial é um serviço escrito em Go (`ReceitaFederal/calculadora-rtc-gerador-danfse`, fixado no
`scripts/rfb-sources.lock`). Usá-lo exige um serviço adicional, e o portal é publicado na Vercel, que, segundo o
comentário de `scripts/build-danfse-wasm.sh`, não tem Go. A geração do PDF precisa usar o mesmo código do órgão,
não uma reimplementação.

## Decisão
1. **Build:** `scripts/build-danfse-wasm.sh` compila o código Go oficial no SHA do lock com
   `GOOS=js GOARCH=wasm CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" ./cmd/danfse-wasm`. Gera
   `public/wasm/danfse.wasm` (29.113.949 bytes), copia `wasm_exec.js` do GOROOT e grava `public/wasm/danfse.meta.json`
   (SHA da fonte, SHA-256 dos artefatos, versão do Go).
2. **Artefatos versionados** em `public/wasm/`. O build não roda na Vercel.
3. **Adapter padrão `rfb-wasm`** (`WasmDanfseRenderer`): carrega `wasm_exec.js` e `danfse.wasm` **no navegador** e
   chama `danfseWasm.gerarPdf` com o JSON `{ xml, stc, canhoto }`. Como o processamento é local, o XML não sai do
   navegador (no padrão).
4. **Adapter alternativo `rfb-http`** (`HttpDanfseRenderer`): chama `POST {NEXT_PUBLIC_DANFSE_API_URL}/api/danfse`
   do serviço Go oficial. A escolha é feita por `NEXT_PUBLIC_DANFSE_RENDERER`.
5. **Cache:** `next.config.ts` aplica `Cache-Control: public, max-age=31536000, immutable` em `/wasm/*`.

## Consequências
- (+) A geração usa o código oficial, sem servidor próprio no caminho padrão. O XML permanece no navegador.
- (+) Atualizar o motor é trocar o SHA e recompilar, com rastreio no `danfse.meta.json`.
- (−) Binário de ~28 MB servido como estático. O custo de transferência e os limites da hospedagem precisam ser
  verificados antes do deploy.
- (−) O adapter `rfb-http` não tem consumidor. A tela `/danfse` usa `createDanfseRenderer()` com o padrão `rfb-wasm`.
- (−) As variáveis `NEXT_PUBLIC_*` são públicas: não guardam segredos e vão ao bundle do cliente.
- (−) O serviço Go `rfb-http` tem CORS com `AllowOrigins: "*"` (verificado em `router.go`). Em rede interna, convém
  restringir a origem por proxy.
- (−) Licenças das dependências Go compiladas no `.wasm` (por exemplo, `github.com/carlos7ags/folio`) não foram
  verificadas neste trabalho. Ver `THIRD_PARTY_NOTICES.md`.
