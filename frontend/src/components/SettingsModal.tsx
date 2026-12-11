import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Check,
  CheckCircle2,
  KeyRound,
  LogOut,
  Monitor,
  Settings,
  ShieldAlert,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { UsageSummary, User, UserSession, UserSettings } from '../types';
import { api } from '../services/api';

interface SettingsModalProps {
  isOpen: boolean;
  initialTab?: 'general' | 'usage' | 'account';
  onClose: () => void;
  settings: UserSettings;
  onSaveSettings: (updated: Partial<UserSettings>) => Promise<void>;
  user: User | null;
  onAuthSuccess: (user: User) => void;
  onLogout: () => void;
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
  onLogout,
  onNotifyError,
}) => {
  const [tab, setTab] = useState<'general' | 'usage' | 'account'>(initialTab);
  const [instructions, setInstructions] = useState(settings.system_instructions);
  const [preferredLanguage, setPreferredLanguage] = useState(settings.preferred_language || 'en');
  const [responsePreferences, setResponsePreferences] = useState(
    settings.response_preferences || ''
  );
  const [rememberModel, setRememberModel] = useState(settings.remember_model ?? true);
  const [temperature, setTemperature] = useState(settings.temperature);
  const [maxTokens, setMaxTokens] = useState(settings.max_tokens);
  const [saved, setSaved] = useState(false);

  const [usage, setUsage] = useState<UsageSummary | null>(null);
  const [sessions, setSessions] = useState<UserSession[]>([]);

  // Profile fields
  const [profileName, setProfileName] = useState(user?.name || '');
  const [fullName, setFullName] = useState(user?.profile?.full_name || '');
  const [bio, setBio] = useState(user?.profile?.bio || '');
  const [responseStyle, setResponseStyle] = useState(
    user?.profile?.response_style || 'balanced'
  );
  const [profileSaved, setProfileSaved] = useState(false);

  // Change password
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [accountNotice, setAccountNotice] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, isOpen]);

  useEffect(() => {
    setInstructions(settings.system_instructions);
    setPreferredLanguage(settings.preferred_language || 'en');
    setResponsePreferences(settings.response_preferences || '');
    setRememberModel(settings.remember_model ?? true);
    setTemperature(settings.temperature);
    setMaxTokens(settings.max_tokens);
  }, [settings]);

  useEffect(() => {
    if (user) {
      setProfileName(user.name || '');
      setFullName(user.profile?.full_name || user.name || '');
      setBio(user.profile?.bio || '');
      setResponseStyle(user.profile?.response_style || 'balanced');
    }
  }, [user]);

  useEffect(() => {
    if (isOpen && tab === 'usage') {
      api.getUsage().then(setUsage).catch(() => {});
    }
    if (isOpen && tab === 'account') {
      api.listSessions().then(setSessions).catch(() => {});
    }
  }, [isOpen, tab]);

  if (!isOpen) return null;

  const handleSave = async () => {
    try {
      await onSaveSettings({
        system_instructions: instructions,
        preferred_language: preferredLanguage,
        response_preferences: responsePreferences,
        remember_model: rememberModel,
        temperature,
        max_tokens: maxTokens,
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    } catch (err: any) {
      onNotifyError(err?.message || 'Failed to save settings.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const updated = await api.updateProfile({
        name: profileName,
        full_name: fullName,
        bio,
        preferred_language: preferredLanguage,
        response_style: responseStyle,
      });
      onAuthSuccess(updated);
      setProfileSaved(true);
      setTimeout(() => setProfileSaved(false), 1500);
    } catch (err: any) {
      onNotifyError(err?.message || 'Failed to update profile.');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAccountNotice(null);
    try {
      const res = await api.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setAccountNotice(res.message);
    } catch (err: any) {
      onNotifyError(err?.message || 'Failed to update password.');
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    try {
      await api.revokeSession(sessionId);
      setSessions((prev) =>
        prev.map((s) => (s.id === sessionId ? { ...s, is_revoked: true } : s))
      );
    } catch (err: any) {
      onNotifyError(err?.message || 'Failed to revoke session.');
    }
  };

  const handleLogoutAll = async () => {
    try {
      await api.logoutAll();
      onLogout();
    } catch (err: any) {
      onNotifyError(err?.message || 'Failed to sign out all devices.');
    }
  };

  const handleResendVerification = async () => {
    try {
      const res = await api.resendVerification();
      setAccountNotice(res.message);
    } catch (err: any) {
      onNotifyError(err?.message || 'Failed to resend verification email.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-charcoal border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden">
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
              <span>Profile & Sessions</span>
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

        <div className="p-5 max-h-[78vh] overflow-y-auto">
          {tab === 'general' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1.5">
                  Personal System Instructions
                </label>
                <textarea
                  rows={4}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="e.g., Always prefer TypeScript strict mode and concise explanations..."
                  className="w-full p-3 rounded-xl text-xs bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800 outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Preferred Language
                  </label>
                  <select
                    value={preferredLanguage}
                    onChange={(e) => setPreferredLanguage(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg text-xs bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800"
                  >
                    <option value="en">English</option>
                    <option value="es">Spanish</option>
                    <option value="fr">French</option>
                    <option value="de">German</option>
                    <option value="hi">Hindi</option>
                    <option value="ja">Japanese</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">
                    Response Preferences
                  </label>
                  <input
                    type="text"
                    value={responsePreferences}
                    onChange={(e) => setResponsePreferences(e.target.value)}
                    placeholder="e.g., Bullet points, include edge cases"
                    className="w-full px-3 py-1.5 rounded-lg text-xs bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800"
                  />
                </div>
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

              <label className="flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberModel}
                  onChange={(e) => setRememberModel(e.target.checked)}
                  className="rounded accent-[#C8A878]"
                />
                Remember my last selected AI model across sessions
              </label>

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

          {tab === 'account' && user && (
            <div className="space-y-6">
              {/* Account Header */}
              <div className="p-4 rounded-xl bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold">{user.name}</span>
                    {user.email_verified ? (
                      <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="w-3 h-3" /> Verified
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={handleResendVerification}
                        className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:underline"
                      >
                        <ShieldAlert className="w-3 h-3" /> Verify Email
                      </button>
                    )}
                  </div>
                  <div className="text-xs text-neutral-500">
                    {user.email} • Joined {new Date(user.created_at).toLocaleDateString()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onLogout}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-200 dark:hover:bg-neutral-800"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>

              {accountNotice && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-600 dark:text-emerald-400">
                  {accountNotice}
                </div>
              )}

              {/* Profile Editor */}
              <form onSubmit={handleSaveProfile} className="space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                  Profile Details
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-neutral-500 mb-1">Display Name</label>
                    <input
                      type="text"
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg text-xs bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-neutral-500 mb-1">Full Name</label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg text-xs bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-neutral-500 mb-1">Response Style</label>
                    <select
                      value={responseStyle}
                      onChange={(e) => setResponseStyle(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg text-xs bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800"
                    >
                      <option value="balanced">Balanced</option>
                      <option value="concise">Concise</option>
                      <option value="detailed">Detailed</option>
                      <option value="technical">Technical</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-neutral-500 mb-1">Bio / Role</label>
                    <input
                      type="text"
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="e.g., Full-Stack AI Engineer"
                      className="w-full px-3 py-1.5 rounded-lg text-xs bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-neutral-900 dark:bg-ivory text-ivory dark:text-obsidian text-xs font-medium"
                  >
                    {profileSaved && <Check className="w-3.5 h-3.5" />}
                    <span>{profileSaved ? 'Profile Saved' : 'Update Profile'}</span>
                  </button>
                </div>
              </form>

              {/* Change Password */}
              {user.auth_provider === 'local' && (
                <form
                  onSubmit={handleChangePassword}
                  className="space-y-3 pt-3 border-t border-neutral-200 dark:border-neutral-800"
                >
                  <div className="text-xs font-semibold uppercase tracking-wider text-neutral-500 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5" /> Change Password
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Current password"
                      className="w-full px-3 py-1.5 rounded-lg text-xs bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800"
                    />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="New password (min 6 chars)"
                      className="w-full px-3 py-1.5 rounded-lg text-xs bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800"
                    >
                      Update Password
                    </button>
                  </div>
                </form>
              )}

              {/* Active Sessions */}
              <div className="space-y-2.5 pt-3 border-t border-neutral-200 dark:border-neutral-800">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold uppercase tracking-wider text-neutral-500 flex items-center gap-1.5">
                    <Monitor className="w-3.5 h-3.5" /> Active Sessions
                  </div>
                  <button
                    type="button"
                    onClick={handleLogoutAll}
                    className="text-[11px] text-red-500 hover:underline"
                  >
                    Sign out all devices
                  </button>
                </div>
                <div className="space-y-1.5">
                  {sessions.filter((s) => !s.is_revoked).map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-neutral-100 dark:bg-obsidian text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-medium truncate flex items-center gap-2">
                          <span className="truncate max-w-[260px]">
                            {s.user_agent || 'Web Session'}
                          </span>
                          {s.is_current && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#C8A878]/20 text-[#C8A878]">
                              Current
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-neutral-500">
                          {s.ip_address || 'local'} • Last active{' '}
                          {new Date(s.last_active_at).toLocaleString()}
                        </div>
                      </div>
                      {!s.is_current && (
                        <button
                          type="button"
                          onClick={() => handleRevokeSession(s.id)}
                          title="Revoke session"
                          className="p-1.5 rounded hover:bg-red-500/15 text-neutral-400 hover:text-red-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
