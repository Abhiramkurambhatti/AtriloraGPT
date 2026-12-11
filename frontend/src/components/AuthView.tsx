import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import type { AuthProviders, User } from '../types';
import { api, setToken } from '../services/api';
import { AtriloraLogo } from './AtriloraLogo';

interface AuthViewProps {
  onAuthSuccess: (user: User) => void;
}

type AuthScreenMode = 'login' | 'register' | 'forgot' | 'reset' | 'verify';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (cfg: {
            client_id: string;
            callback: (resp: { credential?: string }) => void;
          }) => void;
          renderButton: (el: HTMLElement, options: Record<string, unknown>) => void;
        };
      };
    };
  }
}

export const AuthView: React.FC<AuthViewProps> = ({ onAuthSuccess }) => {
  const [mode, setMode] = useState<AuthScreenMode>('login');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [tokenInput, setTokenInput] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [providers, setProviders] = useState<AuthProviders | null>(null);
  const googleBtnRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const verifyTok = params.get('verify_token');
    const resetTok = params.get('reset_token');
    if (verifyTok) {
      setMode('verify');
      setTokenInput(verifyTok);
    } else if (resetTok) {
      setMode('reset');
      setTokenInput(resetTok);
    }

    api
      .getAuthProviders()
      .then(setProviders)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!providers?.google_enabled || !providers.google_client_id) return;
    if (mode !== 'login' && mode !== 'register') return;

    const initGoogle = () => {
      if (!window.google?.accounts?.id || !googleBtnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: providers.google_client_id!,
        callback: async (resp) => {
          if (!resp.credential) return;
          setLoading(true);
          setError(null);
          try {
            const data = await api.googleAuth(resp.credential, rememberMe);
            setToken(data.access_token);
            onAuthSuccess(data.user);
          } catch (err: any) {
            setError(err?.message || 'Google sign-in failed.');
          } finally {
            setLoading(false);
          }
        },
      });
      googleBtnRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'outline',
        size: 'large',
        width: 340,
      });
    };

    if (window.google?.accounts?.id) {
      initGoogle();
      return;
    }

    const existingScript = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = initGoogle;
      document.head.appendChild(script);
    }
  }, [providers, mode, rememberMe, onAuthSuccess]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      if (mode === 'login') {
        const res = await api.login(email, password, rememberMe);
        setToken(res.access_token);
        onAuthSuccess(res.user);
      } else if (mode === 'register') {
        const res = await api.register(email, name, password);
        setToken(res.access_token);
        onAuthSuccess(res.user);
      } else if (mode === 'forgot') {
        const res = await api.forgotPassword(email);
        setNotice(res.message);
      } else if (mode === 'reset') {
        const res = await api.resetPassword(tokenInput, newPassword);
        setNotice(res.message);
        setMode('login');
        window.history.replaceState({}, '', '/');
      } else if (mode === 'verify') {
        await api.verifyEmail(tokenInput);
        setNotice('Email verified successfully. You can now sign in.');
        setMode('login');
        window.history.replaceState({}, '', '/');
      }
    } catch (err: any) {
      setError(err?.message || 'Authentication request failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#f5f5f0] dark:bg-[#0a0a0a] text-neutral-900 dark:text-ivory flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-3">
          <AtriloraLogo variant="hero" />
          <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400">
            AtriloraGPT 2.0 — Unified Multimodal AI Workspace
          </p>
        </div>

        <div className="bg-white dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-xl p-6 sm:p-7 space-y-5">
          {(mode === 'login' || mode === 'register') && (
            <div className="grid grid-cols-2 p-1 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setNotice(null);
                }}
                className={`py-2 text-xs font-medium rounded-lg transition-colors ${
                  mode === 'login'
                    ? 'bg-neutral-900 text-ivory dark:bg-ivory dark:text-neutral-900'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                  setNotice(null);
                }}
                className={`py-2 text-xs font-medium rounded-lg transition-colors ${
                  mode === 'register'
                    ? 'bg-neutral-900 text-ivory dark:bg-ivory dark:text-neutral-900'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {mode === 'forgot' && (
            <div className="space-y-1">
              <h2 className="text-base font-semibold">Forgot Password</h2>
              <p className="text-xs text-neutral-500">
                Enter your email address to receive a password reset link.
              </p>
            </div>
          )}

          {mode === 'reset' && (
            <div className="space-y-1">
              <h2 className="text-base font-semibold">Reset Password</h2>
              <p className="text-xs text-neutral-500">
                Enter your reset token and choose a new password.
              </p>
            </div>
          )}

          {mode === 'verify' && (
            <div className="space-y-1">
              <h2 className="text-base font-semibold">Verify Email</h2>
              <p className="text-xs text-neutral-500">
                Confirm your verification token to activate full account status.
              </p>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-xs text-red-600 dark:text-red-400">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <div className="space-y-1">
                <label className="text-xs font-medium text-neutral-600 dark:text-neutral-300">
                  Full Name
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Abhiram"
                    className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 focus:outline-none focus:border-[#C8A878]"
                  />
                </div>
              </div>
            )}

            {(mode === 'login' || mode === 'register' || mode === 'forgot') && (
              <div className="space-y-1">
                <label className="text-xs font-medium text-neutral-600 dark:text-neutral-300">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 focus:outline-none focus:border-[#C8A878]"
                  />
                </div>
              </div>
            )}

            {(mode === 'login' || mode === 'register') && (
              <div className="space-y-1">
                <label className="text-xs font-medium text-neutral-600 dark:text-neutral-300">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 focus:outline-none focus:border-[#C8A878]"
                  />
                </div>
              </div>
            )}

            {(mode === 'reset' || mode === 'verify') && (
              <div className="space-y-1">
                <label className="text-xs font-medium text-neutral-600 dark:text-neutral-300">
                  Verification / Reset Token
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="Paste token"
                    className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 focus:outline-none focus:border-[#C8A878]"
                  />
                </div>
              </div>
            )}

            {mode === 'reset' && (
              <div className="space-y-1">
                <label className="text-xs font-medium text-neutral-600 dark:text-neutral-300">
                  New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 focus:outline-none focus:border-[#C8A878]"
                  />
                </div>
              </div>
            )}

            {mode === 'login' && (
              <div className="flex items-center justify-between text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer text-neutral-600 dark:text-neutral-400">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded border-neutral-300 accent-[#C8A878]"
                  />
                  Remember me (30 days)
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setError(null);
                    setNotice(null);
                  }}
                  className="text-[#B89660] dark:text-[#C8A878] hover:underline"
                >
                  Forgot password?
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-neutral-900 text-ivory dark:bg-ivory dark:text-neutral-900 text-sm font-medium flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <span>
                    {mode === 'login'
                      ? 'Sign In'
                      : mode === 'register'
                      ? 'Create Workspace'
                      : mode === 'forgot'
                      ? 'Send Reset Link'
                      : mode === 'reset'
                      ? 'Update Password'
                      : 'Verify Email'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {(mode === 'login' || mode === 'register') && (
            <div className="space-y-3 pt-1">
              <div className="relative flex items-center justify-center">
                <div className="border-t border-neutral-200 dark:border-neutral-800 w-full" />
                <span className="bg-white dark:bg-[#121212] px-2.5 text-[11px] text-neutral-400 uppercase tracking-wider">
                  or
                </span>
                <div className="border-t border-neutral-200 dark:border-neutral-800 w-full" />
              </div>

              {providers?.google_enabled && providers.google_client_id ? (
                <div className="flex justify-center" ref={googleBtnRef} />
              ) : (
                <div className="text-center text-[11px] text-neutral-500 border border-dashed border-neutral-300 dark:border-neutral-800 rounded-xl py-2 px-3">
                  Google Sign-In available once <code className="text-[#C8A878]">GOOGLE_CLIENT_ID</code> is configured.
                </div>
              )}
            </div>
          )}

          {(mode === 'forgot' || mode === 'reset' || mode === 'verify') && (
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setNotice(null);
              }}
              className="w-full text-center text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-ivory"
            >
              Back to Sign In
            </button>
          )}
        </div>

        <div className="flex items-center justify-center gap-2 text-[11px] text-neutral-500">
          <ShieldCheck className="w-3.5 h-3.5 text-[#C8A878]" />
          <span>Isolated multi-user workspaces • Encrypted JWT sessions</span>
        </div>
      </div>
    </div>
  );
};
