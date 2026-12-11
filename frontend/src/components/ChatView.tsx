import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  Code2,
  Copy,
  FileCode,
  Paperclip,
  Pencil,
  RefreshCw,
  Send,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type { Attachment, ChatMode, Message } from '../types';
import { api } from '../services/api';
import { MarkdownRenderer } from './MarkdownRenderer';
import { AtriloraLogo } from './AtriloraLogo';

const CHAT_MODES: Array<{ id: ChatMode; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'chat', label: 'Chat' },
  { id: 'coding', label: 'Coding' },
  { id: 'debugging', label: 'Debugging' },
  { id: 'problem_solving', label: 'Problem Solving' },
  { id: 'reasoning', label: 'Reasoning' },
  { id: 'code_review', label: 'Code Review' },
];

interface ChatViewProps {
  messages: Message[];
  isStreaming: boolean;
  streamingContent: string;
  selectedModel: string;
  autoRoute: boolean;
  chatMode: ChatMode;
  onChatModeChange: (mode: ChatMode) => void;
  onSendMessage: (text: string, attachmentIds: string[]) => Promise<void>;
  onStopStreaming: () => void;
  onRegenerate: () => Promise<void>;
  onEditAndResend: (messageId: string, newContent: string) => Promise<void>;
  onClearConversation: () => void;
  onOpenInWorkspace: (code: string, language: string) => void;
  onNotifyError: (msg: string) => void;
}

const SUGGESTED_PROMPTS = [
  {
    title: 'Design a scalable API',
    prompt: 'Design a production-ready FastAPI + PostgreSQL rate-limited REST API with clean architecture.',
  },
  {
    title: 'Debug an async race condition',
    prompt: 'Explain common async/await race conditions in Python & TypeScript and how to prevent them.',
  },
  {
    title: 'Optimize SQL query',
    prompt: 'How do I diagnose and optimize a slow PostgreSQL join query using EXPLAIN ANALYZE and indexes?',
  },
  {
    title: 'System Design: URL Shortener',
    prompt: 'Walk through the high-level system design, hashing, caching, and database schema for a URL shortener.',
  },
];

export const ChatView: React.FC<ChatViewProps> = ({
  messages,
  isStreaming,
  streamingContent,
  selectedModel,
  autoRoute,
  chatMode,
  onChatModeChange,
  onSendMessage,
  onStopStreaming,
  onRegenerate,
  onEditAndResend,
  onClearConversation,
  onOpenInWorkspace,
  onNotifyError,
}) => {
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState('');
  const [codeModalOpen, setCodeModalOpen] = useState(false);
  const [codeSnippet, setCodeSnippet] = useState('');
  const [codeLang, setCodeLang] = useState('python');

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingContent]);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;
    const ids = attachments.map((a) => a.id);
    setInput('');
    setAttachments([]);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    await onSendMessage(trimmed, ids);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const att = await api.uploadFile(file);
      setAttachments((prev) => [...prev, att]);
    } catch (err: any) {
      onNotifyError(err?.message || 'File upload failed.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleCopyMessage = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedMsgId(id);
    setTimeout(() => setCopiedMsgId(null), 1600);
  };

  const insertCodeSnippet = () => {
    if (!codeSnippet.trim()) {
      setCodeModalOpen(false);
      return;
    }
    const block = `\n\`\`\`${codeLang}\n${codeSnippet}\n\`\`\`\n`;
    setInput((prev) => (prev ? `${prev}${block}` : block.trimStart()));
    setCodeSnippet('');
    setCodeModalOpen(false);
  };

  const tokenEstimate = Math.ceil(input.length / 4);

  return (
    <div className="flex flex-col h-full">
      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
        {messages.length === 0 && !isStreaming ? (
          <div className="max-w-3xl mx-auto h-full flex flex-col items-center justify-center text-center py-10">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="space-y-4 mb-10 flex flex-col items-center"
            >
              <AtriloraLogo variant="hero" />
              <p className="text-sm text-neutral-500 dark:text-neutral-400 max-w-md mx-auto">
                Personal AI software engineering & problem-solving platform by Atrilora Technologies.
              </p>
            </motion.div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-2xl text-left">
              {SUGGESTED_PROMPTS.map((item) => (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => onSendMessage(item.prompt, [])}
                  className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white/70 dark:bg-charcoal hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors group"
                >
                  <div className="text-sm font-medium text-neutral-900 dark:text-ivory mb-1">
                    {item.title}
                  </div>
                  <div className="text-xs text-neutral-500 dark:text-neutral-400 line-clamp-2">
                    {item.prompt}
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-6">
            {messages.map((msg, idx) => {
              const isUser = msg.role === 'user';
              const isLastAssistant =
                !isUser && idx === messages.length - 1 && !isStreaming;

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[92%] sm:max-w-[85%] rounded-2xl px-4 py-3 ${
                      isUser
                        ? 'bg-neutral-900 dark:bg-slatecard text-ivory border border-neutral-800'
                        : 'w-full bg-transparent px-0 py-1'
                    }`}
                  >
                    {!isUser && (
                      <div className="flex items-center gap-2 mb-2 text-xs text-neutral-500 dark:text-neutral-400">
                        <span className="font-semibold text-neutral-900 dark:text-ivory">
                          AtriloraGPT
                        </span>
                        {msg.model && (
                          <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-neutral-200/70 dark:bg-neutral-800">
                            {msg.model}
                          </span>
                        )}
                      </div>
                    )}

                    {editingMsgId === msg.id ? (
                      <div className="space-y-2 min-w-[260px]">
                        <textarea
                          value={editingContent}
                          onChange={(e) => setEditingContent(e.target.value)}
                          rows={3}
                          className="w-full p-2.5 rounded-lg bg-neutral-800 text-ivory text-sm border border-neutral-700 outline-none"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingMsgId(null)}
                            className="px-2.5 py-1 text-xs rounded-lg bg-neutral-700 text-neutral-200"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const text = editingContent.trim();
                              setEditingMsgId(null);
                              if (text) await onEditAndResend(msg.id, text);
                            }}
                            className="px-2.5 py-1 text-xs rounded-lg bg-ivory text-obsidian font-medium"
                          >
                            Save & Resend
                          </button>
                        </div>
                      </div>
                    ) : isUser ? (
                      <div className="text-[15px] leading-relaxed whitespace-pre-wrap">
                        {msg.content}
                      </div>
                    ) : (
                      <MarkdownRenderer
                        content={msg.content}
                        onOpenInWorkspace={onOpenInWorkspace}
                      />
                    )}
                  </div>

                  {/* Action bar */}
                  {editingMsgId !== msg.id && (
                    <div className="flex items-center gap-1 mt-1.5 text-neutral-400">
                      <button
                        type="button"
                        onClick={() => handleCopyMessage(msg.id, msg.content)}
                        className="flex items-center gap-1 px-2 py-1 rounded-md text-xs hover:bg-neutral-200/70 dark:hover:bg-neutral-800 hover:text-neutral-900 dark:hover:text-ivory transition-colors"
                      >
                        {copiedMsgId === msg.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                            <span className="text-emerald-500">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>

                      {isUser && !isStreaming && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMsgId(msg.id);
                            setEditingContent(msg.content);
                          }}
                          className="flex items-center gap-1 px-2 py-1 rounded-md text-xs hover:bg-neutral-200/70 dark:hover:bg-neutral-800 hover:text-neutral-900 dark:hover:text-ivory transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                      )}

                      {isLastAssistant && (
                        <button
                          type="button"
                          onClick={onRegenerate}
                          className="flex items-center gap-1 px-2 py-1 rounded-md text-xs hover:bg-neutral-200/70 dark:hover:bg-neutral-800 hover:text-neutral-900 dark:hover:text-ivory transition-colors"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Regenerate</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {isStreaming && (
              <div className="flex flex-col items-start">
                <div className="flex items-center gap-2 mb-2 text-xs text-neutral-500 dark:text-neutral-400">
                  <span className="font-semibold text-neutral-900 dark:text-ivory">
                    AtriloraGPT
                  </span>
                  <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-neutral-200/70 dark:bg-neutral-800">
                    {selectedModel}
                  </span>
                  <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                </div>
                {streamingContent ? (
                  <MarkdownRenderer
                    content={streamingContent}
                    onOpenInWorkspace={onOpenInWorkspace}
                  />
                ) : (
                  <div className="text-sm text-neutral-400 animate-pulse">
                    Thinking...
                  </div>
                )}
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Prompt Input Area */}
      <div className="border-t border-neutral-200 dark:border-neutral-800/80 bg-ivory/90 dark:bg-obsidian/95 px-4 sm:px-6 py-3">
        <form onSubmit={handleSubmit} className="max-w-3xl mx-auto">
          {/* Independent 7-Mode Selector */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-1 no-scrollbar">
            {CHAT_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onChatModeChange(m.id)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors ${
                  chatMode === m.id
                    ? 'bg-neutral-900 dark:bg-ivory text-ivory dark:text-obsidian'
                    : 'bg-neutral-200/60 dark:bg-charcoal text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-ivory'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-2">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-neutral-200/80 dark:bg-slatecard text-xs border border-neutral-300 dark:border-neutral-700"
                >
                  <FileCode className="w-3.5 h-3.5 text-neutral-500" />
                  <span className="max-w-[160px] truncate">{att.filename}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setAttachments((prev) => prev.filter((a) => a.id !== att.id))
                    }
                    className="text-neutral-400 hover:text-red-400"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-2xl border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-charcoal shadow-sm focus-within:border-neutral-500 dark:focus-within:border-neutral-600 transition-colors">
            <textarea
              ref={textareaRef}
              rows={2}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                e.target.style.height = 'auto';
                e.target.style.height = `${Math.min(e.target.scrollHeight, 200)}px`;
              }}
              onKeyDown={handleKeyDown}
              placeholder="Ask AtriloraGPT anything — architecture, debugging, code review..."
              className="w-full px-4 pt-3.5 pb-2 bg-transparent text-[15px] text-neutral-900 dark:text-ivory placeholder:text-neutral-400 outline-none resize-none"
            />

            <div className="flex items-center justify-between px-3 pb-2.5 pt-1">
              <div className="flex items-center gap-1">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp,.mp4,.mov,.webm,.mp3,.wav,.m4a,.aac,.ogg,.pdf,.docx,.txt,.md,.csv,.xlsx,.zip,.py,.js,.ts,.tsx,.jsx,.java,.c,.cpp,.go,.rs,.html,.css,.sql,.json"
                  className="hidden"
                  onChange={handleFileChange}
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach images, videos, audio, documents, or code"
                  className="p-2 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-ivory hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
                >
                  <Paperclip className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setCodeModalOpen(true)}
                  title="Insert code snippet"
                  className="p-2 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-ivory hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
                >
                  <Code2 className="w-4 h-4" />
                </button>
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearConversation}
                    title="Clear conversation"
                    className="p-2 rounded-lg text-neutral-500 hover:text-red-500 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-3">
                <span className="hidden sm:inline text-[11px] font-mono text-neutral-400">
                  {autoRoute ? 'auto-router' : selectedModel}
                  {tokenEstimate > 0 ? ` · ~${tokenEstimate} tok` : ''}
                </span>
                {isStreaming ? (
                  <button
                    type="button"
                    onClick={onStopStreaming}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-500/15 text-red-500 hover:bg-red-500/25 text-xs font-medium transition-colors"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Stop</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!input.trim() || uploading}
                    className="p-2 rounded-xl bg-neutral-900 dark:bg-ivory text-ivory dark:text-obsidian disabled:opacity-35 hover:opacity-90 transition-opacity"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
          <div className="mt-1.5 text-center text-[11px] text-neutral-400">
            Enter to send · Shift + Enter for new line
          </div>
        </form>
      </div>

      {/* Insert Code Modal */}
      {codeModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-charcoal border border-neutral-200 dark:border-neutral-800 p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Insert Code Block</h3>
              <button
                type="button"
                onClick={() => setCodeModalOpen(false)}
                className="p-1 rounded hover:bg-neutral-200 dark:hover:bg-neutral-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <select
              value={codeLang}
              onChange={(e) => setCodeLang(e.target.value)}
              className="w-full px-3 py-1.5 text-xs rounded-lg bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800"
            >
              {['python', 'typescript', 'javascript', 'java', 'cpp', 'c', 'go', 'sql', 'html', 'css', 'bash'].map(
                (lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                )
              )}
            </select>
            <textarea
              rows={8}
              value={codeSnippet}
              onChange={(e) => setCodeSnippet(e.target.value)}
              placeholder="Paste your code here..."
              className="w-full p-3 rounded-xl font-mono text-xs bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800 outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCodeModalOpen(false)}
                className="px-3 py-1.5 text-xs rounded-lg border border-neutral-300 dark:border-neutral-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={insertCodeSnippet}
                className="px-3 py-1.5 text-xs rounded-lg bg-neutral-900 dark:bg-ivory text-ivory dark:text-obsidian font-medium"
              >
                Insert
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
