import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Delete, Lock, Shirt, UserPlus, Users } from 'lucide-react';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import './WelcomePage.css';

type AuthMode = 'select' | 'create';

const PIN_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];

export function WelcomePage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<AuthMode>('select');
  const [profileName, setProfileName] = useState('');
  const [pin, setPin] = useState('');

  const handleDigitPress = (digit: string) => {
    if (digit === 'del') {
      setPin((prev) => prev.slice(0, -1));
      return;
    }
    if (digit === '' || pin.length >= 4) return;
    setPin((prev) => prev + digit);
  };

  return (
    <main className="welcome-shell">
      <section className="welcome-card surface-card" aria-label="Bienvenida MiCloset">
        <header className="welcome-header">
          <div className="welcome-logo" aria-hidden="true">
            <Shirt size={24} strokeWidth={1.9} />
          </div>
          <h1>Bienvenido a MiCloset</h1>
          <p>
            Clóset digital multiusuario con perfiles independientes y protección mediante
            PIN seguro de 4 dígitos.
          </p>
        </header>

        <div className="welcome-mode-switch">
          <SegmentedControl
            ariaLabel="Modo de acceso"
            value={mode}
            onChange={(next) => {
              setMode(next);
              setPin('');
            }}
            options={[
              { value: 'select', label: 'Seleccionar perfil' },
              { value: 'create', label: 'Crear perfil' },
            ]}
          />
        </div>

        <div className="welcome-body">
          {mode === 'select' ? (
            <div className="welcome-notice">
              <Users size={20} />
              <div>
                <strong>Perfiles disponibles (Etapa 3)</strong>
                <p>
                  En la siguiente etapa conectaremos Supabase Auth y políticas RLS para
                  listar perfiles reales y proteger cada PIN con hash seguro.
                </p>
              </div>
            </div>
          ) : (
            <div className="welcome-field">
              <label htmlFor="profile-name-input">
                <UserPlus size={15} />
                Nombre del perfil
              </label>
              <input
                id="profile-name-input"
                type="text"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                placeholder="Ej. Miguel"
                maxLength={32}
                autoComplete="name"
              />
            </div>
          )}

          {/* Indicador y teclado numérico de PIN de 4 dígitos */}
          <div className="pin-section">
            <div className="pin-label">
              <Lock size={14} />
              <span>PIN de 4 dígitos</span>
            </div>

            <div className="pin-dots" aria-label={`${pin.length} de 4 dígitos ingresados`}>
              {[0, 1, 2, 3].map((slot) => (
                <span
                  key={slot}
                  className={`pin-dot ${slot < pin.length ? 'is-filled' : ''}`}
                />
              ))}
            </div>

            <div className="pin-keypad" role="group" aria-label="Teclado numérico de PIN">
              {PIN_DIGITS.map((key, idx) => {
                if (key === '') {
                  return <span key={`empty-${idx}`} aria-hidden="true" />;
                }
                if (key === 'del') {
                  return (
                    <button
                      key="del"
                      type="button"
                      className="pin-key pin-key-action"
                      aria-label="Borrar último dígito"
                      onClick={() => handleDigitPress('del')}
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
                    onClick={() => handleDigitPress(key)}
                  >
                    {key}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <footer className="welcome-footer">
          <button
            type="button"
            className="btn btn-primary welcome-continue"
            onClick={() => navigate('/')}
          >
            Explorar pantallas (Etapa 2)
            <ArrowRight size={16} />
          </button>
          <p className="welcome-hint">
            La creación de cuentas y validación segura de PIN en Supabase se activará en
            la Etapa 3.
          </p>
        </footer>
      </section>
    </main>
  );
}
