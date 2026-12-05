import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Shirt,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { loadRoomHubConfig } from '../../services/roomHubService';
import './WelcomePage.css';

const MAX_ATTEMPTS_BEFORE_COOLDOWN = 5;
const COOLDOWN_SECONDS = 30;

export function WelcomePage() {
  const navigate = useNavigate();
  const { isConfigured, signInWithEmail } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isSubmitting || cooldownSeconds > 0) return;

    setErrorMessage(null);
    setIsSubmitting(true);

    const result = await signInWithEmail(email, password);
    setIsSubmitting(false);

    if (result.error) {
      const nextFails = failedAttempts + 1;
      setFailedAttempts(nextFails);
      if (nextFails >= MAX_ATTEMPTS_BEFORE_COOLDOWN) {
        setCooldownSeconds(COOLDOWN_SECONDS);
        setFailedAttempts(0);
        setErrorMessage(
          `Demasiados intentos fallidos. Espera ${COOLDOWN_SECONDS} segundos para volver a intentar.`
        );
      } else {
        setErrorMessage(result.error);
      }
      return;
    }

    setFailedAttempts(0);
    const destination = loadRoomHubConfig().defaultToHubOnThisDevice
      ? '/hub'
      : '/';
    navigate(destination, { replace: true });
  };

  return (
    <main className="welcome-shell">
      <section
        className="welcome-card surface-card"
        aria-label="Inicio de sesión privado en MiCloset"
      >
        <header className="welcome-header">
          <div className="welcome-logo" aria-hidden="true">
            <Shirt size={24} strokeWidth={1.9} />
          </div>
          <h1>MiCloset</h1>
          <p>Acceso privado. Inicia sesión con tu correo y contraseña autorizados.</p>
        </header>

        {!isConfigured && (
          <div className="welcome-alert welcome-alert-error" role="alert">
            <AlertCircle size={18} />
            <span>
              Supabase no está configurado en este entorno. Revisa tus variables de
              entorno.
            </span>
          </div>
        )}

        {errorMessage && (
          <div className="welcome-alert welcome-alert-error" role="alert">
            <AlertCircle size={18} />
            <span>{errorMessage}</span>
          </div>
        )}

        <form className="login-form" onSubmit={(e) => void handleSubmit(e)}>
          <div className="welcome-field">
            <label htmlFor="login-email">
              <Mail size={15} />
              Correo electrónico
            </label>
            <input
              id="login-email"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setErrorMessage(null);
              }}
              placeholder="tu-correo@gmail.com"
              autoComplete="email"
              required
              disabled={isSubmitting || cooldownSeconds > 0}
            />
          </div>

          <div className="welcome-field">
            <label htmlFor="login-password">
              <Lock size={15} />
              Contraseña
            </label>
            <div className="password-input-wrap">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setErrorMessage(null);
                }}
                placeholder="Tu contraseña"
                autoComplete="current-password"
                required
                disabled={isSubmitting || cooldownSeconds > 0}
              />
              <button
                type="button"
                className="password-toggle-btn"
                aria-label={
                  showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'
                }
                onClick={() => setShowPassword((prev) => !prev)}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary welcome-continue"
            disabled={isSubmitting || cooldownSeconds > 0 || !isConfigured}
          >
            {isSubmitting ? (
              <>
                <Loader2 size={16} className="spin" />
                Verificando acceso...
              </>
            ) : cooldownSeconds > 0 ? (
              `Bloqueado (${cooldownSeconds}s)`
            ) : (
              'Iniciar sesión'
            )}
          </button>
        </form>

        <footer className="welcome-footer">
          <p className="welcome-hint">
            <ShieldCheck size={14} className="inline-shield" />
            Acceso exclusivo protegido con Supabase Auth, políticas RLS y
            almacenamiento privado. El registro público está desactivado.
          </p>
        </footer>
      </section>
    </main>
  );
}
