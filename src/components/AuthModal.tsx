import { useState, type FormEvent } from 'react';
import { ArrowLeft, KeyRound, Mail, UserCheck, UserPlus } from 'lucide-react';
import {
  registerWithEmail,
  signInWithEmail,
  signInWithGoogle,
  signInAsGuest,
  sendPasswordReset,
} from '../game/FirebaseMultiplayer';

interface AuthModalProps {
  onBack: () => void;
  onContinueGuest: () => Promise<void>;
}

function mapFirebaseAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) {
    return 'Email ou senha incorretos.';
  }
  if (msg.includes('auth/user-not-found')) {
    return 'Conta não encontrada. Crie uma conta na aba "Criar Conta".';
  }
  if (msg.includes('auth/email-already-in-use')) {
    return 'Este email já está cadastrado. Use a aba "Entrar".';
  }
  if (msg.includes('auth/weak-password')) {
    return 'A senha precisa ter pelo menos 6 caracteres.';
  }
  if (msg.includes('auth/user-not-found')) {
    return 'Não existe uma conta com este email.';
  }
  if (msg.includes('auth/too-many-requests')) {
    return 'Muitas tentativas. Aguarde alguns minutos e tente novamente.';
  }
  if (msg.includes('auth/invalid-email')) {
    return 'Digite um endereço de email válido.';
  }
  if (msg.includes('auth/popup-closed-by-user')) {
    return 'Login com Google cancelado.';
  }
  if (msg.includes('auth/operation-not-allowed')) {
    return 'Provedor necessário ainda não ativado no console do Firebase. Ative Email/Senha e acesso anônimo.';
  }
  return 'Não foi possível autenticar agora. Tente novamente ou use o modo Visitante.';
}

export function AuthModal({ onBack, onContinueGuest }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleGuest = async () => {
    setBusy(true);
    setError(null);
    try {
      await onContinueGuest();
    } catch (err) {
      setError(mapFirebaseAuthError(err));
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(mapFirebaseAuthError(err));
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('Preencha seu email e senha.');
      return;
    }
    if (mode === 'register' && password.length < 6) {
      setError('A senha precisa ter pelo menos 6 caracteres.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
      } else {
        await registerWithEmail(email, password, displayName);
        setNotice('Conta criada. Enviamos um link de verificação para seu email. Verifique sua caixa de entrada e spam.');
      }
    } catch (err) {
      setError(mapFirebaseAuthError(err));
      setBusy(false);
    }
  };


  const handlePasswordReset = async () => {
    if (!email.trim()) {
      setError('Digite seu email no campo acima para receber o link de redefinição.');
      setNotice(null);
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await sendPasswordReset(email);
      setNotice('Se houver uma conta para este email, o Firebase enviará um link para redefinir sua senha.');
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 p-4"
      data-testid="auth-screen"
    >
      <div className="ink-panel w-full max-w-md rounded-lg p-6 text-stone-100">
        <div className="flex items-center justify-between mb-4">
          <button
            type="button"
            onClick={onBack}
            className="ink-button cursor-pointer flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-bold text-stone-200"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Voltar
          </button>
          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
            Conta Online
          </span>
        </div>

        <h2 className="text-xl font-extrabold text-white tracking-tight">
          Entrar no Mundo Online
        </h2>
        <p className="mt-1 text-xs text-stone-300">
          Entre com Google ou Email para jogar no mesmo mundo ao vivo com outros jogadores, derrotar slimes em equipe e impactar o continente.
        </p>

        {/* Primary Google Sign-In */}
        <button
          type="button"
          disabled={busy}
          onClick={handleGoogle}
          className="mt-5 w-full cursor-pointer flex items-center justify-center gap-2.5 px-4 py-3 rounded bg-white text-stone-950 font-extrabold text-sm border-2 border-stone-900 shadow-[0_3px_0_rgba(16,14,20,0.6)] hover:bg-stone-100 disabled:opacity-60"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#EA4335"
              d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.8-5.4 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
            />
          </svg>
          Entrar com Google
        </button>

        <div className="my-4 flex items-center gap-3 text-[11px] text-stone-400 uppercase">
          <div className="flex-1 h-px bg-stone-700" />
          <span>ou com email e senha</span>
          <div className="flex-1 h-px bg-stone-700" />
        </div>

        {/* Mode Switcher: Login vs Register */}
        <div className="grid grid-cols-2 gap-2 mb-4" role="tablist" aria-label="Tipo de acesso">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            onClick={() => {
              setMode('login');
              setError(null);
              setNotice(null);
            }}
            className={`cursor-pointer flex items-center justify-center gap-1.5 py-2 rounded text-xs font-bold border-2 ${
              mode === 'login'
                ? 'bg-red-700 border-red-400 text-white'
                : 'bg-stone-900 border-stone-700 text-stone-400'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            Entrar
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`cursor-pointer flex items-center justify-center gap-1.5 py-2 rounded text-xs font-bold border-2 ${
              mode === 'register'
                ? 'bg-red-700 border-red-400 text-white'
                : 'bg-stone-900 border-stone-700 text-stone-400'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            Criar Conta
          </button>
        </div>

        <form onSubmit={handleEmailSubmit} className="space-y-3">
          {mode === 'register' && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-bold text-stone-300 mb-1">
                Nome da Conta
              </label>
              <input
                id="auth-name"
                type="text"
                maxLength={32}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Ex: Kaelen"
                className="w-full px-3 py-2 rounded bg-stone-950 border-2 border-stone-700 text-sm text-white focus:border-red-400 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-bold text-stone-300 mb-1">
              Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-stone-500 absolute left-3 top-2.5" />
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@exemplo.com"
                className="w-full pl-9 pr-3 py-2 rounded bg-stone-950 border-2 border-stone-700 text-sm text-white focus:border-red-400 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="auth-pass" className="block text-xs font-bold text-stone-300 mb-1">
              Senha
            </label>
            <input
              id="auth-pass"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
              className="w-full px-3 py-2 rounded bg-stone-950 border-2 border-stone-700 text-sm text-white focus:border-red-400 focus:outline-none"
            />
          </div>

          {notice && (
            <div role="status" className="p-2.5 rounded bg-emerald-950/80 border border-emerald-700 text-xs text-emerald-200 font-semibold">
              {notice}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-2.5 rounded bg-red-950/90 border border-red-500 text-xs text-red-200 font-semibold"
            >
              {error}
            </div>
          )}

          {mode === 'login' && (
            <button type="button" onClick={handlePasswordReset} disabled={busy} className="w-full text-right text-xs font-semibold text-amber-300 hover:text-amber-200 disabled:opacity-60">
              Esqueci minha senha
            </button>
          )}

          <button
            type="submit"
            disabled={busy}
            className="ink-cta w-full cursor-pointer py-2.5 rounded text-sm font-extrabold uppercase tracking-wider text-white disabled:opacity-60"
          >
            {busy
              ? 'Conectando...'
              : mode === 'login'
                ? 'Entrar com Email'
                : 'Criar Conta com Email'}
          </button>
        </form>

        {/* Clean guest/local fallback for offline testing */}
        <div className="mt-4 pt-3 border-t border-stone-700 flex items-center justify-between gap-2">
          <span className="text-[11px] text-stone-400">Sem conta? Entre como visitante online:</span>
          <button
            type="button"
            onClick={handleGuest}
            disabled={busy}
            className="ink-button cursor-pointer flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-bold text-stone-200"
          >
            <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
            Jogar como Visitante Online
          </button>
        </div>
      </div>
    </div>
  );
}
