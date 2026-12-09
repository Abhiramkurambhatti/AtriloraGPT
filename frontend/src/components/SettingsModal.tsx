import React, { useEffect, useState } from 'react';
import { BarChart3, Check, LogOut, Settings, User as UserIcon, X } from 'lucide-react';
import type { UsageSummary, User, UserSettings } from '../types';
import { api, setToken } from '../services/api';

interface SettingsModalProps {
  isOpen: boolean;
  initialTab?: 'general' | 'usage' | 'account';
  onClose: () => void;
  settings: UserSettings;
  onSaveSettings: (updated: Partial<UserSettings>) => Promise<void>;
  user: User | null;
  onAuthSuccess: (user: User) => void;
  onNotifyError: (msg: string) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  initialTab = 'general',
  onClose,
  settings,
  onSaveSettings,
  user,
  onAuthSuccess,
  onNotifyError,
}) => {
  const [tab, setTab] = useState<'general' | 'usage' | 'account'>(initialTab);
  const [instructions, setInstructions] = useState(settings.system_instructions);
  const [temperature, setTemperature] = useState(settings.temperature);
  const [maxTokens, setMaxTokens] = useState(settings.max_tokens);
  const [saved, setSaved] = useState(false);

  const [usage, setUsage] = useState<UsageSummary | null>(null);

  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, isOpen]);

  useEffect(() => {
    setInstructions(settings.system_instructions);
    setTemperature(settings.temperature);
    setMaxTokens(settings.max_tokens);
  }, [settings]);

  useEffect(() => {
    if (isOpen && tab === 'usage') {
      api.getUsage().then(setUsage).catch(() => {});
    }
  }, [isOpen, tab]);

  if (!isOpen) return null;

  const handleSave = async () => {
    try {
      await onSaveSettings({
        system_instructions: instructions,
        temperature,
        max_tokens: maxTokens,
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    } catch (err: any) {
      onNotifyError(err?.message || 'Failed to save settings.');
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res =
        authMode === 'login'
          ? await api.login(email, password)
          : await api.register(email, name, password);
      setToken(res.access_token);
      onAuthSuccess(res.user);
      setPassword('');
    } catch (err: any) {
      onNotifyError(err?.message || 'Authentication failed.');
    }
  };

  const handleLogout = async () => {
    setToken(null);
    const defaultUser = await api.getMe();
    onAuthSuccess(defaultUser);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-2xl bg-white dark:bg-charcoal border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-200 dark:border-neutral-800">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setTab('general')}
              className={`flex items-center gap-1.5 text-xs font-medium pb-1 border-b-2 transition-colors ${
                tab === 'general'
                  ? 'border-neutral-900 dark:border-ivory text-neutral-900 dark:text-ivory'
                  : 'border-transparent text-neutral-500'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Preferences</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('usage')}
              className={`flex items-center gap-1.5 text-xs font-medium pb-1 border-b-2 transition-colors ${
                tab === 'usage'
                  ? 'border-neutral-900 dark:border-ivory text-neutral-900 dark:text-ivory'
                  : 'border-transparent text-neutral-500'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Usage</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('account')}
              className={`flex items-center gap-1.5 text-xs font-medium pb-1 border-b-2 transition-colors ${
                tab === 'account'
                  ? 'border-neutral-900 dark:border-ivory text-neutral-900 dark:text-ivory'
                  : 'border-transparent text-neutral-500'
              }`}
            >
              <UserIcon className="w-3.5 h-3.5" />
              <span>Account</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-neutral-200 dark:hover:bg-neutral-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 max-h-[75vh] overflow-y-auto">
          {tab === 'general' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1.5">
                  Custom System Instructions
                </label>
                <textarea
                  rows={4}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="e.g., Always prefer TypeScript strict mode and concise explanations..."
                  className="w-full p-3 rounded-xl text-xs bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Temperature ({temperature})
                  </label>
                  <input
                    type="range"
                    min="0"
                    max="1.5"
                    step="0.1"
                    value={temperature}
                    onChange={(e) => setTemperature(parseFloat(e.target.value))}
                    className="w-full accent-neutral-900 dark:accent-ivory"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Max Output Tokens
                  </label>
                  <input
                    type="number"
                    min={256}
                    max={16384}
                    step={256}
                    value={maxTokens}
                    onChange={(e) => setMaxTokens(parseInt(e.target.value || '4096', 10))}
                    className="w-full px-3 py-1.5 rounded-lg text-xs bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={handleSave}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-neutral-900 dark:bg-ivory text-ivory dark:text-obsidian text-xs font-medium"
                >
                  {saved && <Check className="w-3.5 h-3.5" />}
                  <span>{saved ? 'Saved' : 'Save Preferences'}</span>
                </button>
              </div>
            </div>
          )}

          {tab === 'usage' && (
            <div className="space-y-4">
              {usage ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 rounded-xl bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800">
                      <div className="text-[11px] text-neutral-500">Requests</div>
                      <div className="text-lg font-semibold">{usage.total_requests}</div>
                    </div>
                    <div className="p-3 rounded-xl bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800">
                      <div className="text-[11px] text-neutral-500">Prompt Tok</div>
                      <div className="text-lg font-semibold">{usage.total_prompt_tokens}</div>
                    </div>
                    <div className="p-3 rounded-xl bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800">
                      <div className="text-[11px] text-neutral-500">Output Tok</div>
                      <div className="text-lg font-semibold">{usage.total_completion_tokens}</div>
                    </div>
                    <div className="p-3 rounded-xl bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800">
                      <div className="text-[11px] text-neutral-500">Total Tok</div>
                      <div className="text-lg font-semibold">{usage.total_tokens}</div>
                    </div>
                  </div>
                  {usage.per_model && usage.per_model.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-xs font-medium text-neutral-500">
                        Usage Per Model
                      </div>
                      <div className="space-y-1">
                        {usage.per_model.map((row) => (
                          <div
                            key={row.model}
                            className="flex items-center justify-between text-xs px-3 py-2 rounded-lg bg-neutral-100/70 dark:bg-obsidian"
                          >
                            <span className="font-mono truncate max-w-[230px]">
                              {row.model}
                            </span>
                            <div className="flex items-center gap-3 shrink-0 font-mono text-[11px]">
                              <span className="text-neutral-500">
                                {row.requests} req
                              </span>
                              <span>{row.total_tokens} tok</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <div className="text-xs font-medium text-neutral-500">Recent Activity</div>
                    {usage.recent_logs.length === 0 ? (
                      <div className="text-xs text-neutral-500">No usage recorded yet.</div>
                    ) : (
                      usage.recent_logs.map((log) => (
                        <div
                          key={log.id}
                          className="flex items-center justify-between text-xs px-3 py-2 rounded-lg bg-neutral-100/70 dark:bg-obsidian"
                        >
                          <span className="font-mono">{log.endpoint}</span>
                          <span className="text-neutral-500">{log.model}</span>
                          <span className="font-mono">{log.total_tokens} tok</span>
                        </div>
                      ))
                    )}
                  </div>
                </>
              ) : (
                <div className="text-xs text-neutral-500">Loading usage...</div>
              )}
            </div>
          )}

          {tab === 'account' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium">{user?.name}</div>
                  <div className="text-xs text-neutral-500">{user?.email}</div>
                </div>
                {user?.email !== 'developer@atrilora.local' && (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-200 dark:hover:bg-neutral-800"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                )}
              </div>

              <form onSubmit={handleAuth} className="space-y-3 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                <div className="flex gap-3 text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => setAuthMode('login')}
                    className={authMode === 'login' ? 'underline' : 'text-neutral-500'}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMode('register')}
                    className={authMode === 'register' ? 'underline' : 'text-neutral-500'}
                  >
                    Create Account
                  </button>
                </div>

                {authMode === 'register' && (
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Full name"
                    className="w-full px-3 py-2 rounded-lg text-xs bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800"
                  />
                )}
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="w-full px-3 py-2 rounded-lg text-xs bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password (min 6 chars)"
                  className="w-full px-3 py-2 rounded-lg text-xs bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800"
                />
                <button
                  type="submit"
                  className="w-full py-2 rounded-xl bg-neutral-900 dark:bg-ivory text-ivory dark:text-obsidian text-xs font-medium"
                >
                  {authMode === 'login' ? 'Sign In' : 'Create Account'}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
