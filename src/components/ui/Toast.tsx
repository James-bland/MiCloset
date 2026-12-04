import { useEffect } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import './Toast.css';

export interface ToastMessage {
  id: number;
  type: 'success' | 'error';
  text: string;
}

interface ToastProps {
  message: ToastMessage | null;
  onDismiss: () => void;
}

export function Toast({ message, onDismiss }: ToastProps) {
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(onDismiss, 4000);
    return () => window.clearTimeout(timer);
  }, [message, onDismiss]);

  if (!message) return null;

  return (
    <div
      className={`toast-pill toast-${message.type}`}
      role="status"
      aria-live="polite"
    >
      {message.type === 'success' ? (
        <CheckCircle2 size={17} />
      ) : (
        <AlertCircle size={17} />
      )}
      <span>{message.text}</span>
      <button
        type="button"
        className="toast-close"
        aria-label="Cerrar aviso"
        onClick={onDismiss}
      >
        <X size={14} />
      </button>
    </div>
  );
}
