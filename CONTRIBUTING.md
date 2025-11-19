# Contribuindo para GitHub Projects Dashboard

Obrigado por contribuir! Abaixo estão as diretrizes e o fluxo de trabalho recomendados para facilitar revisões rápidas e de qualidade.

## Como começar

1. Fork o repositório
2. Crie uma branch de feature ou correção:

```bash
git checkout -b feature/minha-feature
```

3. Execute localmente, implemente testes e commits atômicos.

## Fluxo de Pull Request

- Abra um PR apontando para `main`.
- Adicione descrição clara do que a mudança faz, issue relacionada e prints quando aplicável.
- Inclua passos para reproduzir e testes executados.
- Use o template de PR se disponível.

## Convenções de Commit

- Use mensagens no estilo `type(scope): descrição` (conventional commits):
  - feat: nova feature
  - fix: correção de bug
  - docs: documentação
  - style: formatação
  - refactor: refatoração
  - perf: melhoria de performance
  - test: testes
  - chore: outras alterações

Exemplo: `feat(import): adicionar importação por URL do GitHub`

## Código e Estilo

- Siga ESLint e formatação (se aplicável).
- Mantenha a consistência com JSX e Tailwind.
- Documente funções públicas e utils com comentários JSDoc.

## Testes

- Adicione testes unitários e/ou E2E quando mudar comportamento crítico.
- Sugestão: usar Jest + React Testing Library para componentes React.

## Markdown & Docs

- Atualize `README.md`, `_docs/` e `ARCHITECTURE.md` para qualquer mudança que cause impacto no uso.
- Mantenha exemplos de uso atualizados.

## Issues e Roadmap

- Se você planeja trabalhar numa issue grande, comente nela antes de começar para avisar outros colaboradores.

## Segurança

- Não exponha chaves/token em commits públicos.
- Para detalhes, veja `SECURITY.md`.

----
Agradecemos por tornar esse projeto melhor! :rocket: