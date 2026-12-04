import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Delete,
  Loader2,
  Lock,
  Shirt,
  UserPlus,
  Users,
} from 'lucide-react';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { useAuth } from '../../context/AuthContext';
import { AVATAR_COLORS, getInitials } from '../../lib/pinAuth';
import { loadRoomHubConfig } from '../../services/roomHubService';
import type { PublicProfile } from '../../types/domain';
import './WelcomePage.css';

type AuthMode = 'select' | 'create';
type CreatePinStep = 'pin' | 'confirm';

const PIN_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];

export function WelcomePage() {
  const navigate = useNavigate();
  const {
    profile: activeProfile,
    publicProfiles,
    isLoadingProfiles,
    isConfigured,
    createProfile,
    signInWithPin,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>('select');
  const [hasInitializedMode, setHasInitializedMode] = useState(false);

  // Estado de "Seleccionar perfil"
  const [selectedProfile, setSelectedProfile] = useState<PublicProfile | null>(null);
  const [loginPin, setLoginPin] = useState('');

  // Estado de "Crear perfil"
  const [displayName, setDisplayName] = useState('');
  const [avatarColor, setAvatarColor] = useState<string>(AVATAR_COLORS[0]);
  const [createPinStep, setCreatePinStep] = useState<CreatePinStep>('pin');
  const [createPin, setCreatePin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');

  // Estados de carga / error / animación
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [shakeDots, setShakeDots] = useState(false);

  // Si aún no existe ningún perfil registrado, mostrar directamente "Crear perfil"
  useEffect(() => {
    if (!isLoadingProfiles && !hasInitializedMode) {
      if (publicProfiles.length === 0) {
        setMode('create');
      }
      setHasInitializedMode(true);
    }
  }, [isLoadingProfiles, hasInitializedMode, publicProfiles.length]);

  const triggerShake = () => {
    setShakeDots(true);
    window.setTimeout(() => setShakeDots(false), 420);
  };

  const resetMessages = () => {
    setErrorMessage(null);
  };

  const handleModeChange = (nextMode: AuthMode) => {
    setMode(nextMode);
    setSelectedProfile(null);
    setLoginPin('');
    setCreatePin('');
    setConfirmPin('');
    setCreatePinStep('pin');
    resetMessages();
  };

  const submitLogin = useCallback(
    async (targetProfile: PublicProfile, pinValue: string) => {
      setIsSubmitting(true);
      setErrorMessage(null);
      const result = await signInWithPin(targetProfile.slug, pinValue);
      setIsSubmitting(false);

      if (result.error) {
        setErrorMessage(result.error);
        setLoginPin('');
        triggerShake();
        return;
      }

      const destination = loadRoomHubConfig().defaultToHubOnThisDevice
        ? '/hub'
        : '/';
      navigate(destination, { replace: true });
    },
    [navigate, signInWithPin]
  );

  const submitCreate = useCallback(
    async (finalPin: string, finalConfirmPin: string) => {
      setIsSubmitting(true);
      setErrorMessage(null);

      const result = await createProfile({
        displayName,
        pin: finalPin,
        confirmPin: finalConfirmPin,
        avatarColor,
      });

      setIsSubmitting(false);

      if (result.error) {
        setErrorMessage(result.error);
        if (finalPin !== finalConfirmPin) {
          setConfirmPin('');
          triggerShake();
        }
        return;
      }

      const destination = loadRoomHubConfig().defaultToHubOnThisDevice
        ? '/hub'
        : '/';
      navigate(destination, { replace: true });
    },
    [avatarColor, createProfile, displayName, navigate]
  );

  const handleKeypadPress = useCallback(
    (key: string) => {
      if (isSubmitting || key === '') return;
      setErrorMessage(null);

      if (mode === 'select' && selectedProfile) {
        if (key === 'del') {
          setLoginPin((prev) => prev.slice(0, -1));
          return;
        }
        if (loginPin.length >= 4) return;
        const nextPin = loginPin + key;
        setLoginPin(nextPin);
        if (nextPin.length === 4) {
          void submitLogin(selectedProfile, nextPin);
        }
        return;
      }

      if (mode === 'create') {
        if (createPinStep === 'pin') {
          if (key === 'del') {
            setCreatePin((prev) => prev.slice(0, -1));
            return;
          }
          if (createPin.length >= 4) return;
          const nextPin = createPin + key;
          setCreatePin(nextPin);
          if (nextPin.length === 4) {
            setCreatePinStep('confirm');
          }
        } else {
          if (key === 'del') {
            if (confirmPin.length === 0) {
              setCreatePinStep('pin');
              setCreatePin((prev) => prev.slice(0, -1));
            } else {
              setConfirmPin((prev) => prev.slice(0, -1));
            }
            return;
          }
          if (confirmPin.length >= 4) return;
          const nextConfirm = confirmPin + key;
          setConfirmPin(nextConfirm);
          if (nextConfirm.length === 4) {
            if (displayName.trim().length < 2) {
              setErrorMessage('Escribe tu nombre antes de continuar.');
              return;
            }
            if (nextConfirm !== createPin) {
              setErrorMessage('Los PIN no coinciden. Vuelve a confirmar tu PIN.');
              setConfirmPin('');
              triggerShake();
              return;
            }
            void submitCreate(createPin, nextConfirm);
          }
        }
      }
    },
    [
      confirmPin,
      createPin,
      createPinStep,
      displayName,
      isSubmitting,
      loginPin,
      mode,
      selectedProfile,
      submitCreate,
      submitLogin,
    ]
  );

  // Soporte de teclado físico (0-9 y Backspace) cuando no se está escribiendo en el input de nombre
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if (mode === 'select' && !selectedProfile) return;

      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault();
        handleKeypadPress(event.key);
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        handleKeypadPress('del');
      } else if (event.key === 'Escape' && selectedProfile) {
        setSelectedProfile(null);
        setLoginPin('');
        resetMessages();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeypadPress, mode, selectedProfile]);

  const currentPinLength =
    mode === 'select'
      ? loginPin.length
      : createPinStep === 'pin'
        ? createPin.length
        : confirmPin.length;

  return (
    <main className="welcome-shell">
      <section className="welcome-card surface-card" aria-label="Acceso a MiCloset">
        {activeProfile && (
          <div className="welcome-top-action">
            <button
              type="button"
              className="back-link-btn"
              onClick={() => navigate('/')}
            >
              <ArrowLeft size={16} />
              Volver al clóset de {activeProfile.display_name}
            </button>
          </div>
        )}

        <header className="welcome-header">
          <div className="welcome-logo" aria-hidden="true">
            <Shirt size={24} strokeWidth={1.9} />
          </div>
          <h1>MiCloset</h1>
          <p>
            Clóset digital multiusuario. Cada perfil cuenta con información privada e
            independiente protegida por PIN.
          </p>
        </header>

        {!isConfigured && (
          <div className="welcome-alert welcome-alert-error" role="alert">
            <AlertCircle size={18} />
            <span>
              Supabase no está configurado en este entorno. Revisa{' '}
              <code>.env.local</code> o los Secrets de GitHub Actions.
            </span>
          </div>
        )}

        <div className="welcome-mode-switch">
          <SegmentedControl
            ariaLabel="Modo de acceso"
            value={mode}
            onChange={handleModeChange}
            options={[
              { value: 'select', label: 'Seleccionar perfil' },
              { value: 'create', label: 'Crear perfil' },
            ]}
          />
        </div>

        {errorMessage && (
          <div className="welcome-alert welcome-alert-error" role="alert">
            <AlertCircle size={18} />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* ===== MODO 1: SELECCIONAR PERFIL EXISTENTE ===== */}
        {mode === 'select' && (
          <div className="welcome-body">
            {isLoadingProfiles ? (
              <div className="profiles-loading">
                <Loader2 size={22} className="spin" />
                <span>Cargando perfiles...</span>
              </div>
            ) : publicProfiles.length === 0 ? (
              <div className="profiles-empty">
                <Users size={24} />
                <strong>Todavía no hay perfiles creados</strong>
                <p>Crea tu primer perfil con nombre y PIN de 4 dígitos para comenzar.</p>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => handleModeChange('create')}
                >
                  <UserPlus size={15} />
                  Crear mi primer perfil
                </button>
              </div>
            ) : !selectedProfile ? (
              <div className="profiles-grid" role="list" aria-label="Perfiles registrados">
                {publicProfiles.map((item) => {
                  const isCurrent = activeProfile?.slug === item.slug;
                  return (
                    <button
                      key={item.slug}
                      type="button"
                      className={`profile-tile ${isCurrent ? 'is-current' : ''}`}
                      onClick={() => {
                        setSelectedProfile(item);
                        setLoginPin('');
                        resetMessages();
                      }}
                    >
                      <span
                        className="profile-tile-avatar"
                        style={{ backgroundColor: item.avatar_color }}
                      >
                        {getInitials(item.display_name)}
                      </span>
                      <span className="profile-tile-name">{item.display_name}</span>
                      {isCurrent && <span className="profile-tile-badge">Activo</span>}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="pin-unlock-view">
                <div className="selected-profile-banner">
                  <button
                    type="button"
                    className="back-link-btn"
                    onClick={() => {
                      setSelectedProfile(null);
                      setLoginPin('');
                      resetMessages();
                    }}
                    disabled={isSubmitting}
                  >
                    <ArrowLeft size={15} />
                    Cambiar
                  </button>
                  <div className="selected-profile-chip">
                    <span
                      className="profile-chip-dot"
                      style={{ backgroundColor: selectedProfile.avatar_color }}
                    >
                      {getInitials(selectedProfile.display_name)}
                    </span>
                    <strong>{selectedProfile.display_name}</strong>
                  </div>
                </div>

                <div className="pin-section">
                  <div className="pin-label">
                    {isSubmitting ? (
                      <>
                        <Loader2 size={14} className="spin" />
                        <span>Verificando PIN...</span>
                      </>
                    ) : (
                      <>
                        <Lock size={14} />
                        <span>Introduce tu PIN de 4 dígitos</span>
                      </>
                    )}
                  </div>

                  <div
                    className={`pin-dots ${shakeDots ? 'is-shaking' : ''}`}
                    aria-label={`${currentPinLength} de 4 dígitos ingresados`}
                  >
                    {[0, 1, 2, 3].map((slot) => (
                      <span
                        key={slot}
                        className={`pin-dot ${slot < currentPinLength ? 'is-filled' : ''}`}
                      />
                    ))}
                  </div>

                  <div className="pin-keypad" role="group" aria-label="Teclado numérico de PIN">
                    {PIN_KEYS.map((key, idx) => {
                      if (key === '') return <span key={`empty-${idx}`} aria-hidden="true" />;
                      if (key === 'del') {
                        return (
                          <button
                            key="del"
                            type="button"
                            className="pin-key pin-key-action"
                            aria-label="Borrar último dígito"
                            disabled={isSubmitting}
                            onClick={() => handleKeypadPress('del')}
                          >
                            <Delete size={19} />
                          </button>
                        );
                      }
                      return (
                        <button
                          key={key}
                          type="button"
                          className="pin-key"
                          disabled={isSubmitting}
                          onClick={() => handleKeypadPress(key)}
                        >
                          {key}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ===== MODO 2: CREAR NUEVO PERFIL ===== */}
        {mode === 'create' && (
          <div className="welcome-body">
            <div className="create-profile-fields">
              <div className="welcome-field">
                <label htmlFor="profile-name-input">
                  <UserPlus size={15} />
                  Nombre del usuario
                </label>
                <input
                  id="profile-name-input"
                  type="text"
                  value={displayName}
                  onChange={(e) => {
                    setDisplayName(e.target.value);
                    resetMessages();
                  }}
                  placeholder="Ej. Miguel, Ana, Sofía..."
                  maxLength={40}
                  autoComplete="name"
                  disabled={isSubmitting}
                />
              </div>

              <div className="avatar-picker-row">
                <span className="avatar-picker-label">Color de perfil</span>
                <div className="avatar-swatches" role="radiogroup" aria-label="Color de avatar">
                  {AVATAR_COLORS.map((hex) => {
                    const selected = avatarColor === hex;
                    return (
                      <button
                        key={hex}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        aria-label={`Color ${hex}`}
                        className={`avatar-swatch ${selected ? 'is-selected' : ''}`}
                        style={{ backgroundColor: hex }}
                        disabled={isSubmitting}
                        onClick={() => setAvatarColor(hex)}
                      >
                        {selected && <Check size={14} strokeWidth={2.6} />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="pin-section">
              <div className="pin-step-header">
                <div className="pin-label">
                  {isSubmitting ? (
                    <>
                      <Loader2 size={14} className="spin" />
                      <span>Creando perfil seguro...</span>
                    </>
                  ) : (
                    <>
                      <Lock size={14} />
                      <span>
                        {createPinStep === 'pin'
                          ? 'Paso 1: Elige un PIN de 4 dígitos'
                          : 'Paso 2: Confirma tu PIN de 4 dígitos'}
                      </span>
                    </>
                  )}
                </div>
                {createPinStep === 'confirm' && !isSubmitting && (
                  <button
                    type="button"
                    className="pin-reset-link"
                    onClick={() => {
                      setCreatePinStep('pin');
                      setCreatePin('');
                      setConfirmPin('');
                      resetMessages();
                    }}
                  >
                    Cambiar PIN
                  </button>
                )}
              </div>

              <div
                className={`pin-dots ${shakeDots ? 'is-shaking' : ''}`}
                aria-label={`${currentPinLength} de 4 dígitos ingresados`}
              >
                {[0, 1, 2, 3].map((slot) => (
                  <span
                    key={slot}
                    className={`pin-dot ${slot < currentPinLength ? 'is-filled' : ''}`}
                  />
                ))}
              </div>

              <div className="pin-keypad" role="group" aria-label="Teclado numérico de PIN">
                {PIN_KEYS.map((key, idx) => {
                  if (key === '') return <span key={`empty-${idx}`} aria-hidden="true" />;
                  if (key === 'del') {
                    return (
                      <button
                        key="del"
                        type="button"
                        className="pin-key pin-key-action"
                        aria-label="Borrar último dígito"
                        disabled={isSubmitting}
                        onClick={() => handleKeypadPress('del')}
                      >
                        <Delete size={19} />
                      </button>
                    );
                  }
                  return (
                    <button
                      key={key}
                      type="button"
                      className="pin-key"
                      disabled={isSubmitting}
                      onClick={() => handleKeypadPress(key)}
                    >
                      {key}
                    </button>
                  );
                })}
              </div>

              {createPinStep === 'confirm' && confirmPin.length === 4 && (
                <button
                  type="button"
                  className="btn btn-primary welcome-continue"
                  disabled={isSubmitting}
                  onClick={() => void submitCreate(createPin, confirmPin)}
                >
                  {isSubmitting ? 'Creando perfil...' : 'Crear perfil y entrar'}
                </button>
              )}
            </div>
          </div>
        )}

        <footer className="welcome-footer">
          <p className="welcome-hint">
            Tu PIN se protege mediante derivación PBKDF2-SHA256 y autenticación segura de
            Supabase; nunca se guarda en texto plano.
          </p>
        </footer>
      </section>
    </main>
  );
}
