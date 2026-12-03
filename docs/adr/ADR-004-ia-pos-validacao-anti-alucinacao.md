# ADR-004 — IA com pós-validação anti-alucinação e fallback heurístico

**Status:** aceita (registro retroativo das decisões do código, em 2026-11-28)

## Contexto
O extrator de propostas comerciais (`POST /api/parse-quote`) preenche fornecedor, CNPJ, UF, regime tributário e
itens (descrição, NCM, NBS, quantidade, unidade, valor unitário). Um valor errado aqui pode alterar uma decisão de
compra e passar sem ser notado. O prompt do sistema (`SYSTEM_PROMPT`, `src/lib/quote/llm-extractors.ts`) declara que
"erro silencioso é inaceitável". Por isso a LLM não pode ser a autoridade sobre o resultado.

## Decisão
1. **A LLM só propõe.** Anthropic: uma única ferramenta `registrar_proposta` com `strict: true` e
   `tool_choice` forçado. Compatível com OpenAI: `response_format` `json_schema` com `strict: true`. O schema é o
   mesmo (`SCHEMA_PROPOSTA`).
2. **Trecho literal obrigatório.** Todo campo preenchido traz `trecho`, a cópia do trecho de origem. A forma da
   saída é validada por zod (`SaidaLlm`).
3. **Pós-validação em código** (`src/lib/quote/validation.ts`, `posValidarProposta`). O valor só é mantido se:
   - o `trecho` ocorrer literalmente no texto de entrada (espaços normalizados);
   - o valor for consistente com o trecho;
   - CNPJ tiver DV válido; UF estiver entre as 27 válidas; NCM (8 dígitos) ou NBS (9 dígitos) estiver rotulado no
     próprio trecho ou na coluna de cabeçalho NCM/NBS.
   Caso contrário, valor e trecho viram `null` e um aviso explica o descarte.
4. **Limites:** 150.000 caracteres de entrada (com aviso de truncamento), 500 itens, `max_tokens` 16.000 (Anthropic),
   timeout de 30 s, `maxRetries: 0`.
5. **Fallback heurístico:** qualquer falha da IA (rede, timeout, resposta fora do schema, `max_tokens`) cai no
   `HeuristicQuoteExtractor` (regex, sem rede) com o aviso `AVISO_IA_INDISPONIVEL`. A mensagem de erro não é usada,
   porque pode ecoar partes do documento.
6. **Sem chave** (ou `LLM_PROVIDER=none`): a heurística é usada direto, sem chamada de rede.
7. **Privacidade:** o conteúdo do documento não é logado. Só o nome do erro vai para `console.error`.
8. **Entrada:** PDF, XLSX/XLS, CSV e DOCX (até 5 MiB), ou texto em JSON (até 500.000 caracteres).

## Consequências
- (+) Campo sem evidência fica `null`. O sistema funciona mesmo sem IA, com menos campos preenchidos.
- (+) Cada campo aponta o trecho de origem, o que permite conferência humana.
- (−) A extração depende de o texto estar literal no documento. PDFs escaneados sem camada de texto resultam em
  campos vazios.
- (−) Com provedor externo, o texto integral da proposta sai do ambiente (ver `docs/API_MAP.md` §2 e §4.5).
  Com gateway interno, o risco depende da política do gateway.
- (−) O padrão `claude-sonnet-5-5` precisa ser confirmado no provedor antes do deploy.
- (−) A pós-validação não substitui a conferência humana. A UI deve exibir o trecho junto com o valor.
