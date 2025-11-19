# Segurança & Privacidade

Este documento explica como o projeto trata tokens, dados sensíveis e melhores práticas ao usar integrações com o GitHub.

## Tokens e credenciais

- O app suporta Personal Access Tokens do GitHub para aumentar limites e acessar repositórios privados.
- **Como armazenamos o token:** o token é armazenado no `localStorage` do navegador (ver `src/utils/github.js`).
- **Recomendações:**
  - Use token com menor privilégio possível: `read:user`, `repo` para acesso privado, `gist` para backup.
  - Revogue tokens antigos no [GitHub Settings](https://github.com/settings/tokens).
  - Nunca commit seus tokens em código-fonte.

## Gist backups

- Gists são criados como secretos (private) por padrão, mas não são criptografados.
- Se você compartilha o Gist URL ou o ID ele pode ser acessado por qualquer um com o link — trate como sensível.
- Evite colocar senhas ou segredos nos `details` dos projetos.

## Limites e rate-limit

- A API do GitHub limita requisições: sem token ~60 requisições/hora.
- Ao usar token, limite é superior; o projeto lê cabeçalhos `x-ratelimit-remaining` e `x-ratelimit-reset` para informar o usuário.
- Aplique backoff exponencial (`retryableFetch`) para requests repetidos.

## Como reportar vulnerabilidades

Se encontrar uma vulnerabilidade de segurança:
1. Abra uma issue privada ou envie email para o mantenedor.
2. Forneça detalhes, passos para reproduzir e impacto.
3. Não publique a vulnerabilidade publicamente até que exista um fix.

## Segurança de dependências

- Verifique vulnerabilidades via `npm audit` e mantenha dependências atualizadas.

---

Para questões de segurança críticas entre em contato via GitHub.