# Debug: Não consigo enviar mensagens após recarregar a página

Se você enviou uma mensagem e recarregou a página e agora não consegue mais enviar mensagens no chat com IA, siga estes passos para diagnosticar e consertar:

1. Abra o Console do navegador (F12 → Console) e recarregue a página novamente.
2. Procure mensagens de log do frontend (prefixo: [AIExplanationPanel]):
   - `[AIExplanationPanel] sendQuestion triggered` — deve aparecer quando você clicar no botão Enviar.
   - `[AIExplanationPanel] messages updated` — aparece quando a mensagem do usuário é adicionada à lista local.
   - `[AIExplanationPanel] passing conversationHistory length` — mostra o tamanho do histórico enviado à API.

3. Se nenhum desses logs aparecem, verifique:
   - Se o botão "Enviar Mensagem" está habilitado. Ele ficará desabilitado se o campo de texto estiver vazio ou se estivermos carregando (variável `loading`).
   - Se a função `sendQuestion` está sendo chamada (clique do botão, Enter ou Enter sem Shift). Alguns navegadores podem impedir auto-submit se houver problemas no evento.

4. Se os logs aparecem, mas nada acontece:
   - Observe se há uma mensagem de erro no console ou no componente (mostramos mensagens de erro no painel). A mensagem pode indicar falta de API Key.
   - Confirme se a chave Gemini está configurada: abra Configurações → Gemini API Key. Se estiver vazia, o componente mostrará a mensagem: "Configure a API Key do Google Gemini nas configurações primeiro.".
   - Abra a aba Network e filtre por requests para `generativelanguage.googleapis.com` para ver se as chamadas estão sendo disparadas e qual o retorno.

5. Se o histórico está sendo gravado mas você não vê a IA respondendo:
   - Pode ser que a chamada esteja demorando ou que o backend rejeitou o request. Verifique a resposta (Network) e o corpo retornado (erro, rate limit ou token inválido).

6. Correções conhecidas implementadas:
   - Garantimos que o histórico enviado para a IA inclui a `userMessage` imediatamente antes de chamar a API. Agora enviamos `conversationHistory = [...messages, userMessage]`.
   - Adicionamos logs para identificar se a função `sendQuestion` foi invocada e qual era o texto enviado.
    - Adicionamos suporte a timeout e cancelamento (AbortController) nas chamadas para a API:
       - Perguntas rápidas (envio de `askGeminiQuestion`) têm timeout padrão de 30s.
       - Geração da explicação completa (`explainProjectWithGemini`) tem timeout padrão de 60s.
       - Adicionamos um botão "Cancelar" no chat e no modal de explicação para abortar requisições ativas.

7. Caso ainda não funcione:
   - Tente limpar o cache das mensagens: abra o console e execute: `localStorage.removeItem('aiChat_<PROJECT_ID>')`, substituindo `<PROJECT_ID>` pelo id do projeto. Em seguida recarregue.
    - Para abortar uma requisição em andamento, clique no botão "Cancelar" enquanto o spinner estiver ativo.
   - Para obter a resposta completa (evitar truncamento), escolha o preset de `Tamanho da resposta` como **Completo** no painel (ou no modal) — este preset ajusta o limite de tokens para o valor máximo (8192 tokens).
    - Adicionamos um preset de tamanho de resposta (ao lado do preset principal) com valores: Curto / Normal / Longo / Completo — que ajustam `maxOutputTokens` da chamada para a IA.
       - O preset "Completo" já pede o máximo possível (8192 tokens). Não há mais um checkbox separado para forçar esse comportamento — usamos apenas o preset para manter a interface mais simples.
   - Adicionamos um botão "Ver uso" ao lado do seletor "Tamanho da resposta" que abre a página de projetos do Google AI Studio (onde você pode inspecionar suas chaves, projetos e ver uso/limites). O botão abre: https://aistudio.google.com/app/projects
   - Vá para Configurações → Resetar chaves e tente setar novamente a API Key.
   - Se possível, verifique se há bloqueadores (adblock, extensões) que alteram requests.

Se ainda estiver preso, me dê os logs do Console (copie/cole) — eu posso ajudar a interpretar e a orientar o próximo passo.
