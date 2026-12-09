import React, { useRef, useState } from 'react';
import Editor, { OnMount } from '@monaco-editor/react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Bug,
  Check,
  Copy,
  Download,
  FileCheck,
  Loader2,
  Play,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Wand2,
  Wrench,
  Zap,
} from 'lucide-react';
import type { CodeAction } from '../types';
import { api } from '../services/api';
import { MarkdownRenderer } from './MarkdownRenderer';

interface DeveloperWorkspaceProps {
  theme: 'dark' | 'light';
  selectedModel: string;
  code: string;
  language: string;
  onCodeChange: (code: string) => void;
  onLanguageChange: (lang: string) => void;
  onNotifyError: (msg: string) => void;
}

const LANGUAGES = [
  { id: 'python', label: 'Python', ext: 'py' },
  { id: 'typescript', label: 'TypeScript', ext: 'ts' },
  { id: 'javascript', label: 'JavaScript', ext: 'js' },
  { id: 'java', label: 'Java', ext: 'java' },
  { id: 'c', label: 'C', ext: 'c' },
  { id: 'cpp', label: 'C++', ext: 'cpp' },
  { id: 'go', label: 'Go', ext: 'go' },
  { id: 'rust', label: 'Rust', ext: 'rs' },
  { id: 'html', label: 'HTML', ext: 'html' },
  { id: 'css', label: 'CSS', ext: 'css' },
  { id: 'sql', label: 'SQL', ext: 'sql' },
  { id: 'json', label: 'JSON', ext: 'json' },
];

const ACTIONS: Array<{
  id: CodeAction;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'generate', label: 'Generate', icon: Sparkles },
  { id: 'explain', label: 'Explain', icon: FileCheck },
  { id: 'debug', label: 'Debug', icon: Bug },
  { id: 'fix', label: 'Fix', icon: Wrench },
  { id: 'optimize', label: 'Optimize', icon: Zap },
  { id: 'refactor', label: 'Refactor', icon: RefreshCw },
  { id: 'test', label: 'Tests', icon: Play },
  { id: 'review', label: 'Review', icon: ShieldAlert },
  { id: 'convert', label: 'Convert', icon: ArrowRightLeft },
  { id: 'explain_error', label: 'Explain Error', icon: AlertTriangle },
];

function extractFirstCodeBlock(markdown: string): string | null {
  const match = markdown.match(/```[\w-]*\n([\s\S]*?)```/);
  return match ? match[1].trimEnd() : null;
}

export const DeveloperWorkspace: React.FC<DeveloperWorkspaceProps> = ({
  theme,
  selectedModel,
  code,
  language,
  onCodeChange,
  onLanguageChange,
  onNotifyError,
}) => {
  const [activeAction, setActiveAction] = useState<CodeAction>('explain');
  const [targetLanguage, setTargetLanguage] = useState('typescript');
  const [instructions, setInstructions] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [aiResult, setAiResult] = useState('');
  const [copied, setCopied] = useState(false);
  const editorRef = useRef<any>(null);

  const handleEditorMount: OnMount = (editor) => {
    editorRef.current = editor;
  };

  const handleFormat = () => {
    editorRef.current?.getAction('editor.action.formatDocument')?.run();
  };

  const handleCopyCode = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleDownloadCode = () => {
    const ext = LANGUAGES.find((l) => l.id === language)?.ext || 'txt';
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `atrilora_snippet.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRunAction = async () => {
    if (loading) return;
    if (activeAction === 'generate' && !instructions.trim() && !code.trim()) {
      onNotifyError('Enter requirements in Instructions to generate code.');
      return;
    }
    if (activeAction === 'explain_error' && !errorMessage.trim() && !code.trim()) {
      onNotifyError('Paste an error message or stack trace to explain.');
      return;
    }
    if (
      activeAction !== 'generate' &&
      activeAction !== 'explain_error' &&
      !code.trim()
    ) {
      onNotifyError('Enter or paste code in the editor first.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.runCodeAction(activeAction, {
        code,
        language,
        target_language: activeAction === 'convert' ? targetLanguage : undefined,
        instructions,
        error_message: errorMessage,
        model: selectedModel,
      });
      setAiResult(res.result);
    } catch (err: any) {
      onNotifyError(err?.message || 'AI coding assistant request failed.');
    } finally {
      setLoading(false);
    }
  };

  const extractedCode = aiResult ? extractFirstCodeBlock(aiResult) : null;

  return (
    <div className="flex flex-col lg:flex-row h-full overflow-hidden">
      {/* Left Pane: Monaco Code Editor */}
      <div className="flex-1 flex flex-col min-h-[340px] border-b lg:border-b-0 lg:border-r border-neutral-200 dark:border-neutral-800/80">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-neutral-200 dark:border-neutral-800/80 bg-ivorymuted/40 dark:bg-charcoal">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
              Editor
            </span>
            <select
              value={language}
              onChange={(e) => onLanguageChange(e.target.value)}
              className="px-2.5 py-1 rounded-lg text-xs font-medium bg-white dark:bg-obsidian border border-neutral-200 dark:border-neutral-800 outline-none"
            >
              {LANGUAGES.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleFormat}
              title="Format code"
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-200/60 dark:hover:bg-neutral-800 transition-colors"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Format</span>
            </button>
            <button
              type="button"
              onClick={handleCopyCode}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-200/60 dark:hover:bg-neutral-800 transition-colors"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadCode}
              title="Download file"
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-200/60 dark:hover:bg-neutral-800 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Download</span>
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0">
          <Editor
            height="100%"
            language={language}
            value={code}
            onChange={(val) => onCodeChange(val || '')}
            onMount={handleEditorMount}
            theme={theme === 'dark' ? 'vs-dark' : 'light'}
            options={{
              fontSize: 13.5,
              fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
              minimap: { enabled: false },
              lineNumbers: 'on',
              scrollBeyondLastLine: false,
              automaticLayout: true,
              tabSize: 2,
              wordWrap: 'on',
              padding: { top: 14 },
            }}
          />
        </div>
      </div>

      {/* Right Pane: AI Coding Assistant */}
      <div className="w-full lg:w-[46%] flex flex-col min-h-[320px] bg-ivory dark:bg-obsidian">
        <div className="p-3.5 border-b border-neutral-200 dark:border-neutral-800/80 space-y-3 bg-ivorymuted/30 dark:bg-charcoal/60">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
              AI Coding Assistant
            </span>
            <span className="text-[11px] font-mono text-neutral-400">
              {selectedModel}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {ACTIONS.map((act) => {
              const Icon = act.icon;
              const selected = activeAction === act.id;
              return (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => setActiveAction(act.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    selected
                      ? 'bg-neutral-900 dark:bg-ivory text-ivory dark:text-obsidian'
                      : 'bg-white dark:bg-obsidian border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-neutral-400'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{act.label}</span>
                </button>
              );
            })}
          </div>

          {activeAction === 'convert' && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-neutral-500">Convert to:</span>
              <select
                value={targetLanguage}
                onChange={(e) => setTargetLanguage(e.target.value)}
                className="px-2.5 py-1 rounded-lg text-xs bg-white dark:bg-obsidian border border-neutral-200 dark:border-neutral-800"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {activeAction === 'explain_error' && (
            <textarea
              rows={2}
              value={errorMessage}
              onChange={(e) => setErrorMessage(e.target.value)}
              placeholder="Paste compiler error, runtime exception, or stack trace..."
              className="w-full p-2.5 rounded-xl text-xs font-mono bg-white dark:bg-obsidian border border-neutral-200 dark:border-neutral-800 outline-none resize-none"
            />
          )}

          <div className="flex gap-2">
            <input
              type="text"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleRunAction();
              }}
              placeholder={
                activeAction === 'generate'
                  ? 'Describe the function, class, or module to generate...'
                  : 'Optional instructions (e.g., focus on O(n) time or pytest)...'
              }
              className="flex-1 px-3 py-2 rounded-xl text-xs bg-white dark:bg-obsidian border border-neutral-200 dark:border-neutral-800 outline-none"
            />
            <button
              type="button"
              disabled={loading}
              onClick={handleRunAction}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-neutral-900 dark:bg-ivory text-ivory dark:text-obsidian text-xs font-medium hover:opacity-90 disabled:opacity-50 transition-opacity shrink-0"
            >
              {loading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Running...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Run</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* AI Output */}
        <div className="flex-1 overflow-y-auto p-4">
          {aiResult ? (
            <div className="space-y-3">
              {extractedCode && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      onCodeChange(extractedCode);
                      if (activeAction === 'convert') {
                        onLanguageChange(targetLanguage);
                      }
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25 transition-colors"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Apply Code to Editor</span>
                  </button>
                </div>
              )}
              <MarkdownRenderer
                content={aiResult}
                onOpenInWorkspace={(c, l) => {
                  onCodeChange(c);
                  onLanguageChange(l);
                }}
              />
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center text-xs text-neutral-500 px-6">
              <Sparkles className="w-6 h-6 mb-2 opacity-40" />
              <p>
                Select an action above and click <strong>Run</strong> to analyze,
                debug, refactor, test, or generate code with {selectedModel}.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
