# Avisos de terceiros (Third-Party Notices)

Este arquivo lista os componentes de terceiros incorporados ou usados pelo projeto Compra Líquida (Suprimentos) e
as licenças que se aplicam a cada um. Ele cobre: (1) os repositórios oficiais da Receita Federal de onde vêm os dados
e os motores; (2) as dependências npm declaradas em `package.json`.

**Escopo e limites**

- As licenças foram lidas nos arquivos do repositório (`.rfb/<repo>/LICENSE`, `public/wasm/LICENSE-danfse.txt`) e
  nos `package.json` instalados em `node_modules/`. Não há revisão jurídica neste documento.
- Dependências **transitivas** (dependências de dependências) **não** estão listadas aqui. Para inventário completo,
  use uma ferramenta de SBOM sobre `package-lock.json`.
- **Não verificado neste trabalho:** licenças das dependências Go compiladas em `danfse.wasm`
  (`go.mod` do serviço DANFSe, incluindo `github.com/carlos7ags/folio` v0.10.1, `github.com/labstack/echo/v5`,
  `github.com/swaggo/swag` e os módulos `go.opentelemetry.io/*`) e as dependências Maven dos motores Java.
- O próprio projeto não declara licença neste repositório. Este documento não a define.

---

## 1. Repositórios oficiais da Receita Federal do Brasil (MIT)

Os três repositórios estão fixados por SHA em `scripts/rfb-sources.lock` e são clonados em `.rfb/` (ignorado pelo git).
Os três arquivos `LICENSE` são **idênticos** (mesmo SHA-256). O texto é reproduzido completo para cada um, conforme
a fonte de cada repositório. O `LICENSE-danfse.txt` em `public/wasm/` também é idêntico ao do repositório DANFSe.

### `calculadora-rtc-regime-regular` @ `f1eebd7ce3157423b1a6aaca7dc1d6c3395452c4`

Papel no projeto: Motor oficial do regime regular (fontes de dados e motor Java).

```text
MIT License

Copyright (c) 2026 Receita Federal do Brasil

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### `calculadora-rtc-simples-nacional` @ `a926d5a76095ac0295a6612a9a54db7ffead2396`

Papel no projeto: Motor oficial do Simples Nacional (Java).

```text
MIT License

Copyright (c) 2026 Receita Federal do Brasil

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### `calculadora-rtc-gerador-danfse` @ `8d79e6b2f7fad6375340afcb51c85ed370c64a14`

Papel no projeto: Serviço oficial DANFSe (Go) e origem do danfse.wasm.

```text
MIT License

Copyright (c) 2026 Receita Federal do Brasil

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### `public/wasm/LICENSE-danfse.txt` (cópia do repositório DANFSe)

```text
MIT License

Copyright (c) 2026 Receita Federal do Brasil

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### `public/wasm/wasm_exec.js` (runtime Go)

O arquivo `wasm_exec.js` é copiado do GOROOT do Go pelo script `scripts/build-danfse-wasm.sh`. O cabeçalho do arquivo
declara a licença abaixo. O arquivo LICENSE do projeto Go **não está** no repositório.

```text
// Copyright 2018 The Go Authors. All rights reserved.
// Use of this source code is governed by a BSD-style
// license that can be found in the LICENSE file.
```

---

## 2. Dependências npm (`package.json`)

Versões instaladas lidas de `node_modules/<pacote>/package.json`. Licenças conforme o campo `license` de cada pacote.

### 2.1 Dependências de execução

| Pacote | Faixa declarada | Versão instalada | Licença |
|---|---|---|---|
| `@anthropic-ai/sdk` | `^1.12.0` | `1.12.0` | Apache-2.0 |
| `@base-ui/react` | `^1.9.0` | `1.9.0` | MIT |
| `class-variance-authority` | `^0.7.1` | `0.7.1` | Apache-2.0 |
| `clsx` | `^2.1.1` | `2.1.1` | MIT |
| `cmdk` | `^1.1.1` | `1.1.1` | MIT |
| `decimal.js` | `^10.6.0` | `10.6.0` | MIT |
| `fast-xml-parser` | `^5.12.1` | `5.12.1` | MIT |
| `lucide-react` | `^1.77.0` | `1.77.0` | ISC |
| `mammoth` | `^1.13.0` | `1.13.0` | BSD-2-Clause |
| `next` | `15.5.29` | `15.5.29` | MIT |
| `next-themes` | `^0.4.6` | `0.4.6` | MIT |
| `pdf-parse` | `^1.1.1` | `1.1.1` | MIT |
| `react` | `19.1.0` | `19.1.0` | MIT |
| `react-dom` | `19.1.0` | `19.1.0` | MIT |
| `shadcn` | `^4.23.0` | `4.23.0` | MIT |
| `sonner` | `^2.0.8` | `2.0.8` | MIT |
| `tailwind-merge` | `^3.7.1` | `3.7.1` | MIT |
| `tw-animate-css` | `^1.4.0` | `1.4.0` | MIT |
| `xlsx` | `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz` | `0.20.3` | Apache-2.0 |
| `xmllint-wasm` | `^5.3.0` | `5.3.0` | MIT |
| `zod` | `^4.6.7` | `4.6.7` | MIT |

Observação: `xlsx` é declarado a partir de uma URL (`https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`), não do
registro npm. A licença listada é a do pacote instalado.

### 2.2 Dependências de desenvolvimento e build (não distribuídas no runtime)

| Pacote | Faixa declarada | Versão instalada | Licença |
|---|---|---|---|
| `@eslint/eslintrc` | `^3` | `3.3.7` | MIT |
| `@tailwindcss/postcss` | `^4` | `4.3.5` | MIT |
| `@types/better-sqlite3` | `^9.6.0` | `9.6.0` | MIT |
| `@types/node` | `^22.20.5` | `22.20.5` | MIT |
| `@types/pdf-parse` | `^1.1.5` | `1.1.5` | MIT |
| `@types/react` | `^19` | `19.3.0` | MIT |
| `@types/react-dom` | `^19` | `19.3.0` | MIT |
| `better-sqlite3` | `^13.2.0` | `13.2.0` | MIT |
| `eslint` | `^9` | `9.39.5` | MIT |
| `eslint-config-next` | `15.5.29` | `15.5.29` | MIT |
| `jszip` | `^3.10.2` | `3.10.2` | (MIT OR GPL-3.0-or-later) |
| `tailwindcss` | `^4` | `4.3.5` | MIT |
| `tsx` | `^4.23.15` | `4.23.15` | MIT |
| `typescript` | `^5` | `5.9.3` | Apache-2.0 |
| `vitest` | `^5.1.1` | `5.1.1` | MIT |

Observação: `jszip` declara licença **dupla** `(MIT OR GPL-3.0-or-later)`. Ele é dependência de desenvolvimento;
se algum dia for distribuído, escolha a licença MIT ou avalie a GPL-3.0.

---

## 3. Serviço de referência a verificar

Antes de distribuir uma imagem de container dos motores ou do DANFSe, verifique as licenças das dependências citadas na
seção "Não verificado" acima e registre-as neste arquivo.
