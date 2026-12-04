import { useEffect, useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { Modal } from '../ui/Modal';
import './PwaStatusBanner.css';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const mediaStandalone = window.matchMedia?.('(display-mode: standalone)').matches;
  const iosStandalone =
    'standalone' in window.navigator &&
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
  return Boolean(mediaStandalone || iosStandalone);
}

function isIosSafari(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
  return isIos && isSafari;
}

const DISMISS_KEY = 'micloset-pwa-install-dismissed';

export function PwaStatusBanner() {
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [installEvent, setInstallEvent] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showIosHint, setShowIosHint] = useState(false);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setInstallEvent(null);
      setShowIosHint(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);

    if (!isStandaloneMode() && isIosSafari()) {
      setShowIosHint(true);
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const dismissBanner = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Ignorar si sessionStorage no está disponible
    }
  };

  const handleInstallClick = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallEvent(null);
    }
  };

  const showInstallPrompt = !dismissed && !isStandaloneMode() && (Boolean(installEvent) || showIosHint);

  return (
    <>
      {isOffline && (
        <div className="pwa-offline-bar" role="status" aria-live="polite">
          <WifiOff size={15} />
          <span>
            Sin conexión a internet. Reconecta para sincronizar tus prendas y
            outfits.
          </span>
        </div>
      )}

      {showInstallPrompt && !isOffline && (
        <div className="pwa-install-pill" role="region" aria-label="Instalar MiCloset">
          <div className="pwa-install-copy">
            <Smartphone size={16} />
            <span>Instala MiCloset en tu pantalla de inicio</span>
          </div>

          <div className="pwa-install-actions">
            {installEvent ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => void handleInstallClick()}
              >
                <Download size={14} />
                Instalar
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setIosGuideOpen(true)}
              >
                <Share size={14} />
                Cómo instalar
              </button>
            )}
            <button
              type="button"
              className="pwa-dismiss-btn"
              aria-label="Ocultar aviso de instalación"
              onClick={dismissBanner}
            >
              <X size={15} />
            </button>
          </div>
        </div>
      )}

      <Modal
        open={iosGuideOpen}
        onClose={() => setIosGuideOpen(false)}
        title="Instalar MiCloset en iPhone o iPad"
        subtitle="Sigue estos 2 pasos desde Safari para abrir MiCloset como app."
        size="sm"
      >
        <ol className="ios-install-steps">
          <li>
            Toca el botón <strong>Compartir</strong> (<Share size={14} className="inline-step-icon" />) en la barra inferior de Safari.
          </li>
          <li>
            Desliza hacia abajo y selecciona{' '}
            <strong>«Agregar a inicio»</strong> (o <em>Add to Home Screen</em>) y
            toca <strong>Agregar</strong>.
          </li>
        </ol>
        <div className="form-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setIosGuideOpen(false)}
          >
            Entendido
          </button>
        </div>
      </Modal>
    </>
  );
}
