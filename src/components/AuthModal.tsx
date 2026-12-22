import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Loader2, LogIn, UserPlus } from 'lucide-react';
import { AppLang } from './OverviewSection';
import {
  UserProfile,
  registerWithUsername,
  signInWithUsername,
} from '../utils/cloudAnalyses';

interface AuthModalProps {
  open: boolean;
  lang: AppLang;
  onClose: () => void;
  onSuccess: (profile: UserProfile) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  lang,
  onClose,
  onSuccess,
}) => {
  const tr = <T,>(en: T, zh: T, fr: T): T =>
    lang === 'en' ? en : lang === 'fr' ? fr : zh;

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const mapError = (err: unknown): string => {
    const code = err instanceof Error ? err.message : '';
    switch (code) {
      case 'USERNAME_INVALID':
        return tr(
          'Username must be 3–24 chars (letters, numbers, _).',
          '用户名需为 3–24 位字母、数字或下划线。',
          "Nom d'utilisateur : 3–24 caractères (lettres, chiffres, _)."
        );
      case 'PASSWORD_TOO_SHORT':
        return tr(
          'Password must be at least 6 characters.',
          '密码至少需要 6 位。',
          'Mot de passe : minimum 6 caractères.'
        );
      case 'USERNAME_TAKEN':
        return tr(
          'Username is already taken.',
          '该用户名已被注册。',
          "Ce nom d'utilisateur est déjà pris."
        );
      case 'INVALID_CREDENTIALS':
        return tr(
          'Invalid username or password.',
          '用户名或密码错误。',
          "Nom d'utilisateur ou mot de passe incorrect."
        );
      case 'EMAIL_CONFIRM_ENABLED':
        return tr(
          'Please disable "Confirm email" in Supabase Auth settings.',
          '请先在 Supabase 控制台 Auth 设置中关闭邮箱确认（Confirm email）。',
          'Désactivez "Confirm email" dans les paramètres Supabase Auth.'
        );
      default:
        return code || tr('Authentication failed.', '操作失败，请重试。', 'Échec.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const profile =
        mode === 'register'
          ? await registerWithUsername(username, password)
          : await signInWithUsername(username, password);
      setPassword('');
      onSuccess(profile);
      onClose();
    } catch (err) {
      setErrorMsg(mapError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/25 backdrop-blur-[3px] p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="spark-modal-in w-full max-w-sm rounded-3xl bg-[#FAF9F6] shadow-[0_24px_60px_rgba(24,26,31,0.22)] p-6 space-y-5 text-[#181A1F]"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-[#F2F2EF] p-1 rounded-full">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg(null);
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'login'
                  ? 'bg-[#181A1F] text-[#FAF9F6]'
                  : 'text-[#4B5563] hover:text-[#181A1F]'
              }`}
            >
              {tr('Log In', '登录', 'Connexion')}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg(null);
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'register'
                  ? 'bg-[#181A1F] text-[#FAF9F6]'
                  : 'text-[#4B5563] hover:text-[#181A1F]'
              }`}
            >
              {tr('Register', '注册', 'Inscription')}
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-full bg-[#F2F2EF] hover:bg-[#EAEAE5] flex items-center justify-center text-[#4B5563] hover:text-[#181A1F] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-mono-tabular text-[#6B7280]">
              {tr('Username', '用户名', "Nom d'utilisateur")}
            </label>
            <input
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={tr('letters, numbers, _', '3–24 位字母、数字或下划线', 'lettres, chiffres, _')}
              className="w-full px-4 py-2.5 rounded-2xl bg-[#F2F2EF] text-sm font-mono-tabular text-[#181A1F] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#181A1F]/20"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-mono-tabular text-[#6B7280]">
              {tr('Password', '密码', 'Mot de passe')}
            </label>
            <input
              type="password"
              autoComplete={
                mode === 'register' ? 'new-password' : 'current-password'
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={tr('At least 6 characters', '至少 6 位密码', '6 caractères minimum')}
              className="w-full px-4 py-2.5 rounded-2xl bg-[#F2F2EF] text-sm font-mono-tabular text-[#181A1F] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#181A1F]/20"
            />
          </div>

          {errorMsg && (
            <div className="rounded-2xl bg-[#D93829]/10 px-3.5 py-2.5 text-xs text-[#D93829] font-medium">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !username.trim() || !password}
            className="w-full py-2.5 rounded-full bg-[#181A1F] hover:bg-[#272A33] disabled:opacity-40 text-[#FAF9F6] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : mode === 'register' ? (
              <UserPlus className="w-4 h-4" />
            ) : (
              <LogIn className="w-4 h-4" />
            )}
            <span>
              {mode === 'register'
                ? tr('Create Account', '注册并登录', 'Créer un compte')
                : tr('Log In', '登录', 'Se connecter')}
            </span>
          </button>
        </form>
      </div>
    </div>,
    document.body
  );
};
