import type { ReactNode } from 'react';
import { create } from 'zustand';

export type ToastStatus = 'entering' | 'front' | 'pushing-back' | 'back' | 'pulling-front' | 'exiting';

export interface ToastItem {
  id: string;
  message: string;
  icon?: ReactNode;
  status: ToastStatus;
}

interface ToastStore {
  toasts: ToastItem[];
  show: (message: string, icon?: ReactNode) => void;
  dismiss: (id: string) => void;
}

export const useToastStore = create<ToastStore>((set, get) => ({
  toasts: [],
  show: (message, icon) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const existing = get().toasts.map((t) => ({ ...t, status: 'pushing-back' as ToastStatus }));
    set({ toasts: [...existing.slice(-1), { id, message, icon, status: 'entering' }] });

    setTimeout(() => {
      set((state) => ({
        toasts: state.toasts.map((t) =>
          t.id === id ? { ...t, status: 'front' } : { ...t, status: 'back' },
        ),
      }));
    }, 350);

    setTimeout(() => {
      get().dismiss(id);
    }, 3600);
  },
  dismiss: (id) => {
    set((state) => ({
      toasts: state.toasts.map((t) => (t.id === id ? { ...t, status: 'exiting' } : t)),
    }));
    setTimeout(() => {
      set((state) => ({
        toasts: state.toasts
          .filter((t) => t.id !== id)
          .map((t) => ({ ...t, status: 'pulling-front' as ToastStatus })),
      }));
    }, 350);
  },
}));
