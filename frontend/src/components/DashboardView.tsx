import React, { useState } from 'react';
import {
  ArrowUp,
  BrainCircuit,
  Code2,
  FileText,
  Film,
  FolderOpen,
  Image as ImageIcon,
  MessageSquare,
  Mic,
  Pin,
  Sparkles,
} from 'lucide-react';
import type {
  AIModelInfo,
  DashboardData,
  User,
  WorkspaceMode,
} from '../types';

interface DashboardViewProps {
  user: User;
  dashboard: DashboardData | null;
  models: AIModelInfo[];
  selectedModel: string;
  onSelectModel: (modelId: string) => void;
  onNavigateMode: (mode: WorkspaceMode) => void;
  onSelectConversation: (conversationId: string) => void;
  onSubmitUniversalPrompt: (prompt: string, targetMode: WorkspaceMode) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  user,
  dashboard,
  models,
  selectedModel,
  onSelectModel,
  onNavigateMode,
  onSelectConversation,
  onSubmitUniversalPrompt,
}) => {
  const [prompt, setPrompt] = useState('');
  const [targetMode, setTargetMode] = useState<WorkspaceMode>('chat');

  const firstName = (user.profile?.full_name || user.name || 'Developer').split(' ')[0];

  const handleSend = (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleaned = prompt.trim();
    if (!cleaned) return;
    onSubmitUniversalPrompt(cleaned, targetMode);
    setPrompt('');
  };

  const suggestedActions: Array<{
    title: string;
    desc: string;
    icon: React.ReactNode;
    mode: WorkspaceMode;
    samplePrompt?: string;
    badge?: string;
  }> = [
    {
      title: 'Start AI Conversation',
      desc: 'Chat, brainstorm, or reason with OpenRouter models',
      icon: <MessageSquare className="w-4 h-4 text-[#C8A878]" />,
      mode: 'chat',
      samplePrompt: 'Help me design a scalable backend architecture for a SaaS platform.',
    },
    {
      title: 'Coding Workspace',
      desc: 'Write, debug, refactor & review in Monaco Editor',
      icon: <Code2 className="w-4 h-4 text-[#C8A878]" />,
      mode: 'workspace',
    },
    {
      title: 'Problem Solving (DSA)',
      desc: 'Step-by-step algorithm & complexity analysis',
      icon: <BrainCircuit className="w-4 h-4 text-[#C8A878]" />,
      mode: 'problem_solving',
    },
    {
      title: 'Image Studio',
      desc: 'Generate & edit visuals with AI image providers',
      icon: <ImageIcon className="w-4 h-4 text-[#C8A878]" />,
      mode: 'image_studio',
      badge: 'Phase 5',
    },
    {
      title: 'Video Studio',
      desc: 'AI video generation, trimming & subtitles',
      icon: <Film className="w-4 h-4 text-[#C8A878]" />,
      mode: 'video_studio',
      badge: 'Phase 6',
    },
    {
      title: 'Audio Studio',
      desc: 'Speech-to-text, voiceovers & audio cleanup',
      icon: <Mic className="w-4 h-4 text-[#C8A878]" />,
      mode: 'audio_studio',
      badge: 'Phase 7',
    },
  ];

  const stats = dashboard?.stats;

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-6 sm:py-8">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Personalized Welcome */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.22em] text-[#B89660] dark:text-[#C8A878] font-medium">
              <Sparkles className="w-3.5 h-3.5" />
              AtriloraGPT 2.0 Workspace
            </div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-neutral-900 dark:text-ivory">
              Welcome back, {firstName}
            </h1>
            <p className="text-sm text-neutral-500 dark:text-neutral-400">
              Your unified workspace for AI chat, coding, reasoning, media studios, and documents.
            </p>
          </div>

          {stats && (
            <div className="flex items-center gap-4 text-xs text-neutral-500 dark:text-neutral-400 bg-white dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800 rounded-xl px-4 py-2.5">
              <div>
                <span className="font-semibold text-neutral-900 dark:text-ivory">
                  {stats.total_conversations}
                </span>{' '}
                chats
              </div>
              <div className="w-px h-3.5 bg-neutral-300 dark:bg-neutral-800" />
              <div>
                <span className="font-semibold text-neutral-900 dark:text-ivory">
                  {stats.total_messages}
                </span>{' '}
                messages
              </div>
              <div className="w-px h-3.5 bg-neutral-300 dark:bg-neutral-800" />
              <div>
                <span className="font-semibold text-neutral-900 dark:text-ivory">
                  {stats.total_tokens.toLocaleString()}
                </span>{' '}
                tokens
              </div>
            </div>
          )}
        </div>

        {/* Universal AI Prompt Box */}
        <form
          onSubmit={handleSend}
          className="bg-white dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 shadow-sm space-y-3"
        >
          <textarea
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder="Ask anything, paste code to debug, or describe what you want to build..."
            className="w-full resize-none bg-transparent text-sm sm:text-base text-neutral-900 dark:text-ivory placeholder-neutral-400 focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-neutral-100 dark:border-neutral-800/80">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedModel}
                onChange={(e) => onSelectModel(e.target.value)}
                aria-label="Select AI model"
                className="text-xs px-2.5 py-1.5 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-200 focus:outline-none"
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} {m.is_free ? '(Free)' : ''}
                  </option>
                ))}
              </select>

              <div className="inline-flex rounded-lg bg-neutral-100 dark:bg-neutral-900 p-0.5 border border-neutral-200 dark:border-neutral-800">
                {(
                  [
                    { id: 'chat', label: 'Chat' },
                    { id: 'workspace', label: 'Code' },
                    { id: 'problem_solving', label: 'DSA' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTargetMode(item.id)}
                    className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
                      targetMode === item.id
                        ? 'bg-neutral-900 text-ivory dark:bg-ivory dark:text-neutral-900 font-medium'
                        : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-ivory'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={!prompt.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-neutral-900 text-ivory dark:bg-ivory dark:text-neutral-900 text-xs font-medium disabled:opacity-40 hover:opacity-90 transition-opacity"
            >
              <span>Launch</span>
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>

        {/* Suggested Actions */}
        <div className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Workspaces & Studios
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {suggestedActions.map((action) => (
              <button
                key={action.title}
                type="button"
                onClick={() => {
                  if (action.samplePrompt) {
                    onSubmitUniversalPrompt(action.samplePrompt, action.mode);
                  } else {
                    onNavigateMode(action.mode);
                  }
                }}
                className="text-left p-4 rounded-xl bg-white dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800 hover:border-[#C8A878]/70 transition-colors space-y-2 group"
              >
                <div className="flex items-center justify-between">
                  <div className="p-2 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
                    {action.icon}
                  </div>
                  {action.badge && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-500">
                      {action.badge}
                    </span>
                  )}
                </div>
                <div>
                  <div className="text-sm font-medium text-neutral-900 dark:text-ivory group-hover:text-[#B89660] dark:group-hover:text-[#C8A878] transition-colors">
                    {action.title}
                  </div>
                  <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                    {action.desc}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Recent Activity Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Recent Conversations */}
          <div className="bg-white dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#C8A878]" />
                Recent Conversations
              </h3>
              <button
                type="button"
                onClick={() => onNavigateMode('chat')}
                className="text-xs text-[#B89660] dark:text-[#C8A878] hover:underline"
              >
                Open Chat
              </button>
            </div>

            {dashboard?.recent_conversations?.length ? (
              <div className="space-y-1.5">
                {dashboard.recent_conversations.map((conv) => (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => onSelectConversation(conv.id)}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors"
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      {conv.is_pinned && <Pin className="w-3 h-3 text-[#C8A878] shrink-0" />}
                      <span className="text-sm truncate text-neutral-800 dark:text-neutral-200">
                        {conv.title}
                      </span>
                    </div>
                    <span className="text-[11px] text-neutral-400 shrink-0">
                      {new Date(conv.updated_at).toLocaleDateString()}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs text-neutral-500 py-4">
                No conversations yet. Start a chat above to see your history here.
              </p>
            )}
          </div>

          {/* Recent Media & Documents */}
          <div className="bg-white dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-[#C8A878]" />
                Recent Media & Documents
              </h3>
              <button
                type="button"
                onClick={() => onNavigateMode('saved_media')}
                className="text-xs text-[#B89660] dark:text-[#C8A878] hover:underline"
              >
                View Library
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <button
                type="button"
                onClick={() => onNavigateMode('image_studio')}
                className="p-3 rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 hover:border-[#C8A878]/60 transition-colors"
              >
                <ImageIcon className="w-4 h-4 mx-auto text-[#C8A878] mb-1" />
                <div className="text-base font-semibold">{stats?.total_images ?? 0}</div>
                <div className="text-[11px] text-neutral-500">Images</div>
              </button>
              <button
                type="button"
                onClick={() => onNavigateMode('video_studio')}
                className="p-3 rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 hover:border-[#C8A878]/60 transition-colors"
              >
                <Film className="w-4 h-4 mx-auto text-[#C8A878] mb-1" />
                <div className="text-base font-semibold">{stats?.total_videos ?? 0}</div>
                <div className="text-[11px] text-neutral-500">Videos</div>
              </button>
              <button
                type="button"
                onClick={() => onNavigateMode('documents')}
                className="p-3 rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 hover:border-[#C8A878]/60 transition-colors"
              >
                <FileText className="w-4 h-4 mx-auto text-[#C8A878] mb-1" />
                <div className="text-base font-semibold">{stats?.total_files ?? 0}</div>
                <div className="text-[11px] text-neutral-500">Documents</div>
              </button>
            </div>

            {dashboard?.recent_documents?.length ? (
              <div className="space-y-1.5 pt-1">
                {dashboard.recent_documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900/70"
                  >
                    <span className="truncate">{doc.title}</span>
                    <span className="text-neutral-400 uppercase text-[10px]">{doc.subtitle}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-neutral-500">
                Generated images, videos, audio, and uploaded documents will appear here.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
