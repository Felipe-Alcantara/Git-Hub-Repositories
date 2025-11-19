/**
 * Utilitários para integração com Google Gemini API
 */

// --- config / helpers exportados (coloque no topo do arquivo) ---
export const GEMINI_API_KEY_STORAGE = 'gemini-api-key';

// Funções simples e imutáveis: exportadas para evitar erros de import circular
export function loadGeminiApiKey() {
  try {
    return localStorage.getItem(GEMINI_API_KEY_STORAGE) || '';
  } catch (e) {
    console.warn('[Gemini] loadGeminiApiKey erro:', e);
    return '';
  }
}

export function saveGeminiApiKey(key) {
  try {
    localStorage.setItem(GEMINI_API_KEY_STORAGE, key || '');
    return true;
  } catch (e) {
    console.warn('[Gemini] saveGeminiApiKey erro:', e);
    return false;
  }
}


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

/* -------------------------
   Util: limites por modelo
   ------------------------- */
const MODEL_TOKEN_LIMIT = {
  'gemini-2.5-pro': 8192,
  'gemini-2.0-flash': 4096,
  'gemini-1.5-pro': 4096,
  // fallback: 4096
};

/* -------------------------
   Util: extração robusta do texto
   ------------------------- */
function extractTextFromGeminiResponse(data) {
  if (!data) return null;

  try {
    // Tenta vários caminhos conhecidos / prováveis
    const candidatesPaths = [
      // Standard path for Gemini API
      () => data.candidates?.[0]?.content?.parts?.[0]?.text,
      // Alternative structures
      () => data.candidates?.[0]?.content?.[0]?.text,
      () => data.candidates?.[0]?.content?.[0]?.parts?.[0]?.text,
      // Sometimes the API returns `candidates[0].content` as string
      () => typeof data.candidates?.[0]?.content === 'string' ? data.candidates[0].content : null,
      // Or `contents` top-level
      () => data.contents?.[0]?.parts?.[0]?.text,
      // Fallback: first string leaf found (cauteloso)
      () => {
        // busca recursiva simples por uma string
        const stack = [data];
        while (stack.length) {
          const v = stack.shift();
          if (!v) continue;
          if (typeof v === 'string' && v.trim()) return v;
          if (Array.isArray(v)) {
            for (const it of v) stack.push(it);
          } else if (typeof v === 'object') {
            for (const k of Object.keys(v)) stack.push(v[k]);
          }
        }
        return null;
      }
    ];

    for (const fn of candidatesPaths) {
      try {
        const txt = fn();
        if (txt && typeof txt === 'string' && txt.trim().length > 0) {
          return txt;
        }
      } catch (e) {
        // ignora e tenta próxima forma
      }
    }

    // Log the response structure for debugging if no text found
    console.warn('[Gemini] No text extracted from response. Response structure:', JSON.stringify(data, null, 2).substring(0, 1000));

    return null;
  } catch (e) {
    console.warn('[Gemini] extractTextFromGeminiResponse error', e);
    return null;
  }
}

/* -------------------------
   Storage & helpers de projeto (mantidos)
   ------------------------- */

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

// Debug: show como foram coletados arquivos
export function debugCollectFilesPreviewInfo(project, maxTotalChars = 3000, perFileChars = 600) {
  const files = flattenStructure(project?.details?.structure || []);
  console.log(`[Gemini] collectFilesPreview info: totalFiles=${files.length} maxTotalChars=${maxTotalChars} perFileChars=${perFileChars}`);
  return { totalFiles: files.length, maxTotalChars, perFileChars };
}

/* -------------------------
   Funções principais
   ------------------------- */

/**
 * Obter o modelo Gemini disponível para uso
 * @param {string} apiKey - API key do Gemini
 */
export async function getAvailableGeminiModel(apiKey) {
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`,
      {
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
      !model.name?.includes('vision') &&
      !model.name?.includes('preview') &&
      !model.name?.includes('exp') &&
      !model.name?.includes('thinking') &&
      !model.name?.includes('robotics') &&
      !model.name?.includes('computer-use')
    ) || [];

    console.log('[Gemini] Modelos filtrados:', geminiModels.map(m => m.name));

    if (geminiModels.length === 0) {
      console.log('[Gemini] Nenhum modelo estável encontrado, usando fallback');
      return 'gemini-1.5-pro';
    }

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
    const presetKey = options.presetKey || options.preset || null;
    const preset = presetKey ? GEMINI_PRESETS[presetKey] : null;
    const modelName = options.model || preset?.model || await getAvailableGeminiModel(apiKey);

    console.log('[Gemini] Fazendo chamada para API com key:', apiKey.substring(0, 10) + '...');
    console.log(`[Gemini] presetKey=${presetKey} preset=${preset?.label || 'none'}`);
    console.log('[Gemini] Usando modelo:', modelName);

    const callerSignal = options.signal;
    const timeoutMs = options.timeoutMs ?? 60000;

    let abortController = null;
    let internalTimeoutId = null;

    if (!callerSignal) {
      abortController = new AbortController();
      internalTimeoutId = setTimeout(() => {
        console.log(`[Gemini] Explain request timed out after ${timeoutMs}ms`);
        abortController.abort();
      }, timeoutMs);
    }

    const inputSignature = `${project.id}:${modelName}:${project.name}:${readme.substring(0, 3000)}:${languages}`;
    let inputHash = '';
    try {
      inputHash = btoa(unescape(encodeURIComponent(inputSignature))).slice(0, 64);
    } catch (e) {
      inputHash = `${project.id}_${modelName}`;
    }

    const cacheKey = `ai:explain:${project.id}:${modelName}:${inputHash}`;
    logPresetUsage(presetKey, modelName, inputHash);

    const cached = getCachedExplanation(cacheKey);
    if (cached) {
      console.log('[Gemini] Usando explicação em cache para', project.name, 'cacheKey=', cacheKey);
      return cached;
    }

    const inputTokensEstimate = Math.ceil(prompt.length / 4);
    let outputTokensLimit = options.maxOutputTokens ?? preset?.maxOutputTokens ?? 1024;

    // Ajuste automático para não exceder limite do modelo
    const modelLimit = MODEL_TOKEN_LIMIT[modelName] ?? 4096;
    if (inputTokensEstimate + outputTokensLimit > modelLimit) {
      const old = outputTokensLimit;
      outputTokensLimit = Math.max(256, modelLimit - inputTokensEstimate);
      console.log(`[Gemini] Ajustando maxOutputTokens de ${old} para ${outputTokensLimit} para caber no limite do modelo (${modelLimit}).`);
    }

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
                { text: prompt }
              ]
            }
          ],
          generationConfig: {
            temperature: options.temperature ?? preset?.temperature ?? 0.3,
            maxOutputTokens: outputTokensLimit,
            topP: options.topP ?? 0.8,
            topK: options.topK ?? 40,
          }
        }),
        signal: callerSignal || abortController?.signal
      },
      3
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
        throw new Error('⏱️ Limite de requisições atingido!');
      }
      const errorText = await response.text();
      console.error('[Gemini] Erro não tratado:', response.status, errorText);
      throw new Error(`Erro ${response.status}: Falha ao gerar explicação`);
    }

    let data;
    try {
      data = await response.json();
    } catch (e) {
      // body vazio ou JSON inválido
      const text = await response.text();
      console.error('[Gemini] Resposta não foi JSON:', text.substring(0, 1000));
      throw new Error('Resposta inválida da API (não JSON)');
    }

    console.log(`[Gemini] explainProjectWithGemini called with preset=${presetKey || 'custom'} model=${modelName}`);

    // Extrair texto usando método robusto
    const explanation = extractTextFromGeminiResponse(data);

    if (!explanation) {
      console.error('[Gemini] Resposta vazia da API — dump keys:', Object.keys(data || {}));
      // mostra um pequeno snippet para debugging (não loga tudo)
      console.error('[Gemini] snippet do corpo:', JSON.stringify(Object.keys(data || {}).slice(0, 10)));
      throw new Error('Resposta vazia da API');
    }

    try {
      setCachedExplanation(cacheKey, explanation);
      console.log('[Gemini] Explicação gerada e gravada em cache:', cacheKey);
    } catch (e) {
      console.warn('[Gemini] Falha ao salvar cache:', e);
    }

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
 */
export async function askGeminiQuestion(project, question, conversationHistory, apiKey, activeSection = null, options = {}) {
  if (!apiKey) {
    throw new Error('API key do Google Gemini não configurada');
  }

  const readme = project.details?.readme || 'README não disponível';
  const languages = project.languages?.join(', ') || 'Não especificado';
  const description = project.description || 'Sem descrição';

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

  let conversationContext = '';
  if (conversationHistory && conversationHistory.length > 0) {
    conversationContext = '\n\n**HISTÓRICO DA CONVERSA:**\n';
    conversationHistory.slice(-10).forEach(msg => {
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
    const presetKey = options.presetKey || options.preset || null;
    const preset = presetKey ? GEMINI_PRESETS[presetKey] : null;
    const modelName = options.model || preset?.model || await getAvailableGeminiModel(apiKey);

    console.log('[Gemini] Fazendo pergunta sobre projeto:', project.name);
    console.log('[Gemini] Usando modelo:', modelName);

    const promptTokensEstimate = Math.ceil(prompt.length / 4);
    let outputTokensLimit_ask = options.maxOutputTokens ?? preset?.maxOutputTokens ?? 768;

    const modelLimit = MODEL_TOKEN_LIMIT[modelName] ?? 4096;
    if (promptTokensEstimate + outputTokensLimit_ask > modelLimit) {
      const old = outputTokensLimit_ask;
      outputTokensLimit_ask = Math.max(256, modelLimit - promptTokensEstimate);
      console.log(`[Gemini] Ajustando maxOutputTokens (ask) de ${old} para ${outputTokensLimit_ask} para caber no limite do modelo (${modelLimit}).`);
    }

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
                { text: prompt }
              ]
            }
          ],
          generationConfig: {
            temperature: options.temperature ?? preset?.temperature ?? 0.4,
            maxOutputTokens: outputTokensLimit_ask,
            topP: options.topP ?? 0.8,
            topK: options.topK ?? 40,
          }
        })
      },
      3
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
        throw new Error('⏱️ Limite de requisições atingido!');
      }
      const errorText = await response.text();
      console.error('[Gemini] Erro não tratado:', response.status, errorText);
      throw new Error(`Erro ${response.status}: Falha ao enviar pergunta`);
    }

    let data;
    try {
      data = await response.json();
    } catch (e) {
      const text = await response.text();
      console.error('[Gemini] Resposta não foi JSON (ask):', text.substring(0, 1000));
      throw new Error('Resposta inválida da API (não JSON)');
    }

    const answer = extractTextFromGeminiResponse(data);

    if (!answer) {
      console.error('[Gemini] Resposta vazia da API (ask) — dump keys:', Object.keys(data || {}));
      throw new Error('Resposta vazia da API');
    }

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

/* -------------------------
   fetchWithRetry (mantive igual, com logs)
   ------------------------- */

async function fetchWithRetry(url, options, maxRetries = 3) {
  let lastError;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      if (options?.signal?.aborted) {
        const e = new Error('Aborted');
        e.name = 'AbortError';
        throw e;
      }
      console.log(`[Gemini] Tentativa ${attempt}/${maxRetries} para: ${url.split('?')[0]}`);
      const response = await fetch(url, options);

      if (response.status !== 429) {
        return response;
      }

      if (attempt < maxRetries) {
        if (options?.signal?.aborted) {
          const e = new Error('Aborted');
          e.name = 'AbortError';
          throw e;
        }
        const delayMs = Math.pow(2, attempt) * 1000;
        console.log(`[Gemini] Rate limit atingido, aguardando ${delayMs}ms antes da próxima tentativa...`);
        await new Promise(resolve => setTimeout(resolve, delayMs));
        continue;
      }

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
 */
export async function verifyGeminiApiKey(apiKey) {
  try {
    console.log('[Gemini] Verificando API key...');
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

    const geminiModels = modelsData.models?.filter(model =>
      model.name?.includes('gemini') && !model.name?.includes('deprecated')
    ) || [];

    if (geminiModels.length === 0) {
      console.log('[Gemini] Nenhum modelo Gemini encontrado');
      return false;
    }

    console.log('[Gemini] API key válida - conseguiu listar modelos');
    return true;

  } catch (error) {
    console.error('[Gemini] Erro na verificação:', error);
    return false;
  }
}
