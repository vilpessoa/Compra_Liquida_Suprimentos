# Avisos de terceiros (Third-Party Notices)

Este arquivo lista os componentes de terceiros incorporados ou usados pelo projeto Compra Líquida (Suprimentos) e
as licenças que se aplicam a cada um. Ele cobre: (1) os repositórios oficiais da Receita Federal de onde vêm os dados
e os motores; (2) as dependências npm declaradas em `package.json`; (3) as dependências Go compiladas em
`public/wasm/danfse.wasm`; (4) as dependências Maven diretas dos motores oficiais, caso sejam hospedados internamente.

**Escopo e limites**

- As licenças foram lidas nos arquivos do repositório (`.rfb/<repo>/LICENSE`, `public/wasm/LICENSE-danfse.txt`), nos
  `package.json` instalados em `node_modules/`, nos arquivos de licença do cache de módulos Go (seção 3) e nas tags
  `<licenses>` dos POMs no `~/.m2` (seção 4). Não há revisão jurídica neste documento.
- Para npm, dependências **transitivas** (dependências de dependências) **não** estão listadas aqui. Para inventário
  completo, use uma ferramenta de SBOM sobre `package-lock.json`. Para Go, a seção 3 cobre todo o grafo de pacotes
  compilado no wasm. Para Maven, a seção 4 cobre só as dependências **diretas**.
- Verificação: as licenças das dependências Go (seção 3) e Maven (seção 4) foram lidas nesta revisão. O que foi e o
  que não foi verificado está resumido na seção 5.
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

---

## 3. Dependências Go embutidas no danfse.wasm

**Origem:** repositório `calculadora-rtc-gerador-danfse` no SHA `8d79e6b2f7fad6375340afcb51c85ed370c64a14`, o mesmo
registrado em `public/wasm/danfse.meta.json` (`fonteSha`) e no checkout `.rfb/calculadora-rtc-gerador-danfse`.
O `go.mod` exige Go 1.27; o toolchain usado foi `go1.27.0` (via `GOTOOLCHAIN=auto`).

**Método:** lista gerada com
`GOTOOLCHAIN=auto GOOS=js GOARCH=wasm go list -deps -f '{{if not .Standard}}{{.Module}}{{end}}' ./cmd/danfse-wasm`
(com `GOFLAGS=-mod=readonly`, sem alterar o repo). O módulo `danfse-service` é o próprio projeto DANFSe (licença em
seção 1) e foi excluído. Resultado: **33 módulos de terceiros**. Cada licença foi identificada lendo o arquivo
de licença do módulo no cache (`GOMODCACHE` = `/root/go/pkg/mod`) e comparando o texto com os textos padrão de MIT, BSD e Apache.

**Biblioteca padrão Go:** o filtro `not .Standard` não lista a biblioteca padrão, que também é compilada no wasm. Sua
licença é a do toolchain (`GOROOT/LICENSE`), lida e reproduzida no item 3.3 abaixo.

**Conferência no binário:** o caminho de módulo aparece como texto em `public/wasm/danfse.wasm` para
33 dos 33 módulos. A ausência de um caminho no binário não prova que o módulo não foi compilado, pois o
build usa `-ldflags="-s -w"` e remove símbolos.

### 3.1 Tabela de módulos

| Módulo | Versão | Licença identificada | Arquivo lido |
|---|---|---|---|
| `github.com/KyleBanks/depth` | v1.2.1 | MIT | `GOMODCACHE/github.com/!kyle!banks/depth@v1.2.1/LICENSE` |
| `github.com/carlos7ags/folio` | v0.10.1 | Apache-2.0 | `GOMODCACHE/github.com/carlos7ags/folio@v0.10.1/LICENSE` + `NOTICE` |
| `github.com/cespare/xxhash/v2` | v2.3.0 | MIT | `GOMODCACHE/github.com/cespare/xxhash/v2@v2.3.0/LICENSE.txt` |
| `github.com/go-openapi/jsonpointer` | v1.0.0 | Apache-2.0 | `GOMODCACHE/github.com/go-openapi/jsonpointer@v1.0.0/LICENSE` + `NOTICE` |
| `github.com/go-openapi/jsonreference` | v1.0.0 | Apache-2.0 | `GOMODCACHE/github.com/go-openapi/jsonreference@v1.0.0/LICENSE` + `NOTICE` |
| `github.com/go-openapi/spec` | v0.22.9 | Apache-2.0 | `GOMODCACHE/github.com/go-openapi/spec@v0.22.9/LICENSE` |
| `github.com/go-openapi/swag/conv` | v0.28.0 | Apache-2.0 | `GOMODCACHE/github.com/go-openapi/swag/conv@v0.28.0/LICENSE` |
| `github.com/go-openapi/swag/jsonutils` | v0.28.0 | Apache-2.0 | `GOMODCACHE/github.com/go-openapi/swag/jsonutils@v0.28.0/LICENSE` |
| `github.com/go-openapi/swag/loading` | v0.28.0 | Apache-2.0 | `GOMODCACHE/github.com/go-openapi/swag/loading@v0.28.0/LICENSE` |
| `github.com/go-openapi/swag/pools` | v0.28.0 | Apache-2.0 | `GOMODCACHE/github.com/go-openapi/swag/pools@v0.28.0/LICENSE` |
| `github.com/go-openapi/swag/stringutils` | v0.28.0 | Apache-2.0 | `GOMODCACHE/github.com/go-openapi/swag/stringutils@v0.28.0/LICENSE` |
| `github.com/go-openapi/swag/typeutils` | v0.28.0 | Apache-2.0 | `GOMODCACHE/github.com/go-openapi/swag/typeutils@v0.28.0/LICENSE` |
| `github.com/go-openapi/swag/yamlutils` | v0.28.0 | Apache-2.0 | `GOMODCACHE/github.com/go-openapi/swag/yamlutils@v0.28.0/LICENSE` |
| `github.com/labstack/echo/v5` | v5.3.1 | MIT | `GOMODCACHE/github.com/labstack/echo/v5@v5.3.1/LICENSE` |
| `github.com/pkg/errors` | v0.9.1 | BSD-2-Clause | `GOMODCACHE/github.com/pkg/errors@v0.9.1/LICENSE` |
| `github.com/sv-tools/openapi` | v0.2.1 | MIT | `GOMODCACHE/github.com/sv-tools/openapi@v0.2.1/LICENSE` |
| `github.com/swaggo/echo-swagger/v2` | v2.0.1 | MIT | `GOMODCACHE/github.com/swaggo/echo-swagger/v2@v2.0.1/LICENSE` |
| `github.com/swaggo/files/v2` | v2.0.0 | MIT | `GOMODCACHE/github.com/swaggo/files/v2@v2.0.0/LICENSE` |
| `github.com/swaggo/swag` | v1.16.6 | MIT | `GOMODCACHE/github.com/swaggo/swag@v1.16.6/license` |
| `github.com/swaggo/swag/v2` | v2.0.0-rc4 | MIT | `GOMODCACHE/github.com/swaggo/swag/v2@v2.0.0-rc4/license` |
| `go.opentelemetry.io/otel` | v1.46.0 | Apache-2.0 + BSD-3-Clause (texto do Go anexado ao mesmo LICENSE) | `GOMODCACHE/go.opentelemetry.io/otel@v1.46.0/LICENSE` |
| `go.opentelemetry.io/otel/trace` | v1.46.0 | Apache-2.0 + BSD-3-Clause (texto do Go anexado ao mesmo LICENSE) | `GOMODCACHE/go.opentelemetry.io/otel/trace@v1.46.0/LICENSE` |
| `go.yaml.in/yaml/v3` | v3.0.5 | MIT e Apache-2.0 (LICENSE declara as duas: trechos do libyaml em MIT, demais arquivos em Apache-2.0) | `GOMODCACHE/go.yaml.in/yaml/v3@v3.0.5/LICENSE` + `NOTICE` |
| `golang.org/x/image` | v0.43.0 | BSD-3-Clause | `GOMODCACHE/golang.org/x/image@v0.43.0/LICENSE` |
| `golang.org/x/mod` | v0.38.0 | BSD-3-Clause | `GOMODCACHE/golang.org/x/mod@v0.38.0/LICENSE` |
| `golang.org/x/net` | v0.58.0 | BSD-3-Clause | `GOMODCACHE/golang.org/x/net@v0.58.0/LICENSE` |
| `golang.org/x/sync` | v0.22.0 | BSD-3-Clause | `GOMODCACHE/golang.org/x/sync@v0.22.0/LICENSE` |
| `golang.org/x/text` | v0.41.0 | BSD-3-Clause | `GOMODCACHE/golang.org/x/text@v0.41.0/LICENSE` |
| `golang.org/x/time` | v0.15.0 | BSD-3-Clause | `GOMODCACHE/golang.org/x/time@v0.15.0/LICENSE` |
| `golang.org/x/tools` | v0.48.0 | BSD-3-Clause | `GOMODCACHE/golang.org/x/tools@v0.48.0/LICENSE` |
| `gopkg.in/yaml.v2` | v2.4.0 | Apache-2.0 (LICENSE); trechos portados do libyaml em MIT (LICENSE.libyaml) | `GOMODCACHE/gopkg.in/yaml.v2@v2.4.0/LICENSE` + `NOTICE` + `LICENSE.libyaml` |
| `gopkg.in/yaml.v3` | v3.0.1 | MIT e Apache-2.0 (LICENSE declara as duas) | `GOMODCACHE/gopkg.in/yaml.v3@v3.0.1/LICENSE` + `NOTICE` |
| `sigs.k8s.io/yaml` | v1.3.0 | MIT | `GOMODCACHE/sigs.k8s.io/yaml@v1.3.0/LICENSE` |

Observação: `GOMODCACHE` = `/root/go/pkg/mod`. O caminho dos módulos usa a codificação do cache do Go (letra maiúscula vira `!` + minúscula).

### 3.2 Textos de licença e NOTICE

Os textos abaixo foram copiados integralmente dos arquivos lidos. Onde o mesmo texto aparece em vários módulos, a lista
de módulos está no título do bloco.

#### 3.2.1 MIT

##### `github.com/KyleBanks/depth` v1.2.1

Arquivo lido: `GOMODCACHE/github.com/!kyle!banks/depth@v1.2.1/LICENSE`

```text
MIT License

Copyright (c) 2017 Kyle Banks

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

##### `github.com/cespare/xxhash/v2` v2.3.0

Arquivo lido: `GOMODCACHE/github.com/cespare/xxhash/v2@v2.3.0/LICENSE.txt`

```text
Copyright (c) 2016 Caleb Spare

MIT License

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
"Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

##### `github.com/labstack/echo/v5` v5.3.1

Arquivo lido: `GOMODCACHE/github.com/labstack/echo/v5@v5.3.1/LICENSE`

```text
The MIT License (MIT)

Copyright (c) 2022 LabStack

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

##### `github.com/sv-tools/openapi` v0.2.1

Arquivo lido: `GOMODCACHE/github.com/sv-tools/openapi@v0.2.1/LICENSE`

```text
MIT License

Copyright (c) 2021 Tools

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

##### `github.com/swaggo/echo-swagger/v2` v2.0.1

Arquivo lido: `GOMODCACHE/github.com/swaggo/echo-swagger/v2@v2.0.1/LICENSE`

```text
MIT License

Copyright (c) 2018 Swaggo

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

##### `github.com/swaggo/files/v2` v2.0.0

Arquivo lido: `GOMODCACHE/github.com/swaggo/files/v2@v2.0.0/LICENSE`

```text
MIT License

Copyright (c) 2019 Swaggo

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

##### `github.com/swaggo/swag` v1.16.6; `github.com/swaggo/swag/v2` v2.0.0-rc4

Arquivo lido: `GOMODCACHE/github.com/swaggo/swag@v1.16.6/license`

```text
MIT License

Copyright (c) 2017 Eason Lin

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

##### `go.yaml.in/yaml/v3` v3.0.5; `gopkg.in/yaml.v3` v3.0.1

Arquivo lido: `GOMODCACHE/go.yaml.in/yaml/v3@v3.0.5/LICENSE`

```text

This project is covered by two different licenses: MIT and Apache.

#### MIT License ####

The following files were ported to Go from C files of libyaml, and thus
are still covered by their original MIT license, with the additional
copyright staring in 2011 when the project was ported over:

    apic.go emitterc.go parserc.go readerc.go scannerc.go
    writerc.go yamlh.go yamlprivateh.go

Copyright (c) 2006-2010 Kirill Simonov
Copyright (c) 2006-2011 Kirill Simonov

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies
of the Software, and to permit persons to whom the Software is furnished to do
so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

### Apache License ###

All the remaining project files are covered by the Apache license:

Copyright (c) 2011-2019 Canonical Ltd

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
```

##### `sigs.k8s.io/yaml` v1.3.0

Arquivo lido: `GOMODCACHE/sigs.k8s.io/yaml@v1.3.0/LICENSE`

```text
The MIT License (MIT)

Copyright (c) 2014 Sam Ghods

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


Copyright (c) 2012 The Go Authors. All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are
met:

   * Redistributions of source code must retain the above copyright
notice, this list of conditions and the following disclaimer.
   * Redistributions in binary form must reproduce the above
copyright notice, this list of conditions and the following disclaimer
in the documentation and/or other materials provided with the
distribution.
   * Neither the name of Google Inc. nor the names of its
contributors may be used to endorse or promote products derived from
this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

##### trechos do libyaml em `gopkg.in/yaml.v2` v2.4.0 (LICENSE.libyaml)

Arquivo lido: `GOMODCACHE/gopkg.in/yaml.v2@v2.4.0/LICENSE.libyaml`

```text
The following files were ported to Go from C files of libyaml, and thus
are still covered by their original copyright and license:

    apic.go
    emitterc.go
    parserc.go
    readerc.go
    scannerc.go
    writerc.go
    yamlh.go
    yamlprivateh.go

Copyright (c) 2006 Kirill Simonov

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies
of the Software, and to permit persons to whom the Software is furnished to do
so, subject to the following conditions:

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

#### 3.2.2 BSD-3-Clause

Texto usado pelos módulos `golang.org/x/*`. O `LICENSE` de `go.opentelemetry.io/otel` e `otel/trace` contém este mesmo
texto após o Apache-2.0 (comparado com o de `golang.org/x/net`, mesmo conteúdo após normalização de espaços). O
`GOROOT/LICENSE` do toolchain go1.27.0 é idêntico a este texto.

##### `golang.org/x/image` v0.43.0; `golang.org/x/mod` v0.38.0; `golang.org/x/net` v0.58.0; `golang.org/x/sync` v0.22.0; `golang.org/x/text` v0.41.0; `golang.org/x/time` v0.15.0; `golang.org/x/tools` v0.48.0

Arquivo lido: `GOMODCACHE/golang.org/x/image@v0.43.0/LICENSE`

```text
Copyright 2009 The Go Authors.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are
met:

   * Redistributions of source code must retain the above copyright
notice, this list of conditions and the following disclaimer.
   * Redistributions in binary form must reproduce the above
copyright notice, this list of conditions and the following disclaimer
in the documentation and/or other materials provided with the
distribution.
   * Neither the name of Google LLC nor the names of its
contributors may be used to endorse or promote products derived from
this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

#### 3.2.3 BSD-2-Clause

##### `github.com/pkg/errors` v0.9.1

Arquivo lido: `GOMODCACHE/github.com/pkg/errors@v0.9.1/LICENSE`

```text
Copyright (c) 2015, Dave Cheney <dave@cheney.net>
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

* Redistributions of source code must retain the above copyright notice, this
  list of conditions and the following disclaimer.

* Redistributions in binary form must reproduce the above copyright notice,
  this list of conditions and the following disclaimer in the documentation
  and/or other materials provided with the distribution.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

#### 3.2.4 Apache-2.0

Texto integral de referência, copiado de `GOMODCACHE/github.com/carlos7ags/folio@v0.10.1/LICENSE`. Os demais arquivos
Apache-2.0 da tabela 3.1 têm este mesmo texto, com estas diferenças:
`go.opentelemetry.io/otel` (texto Apache seguido do BSD-3-Clause do Go no mesmo arquivo), `gopkg.in/yaml.v2` (placeholders
`{yyyy}` e `{name of copyright owner}` do anexo) e `go-openapi/jsonpointer` (uma linha em branco inicial).

```text

                                 Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   APPENDIX: How to apply the Apache License to your work.

      To apply the Apache License to your work, attach the following
      boilerplate notice, with the fields enclosed by brackets "[]"
      replaced with your own identifying information. (Don't include
      the brackets!)  The text should be enclosed in the appropriate
      comment syntax for the file format. We also recommend that a
      file or class name and description of purpose be included on the
      same "printed page" as the copyright notice for easier
      identification within third-party archives.

   Copyright [yyyy] [name of copyright owner]

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.
```

#### 3.2.5 NOTICE (Apache-2.0)

##### NOTICE `github.com/carlos7ags/folio` v0.10.1

Arquivo lido: `GOMODCACHE/github.com/carlos7ags/folio@v0.10.1/NOTICE`

```text
Folio
Copyright 2026 Carlos Munoz and the Folio Authors

Dependencies:

- golang.org/x/image (BSD-3-Clause)
- golang.org/x/net (BSD-3-Clause)
```

##### NOTICE `github.com/go-openapi/jsonpointer` v1.0.0

Arquivo lido: `GOMODCACHE/github.com/go-openapi/jsonpointer@v1.0.0/NOTICE`

```text
Copyright 2015-2025 go-swagger maintainers

// SPDX-FileCopyrightText: Copyright 2015-2025 go-swagger maintainers
// SPDX-License-Identifier: Apache-2.0

This software library, github.com/go-openapi/jsonpointer, includes software developed
by the go-swagger and go-openapi maintainers ("go-swagger maintainers").

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this software except in compliance with the License.

You may obtain a copy of the License at

  http://www.apache.org/licenses/LICENSE-2.0.

This software is copied from, derived from, and inspired by other original software products.
It ships with copies of other software which license terms are recalled below.

The original software was authored on 25-02-2013 by sigu-399 (https://github.com/sigu-399, sigu.399@gmail.com).

github.com/sigu-399/jsonpointer
===========================

// SPDX-FileCopyrightText: Copyright 2013 sigu-399 ( https://github.com/sigu-399 )
// SPDX-License-Identifier: Apache-2.0

Copyright 2013 sigu-399 ( https://github.com/sigu-399 )

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

  http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
```

##### NOTICE `github.com/go-openapi/jsonreference` v1.0.0

Arquivo lido: `GOMODCACHE/github.com/go-openapi/jsonreference@v1.0.0/NOTICE`

```text
Copyright 2015-2025 go-swagger maintainers

// SPDX-FileCopyrightText: Copyright 2015-2025 go-swagger maintainers
// SPDX-License-Identifier: Apache-2.0

This software library, github.com/go-openapi/jsonreference, includes software developed
by the go-swagger and go-openapi maintainers ("go-swagger maintainers").

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this software except in compliance with the License.

You may obtain a copy of the License at

  http://www.apache.org/licenses/LICENSE-2.0.

This software is copied from, derived from, and inspired by other original software products.
It ships with copies of other software which license terms are recalled below.

The original software was authored on 25-02-2013 by sigu-399 (https://github.com/sigu-399, sigu.399@gmail.com).

github.com/sigh-399/jsonreference
===========================

// SPDX-FileCopyrightText: Copyright 2013 sigu-399 ( https://github.com/sigu-399 )
// SPDX-License-Identifier: Apache-2.0

Copyright 2013 sigu-399 ( https://github.com/sigu-399 )

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

  http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
```

##### NOTICE `go.yaml.in/yaml/v3` v3.0.5; NOTICE `gopkg.in/yaml.v2` v2.4.0; NOTICE `gopkg.in/yaml.v3` v3.0.1

Arquivo lido: `GOMODCACHE/go.yaml.in/yaml/v3@v3.0.5/NOTICE`

```text
Copyright 2011-2016 Canonical Ltd.

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
```

#### 3.3 Biblioteca padrão Go (BSD-3-Clause)

Arquivo lido: `/root/go/pkg/mod/golang.org/toolchain@v0.0.1-go1.27.0.linux-amd64/LICENSE`. Idêntico ao texto de 3.2.2.



---

## 4. Dependências Maven dos motores oficiais (se hospedados)

**Escopo:** só relevante se os motores `calculadora-rtc-regime-regular` (versão 1.7.2 no pom) e
`calculadora-rtc-simples-nacional` (versão 1.0.2 no pom) forem hospedados internamente. O portal não distribui os
motores. As licenças do código dos motores estão na seção 1 (MIT).

**Parent:** `org.springframework.boot:spring-boot-starter-parent:4.1.2`, licença Apache-2.0 declarada em seu próprio POM
(`~/.m2/repository/org/springframework/boot/spring-boot-starter-parent/4.1.2/spring-boot-starter-parent-4.1.2.pom`).
Dependências sem `<version>` no pom têm a versão gerenciada pelo BOM desse parent, e a linha da tabela diz isso.

**Método:** `dependency:list` rodado em cópias do repo em `scratchpad/mvn-copy/`, com JDK 25.0.5.1 e Maven 3.9.5.
O repo não traz `maven-wrapper.jar`. Na cópia do regime o `mvnw` funcionou; na do Simples Nacional falhou com
`ClassNotFoundException: MavenWrapperMain`, então usei o `mvn` 3.9.5 já presente em `~/.m2/wrapper` (a mesma
distribuição que o `mvnw` baixa). Os dois terminaram com exit 0. As árvores resolvidas têm 183 (regime) e 182 (simples) linhas, com transitivas; aqui entram só as diretas.

**Dependências diretas:** 21 no regime-regular e 19 no simples-nacional, 24 combinações únicas
`groupId:artifactId:versão` (`opentelemetry-exporter-otlp` aparece em duas versões: 1.67.0 e 1.62.0).

**Licenças:** lidas das tags `<licenses>` dos POMs em `~/.m2/repository`. Quando o POM do artefato não tem `<licenses>`
mas declara `<parent>`, a licença é a herdada pelo Maven, e a coluna indica a cadeia. A licença vem do metadado do POM,
não do arquivo LICENSE dentro do JAR.

| Artefato | Versão | Origem da versão | Escopo | Motor(es) | Licença | Licença obtida de | POM lido |
|---|---|---|---|---|---|---|---|
| `com.github.ben-manes.caffeine:caffeine` | 3.2.4 | herdada do parent spring-boot-starter-parent 4.1.2 (BOM) | compile | regime-regular, simples-nacional | Apache-2.0 | própria | `~/.m2/repository/com/github/ben-manes/caffeine/caffeine/3.2.4/caffeine-3.2.4.pom` |
| `io.micrometer:micrometer-registry-prometheus` | 1.17.2 | herdada do parent spring-boot-starter-parent 4.1.2 (BOM) | compile | regime-regular, simples-nacional | Apache-2.0 | própria | `~/.m2/repository/io/micrometer/micrometer-registry-prometheus/1.17.2/micrometer-registry-prometheus-1.17.2.pom` |
| `io.micrometer:micrometer-tracing-bridge-otel` | 1.7.2 | herdada do parent spring-boot-starter-parent 4.1.2 (BOM) | compile | regime-regular, simples-nacional | Apache-2.0 | própria | `~/.m2/repository/io/micrometer/micrometer-tracing-bridge-otel/1.7.2/micrometer-tracing-bridge-otel-1.7.2.pom` |
| `io.opentelemetry:opentelemetry-exporter-otlp` | 1.62.0 | herdada do parent spring-boot-starter-parent 4.1.2 (BOM) | compile | simples-nacional | Apache-2.0 | própria | `~/.m2/repository/io/opentelemetry/opentelemetry-exporter-otlp/1.62.0/opentelemetry-exporter-otlp-1.62.0.pom` |
| `io.opentelemetry:opentelemetry-exporter-otlp` | 1.67.0 | herdada do parent spring-boot-starter-parent 4.1.2 (BOM) | compile | regime-regular | Apache-2.0 | própria | `~/.m2/repository/io/opentelemetry/opentelemetry-exporter-otlp/1.67.0/opentelemetry-exporter-otlp-1.67.0.pom` |
| `org.apache.commons:commons-jexl3` | 3.5.0 | declarada no pom | compile | regime-regular | Apache-2.0 | herdada (cadeia org.apache.commons:commons-parent:81 -> org.apache:apache:33; ambos os POMs lidos) | `~/.m2/repository/org/apache/commons/commons-jexl3/3.5.0/commons-jexl3-3.5.0.pom (sem <licenses>); ~/.m2/repository/org/apache/apache/33/apache-33.pom` |
| `org.hibernate.orm:hibernate-community-dialects` | 7.4.13.Final | herdada do parent spring-boot-starter-parent 4.1.2 (BOM) | compile | regime-regular, simples-nacional | Apache-2.0 | própria | `~/.m2/repository/org/hibernate/orm/hibernate-community-dialects/7.4.13.Final/hibernate-community-dialects-7.4.13.Final.pom` |
| `org.modelmapper:modelmapper` | 3.2.5 | declarada no pom | compile | regime-regular | Apache-2.0 | herdada (parent org.modelmapper:modelmapper-parent:3.2.5) | `~/.m2/repository/org/modelmapper/modelmapper-parent/3.2.5/modelmapper-parent-3.2.5.pom` |
| `org.projectlombok:lombok` | 1.18.48 | declarada no pom | provided (opcional) | regime-regular, simples-nacional | MIT | própria | `~/.m2/repository/org/projectlombok/lombok/1.18.48/lombok-1.18.48.pom` |
| `org.springdoc:springdoc-openapi-starter-webmvc-ui` | 3.2.0 | declarada no pom | compile | regime-regular, simples-nacional | Apache-2.0 | herdada (parent org.springdoc:springdoc-openapi:3.2.0) | `~/.m2/repository/org/springdoc/springdoc-openapi/3.2.0/springdoc-openapi-3.2.0.pom` |
| `org.springframework.boot:spring-boot-devtools` | 4.1.2 | herdada do parent spring-boot-starter-parent 4.1.2 (BOM) | runtime (opcional) | regime-regular, simples-nacional | Apache-2.0 | própria | `~/.m2/repository/org/springframework/boot/spring-boot-devtools/4.1.2/spring-boot-devtools-4.1.2.pom` |
| `org.springframework.boot:spring-boot-micrometer-tracing-opentelemetry` | 4.1.2 | herdada do parent spring-boot-starter-parent 4.1.2 (BOM) | compile | simples-nacional | Apache-2.0 | própria | `~/.m2/repository/org/springframework/boot/spring-boot-micrometer-tracing-opentelemetry/4.1.2/spring-boot-micrometer-tracing-opentelemetry-4.1.2.pom` |
| `org.springframework.boot:spring-boot-starter-actuator` | 4.1.2 | herdada do parent spring-boot-starter-parent 4.1.2 (BOM) | compile | regime-regular, simples-nacional | Apache-2.0 | própria | `~/.m2/repository/org/springframework/boot/spring-boot-starter-actuator/4.1.2/spring-boot-starter-actuator-4.1.2.pom` |
| `org.springframework.boot:spring-boot-starter-cache` | 4.1.2 | herdada do parent spring-boot-starter-parent 4.1.2 (BOM) | compile | regime-regular, simples-nacional | Apache-2.0 | própria | `~/.m2/repository/org/springframework/boot/spring-boot-starter-cache/4.1.2/spring-boot-starter-cache-4.1.2.pom` |
| `org.springframework.boot:spring-boot-starter-data-jpa` | 4.1.2 | herdada do parent spring-boot-starter-parent 4.1.2 (BOM) | compile | regime-regular, simples-nacional | Apache-2.0 | própria | `~/.m2/repository/org/springframework/boot/spring-boot-starter-data-jpa/4.1.2/spring-boot-starter-data-jpa-4.1.2.pom` |
| `org.springframework.boot:spring-boot-starter-opentelemetry` | 4.1.2 | herdada do parent spring-boot-starter-parent 4.1.2 (BOM) | compile | regime-regular | Apache-2.0 | própria | `~/.m2/repository/org/springframework/boot/spring-boot-starter-opentelemetry/4.1.2/spring-boot-starter-opentelemetry-4.1.2.pom` |
| `org.springframework.boot:spring-boot-starter-restclient` | 4.1.2 | herdada do parent spring-boot-starter-parent 4.1.2 (BOM) | compile | simples-nacional | Apache-2.0 | própria | `~/.m2/repository/org/springframework/boot/spring-boot-starter-restclient/4.1.2/spring-boot-starter-restclient-4.1.2.pom` |
| `org.springframework.boot:spring-boot-starter-security` | 4.1.2 | herdada do parent spring-boot-starter-parent 4.1.2 (BOM) | compile | regime-regular, simples-nacional | Apache-2.0 | própria | `~/.m2/repository/org/springframework/boot/spring-boot-starter-security/4.1.2/spring-boot-starter-security-4.1.2.pom` |
| `org.springframework.boot:spring-boot-starter-test` | 4.1.2 | herdada do parent spring-boot-starter-parent 4.1.2 (BOM) | test | regime-regular, simples-nacional | Apache-2.0 | própria | `~/.m2/repository/org/springframework/boot/spring-boot-starter-test/4.1.2/spring-boot-starter-test-4.1.2.pom` |
| `org.springframework.boot:spring-boot-starter-validation` | 4.1.2 | herdada do parent spring-boot-starter-parent 4.1.2 (BOM) | compile | regime-regular, simples-nacional | Apache-2.0 | própria | `~/.m2/repository/org/springframework/boot/spring-boot-starter-validation/4.1.2/spring-boot-starter-validation-4.1.2.pom` |
| `org.springframework.boot:spring-boot-starter-webmvc` | 4.1.2 | herdada do parent spring-boot-starter-parent 4.1.2 (BOM) | compile | regime-regular, simples-nacional | Apache-2.0 | própria | `~/.m2/repository/org/springframework/boot/spring-boot-starter-webmvc/4.1.2/spring-boot-starter-webmvc-4.1.2.pom` |
| `org.springframework.boot:spring-boot-starter-webmvc-test` | 4.1.2 | herdada do parent spring-boot-starter-parent 4.1.2 (BOM) | test | regime-regular, simples-nacional | Apache-2.0 | própria | `~/.m2/repository/org/springframework/boot/spring-boot-starter-webmvc-test/4.1.2/spring-boot-starter-webmvc-test-4.1.2.pom` |
| `org.springframework.retry:spring-retry` | 2.0.12 | declarada no pom | compile | regime-regular | Apache-2.0 | própria | `~/.m2/repository/org/springframework/retry/spring-retry/2.0.12/spring-retry-2.0.12.pom` |
| `org.xerial:sqlite-jdbc` | 3.53.4.0 | herdada do parent spring-boot-starter-parent 4.1.2 (BOM) | compile | regime-regular, simples-nacional | Apache-2.0 | própria | `~/.m2/repository/org/xerial/sqlite-jdbc/3.53.4.0/sqlite-jdbc-3.53.4.0.pom` |

Plugins de build do pom (`spring-boot-maven-plugin`, `flyway-maven-plugin`, `jacoco-maven-plugin`, `maven-compiler-plugin`
e outros) não são dependências do artefato distribuído e não entram nesta tabela.

---

## 5. Resumo de verificação

**Verificado nesta revisão (lido de arquivo de licença ou metadado oficial):**

- Go: 33 módulos de terceiros compilados no wasm. Cada um com LICENSE (ou `license`) lido e tipo identificado pelo
  texto. Os NOTICE dos módulos que o trazem também foram lidos. Biblioteca padrão Go: licença lida em `GOROOT/LICENSE`.
- Maven: 24 combinações `groupId:artifactId:versão` das dependências diretas dos dois motores, todas com licença
  obtida das tags `<licenses>` dos POMs. 3 delas são herdadas do parent (incluindo a cadeia de 3 níveis do
  `commons-jexl3`), o que segue a regra de herança do Maven, mas não é a tag do próprio POM.

**NÃO VERIFICADA (com motivo):**

- Dependências Maven transitivas (cerca de 180 linhas de árvore por motor, menos as diretas): fora do escopo pedido,
  que era só diretas. Não estão listadas nem licenciadas.
- NOTICE e arquivos de licença dentro dos JARs Maven: não extraídos. Se os motores forem distribuídos como JAR ou imagem,
  as licenças Apache-2.0 exigem a cópia da licença e dos NOTICE desses JARs.
- Conteúdo do `danfse.wasm` além de texto: a conferência foi só por presença de caminhos de módulo em texto
  (33 de 33). O binário tem `-s -w`, então não há como confirmar a lista de símbolos.
- Licença Maven de `org.projectlombok:lombok` (MIT) e demais artefatos: lida do POM, não do LICENSE do JAR. É o metadado
  oficial disponível localmente, mas não o texto do arquivo.
- Plugins de build Maven: não são distribuídos, não foram licenciados.
- Revisão jurídica: não feita. A identificação dos tipos foi feita por leitura do texto e comparação com os textos
  padrão, sem ferramenta de SPDX.

## Fontes da interface (self-hosted via @fontsource)

| Pacote | Versão | Licença (lida do package.json do pacote) |
|---|---|---|
| @fontsource/instrument-serif | 5.3.0 | OFL-1.1 |
| @fontsource/ibm-plex-sans | 5.3.0 | OFL-1.1 |
| @fontsource/ibm-plex-mono | 5.3.0 | OFL-1.1 |

As fontes são distribuídas sob a SIL Open Font License 1.1, que permite uso, embutimento e redistribuição
junto com software, desde que a licença acompanhe as fontes e elas não sejam vendidas isoladamente.
O texto da licença acompanha cada pacote em `node_modules/@fontsource/<pacote>/LICENSE`.
