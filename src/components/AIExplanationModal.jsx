import { useState, useEffect, useRef } from 'react';
import ModalShell from './ModalShell';
import { X, Sparkles, Loader2, AlertCircle, ExternalLink } from 'lucide-react';
import { explainProjectWithGemini, loadGeminiApiKey, GEMINI_PRESETS, loadGeminiPreset, saveGeminiPreset } from '../utils/gemini';
import ReactMarkdown from 'react-markdown';

export default function AIExplanationModal({ isOpen, onClose, project }) {
  const [explanation, setExplanation] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const abortControllerRef = useRef(null);
  const abortTimeoutRef = useRef(null);

  const [presetKey, setPresetKey] = useState(() => loadGeminiPreset() || 'medio');
  const [unlimitedResponse, setUnlimitedResponse] = useState(() => {
    try { return JSON.parse(localStorage.getItem('ai_unlimited_response')) || false; } catch(e) { return false; }
  });
  const [responsePresetKey, setResponsePresetKey] = useState(() => {
    try { return localStorage.getItem('ai_response_preset') || 'normal'; } catch(e) { return 'normal'; }
  });

  const handlePresetChange = (event) => {
    const val = event.target.value;
    setPresetKey(val);
    saveGeminiPreset(val);
    console.log(`[AIExplanationModal] User changed AI preset to: ${val} (${GEMINI_PRESETS[val]?.label || ''})`);
  };

  const handleUnlimitedToggle = (e) => {
    const next = !!e.target.checked;
    setUnlimitedResponse(next);
    localStorage.setItem('ai_unlimited_response', JSON.stringify(next));
    console.log(`[AIExplanationModal] unlimitedResponse set: ${next}`);
  };

  const RESPONSE_PRESETS = {
    curto: { label: 'Curto', maxOutputTokens: 512 },
    normal: { label: 'Normal', maxOutputTokens: 1024 },
    longo: { label: 'Longo', maxOutputTokens: 2048 },
    completo: { label: 'Completo', maxOutputTokens: 8192 }
  };

  const handleResponsePresetChange = (e) => {
    const val = e.target.value;
    setResponsePresetKey(val);
    try { localStorage.setItem('ai_response_preset', val); } catch(e){}
    console.log('[AIExplanationModal] User changed response preset to:', val);
  };

  const handleExplain = async () => {
    const apiKey = loadGeminiApiKey();
    
    if (!apiKey) {
      setError('⚙️ Configure a API Key do Google Gemini nas configurações primeiro.');
      return;
    }

    setLoading(true);
    abortControllerRef.current = new AbortController();
    // Auto-abort after 60 seconds to prevent infinite loading
    abortTimeoutRef.current = setTimeout(() => {
      console.log('[AIExplanationModal] auto-abort for explanation after 60s');
      abortControllerRef.current?.abort();
    }, 60000);
    console.log(`[AIExplanationModal] Generating explanation for ${project?.name} using preset=${presetKey}`);
    setError('');
    setExplanation('');

    try {
      const opts = { presetKey, signal: abortControllerRef.current.signal };
      const rp = RESPONSE_PRESETS[responsePresetKey] || RESPONSE_PRESETS.normal;
      opts.maxOutputTokens = rp.maxOutputTokens;
      if (unlimitedResponse) opts.maxOutputTokens = Math.max(opts.maxOutputTokens, 8192);
      const result = await explainProjectWithGemini(project, apiKey, opts);
      setExplanation(result);
    } catch (err) {
      setError(err.message || 'Erro ao gerar explicação');
    } finally {
      setLoading(false);
      if (abortControllerRef.current) {
        clearTimeout(abortTimeoutRef.current);
        abortControllerRef.current = null;
        abortTimeoutRef.current = null;
      }
    }
  };

  const handleClose = () => {
    setExplanation('');
    setError('');
    onClose();
  };

  // Auto-explicar ao abrir o modal — usa cache se disponível
  useEffect(() => {
    if (!isOpen) return;

  import { explainProjectWithGemini, loadGeminiApiKey, GEMINI_PRESETS, loadGeminiPreset, saveGeminiPreset, debugCollectFilesPreviewInfo } from '../utils/gemini';
    if (explanation || loading || error) return;

    handleExplain();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, project?.id]);

  return (
    <ModalShell isOpen={isOpen} onClose={handleClose}>
      <div className="bg-dark-surface border border-dark-border rounded-lg w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-dark-border">
          <div className="flex items-center gap-3">
            <Sparkles className="w-6 h-6 text-purple-400" />
            <div>
              <h2 className="text-xl font-semibold text-white">Explicação com IA</h2>
              <p className="text-sm text-gray-400 mt-1">{project?.name}</p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="text-gray-400 hover:text-white transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading && (
            <div className="flex flex-col items-center justify-center py-12 space-y-4">
              <Loader2 className="w-12 h-12 text-purple-400 animate-spin" />
              <div className="text-center">
                <p className="text-white font-medium">Analisando projeto...</p>
                <p className="text-sm text-gray-400 mt-1">
                  A IA está lendo o README e analisando as tecnologias
                </p>
              </div>
            </div>
          )}
    const info = debugCollectFilesPreviewInfo(project);
    console.log('[AIExplanationModal] collectFilesPreview returned', info);

          {error && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4">
              <div className="flex gap-3">
                <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-red-400 text-sm">{error}</p>
                  {error.includes('Configure') && (
                    <a
                      href="https://aistudio.google.com/app/apikey"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 mt-2 text-purple-400 hover:text-purple-300 text-sm"
                    >
                      Obter API Key do Google Gemini
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            </div>
          )}

          {explanation && (
            <div className="prose prose-invert max-w-none">
              <ReactMarkdown
                components={{
                  // Customizar renderização de elementos
                  h1: ({node, ...props}) => <h1 className="text-2xl font-bold text-white mb-4" {...props} />,
                  h2: ({node, ...props}) => <h2 className="text-xl font-bold text-white mb-3 mt-6" {...props} />,
                  h3: ({node, ...props}) => <h3 className="text-lg font-semibold text-white mb-2 mt-4" {...props} />,
                  p: ({node, ...props}) => <p className="text-gray-300 mb-3 leading-relaxed" {...props} />,
                  ul: ({node, ...props}) => <ul className="list-disc list-inside text-gray-300 mb-3 space-y-1" {...props} />,
                  ol: ({node, ...props}) => <ol className="list-decimal list-inside text-gray-300 mb-3 space-y-1" {...props} />,
                  li: ({node, ...props}) => <li className="text-gray-300" {...props} />,
                  code: ({node, inline, ...props}) => 
                    inline 
                      ? <code className="bg-dark-bg px-2 py-0.5 rounded text-purple-400 text-sm font-mono" {...props} />
                      : <code className="block bg-dark-bg p-4 rounded text-sm font-mono text-gray-300 overflow-x-auto" {...props} />,
                  strong: ({node, ...props}) => <strong className="text-white font-semibold" {...props} />,
                  a: ({node, ...props}) => <a className="text-purple-400 hover:text-purple-300 underline" {...props} />,
                }}
              >
                {explanation}
              </ReactMarkdown>
            </div>
          )}

          {!loading && !error && !explanation && (
            <div className="flex flex-col items-center justify-center py-12 space-y-4">
              <Sparkles className="w-12 h-12 text-purple-400" />
              <div className="text-center">
                <p className="text-white font-medium">Pronto para explicar!</p>
                <p className="text-sm text-gray-400 mt-1">
                  Clique em "Gerar Explicação" para começar
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-6 border-t border-dark-border flex items-center justify-between">
          <div className="text-xs text-gray-500">
            Powered by Google Gemini AI
          </div>
            <div className="flex items-center gap-3">
            <label className="text-xs text-gray-400">Preset:</label>
            <select
              value={presetKey}
              onChange={handlePresetChange}
              className="bg-dark-bg text-sm text-white px-3 py-1 rounded border border-dark-border"
            >
              {Object.entries(GEMINI_PRESETS).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-3">
            <label className="text-xs text-gray-400">Tamanho da resposta:</label>
            <select value={responsePresetKey} onChange={handleResponsePresetChange} className="bg-dark-bg text-sm text-white px-3 py-1 rounded border border-dark-border">
              {Object.entries(RESPONSE_PRESETS).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
            <label className="text-xs text-gray-400">Resposta completa</label>
            <input type="checkbox" checked={unlimitedResponse} onChange={handleUnlimitedToggle} />
          </div>
          <div className="flex items-center gap-3">
            <label className="text-xs text-gray-400">Resposta completa:</label>
            <input type="checkbox" checked={unlimitedResponse} onChange={handleUnlimitedToggle} />
          </div>
          <div className="flex gap-3">
            {loading && (
              <button
                onClick={() => {
                  if (abortControllerRef.current) abortControllerRef.current.abort();
                  setLoading(false);
                  setError('⏸️ Operação cancelada');
                }}
                className="px-4 py-2 bg-red-600/20 text-red-300 rounded-lg hover:bg-red-600/30"
              >
                Cancelar
              </button>
            )}
            <button
              onClick={handleClose}
              className="px-4 py-2 bg-dark-hover hover:bg-dark-border text-white rounded-lg transition-colors"
            >
              Fechar
            </button>
            {(error || (!loading && !explanation)) && (
              <button
                onClick={handleExplain}
                disabled={loading}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white rounded-lg transition-colors flex items-center gap-2"
              >
                <Sparkles className="w-4 h-4" />
                {loading ? 'Gerando...' : error ? 'Tentar Novamente' : 'Gerar Explicação'}
              </button>
            )}
          </div>
        </div>
      </div>
    </ModalShell>
  );
}
