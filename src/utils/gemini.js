/**
 * Utilitários para integração com Google Gemini API
 */

const GEMINI_API_KEY_STORAGE = 'gemini-api-key';
const GEMINI_MODEL_PRESET_KEY = 'gemini-model-preset';

// Presets para balances entre custo e qualidade
export const GEMINI_PRESETS = {
  minimo: { label: 'Mínimo', model: null, temperature: 0.0, maxOutputTokens: 256 },
  economico: { label: 'Econômico', model: null, temperature: 0.2, maxOutputTokens: 512 },
  medio: { label: 'Médio', model: null, temperature: 0.3, maxOutputTokens: 1024 },
  maisInteligente: { label: 'Mais inteligente', model: 'gemini-2.5-pro', temperature: 0.4, maxOutputTokens: 1536 },
  maximo: { label: 'Máximo', model: 'gemini-2.5-pro', temperature: 0.6, maxOutputTokens: 2048 }
};

export function saveGeminiPreset(presetKey) {
  try { localStorage.setItem(GEMINI_MODEL_PRESET_KEY, presetKey); return true; } catch(e) { return false; }
}

export function loadGeminiPreset() {
  try { return localStorage.getItem(GEMINI_MODEL_PRESET_KEY) || 'medio'; } catch(e) { return 'medio'; }
}

// Debugging helper
function logPresetUsage(presetKey, modelName, inputHash) {
  try {
    const presetLabel = presetKey ? (GEMINI_PRESETS[presetKey]?.label || presetKey) : 'custom';
    console.log(`[Gemini] Preset used: ${presetLabel} (key=${presetKey}) model=${modelName} inputHash=${inputHash}`);
  } catch (e) {
    console.log('[Gemini] logPresetUsage error', e);
  }
}
import { getCachedExplanation, setCachedExplanation } from './storage';

/**
 * Salvar API key do Gemini no localStorage
 * @param {string} apiKey - API key do Gemini
 */
export function saveGeminiApiKey(apiKey) {
  if (apiKey) {
    localStorage.setItem(GEMINI_API_KEY_STORAGE, apiKey);
  } else {
    localStorage.removeItem(GEMINI_API_KEY_STORAGE);
  }
}

/**
 * Carregar API key do Gemini do localStorage
 * @returns {string|null} - API key ou null
 */
export function loadGeminiApiKey() {
  return localStorage.getItem(GEMINI_API_KEY_STORAGE);
}

// Auxiliar: percorre a estrutura de arquivos (salva em project.details.structure) e retorna prioridade de arquivos
export function flattenStructure(structure, parentPath = '') {
  if (!Array.isArray(structure)) return [];
  const files = [];

  for (const node of structure) {
    const path = parentPath ? `${parentPath}/${node.name}` : node.name;
    if (node.type === 'file') {
      files.push({ path, name: node.name, content: node.content || '' });
    } else if (node.type === 'folder') {
      files.push(...flattenStructure(node.children || [], path));
    }
  }

  return files;
}

// Coleta prévias de arquivos para incluir no prompt. Limita o tamanho total para evitar exceder tokens
export function collectFilesPreview(project, maxTotalChars = 3000, perFileChars = 600) {
  const structure = project?.details?.structure;
  if (!structure) return [];

  const files = flattenStructure(structure);

  // Priorizar README, package.json, index.html e arquivos JS/TS
  const preferredOrder = ['README.md', 'README.txt', 'package.json', 'index.html', 'index.js', 'App.jsx'];

  const preferred = [];
  const others = [];

  for (const f of files) {
    if (preferredOrder.includes(f.name)) preferred.push(f);
    else others.push(f);
  }

  const ordered = [...preferred, ...others];

  const result = [];
  let total = 0;

  for (const f of ordered) {
    if (total >= maxTotalChars) break;
    const trimmed = (f.content || '').substring(0, perFileChars);
    if (!trimmed) continue;
    const preview = trimmed.length === perFileChars ? `${trimmed} ... (truncated)` : trimmed;
    result.push({ path: f.path, preview });
    total += preview.length;
  }

  return result;
}

// Debug: show how many files were considered and char limits
export function debugCollectFilesPreviewInfo(project, maxTotalChars = 3000, perFileChars = 600) {
  const files = flattenStructure(project?.details?.structure || []);
  console.log(`[Gemini] collectFilesPreview info: totalFiles=${files.length} maxTotalChars=${maxTotalChars} perFileChars=${perFileChars}`);
  return { totalFiles: files.length, maxTotalChars, perFileChars };
}

/**
 * Obter o modelo Gemini disponível para uso
 * @param {string} apiKey - API key do Gemini
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        }
      }
    );

    if (!response.ok) {
      console.log('[Gemini] Falha ao listar modelos, usando fallback');
      return 'gemini-1.5-pro'; // Fallback
    }

    const data = await response.json();
    console.log('[Gemini] Raw response data keys:', Object.keys(data || {}));
    const geminiModels = data.models?.filter(model =>
      model.name?.includes('gemini') &&
      !model.name?.includes('deprecated') &&
      !model.name?.includes('vision') && // Evitar modelos de visão por enquanto
      !model.name?.includes('preview') && // Evitar modelos preview que podem ter rate limits
      !model.name?.includes('exp') && // Evitar experimental
      !model.name?.includes('thinking') && // Evitar thinking models
      !model.name?.includes('robotics') && // Evitar robotics
      !model.name?.includes('computer-use') // Evitar computer-use
    ) || [];

    console.log('[Gemini] Modelos filtrados:', geminiModels.map(m => m.name));

    if (geminiModels.length === 0) {
      console.log('[Gemini] Nenhum modelo estável encontrado, usando fallback');
      return 'gemini-1.5-pro';
    }

    // Preferir modelos na ordem: 1.5-pro, 1.0-pro, 2.0-flash, flash-latest, pro-latest
    const preferredOrder = [
      'gemini-1.5-pro',
      'gemini-1.0-pro',
      'gemini-2.0-flash',
      'gemini-flash-latest',
      'gemini-pro-latest',
      'gemini-2.0-flash-lite'
    ];

    for (const preferred of preferredOrder) {
      const model = geminiModels.find(m => m.name?.endsWith(`/${preferred}`));
      if (model) {
        const modelName = model.name.split('/').pop();
        console.log(`[Gemini] Usando modelo preferido: ${modelName}`);
        return modelName;
      }
    }

    // Usar o primeiro disponível
    const modelName = geminiModels[0].name.split('/').pop();
    console.log(`[Gemini] Usando primeiro modelo disponível: ${modelName}`);
    return modelName;

  } catch (error) {
    console.error('[Gemini] Erro ao buscar modelos:', error);
    return 'gemini-1.5-pro'; // Fallback
  }
}

/**
 * Explicar um projeto usando Google Gemini
 * @param {Object} project - Dados do projeto
 * @param {string} apiKey - API key do Gemini
 * @returns {Promise<string>} - Explicação gerada
 */
export async function explainProjectWithGemini(project, apiKey, options = {}) {
  if (!apiKey) {
    throw new Error('API key do Google Gemini não configurada');
  }

  // Preparar contexto do projeto
  const readme = project.details?.readme || 'README não disponível';
  const languages = project.languages?.join(', ') || 'Não especificado';
  const description = project.description || 'Sem descrição';

  const prompt = `Você é um assistente técnico especializado em análise de projetos de software no GitHub.

Analise o seguinte projeto e forneça uma explicação clara, objetiva e bem estruturada em português:

**📋 INFORMAÇÕES DO PROJETO**
• **Nome:** ${project.name}
• **Descrição:** ${description}
• **Tecnologias:** ${languages}

**📖 CONTEÚDO DO README**
${readme.substring(0, 5000)} ${readme.length > 5000 ? '...(conteúdo truncado)' : ''}

**📁 AMOSTRA DE ARQUIVOS DO PROJETO**
${collectFilesPreview(project).map(f => `- ${f.path}: ${f.preview}`).join('\n')}

**🔍 ANÁLISE ESTRUTURADA**

Por favor, organize sua resposta usando EXATAMENTE esta estrutura com os emojis indicados:

## 🎯 **O QUE FAZ**
[Resumo objetivo em algumas linhas do que o projeto faz]

## 🛠️ **TECNOLOGIAS PRINCIPAIS**
[Bullet points das principais tecnologias, frameworks e bibliotecas identificadas]

## ✨ **FUNCIONALIDADES-CHAVE**
[Bullet points das principais funcionalidades do projeto]

## 👥 **PÚBLICO-ALVO**
[Para quem é útil / casos de uso principais]

## 🚀 **COMO COMEÇAR**
[Instruções básicas de instalação/configuração se encontradas no README, senão omitir]

## 📊 **COMPLEXIDADE**
[Estimativa simples: Básico/Intermediário/Avançado]

IMPORTANTE:
- Seja conciso mas informativo
- Use markdown para formatação (negrito, itálico, listas)
- Mantenha tom técnico mas acessível
- Se alguma seção não for aplicável, seja descritivo
- Foque em informações objetivas encontradas no projeto, mas explique de forma clara para leigos também`;

  try {
    // Obter modelo disponível (ou use o preset model se configurado)
    const presetKey = options.presetKey || options.preset || null;
    const preset = presetKey ? GEMINI_PRESETS[presetKey] : null;
    const modelName = options.model || preset?.model || await getAvailableGeminiModel(apiKey);

    console.log('[Gemini] Fazendo chamada para API com key:', apiKey.substring(0, 10) + '...');
    console.log(`[Gemini] presetKey=${presetKey} preset=${preset?.label || 'none'}`);
    console.log('[Gemini] Usando modelo:', modelName);

    // Timeout & abort support. Caller can pass a Signal via options.signal
    const callerSignal = options.signal;
    const timeoutMs = options.timeoutMs ?? 60000; // 60s default for longer explain calls

    let abortController = null;
    let internalTimeoutId = null;

    // (no nested try here) - proceed
      if (!callerSignal) {
        abortController = new AbortController();
        internalTimeoutId = setTimeout(() => {
          console.log(`[Gemini] Explain request timed out after ${timeoutMs}ms`);
          abortController.abort();
        }, timeoutMs);
      }

      // Build a short hash for the prompt to enable cache key
    const inputSignature = `${project.id}:${modelName}:${project.name}:${readme.substring(0, 3000)}:${languages}`;
    let inputHash = '';
    try {
      inputHash = btoa(unescape(encodeURIComponent(inputSignature))).slice(0, 64);
    } catch (e) {
      inputHash = `${project.id}_${modelName}`;
    }

    const cacheKey = `ai:explain:${project.id}:${modelName}:${inputHash}`;

    // Log preset usage and cache probe
    logPresetUsage(presetKey, modelName, inputHash);

    const cached = getCachedExplanation(cacheKey);
    if (cached) {
      console.log('[Gemini] Usando explicação em cache para', project.name, 'cacheKey=', cacheKey);
      return cached;
    }

    // Estimate token usage before the call (rough heuristic: 1 token ~4 chars)
    const inputTokensEstimate = Math.ceil(prompt.length / 4);
    const outputTokensLimit = options.maxOutputTokens ?? preset?.maxOutputTokens ?? 1024;
    console.log(`[Gemini] token estimate (before call): input=${inputTokensEstimate}, output_limit=${outputTokensLimit}, total_estimate=${inputTokensEstimate + outputTokensLimit}`);

    const response = await fetchWithRetry(
      `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: prompt
                },
                
              ]
            }
          ],
          generationConfig: {
            temperature: options.temperature ?? preset?.temperature ?? 0.3,
            maxOutputTokens: options.maxOutputTokens ?? preset?.maxOutputTokens ?? 1024,
            topP: options.topP ?? 0.8,
            topK: options.topK ?? 40,
          }
        }),
        signal: callerSignal || abortController?.signal
      },
      3 // Máximo de 3 tentativas
    );

    console.log('[Gemini] Status da resposta:', response.status);

    if (!response.ok) {
      if (response.status === 400) {
        const error = await response.json();
        console.error('[Gemini] Erro 400:', error);
        throw new Error(`API Gemini: ${error.error?.message || 'Requisição inválida'}`);
      }
      if (response.status === 401 || response.status === 403) {
        throw new Error('❌ API key inválida ou sem permissão. Verifique sua chave nas configurações.');
      }
      if (response.status === 404) {
        throw new Error('❌ URL da API não encontrada. Verifique se a API key está correta.');
      }
      if (response.status === 429) {
        throw new Error('⏱️ Limite de requisições atingido!\n\n📊 Sobre limites da API gratuita:\n• 60 requisições por minuto\n• 1.000 requisições por dia\n• Aguarde alguns minutos antes de tentar novamente\n\n💡 Dica: Use a API key apenas quando necessário para evitar limites.');
      }
      const errorText = await response.text();
      console.error('[Gemini] Erro não tratado:', response.status, errorText);
      throw new Error(`Erro ${response.status}: Falha ao gerar explicação`);
    }

    const data = await response.json();
    // Log preset usage for metrics
    console.log(`[Gemini] explainProjectWithGemini called with preset=${presetKey || 'custom'} model=${modelName}`);
    
    // Extrair texto da resposta
    const explanation = data.candidates?.[0]?.content?.parts?.[0]?.text;
    
    if (!explanation) {
      throw new Error('Resposta vazia da API');
    }

    // Save to cache to avoid repeated requests; TTL default in storage
    try {
      setCachedExplanation(cacheKey, explanation);
      console.log('[Gemini] Explicação gerada e gravada em cache:', cacheKey);
    } catch (e) {
      console.warn('[Gemini] Falha ao salvar cache:', e);
    }

    // Token usage log
    try {
      const usage = data?.usage || data?.usage_metadata || data?.usageMetadata;
      if (usage) {
        console.log(`[Gemini] token usage (explain): prompt=${usage.prompt_token_count ?? usage.promptTokens ?? 'n/a'} candidates=${usage.candidates_token_count ?? usage.candidatesTokens ?? 'n/a'} total=${usage.total_token_count ?? usage.totalTokens ?? 'n/a'}`);
        console.log(`[Gemini] Used preset: ${presetKey || 'custom'} | input_estimate=${inputTokensEstimate} | max_output=${outputTokensLimit}`);
      }
    } catch (e) {
      console.warn('[Gemini] Could not read usage metadata', e);
    }

    return explanation;
  } catch (error) {
    console.error('[Gemini] Erro ao gerar explicação:', error);
    if (error?.name === 'AbortError') {
      throw new Error('⏱️ Tempo de espera esgotado para a explicação (cancelada).');
    }
    throw error;
  } finally {
    if (internalTimeoutId) clearTimeout(internalTimeoutId);
  }
}

/**
 * Fazer uma pergunta sobre um projeto para o Gemini
 * @param {object} project - Dados do projeto
 * @param {string} question - Pergunta do usuário
 * @param {Array} conversationHistory - Histórico da conversa
 * @param {string} apiKey - API key do Gemini
 * @returns {Promise<string>} - Resposta da IA
 */
export async function askGeminiQuestion(project, question, conversationHistory, apiKey, activeSection = null, options = {}) {
  if (!apiKey) {
    throw new Error('API key do Google Gemini não configurada');
  }

  // Preparar contexto do projeto
  const readme = project.details?.readme || 'README não disponível';
  const languages = project.languages?.join(', ') || 'Não especificado';
  const description = project.description || 'Sem descrição';

  // Contexto da aba ativa
  let sectionContext = '';
  if (activeSection) {
    const sectionLabels = {
      'readme': 'README - Documentação principal do projeto',
      'ideas': 'Ideias - Conceitos e sugestões para o projeto',
      'improvements': 'Melhorias - Melhorias planejadas ou implementadas',
      'problems': 'Problemas - Issues e bugs conhecidos',
      'purpose': 'Propósito - Objetivo e missão do projeto',
      'users': 'Usuários - Público-alvo e personas',
      'mvp': 'MVP - Produto mínimo viável',
      'stack': 'Stack Técnica - Tecnologias e ferramentas',
      'upgrades': 'Upgrades - Próximas atualizações e features',
      'structure': 'Estrutura do Projeto - Organização de arquivos e pastas',
      'sketches': 'Desenhos/Sketches - Diagramas e esboços visuais'
    };

    sectionContext = `\n\n**ABA ATUALMENTE ATIVA:** ${sectionLabels[activeSection] || activeSection}`;
    sectionContext += `\n**CONTEÚDO DA ABA ATIVA:** ${project.details?.[activeSection] || 'Conteúdo não disponível nesta aba'}`;
  }

  // Construir histórico da conversa
  let conversationContext = '';
  if (conversationHistory && conversationHistory.length > 0) {
    conversationContext = '\n\n**HISTÓRICO DA CONVERSA:**\n';
    conversationHistory.slice(-10).forEach(msg => { // Últimas 10 mensagens para não exceder limite
      const role = msg.type === 'user' ? 'Usuário' : 'IA';
      conversationContext += `${role}: ${msg.content}\n`;
    });
  }

  const prompt = `Você é um assistente especializado em análise de projetos de software no GitHub.

**CONTEXTO DO PROJETO:**
• Nome: ${project.name}
• Descrição: ${description}
• Tecnologias: ${languages}

**README (resumido):**
${readme.substring(0, 3000)}${readme.length > 3000 ? '...' : ''}

**📁 AMOSTRA DE ARQUIVOS DO PROJETO**
${collectFilesPreview(project).map(f => `- ${f.path}: ${f.preview}`).join('\n')}

${sectionContext}${conversationContext}

**PERGUNTA DO USUÁRIO:**
${question}

**INSTRUÇÕES:**
- Responda de forma clara, objetiva e útil
- Use português brasileiro
- Seja técnico mas acessível
- Foque em informações relevantes do projeto
- Considere o contexto da aba atualmente ativa (${activeSection || 'nenhuma'})
- Use markdown para formatação quando apropriado
- Mantenha o contexto da conversa anterior
- Se não souber algo específico, diga claramente

Responda à pergunta acima:`;

  try {
    // Obter modelo disponível
    const presetKey = options.presetKey || options.preset || null;
    const preset = presetKey ? GEMINI_PRESETS[presetKey] : null;
    const modelName = options.model || preset?.model || await getAvailableGeminiModel(apiKey);

    console.log('[Gemini] Fazendo pergunta sobre projeto:', project.name);
    console.log('[Gemini] Usando modelo:', modelName);
    // Estimate token usage for the question prompt
    const promptTokensEstimate = Math.ceil(prompt.length / 4);
    const outputTokensLimit_ask = options.maxOutputTokens ?? preset?.maxOutputTokens ?? 768;
    console.log(`[Gemini] token estimate (ask): input=${promptTokensEstimate}, output_limit=${outputTokensLimit_ask}, total_estimate=${promptTokensEstimate + outputTokensLimit_ask}`);

    const response = await fetchWithRetry(
      `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: prompt
                }
              ]
            }
          ],
          generationConfig: {
            temperature: options.temperature ?? preset?.temperature ?? 0.4,
            maxOutputTokens: options.maxOutputTokens ?? preset?.maxOutputTokens ?? 768,
            topP: options.topP ?? 0.8,
            topK: options.topK ?? 40,
          }
        })
      },
      3 // Máximo de 3 tentativas
    );

    console.log('[Gemini] Status da resposta da pergunta:', response.status);

    if (!response.ok) {
      if (response.status === 400) {
        const error = await response.json();
        console.error('[Gemini] Erro 400:', error);
        throw new Error(`API Gemini: ${error.error?.message || 'Requisição inválida'}`);
      }
      if (response.status === 401 || response.status === 403) {
        throw new Error('❌ API key inválida ou sem permissão. Verifique sua chave nas configurações.');
      }
      if (response.status === 404) {
        throw new Error('❌ URL da API não encontrada. Verifique se a API key está correta.');
      }
      if (response.status === 429) {
        throw new Error('⏱️ Limite de requisições atingido!\n\n📊 Sobre limites da API gratuita:\n• 60 requisições por minuto\n• 1.000 requisições por dia\n• Aguarde alguns minutos antes de tentar novamente\n\n💡 Dica: Use a API key apenas quando necessário para evitar limites.');
      }
      const errorText = await response.text();
      console.error('[Gemini] Erro não tratado:', response.status, errorText);
      throw new Error(`Erro ${response.status}: Falha ao enviar pergunta`);
    }

    const data = await response.json();

    // Extrair texto da resposta
    const answer = data.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!answer) {
      throw new Error('Resposta vazia da API');
    }

    // Token usage log for Q&A
    try {
      const usage = data?.usage || data?.usage_metadata || data?.usageMetadata;
      if (usage) {
        console.log(`[Gemini] token usage (ask): prompt=${usage.prompt_token_count ?? 'n/a'} candidates=${usage.candidates_token_count ?? 'n/a'} total=${usage.total_token_count ?? 'n/a'}`);
      }
    } catch (e) {
      console.warn('[Gemini] Could not read usage metadata for question', e);
    }

    return answer;
  } catch (error) {
    console.error('[Gemini] Erro ao fazer pergunta:', error);
    throw error;
  }
}

/**
 * Função auxiliar para fazer requisições com retry automático
  
      // Build a short hash for the prompt to enable cache key
      const inputSignature = `${project.id}:${modelName}:${project.name}:${readme.substring(0, 3000)}:${languages}`;
      let inputHash = '';
      try {
        inputHash = btoa(unescape(encodeURIComponent(inputSignature))).slice(0, 64);
      } catch (e) {
        inputHash = `${project.id}_${modelName}`;
      }

      const cacheKey = `ai:explain:${project.id}:${modelName}:${inputHash}`;
      const cached = getCachedExplanation(cacheKey);
      if (cached) {
        console.log('[Gemini] Usando explicação em cache para', project.name);
        return cached;
      }
 * @param {string} url - URL da requisição
 * @param {object} options - Opções da requisição
 * @param {number} maxRetries - Número máximo de tentativas
 * @returns {Promise<Response>} - Resposta da requisição
*/
 
async function fetchWithRetry(url, options, maxRetries = 3) {
  let lastError;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      // If caller already aborted, stop immediately
      if (options?.signal?.aborted) {
        const e = new Error('Aborted');
        e.name = 'AbortError';
        throw e;
      }
      console.log(`[Gemini] Tentativa ${attempt}/${maxRetries} para: ${url.split('?')[0]}`);
      const response = await fetch(url, options);

      // Se não é erro 429, retornar imediatamente
      if (response.status !== 429) {
        return response;
      }

      // Se é erro 429 e não é a última tentativa, aguardar e tentar novamente
      if (attempt < maxRetries) {
        if (options?.signal?.aborted) {
          const e = new Error('Aborted');
          e.name = 'AbortError';
          throw e;
        }
        const delayMs = Math.pow(2, attempt) * 1000; // Exponential backoff: 2s, 4s, 8s
        console.log(`[Gemini] Rate limit atingido, aguardando ${delayMs}ms antes da próxima tentativa...`);
        await new Promise(resolve => setTimeout(resolve, delayMs));
        continue;
      }

      // Última tentativa falhou com 429
      return response;

    } catch (error) {
      lastError = error;
      console.error(`[Gemini] Erro na tentativa ${attempt}:`, error);

      if (attempt < maxRetries) {
        const delayMs = Math.pow(2, attempt) * 1000;
        console.log(`[Gemini] Aguardando ${delayMs}ms antes da próxima tentativa...`);
        await new Promise(resolve => setTimeout(resolve, delayMs));
      }
    }
  }

  throw lastError;
}

/**
 * Verificar se a API key é válida
 * @param {string} apiKey - API key do Gemini
 * @returns {Promise<boolean>} - true se válida
 */
export async function verifyGeminiApiKey(apiKey) {
  try {
    console.log('[Gemini] Verificando API key...');

    // Tentar listar os modelos disponíveis para verificar se a API key é válida
    console.log('[Gemini] Testando listagem de modelos...');
    const listResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`,
      {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        }
      }
    );

    console.log('[Gemini] Status da listagem de modelos:', listResponse.status);

    if (!listResponse.ok) {
      console.log('[Gemini] Listagem falhou - API key inválida');
      return false;
    }

    const modelsData = await listResponse.json();
    console.log('[Gemini] Modelos disponíveis:', modelsData.models?.map(m => m.name) || []);

    // Verificar se temos algum modelo Gemini disponível
    const geminiModels = modelsData.models?.filter(model =>
      model.name?.includes('gemini') && !model.name?.includes('deprecated')
    ) || [];

    if (geminiModels.length === 0) {
      console.log('[Gemini] Nenhum modelo Gemini encontrado');
      return false;
    }

    // Se conseguimos listar os modelos com sucesso, a API key é válida
    // Isso evita rate limiting ao fazer uma segunda requisição de teste
    console.log('[Gemini] API key válida - conseguiu listar modelos');
    return true;

  } catch (error) {
    console.error('[Gemini] Erro na verificação:', error);
    console.error('[Gemini] Detalhes do erro:', {
      message: error.message,
      stack: error.stack,
      name: error.name
    });
    return false;
  }
}


