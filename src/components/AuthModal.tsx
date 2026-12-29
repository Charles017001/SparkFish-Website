import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { X, Loader2, LogIn, UserPlus, Eye, EyeOff } from 'lucide-react';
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

const MODAL_EASE = [0.22, 1, 0.36, 1] as const;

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
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<'username' | 'password' | null>(
    null
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [parallax, setParallax] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setShowPassword(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;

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

  const handlePanelMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    setParallax({ x: nx * 10, y: ny * 10 });
  };

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          onClick={onClose}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28, ease: MODAL_EASE }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/28 backdrop-blur-[10px] p-4 sm:p-6"
        >
          {/* Crisp 1px Tech-Blue to Indigo Edge Shell */}
          <motion.div
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: 24, scale: 0.96, filter: 'blur(10px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: 16, scale: 0.97, filter: 'blur(8px)' }}
            transition={{ duration: 0.52, ease: MODAL_EASE }}
            className="relative w-full max-w-[820px] p-[1px] rounded-[24px] spark-rainbow-border shadow-[0_32px_80px_-20px_rgba(15,23,42,0.28),0_0_50px_-20px_rgba(2,132,199,0.28)]"
          >
            {/* Floating Frosted Close Button */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="absolute top-4 right-4 z-30 w-9 h-9 rounded-xl bg-white/80 hover:bg-[#0F172A] text-[#475569] hover:text-white border border-[#0F172A]/10 backdrop-blur-md flex items-center justify-center transition-all duration-200 hover:scale-105 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="rounded-[23px] max-h-[90dvh] overflow-y-auto md:overflow-hidden bg-white/94 backdrop-blur-2xl grid grid-cols-1 md:grid-cols-12">
              {/* LEFT: Cool-White Neural Lab Stage */}
              <div
                onMouseMove={handlePanelMove}
                onMouseLeave={() => setParallax({ x: 0, y: 0 })}
                className="relative md:col-span-5 min-h-[156px] md:min-h-[460px] overflow-hidden flex flex-col justify-between p-6 sm:p-7 select-none border-b md:border-b-0 md:border-r border-[#0F172A]/8"
                style={{
                  background: [
                    'radial-gradient(75% 65% at 18% 18%, rgba(2, 132, 199, 0.14), transparent 70%)',
                    'radial-gradient(75% 68% at 85% 86%, rgba(79, 70, 229, 0.16), transparent 72%)',
                    'linear-gradient(155deg, #F8FAFC 0%, #EEF2FF 100%)',
                  ].join(', '),
                }}
              >
                {/* Engineering grid overlay */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 sf-tech-grid opacity-90"
                />

                {/* Top Wordmark */}
                <div className="relative z-10 inline-flex items-center gap-2.5">
                  <img
                    src={`${import.meta.env.BASE_URL}assets/Logo.png`}
                    alt="SparkFish"
                    className="w-7 h-7 rounded-lg object-cover border border-[#0F172A]/10 shadow-xs"
                  />
                  <span className="font-display text-lg font-bold tracking-tight text-[#0F172A]">
                    SparkFish
                  </span>
                </div>

                {/* Center Floating Glass Logo Sculpture (desktop) */}
                <div className="relative z-10 hidden md:flex items-center justify-center my-auto py-4">
                  <motion.div
                    animate={{ x: parallax.x, y: parallax.y }}
                    transition={{ type: 'spring', stiffness: 120, damping: 18 }}
                    className="relative w-44 h-44 flex items-center justify-center"
                  >
                    <svg
                      viewBox="0 0 200 200"
                      className="absolute inset-0 w-full h-full opacity-60"
                      aria-hidden="true"
                    >
                      <ellipse
                        cx="100"
                        cy="100"
                        rx="82"
                        ry="34"
                        transform="rotate(-24 100 100)"
                        fill="none"
                        stroke="url(#sfOrbitGrad)"
                        strokeWidth="1.2"
                      />
                      <ellipse
                        cx="100"
                        cy="100"
                        rx="72"
                        ry="26"
                        transform="rotate(32 100 100)"
                        fill="none"
                        stroke="url(#sfOrbitGrad)"
                        strokeWidth="1"
                        opacity="0.75"
                      />
                      <defs>
                        <linearGradient id="sfOrbitGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                          <stop offset="0%" stopColor="#0284C7" />
                          <stop offset="50%" stopColor="#0EA5E9" />
                          <stop offset="100%" stopColor="#4F46E5" />
                        </linearGradient>
                      </defs>
                    </svg>

                    <motion.div
                      animate={{ y: [0, -6, 0] }}
                      transition={{ duration: 4.6, repeat: Infinity, ease: 'easeInOut' }}
                      className="relative w-28 h-28 rounded-2xl bg-white/75 backdrop-blur-xl border border-[#0284C7]/20 shadow-[0_20px_50px_-14px_rgba(2,132,199,0.28),inset_0_1px_1px_rgba(255,255,255,0.95)] flex items-center justify-center p-3"
                    >
                      <img
                        src={`${import.meta.env.BASE_URL}assets/Logo.png`}
                        alt="SparkFish"
                        className="w-full h-full object-contain rounded-xl"
                      />
                    </motion.div>
                  </motion.div>
                </div>

                {/* Bottom Compact Badge */}
                <div className="relative z-10 pt-3 md:pt-0">
                  <div className="inline-flex px-3.5 py-1.5 rounded-lg bg-white/80 backdrop-blur-md border border-[#0F172A]/10 text-[11px] font-mono-tabular font-medium text-[#334155]">
                    Sync PGN files and analysis result
                  </div>
                </div>
              </div>

              {/* RIGHT: Crisp Tech Form Area */}
              <div className="md:col-span-7 px-7 py-8 sm:px-10 sm:py-10 flex flex-col justify-center gap-7 text-[#0F172A]">
                {/* Sliding Mode Switcher */}
                <div className="inline-flex self-start items-center p-1 rounded-xl bg-[#F4F7FB] border border-[#0F172A]/8">
                  {(
                    [
                      { id: 'login', label: tr('Log In', '登录', 'Connexion') },
                      { id: 'register', label: tr('Register', '注册', 'Inscription') },
                    ] as const
                  ).map((item) => {
                    const active = mode === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setMode(item.id);
                          setErrorMsg(null);
                        }}
                        className={`relative px-5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          active ? 'text-white' : 'text-[#475569] hover:text-[#0F172A]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="auth-mode-pill"
                            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                            className="absolute inset-0 rounded-lg bg-[#0F172A] shadow-sm"
                          />
                        )}
                        <span className="relative z-10">{item.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Animated Heading */}
                <div className="min-h-[54px] flex items-center">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={mode}
                      initial={{ opacity: 0, y: 12, filter: 'blur(6px)' }}
                      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                      exit={{ opacity: 0, y: -10, filter: 'blur(6px)' }}
                      transition={{ duration: 0.35, ease: MODAL_EASE }}
                      className="space-y-1"
                    >
                      <h2 className="font-display text-3xl sm:text-[34px] font-bold tracking-tight leading-none text-[#0F172A]">
                        {mode === 'login'
                          ? tr('Welcome back', '欢迎回来', 'Bon retour')
                          : tr('Create account', '创建账号', 'Créer un compte')}
                      </h2>
                    </motion.div>
                  </AnimatePresence>
                </div>

                {/* Underline-Glow Tech Form */}
                <form onSubmit={handleSubmit} className="space-y-6">
                  {/* Username Underline Input */}
                  <div className="relative pt-3">
                    <label
                      htmlFor="sf-auth-username"
                      className={`block font-mono-tabular text-[11px] uppercase tracking-[0.16em] transition-colors ${
                        focusedField === 'username'
                          ? 'text-[#0284C7]'
                          : 'text-[#64748B]'
                      }`}
                    >
                      {tr('Username', '用户名', "Nom d'utilisateur")}
                    </label>
                    <input
                      id="sf-auth-username"
                      type="text"
                      autoComplete="username"
                      value={username}
                      onFocus={() => setFocusedField('username')}
                      onBlur={() => setFocusedField(null)}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder={tr(
                        '3–24 chars (letters, numbers, _)',
                        '3–24 位字母、数字或下划线',
                        '3–24 caractères (lettres, chiffres, _)'
                      )}
                      className="w-full bg-transparent pt-2 pb-2.5 text-sm font-mono-tabular text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none border-b border-[#0F172A]/15"
                    />
                    <motion.span
                      aria-hidden="true"
                      initial={false}
                      animate={{
                        scaleX: focusedField === 'username' ? 1 : 0,
                        opacity: focusedField === 'username' ? 1 : 0,
                      }}
                      transition={{ duration: 0.35, ease: MODAL_EASE }}
                      className="pointer-events-none absolute left-0 right-0 bottom-0 h-[2px] origin-center rounded-full bg-gradient-to-r from-[#0284C7] to-[#4F46E5]"
                    />
                  </div>

                  {/* Password Underline Input */}
                  <div className="relative pt-1">
                    <label
                      htmlFor="sf-auth-password"
                      className={`block font-mono-tabular text-[11px] uppercase tracking-[0.16em] transition-colors ${
                        focusedField === 'password'
                          ? 'text-[#0284C7]'
                          : 'text-[#64748B]'
                      }`}
                    >
                      {tr('Password', '密码', 'Mot de passe')}
                    </label>
                    <div className="relative flex items-center">
                      <input
                        id="sf-auth-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={
                          mode === 'register' ? 'new-password' : 'current-password'
                        }
                        value={password}
                        onFocus={() => setFocusedField('password')}
                        onBlur={() => setFocusedField(null)}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={tr(
                          'At least 6 characters',
                          '至少 6 位密码',
                          '6 caractères minimum'
                        )}
                        className="w-full bg-transparent pt-2 pb-2.5 pr-9 text-sm font-mono-tabular text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none border-b border-[#0F172A]/15"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label="Toggle password visibility"
                        className="absolute right-0 bottom-2 p-1 text-[#64748B] hover:text-[#0F172A] transition-colors cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                    <motion.span
                      aria-hidden="true"
                      initial={false}
                      animate={{
                        scaleX: focusedField === 'password' ? 1 : 0,
                        opacity: focusedField === 'password' ? 1 : 0,
                      }}
                      transition={{ duration: 0.35, ease: MODAL_EASE }}
                      className="pointer-events-none absolute left-0 right-0 bottom-0 h-[2px] origin-center rounded-full bg-gradient-to-r from-[#0284C7] to-[#4F46E5]"
                    />
                  </div>

                  {/* Animated Error Pill */}
                  <AnimatePresence>
                    {errorMsg && (
                      <motion.div
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.2 }}
                        className="rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/20 px-4 py-2.5 text-xs text-[#B91C1C] font-medium"
                      >
                        {errorMsg}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Tech Gradient Submit Button */}
                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={submitting || !username.trim() || !password}
                      className="group relative w-full py-3.5 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#4F46E5] disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-10px_rgba(2,132,199,0.5)] cursor-pointer overflow-hidden"
                    >
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-white/0 via-white/22 to-white/0 -translate-x-full group-hover:translate-x-full transition-transform duration-700"
                      />
                      {submitting ? (
                        <Loader2 className="w-4 h-4 animate-spin relative z-10" />
                      ) : mode === 'register' ? (
                        <UserPlus className="w-4 h-4 relative z-10" />
                      ) : (
                        <LogIn className="w-4 h-4 relative z-10" />
                      )}
                      <span className="relative z-10">
                        {mode === 'register'
                          ? tr('Create Account', '注册并登录', 'Créer un compte')
                          : tr('Log In', '登录', 'Se connecter')}
                      </span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
