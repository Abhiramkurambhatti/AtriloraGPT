import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  Menu,
  Moon,
  Sun,
  X,
} from 'lucide-react';
import type {
  AIModelInfo,
  ChatMode,
  ConversationSummary,
  DashboardData,
  Message,
  User,
  UserSettings,
  WorkspaceMode,
} from './types';
import { api, setToken } from './services/api';
import { AuthView } from './components/AuthView';
import { DashboardView } from './components/DashboardView';
import { DocumentsView } from './components/DocumentsView';
import { ImageStudioView } from './components/ImageStudioView';
import { VideoAudioStudioView } from './components/VideoAudioStudioView';
import { SavedMediaView } from './components/SavedMediaView';
import { Sidebar } from './components/Sidebar';
import { ChatView } from './components/ChatView';
import { DeveloperWorkspace } from './components/DeveloperWorkspace';
import { ProblemSolvingView } from './components/ProblemSolvingView';
import { SettingsModal } from './components/SettingsModal';
import { ModelSelector } from './components/ModelSelector';

const DEFAULT_EDITOR_CODE = `def two_sum(nums: list[int], target: int) -> list[int]:
    seen: dict[int, int] = {}
    for i, num in enumerate(nums):
        complement = target - num
        if complement in seen:
            return [seen[complement], i]
        seen[num] = i
    return []
`;

export function App() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [mode, setMode] = useState<WorkspaceMode>('dashboard');
  const [chatMode, setChatMode] = useState<ChatMode>('auto');
  const [autoRoute, setAutoRoute] = useState<boolean>(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  const [authLoading, setAuthLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [settings, setSettings] = useState<UserSettings>({
    default_model: 'openrouter/free',
    theme: 'dark',
    preferred_language: 'en',
    response_preferences: '',
    system_instructions: '',
    remember_model: true,
    temperature: 0.4,
    max_tokens: 4096,
  });

  const [models, setModels] = useState<AIModelInfo[]>([
    {
      id: 'openrouter/free',
      name: 'OpenRouter Free Router',
      provider: 'OpenRouter',
      specialty: 'Auto Router / Fallback',
      description: 'Default free model router',
      context_length: 200000,
      is_free: true,
      is_available: true,
      is_featured: true,
    },
  ]);
  const [selectedModel, setSelectedModel] = useState('openrouter/free');

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);

  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const abortControllerRef = useRef<AbortController | null>(null);

  const [workspaceCode, setWorkspaceCode] = useState(DEFAULT_EDITOR_CODE);
  const [workspaceLang, setWorkspaceLang] = useState('python');

  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'general' | 'usage' | 'account'>('general');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const notifyError = useCallback((msg: string) => {
    setErrorMsg(msg);
    setTimeout(() => {
      setErrorMsg((prev) => (prev === msg ? null : prev));
    }, 5000);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
  }, [theme]);

  const loadConversations = useCallback(async (q?: string) => {
    try {
      const list = await api.listConversations(q);
      setConversations(list);
    } catch {
      // ignore initial load errors
    }
  }, []);

  const loadWorkspaceData = useCallback(
    async (knownUser?: User) => {
      const token = localStorage.getItem('atrilora_token');
      if (!token && !knownUser) {
        setUser(null);
        return false;
      }

      let me = knownUser;
      if (!me) {
        try {
          me = await api.getMe();
          setUser(me);
        } catch {
          setToken(null);
          setUser(null);
          return false;
        }
      }

      const [settingsRes, modelsRes, dashRes] = await Promise.allSettled([
        api.getSettings(),
        api.listModels(),
        api.getDashboard(),
      ]);

      if (settingsRes.status === 'fulfilled') {
        const userSettings = settingsRes.value;
        setSettings(userSettings);
        setTheme(userSettings.theme === 'light' ? 'light' : 'dark');
        setSelectedModel(userSettings.default_model || 'openrouter/free');
      }
      if (modelsRes.status === 'fulfilled' && modelsRes.value.length > 0) {
        setModels(modelsRes.value);
      }
      if (dashRes.status === 'fulfilled') {
        setDashboard(dashRes.value);
      }
      await loadConversations();
      return true;
    },
    [loadConversations]
  );

  useEffect(() => {
    (async () => {
      setAuthLoading(true);
      await loadWorkspaceData();
      setAuthLoading(false);
    })();
  }, [loadWorkspaceData]);

  useEffect(() => {
    if (!user) return;
    const timer = setTimeout(() => {
      loadConversations(searchQuery);
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery, loadConversations, user]);

  const handleSelectConversation = async (id: string) => {
    try {
      const detail = await api.getConversation(id);
      setActiveConversationId(detail.id);
      setMessages(detail.messages);
      setSelectedModel(detail.model || 'openrouter/free');
      setMode('chat');
    } catch (err: any) {
      notifyError(err?.message || 'Could not load conversation.');
    }
  };

  const handleNewChat = () => {
    setActiveConversationId(null);
    setMessages([]);
    setStreamingContent('');
  };

  const handleSendMessage = async (text: string, attachmentIds: string[]) => {
    const tempUserMsg: Message = {
      id: `temp-${Date.now()}`,
      conversation_id: activeConversationId || 'pending',
      role: 'user',
      content: text,
      token_count: Math.ceil(text.length / 4),
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempUserMsg]);
    setIsStreaming(true);
    setStreamingContent('');

    const controller = new AbortController();
    abortControllerRef.current = controller;
    let resolvedConvId = activeConversationId;

    try {
      await api.streamChat(
        {
          conversation_id: activeConversationId,
          message: text,
          model: autoRoute ? undefined : selectedModel,
          mode: mode === 'chat' || mode === 'dashboard' ? chatMode : mode,
          auto_route: autoRoute,
          attachment_ids: attachmentIds,
        },
        {
          onMeta: (meta) => {
            resolvedConvId = meta.conversation_id;
            setActiveConversationId(meta.conversation_id);
          },
          onNotice: (notice) => {
            notifyError(notice);
          },
          onDelta: (chunk) => {
            setStreamingContent((prev) => prev + chunk);
          },
          onDone: async (info) => {
            resolvedConvId = info.conversation_id;
            setIsStreaming(false);
            setStreamingContent('');
            const detail = await api.getConversation(info.conversation_id);
            setMessages(detail.messages);
            await loadConversations(searchQuery);
          },
          onError: (err) => {
            setIsStreaming(false);
            setStreamingContent('');
            notifyError(err);
          },
        },
        controller.signal
      );
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        notifyError(err?.message || 'Failed to stream response.');
      }
      setIsStreaming(false);
      setStreamingContent('');
      if (resolvedConvId) {
        const detail = await api.getConversation(resolvedConvId).catch(() => null);
        if (detail) setMessages(detail.messages);
      }
    } finally {
      abortControllerRef.current = null;
    }
  };

  const handleStopStreaming = () => {
    abortControllerRef.current?.abort();
    setIsStreaming(false);
  };

  const handleRegenerate = async () => {
    if (!activeConversationId || isStreaming) return;
    setIsStreaming(true);
    try {
      await api.regenerate(activeConversationId, selectedModel);
      const detail = await api.getConversation(activeConversationId);
      setMessages(detail.messages);
    } catch (err: any) {
      notifyError(err?.message || 'Failed to regenerate response.');
    } finally {
      setIsStreaming(false);
    }
  };

  const handleEditAndResend = async (messageId: string, newContent: string) => {
    if (!activeConversationId || isStreaming) return;
    setIsStreaming(true);
    try {
      await api.editAndResend(
        activeConversationId,
        messageId,
        newContent,
        selectedModel
      );
      const detail = await api.getConversation(activeConversationId);
      setMessages(detail.messages);
    } catch (err: any) {
      notifyError(err?.message || 'Failed to edit and resend.');
    } finally {
      setIsStreaming(false);
    }
  };

  const handleToggleTheme = async () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    try {
      const updated = await api.updateSettings({ theme: next });
      setSettings(updated);
    } catch {
      // keep local theme even if settings sync fails
    }
  };

  const handleOpenInWorkspace = (code: string, language: string) => {
    setWorkspaceCode(code);
    setWorkspaceLang(language || 'python');
    setMode('workspace');
  };

  const handleSelectModelAndPreserveContext = async (
    modelId: string,
    isAuto: boolean
  ) => {
    setAutoRoute(isAuto);
    setSelectedModel(modelId);
    try {
      await api.updateSettings({ default_model: modelId });
      if (activeConversationId && !isAuto) {
        await api.updateConversation(activeConversationId, { model: modelId });
      }
    } catch {
      // ignore
    }
  };

  const handleRefreshModels = async () => {
    try {
      const list = await api.listModels(true);
      if (list.length > 0) setModels(list);
    } catch (err: any) {
      notifyError(err?.message || 'Could not refresh model list.');
    }
  };

  const activeConv = conversations.find((c) => c.id === activeConversationId);

  if (authLoading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-ivory dark:bg-obsidian text-neutral-500 text-sm">
        Loading AtriloraGPT 2.0...
      </div>
    );
  }

  if (!user) {
    return (
      <AuthView
        onAuthSuccess={async (u) => {
          setUser(u);
          setMode('dashboard');
          await loadWorkspaceData(u);
        }}
      />
    );
  }

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-ivory dark:bg-obsidian text-neutral-900 dark:text-ivory">
      <Sidebar
        isOpen={sidebarOpen}
        onCloseMobile={() => setSidebarOpen(false)}
        mode={mode}
        onModeChange={setMode}
        conversations={conversations}
        activeConversationId={activeConversationId}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSelectConversation={handleSelectConversation}
        onNewChat={handleNewChat}
        onRenameConversation={async (id, title) => {
          await api.updateConversation(id, { title });
          await loadConversations(searchQuery);
        }}
        onDeleteConversation={async (id) => {
          await api.deleteConversation(id);
          if (id === activeConversationId) handleNewChat();
          await loadConversations(searchQuery);
        }}
        onTogglePin={async (id) => {
          await api.togglePinConversation(id);
          await loadConversations(searchQuery);
        }}
        models={models}
        selectedModel={selectedModel}
        onSelectModel={(m) => handleSelectModelAndPreserveContext(m, false)}
        user={user}
        onOpenSettings={(tab = 'general') => {
          setSettingsTab(tab);
          setSettingsModalOpen(true);
        }}
        onLogout={async () => {
          try {
            await api.logout();
          } catch {
            // ignore
          }
          setToken(null);
          setUser(null);
          setDashboard(null);
          setConversations([]);
          setMessages([]);
          setActiveConversationId(null);
          setSettingsModalOpen(false);
        }}
      />

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 h-full">
        {/* Top Header */}
        <header className="h-13 shrink-0 px-4 py-2.5 border-b border-neutral-200 dark:border-neutral-800/80 flex items-center justify-between bg-ivory/80 dark:bg-obsidian/90 backdrop-blur">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 rounded-lg hover:bg-neutral-200 dark:hover:bg-neutral-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="truncate text-sm font-medium text-neutral-800 dark:text-neutral-200 hidden sm:block">
              {mode === 'chat'
                ? activeConv?.title || 'New Chat'
                : mode === 'workspace'
                ? 'Developer Workspace'
                : 'DSA & Problem-Solving Mode'}
            </div>
            <ModelSelector
              models={models}
              selectedModel={selectedModel}
              autoRoute={autoRoute}
              onSelectModel={handleSelectModelAndPreserveContext}
              onRefreshModels={handleRefreshModels}
            />
          </div>

          <div className="flex items-center gap-1.5">
            {mode === 'chat' && activeConversationId && (
              <a
                href={api.exportConversationUrl(activeConversationId)}
                download
                title="Export conversation as Markdown"
                className="p-2 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-ivory hover:bg-neutral-200/60 dark:hover:bg-neutral-800/60 transition-colors"
              >
                <Download className="w-4 h-4" />
              </a>
            )}
            <button
              type="button"
              onClick={handleToggleTheme}
              title="Toggle theme"
              className="p-2 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-ivory hover:bg-neutral-200/60 dark:hover:bg-neutral-800/60 transition-colors"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>
        </header>

        {/* Error Notification Banner */}
        {errorMsg && (
          <div className="mx-4 mt-3 px-4 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-xs flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="p-0.5 hover:opacity-75"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Active View */}
        <main className="flex-1 min-h-0 overflow-hidden">
          {mode === 'dashboard' && user && (
            <DashboardView
              user={user}
              dashboard={dashboard}
              models={models}
              selectedModel={selectedModel}
              onSelectModel={setSelectedModel}
              onNavigateMode={setMode}
              onSelectConversation={handleSelectConversation}
              onSubmitUniversalPrompt={(promptText, target) => {
                if (target === 'chat') {
                  setActiveConversationId(null);
                  setMessages([]);
                  setMode('chat');
                  handleSendMessage(promptText, []);
                } else {
                  setMode(target);
                }
              }}
            />
          )}

          {mode === 'chat' && (
            <ChatView
              messages={messages}
              isStreaming={isStreaming}
              streamingContent={streamingContent}
              selectedModel={selectedModel}
              autoRoute={autoRoute}
              chatMode={chatMode}
              onChatModeChange={setChatMode}
              onSendMessage={handleSendMessage}
              onStopStreaming={handleStopStreaming}
              onRegenerate={handleRegenerate}
              onEditAndResend={handleEditAndResend}
              onClearConversation={handleNewChat}
              onOpenInWorkspace={handleOpenInWorkspace}
              onNotifyError={notifyError}
            />
          )}

          {mode === 'workspace' && (
            <DeveloperWorkspace
              theme={theme}
              selectedModel={selectedModel}
              code={workspaceCode}
              language={workspaceLang}
              onCodeChange={setWorkspaceCode}
              onLanguageChange={setWorkspaceLang}
              onNotifyError={notifyError}
            />
          )}

          {mode === 'problem_solving' && (
            <ProblemSolvingView
              selectedModel={selectedModel}
              onOpenInWorkspace={handleOpenInWorkspace}
              onNotifyError={notifyError}
            />
          )}

          {mode === 'image_studio' && <ImageStudioView onNotifyError={notifyError} />}

          {mode === 'video_studio' && (
            <VideoAudioStudioView studio="video" onNotifyError={notifyError} />
          )}

          {mode === 'audio_studio' && (
            <VideoAudioStudioView studio="audio" onNotifyError={notifyError} />
          )}

          {mode === 'documents' && (
            <DocumentsView selectedModel={selectedModel} onNotifyError={notifyError} />
          )}

          {mode === 'saved_media' && <SavedMediaView onNotifyError={notifyError} />}
        </main>
      </div>

      <SettingsModal
        isOpen={settingsModalOpen}
        initialTab={settingsTab}
        onClose={() => setSettingsModalOpen(false)}
        settings={settings}
        onSaveSettings={async (updated) => {
          const saved = await api.updateSettings(updated);
          setSettings(saved);
        }}
        user={user}
        onAuthSuccess={async (u) => {
          setUser(u);
          await loadWorkspaceData();
        }}
        onLogout={async () => {
          try {
            await api.logout();
          } catch {
            // ignore
          }
          setToken(null);
          setUser(null);
          setDashboard(null);
          setConversations([]);
          setMessages([]);
          setActiveConversationId(null);
          setSettingsModalOpen(false);
        }}
        onNotifyError={notifyError}
      />
    </div>
  );
}

export default App;
