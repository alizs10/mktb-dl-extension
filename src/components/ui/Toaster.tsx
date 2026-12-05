import { createPortal } from 'react-dom';
import { useToastStore, type ToastStatus } from '@/stores/useToastStore';
import { BetterTypography } from '../common/BetterTypography';

export default function Toaster() {
  const toasts = useToastStore((s) => s.toasts);
  if (toasts.length === 0) return null;

  const getAnimation = (status: ToastStatus) => {
    switch (status) {
      case 'entering':
        return 'toast-slide-in 0.45s cubic-bezier(0.22, 1, 0.36, 1) forwards';
      case 'pushing-back':
        return 'toast-push-back 0.5s cubic-bezier(0.4, 0, 0.2, 1) forwards';
      case 'pulling-front':
        return 'toast-pull-front 0.45s cubic-bezier(0.22, 1, 0.36, 1) forwards';
      case 'exiting':
        return 'toast-slide-out 0.35s cubic-bezier(0.4, 0, 1, 1) forwards';
      default:
        return undefined;
    }
  };

  const getTransform = (status: ToastStatus) => {
    if (status === 'front') return 'translateX(0) translateY(0) scale(1)';
    if (status === 'back') return 'translateX(14px) translateY(0) scale(0.85)';
    return undefined;
  };

  const getZIndex = (status: ToastStatus) => {
    if (status === 'front' || status === 'entering' || status === 'pulling-front') return 'z-20';
    if (status === 'back' || status === 'pushing-back') return 'z-10';
    return 'z-0';
  };

  return createPortal(
    <div className="fixed inset-0 isolate overflow-x-clip z-9999 pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`absolute bottom-20 right-3 ${getZIndex(t.status)}`}
          style={{
            transform: getTransform(t.status),
            animation: getAnimation(t.status),
            willChange: 'transform, opacity',
          }}
        >
          <div className="liquid-glass-sm flex items-center gap-2 rounded-3xl px-3.5 py-2 min-h-10 text-foreground pointer-events-auto max-w-[calc(100vw-1.5rem)]">
            {t.icon && <span className="size-4 shrink-0 flex items-center justify-center">{t.icon}</span>}
            <BetterTypography variant="xs" weight="medium" className="flex-1">
              {t.message}
            </BetterTypography>
          </div>
        </div>
      ))}
    </div>,
    document.body,
  );
}
