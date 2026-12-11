import React, { useEffect, useState } from 'react';
import {
  FileText,
  Loader2,
  Send,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../services/api';
import { MarkdownRenderer } from './MarkdownRenderer';

interface DocumentsViewProps {
  selectedModel: string;
  onNotifyError: (msg: string) => void;
}

interface MediaFileItem {
  id: string;
  filename: string;
  original_filename: string;
  media_type: string;
  size_bytes: number;
  extracted_text: string;
  created_at: string;
}

export const DocumentsView: React.FC<DocumentsViewProps> = ({
  selectedModel,
  onNotifyError,
}) => {
  const [docs, setDocs] = useState<MediaFileItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeDoc, setActiveDoc] = useState<MediaFileItem | null>(null);
  const [uploading, setUploading] = useState(false);

  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const [sources, setSources] = useState<string[]>([]);

  const loadDocs = async () => {
    try {
      const all = await api.listMediaFiles();
      const filtered = all.filter((f) =>
        ['document', 'spreadsheet', 'code', 'archive'].includes(f.media_type)
      );
      setDocs(filtered);
    } catch (err: any) {
      onNotifyError(err?.message || 'Failed to load documents.');
    }
  };

  useEffect(() => {
    loadDocs();
  }, []);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await api.uploadMediaFile(file);
      await loadDocs();
      setActiveDoc(uploaded);
      setSelectedIds((prev) => Array.from(new Set([...prev, uploaded.id])));
    } catch (err: any) {
      onNotifyError(err?.message || 'Upload failed.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    setAsking(true);
    setAnswer(null);
    setSources([]);
    try {
      const res = await api.askDocuments(question.trim(), selectedIds, selectedModel);
      setAnswer(res.answer);
      setSources(res.sources);
    } catch (err: any) {
      onNotifyError(err?.message || 'Document Q&A failed.');
    } finally {
      setAsking(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleDelete = async (id: string) => {
    try {
      await api.deleteMediaFile(id);
      setDocs((prev) => prev.filter((d) => d.id !== id));
      setSelectedIds((prev) => prev.filter((x) => x !== id));
      if (activeDoc?.id === id) setActiveDoc(null);
    } catch (err: any) {
      onNotifyError(err?.message || 'Failed to delete document.');
    }
  };

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6">
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Uploaded Documents */}
        <div className="lg:col-span-5 bg-white dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#C8A878]" />
                Document Intelligence
              </h2>
              <p className="text-xs text-neutral-500">
                PDF, DOCX, TXT, MD, CSV, XLSX, Code & ZIP
              </p>
            </div>
            <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-neutral-900 dark:bg-ivory text-ivory dark:text-obsidian text-xs font-medium hover:opacity-90">
              {uploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              <span>Upload</span>
              <input
                type="file"
                accept=".pdf,.docx,.txt,.md,.csv,.xlsx,.zip,.py,.js,.ts,.json,.sql"
                onChange={handleUpload}
                className="hidden"
              />
            </label>
          </div>

          <div className="space-y-2 max-h-[420px] overflow-y-auto">
            {docs.length === 0 ? (
              <div className="text-xs text-neutral-500 py-8 text-center border border-dashed border-neutral-300 dark:border-neutral-800 rounded-xl">
                Upload a document, spreadsheet, code file, or ZIP archive to analyze.
              </div>
            ) : (
              docs.map((doc) => (
                <div
                  key={doc.id}
                  className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-xs transition-colors ${
                    activeDoc?.id === doc.id
                      ? 'border-[#C8A878] bg-[#C8A878]/10'
                      : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-900'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(doc.id)}
                      onChange={() => toggleSelect(doc.id)}
                      className="rounded accent-[#C8A878]"
                    />
                    <button
                      type="button"
                      onClick={() => setActiveDoc(doc)}
                      className="min-w-0 text-left flex-1"
                    >
                      <div className="font-medium truncate">{doc.original_filename}</div>
                      <div className="text-[10px] text-neutral-500 uppercase">
                        {doc.media_type} • {(doc.size_bytes / 1024).toFixed(1)} KB
                      </div>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(doc.id)}
                    className="p-1 rounded hover:bg-red-500/15 text-neutral-400 hover:text-red-500"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>

          {activeDoc && (
            <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                Extracted Preview — {activeDoc.original_filename}
              </div>
              <pre className="text-[11px] p-3 rounded-xl bg-neutral-100 dark:bg-obsidian max-h-48 overflow-auto whitespace-pre-wrap font-mono">
                {activeDoc.extracted_text || 'No text preview available.'}
              </pre>
            </div>
          )}
        </div>

        {/* Right: Ask Questions / Summarize / Extract Tables */}
        <div className="lg:col-span-7 bg-white dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 flex flex-col space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#C8A878]" />
              Ask About Your Documents
            </h3>
            <span className="text-[11px] text-neutral-500">
              {selectedIds.length > 0
                ? `${selectedIds.length} selected`
                : 'Searching all uploaded docs'}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              'Summarize the key points of these documents.',
              'Extract all tables and structured metrics.',
              'Compare the main differences across these files.',
            ].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setQuestion(preset)}
                className="text-[11px] px-2.5 py-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 hover:border-[#C8A878]"
              >
                {preset}
              </button>
            ))}
          </div>

          <form onSubmit={handleAsk} className="flex gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask a question, request a summary, or extract structured data..."
              className="flex-1 px-3.5 py-2.5 rounded-xl text-sm bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800 focus:outline-none focus:border-[#C8A878]"
            />
            <button
              type="submit"
              disabled={asking || !question.trim()}
              className="px-4 py-2.5 rounded-xl bg-neutral-900 dark:bg-ivory text-ivory dark:text-obsidian text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-40"
            >
              {asking ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>Analyze</span>
            </button>
          </form>

          <div className="flex-1 min-h-[260px] rounded-xl bg-neutral-50 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800 p-4 overflow-y-auto">
            {asking ? (
              <div className="flex items-center gap-2 text-xs text-neutral-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                Analyzing document chunks...
              </div>
            ) : answer ? (
              <div className="space-y-3">
                {sources.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {sources.map((s) => (
                      <span
                        key={s}
                        className="text-[10px] px-2 py-0.5 rounded-full bg-[#C8A878]/15 text-[#B89660] dark:text-[#C8A878]"
                      >
                        Source: {s}
                      </span>
                    ))}
                  </div>
                )}
                <MarkdownRenderer content={answer} />
              </div>
            ) : (
              <div className="text-xs text-neutral-500">
                Select one or more documents on the left and ask a question above.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
