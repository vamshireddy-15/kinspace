import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { springSnappy } from '@/lib/motion';

type ToastKind = 'info' | 'success' | 'error';
type ToastItem = { id: number; kind: ToastKind; title: string; description?: string };

const ToastContext = createContext<{
  notify: (toast: Omit<ToastItem, 'id'>) => void;
} | null>(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('ToastProvider missing');
  return ctx;
}

const iconFor = {
  info: Info,
  success: CircleCheck,
  error: CircleAlert,
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const reduced = useReducedMotion();

  const dismiss = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setItems((current) => [...current.slice(-2), { ...toast, id }]);
      window.setTimeout(() => dismiss(id), 4200);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div className="ks-toast-region" aria-live="polite" aria-relevant="additions text">
        <AnimatePresence initial={false}>
          {items.map((item) => {
            const Icon = iconFor[item.kind];
            return (
              <motion.div
                key={item.id}
                layout
                className={`ks-toast ks-toast-${item.kind}`}
                initial={reduced ? false : { opacity: 0, y: 18, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.96 }}
                transition={reduced ? { duration: 0 } : springSnappy}
              >
                <span className="ks-toast-icon" aria-hidden="true">
                  <Icon size={16} strokeWidth={2.2} />
                </span>
                <div className="ks-toast-body">
                  <strong>{item.title}</strong>
                  {item.description && <p>{item.description}</p>}
                </div>
                <button
                  type="button"
                  className="ks-toast-close"
                  aria-label="Dismiss notification"
                  onClick={() => dismiss(item.id)}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
