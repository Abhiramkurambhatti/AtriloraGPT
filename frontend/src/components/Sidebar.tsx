import React, { useMemo, useState } from 'react';
import {
  BrainCircuit,
  Check,
  ChevronDown,
  Code2,
  Download,
  FileText,
  Film,
  FolderHeart,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Mic,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Settings,
  Sparkles,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { AIModelInfo, ConversationSummary, User, WorkspaceMode } from '../types';
import { api } from '../services/api';
import { AtriloraLogo } from './AtriloraLogo';

interface SidebarProps {
  isOpen: boolean;
  onCloseMobile: () => void;
  mode: WorkspaceMode;
  onModeChange: (mode: WorkspaceMode) => void;
  conversations: ConversationSummary[];
  activeConversationId: string | null;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onRenameConversation: (id: string, title: string) => Promise<void>;
  onDeleteConversation: (id: string) => Promise<void>;
  onTogglePin: (id: string) => Promise<void>;
  models: AIModelInfo[];
  selectedModel: string;
  onSelectModel: (modelId: string) => void;
  user: User | null;
  onOpenSettings: (tab?: 'general' | 'usage' | 'account') => void;
  onLogout: () => void;
}

function groupByDate(items: ConversationSummary[]) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const oneDay = 86400000;

  const groups: Record<string, ConversationSummary[]> = {
    Today: [],
    Yesterday: [],
    'Previous 7 Days': [],
    Older: [],
  };

  for (const item of items) {
    const t = new Date(item.updated_at).getTime();
    if (t >= startOfToday) groups.Today.push(item);
    else if (t >= startOfToday - oneDay) groups.Yesterday.push(item);
    else if (t >= startOfToday - 7 * oneDay) groups['Previous 7 Days'].push(item);
    else groups.Older.push(item);
  }
  return groups;
}

export const Sidebar: React.FC<SidebarProps> = ({
  isOpen,
  onCloseMobile,
  mode,
  onModeChange,
  conversations,
  activeConversationId,
  searchQuery,
  onSearchChange,
  onSelectConversation,
  onNewChat,
  onRenameConversation,
  onDeleteConversation,
  onTogglePin,
  models,
  selectedModel,
  onSelectModel,
  user,
  onOpenSettings,
  onLogout,
}) => {
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [modelSearch, setModelSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

  const pinned = useMemo(
    () => conversations.filter((c) => c.is_pinned),
    [conversations]
  );
  const unpinnedGroups = useMemo(
    () => groupByDate(conversations.filter((c) => !c.is_pinned)),
    [conversations]
  );

  const filteredModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    if (!q) return models;
    return models.filter(
      (m) => m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q)
    );
  }, [models, modelSearch]);

  const currentModelObj = models.find((m) => m.id === selectedModel);

  const startRename = (conv: ConversationSummary) => {
    setEditingId(conv.id);
    setEditingTitle(conv.title);
  };

  const commitRename = async () => {
    if (editingId && editingTitle.trim()) {
      await onRenameConversation(editingId, editingTitle.trim());
    }
    setEditingId(null);
  };

  const renderConversationRow = (conv: ConversationSummary) => {
    const isActive = conv.id === activeConversationId;
    const isEditing = editingId === conv.id;

    return (
      <div
        key={conv.id}
        className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-sm cursor-pointer transition-colors ${
          isActive
            ? 'bg-neutral-200/80 dark:bg-neutral-800 text-neutral-900 dark:text-ivory font-medium'
            : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200/50 dark:hover:bg-neutral-800/60 hover:text-neutral-900 dark:hover:text-ivory'
        }`}
        onClick={() => {
          if (!isEditing) {
            onSelectConversation(conv.id);
            onCloseMobile();
          }
        }}
      >
        {isEditing ? (
          <div className="flex items-center gap-1 w-full" onClick={(e) => e.stopPropagation()}>
            <input
              autoFocus
              value={editingTitle}
              onChange={(e) => setEditingTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitRename();
                if (e.key === 'Escape') setEditingId(null);
              }}
              className="flex-1 bg-white dark:bg-obsidian border border-neutral-300 dark:border-neutral-700 rounded px-2 py-0.5 text-xs outline-none"
            />
            <button
              type="button"
              onClick={commitRename}
              className="p-1 text-emerald-500 hover:bg-neutral-700/30 rounded"
            >
              <Check className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-60" />
              <span className="truncate text-[13px]">{conv.title}</span>
            </div>
            <div
              className="hidden group-hover:flex items-center gap-0.5 shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => onTogglePin(conv.id)}
                title={conv.is_pinned ? 'Unpin' : 'Pin'}
                className="p-1 rounded hover:bg-neutral-300/60 dark:hover:bg-neutral-700"
              >
                {conv.is_pinned ? (
                  <PinOff className="w-3 h-3" />
                ) : (
                  <Pin className="w-3 h-3" />
                )}
              </button>
              <button
                type="button"
                onClick={() => startRename(conv)}
                title="Rename"
                className="p-1 rounded hover:bg-neutral-300/60 dark:hover:bg-neutral-700"
              >
                <Pencil className="w-3 h-3" />
              </button>
              <a
                href={api.exportConversationUrl(conv.id)}
                download
                title="Export Markdown"
                className="p-1 rounded hover:bg-neutral-300/60 dark:hover:bg-neutral-700"
              >
                <Download className="w-3 h-3" />
              </a>
              <button
                type="button"
                onClick={() => onDeleteConversation(conv.id)}
                title="Delete"
                className="p-1 rounded hover:bg-red-500/20 hover:text-red-400"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-[280px] shrink-0 flex flex-col border-r border-neutral-200 dark:border-neutral-800/80 bg-ivorymuted/60 dark:bg-charcoal transition-transform duration-200 ${
          isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand Header */}
        <div className="p-4 flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800/80">
          <AtriloraLogo variant="sidebar" />
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-lg hover:bg-neutral-200 dark:hover:bg-neutral-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* New Chat + 2.0 Navigation */}
        <div className="p-3 space-y-2.5">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                onModeChange('dashboard');
                onCloseMobile();
              }}
              title="Dashboard"
              className={`px-3 py-2.5 rounded-xl border text-xs font-medium flex items-center justify-center transition-colors ${
                mode === 'dashboard'
                  ? 'bg-[#C8A878]/15 border-[#C8A878] text-[#B89660] dark:text-[#C8A878]'
                  : 'border-neutral-200 dark:border-neutral-800 bg-white/70 dark:bg-obsidian text-neutral-700 dark:text-neutral-300 hover:border-neutral-400'
              }`}
            >
              <LayoutDashboard className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                onModeChange('chat');
                onNewChat();
                onCloseMobile();
              }}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-neutral-900 dark:bg-ivory text-ivory dark:text-obsidian text-sm font-medium hover:opacity-90 transition-opacity"
            >
              <Plus className="w-4 h-4" />
              <span>New Chat</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-neutral-200/70 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800">
            {(
              [
                { id: 'chat', label: 'Chat', icon: MessageSquare },
                { id: 'workspace', label: 'Coding', icon: Code2 },
                { id: 'problem_solving', label: 'DSA', icon: BrainCircuit },
                { id: 'image_studio', label: 'Images', icon: ImageIcon },
                { id: 'video_studio', label: 'Video', icon: Film },
                { id: 'audio_studio', label: 'Audio', icon: Mic },
                { id: 'documents', label: 'Docs', icon: FileText },
                { id: 'saved_media', label: 'Media', icon: FolderHeart },
              ] as const
            ).map((nav) => {
              const Icon = nav.icon;
              return (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => {
                    onModeChange(nav.id);
                    onCloseMobile();
                  }}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    mode === nav.id
                      ? 'bg-white dark:bg-slatecard text-neutral-900 dark:text-ivory shadow-sm'
                      : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-ivory'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{nav.label}</span>
                </button>
              );
            })}
          </div>

          {/* Search */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search conversations..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-white/80 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-ivory placeholder:text-neutral-500 outline-none focus:border-neutral-400 dark:focus:border-neutral-600"
            />
          </div>
        </div>

        {/* Conversations List */}
        <div className="flex-1 overflow-y-auto px-3 pb-3 space-y-4">
          {pinned.length > 0 && (
            <div>
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                Pinned
              </div>
              <div className="space-y-0.5">{pinned.map(renderConversationRow)}</div>
            </div>
          )}

          {Object.entries(unpinnedGroups).map(([label, items]) =>
            items.length > 0 ? (
              <div key={label}>
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                  {label}
                </div>
                <div className="space-y-0.5">{items.map(renderConversationRow)}</div>
              </div>
            ) : null
          )}

          {conversations.length === 0 && (
            <div className="px-3 py-8 text-center text-xs text-neutral-500">
              No conversations yet. Start a new chat above.
            </div>
          )}
        </div>

        {/* Model Selector & Footer */}
        <div className="p-3 border-t border-neutral-200 dark:border-neutral-800/80 space-y-2 relative">
          {/* Model Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setModelMenuOpen((v) => !v)}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white/80 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800 text-xs hover:border-neutral-400 dark:hover:border-neutral-700 transition-colors"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-3.5 h-3.5 shrink-0 text-neutral-500" />
                <span className="truncate font-medium text-neutral-800 dark:text-neutral-200">
                  {currentModelObj?.name || selectedModel}
                </span>
              </div>
              <ChevronDown className="w-3.5 h-3.5 shrink-0 text-neutral-400" />
            </button>

            {modelMenuOpen && (
              <div className="absolute bottom-full left-0 right-0 mb-2 z-50 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-slatecard shadow-xl overflow-hidden">
                <div className="p-2 border-b border-neutral-200 dark:border-neutral-800">
                  <input
                    type="text"
                    value={modelSearch}
                    onChange={(e) => setModelSearch(e.target.value)}
                    placeholder="Filter OpenRouter models..."
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800 outline-none"
                  />
                </div>
                <div className="max-h-56 overflow-y-auto p-1">
                  {filteredModels.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        onSelectModel(m.id);
                        setModelMenuOpen(false);
                      }}
                      className={`w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between gap-2 transition-colors ${
                        m.id === selectedModel
                          ? 'bg-neutral-200/80 dark:bg-neutral-800 text-neutral-900 dark:text-ivory font-medium'
                          : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800/60'
                      }`}
                    >
                      <span className="truncate">{m.name}</span>
                      {m.is_free && (
                        <span className="shrink-0 px-1.5 py-0.5 text-[10px] rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-mono">
                          FREE
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Profile, Settings & Sign Out */}
          <div className="flex items-center justify-between gap-1 pt-1">
            <button
              type="button"
              onClick={() => onOpenSettings('account')}
              className="flex items-center gap-2 min-w-0 flex-1 px-2 py-1.5 rounded-lg hover:bg-neutral-200/60 dark:hover:bg-neutral-800/60 transition-colors text-left"
            >
              {user?.avatar_url ? (
                <img
                  src={user.avatar_url}
                  alt={user.name}
                  className="w-7 h-7 rounded-full object-cover shrink-0"
                />
              ) : (
                <div className="w-7 h-7 rounded-full bg-neutral-300 dark:bg-neutral-800 flex items-center justify-center shrink-0">
                  <UserIcon className="w-3.5 h-3.5 text-neutral-600 dark:text-neutral-300" />
                </div>
              )}
              <div className="min-w-0">
                <div className="text-xs font-medium truncate text-neutral-900 dark:text-ivory">
                  {user?.name || 'User'}
                </div>
                <div className="text-[10px] text-neutral-500 truncate">
                  {user?.email || ''}
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => onOpenSettings('general')}
              title="Settings & Usage"
              className="p-2 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-ivory hover:bg-neutral-200/60 dark:hover:bg-neutral-800/60 transition-colors"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onLogout}
              title="Sign Out"
              className="p-2 rounded-lg text-neutral-500 hover:text-red-500 hover:bg-red-500/10 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
