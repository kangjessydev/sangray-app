import { defineStore } from 'pinia';
import { ref } from 'vue';

export type ToastVariant = 'success' | 'copy' | 'error' | 'undo';

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  duration: number;
}

export interface ShowToastOptions {
  variant: ToastVariant;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  duration?: number;
}

export const useToastStore = defineStore('toast', () => {
  const toasts = ref<ToastItem[]>([]);
  const timers = new Map<string, number>();

  function dismiss(id: string) {
    const timer = timers.get(id);
    if (timer) {
      window.clearTimeout(timer);
      timers.delete(id);
    }
    toasts.value = toasts.value.filter((t) => t.id !== id);
  }

  function show(options: ShowToastOptions) {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const defaultDuration = options.variant === 'undo' ? 4500 : options.variant === 'error' ? 3800 : 2800;
    const duration = options.duration ?? defaultDuration;

    // Batasi maksimal 2 toast agar tidak menghalangi area atas layar
    if (toasts.value.length >= 2) {
      const oldest = toasts.value[0];
      if (oldest) dismiss(oldest.id);
    }

    toasts.value.push({
      id,
      variant: options.variant,
      title: options.title,
      description: options.description,
      actionLabel: options.actionLabel,
      onAction: options.onAction,
      duration,
    });

    if (duration > 0) {
      const timer = window.setTimeout(() => {
        dismiss(id);
      }, duration);
      timers.set(id, timer);
    }

    return id;
  }

  function success(title: string, description?: string, actionLabel?: string, onAction?: () => void) {
    return show({ variant: 'success', title, description, actionLabel, onAction });
  }

  function copied(title: string, actionLabel?: string, onAction?: () => void) {
    return show({ variant: 'copy', title, actionLabel, onAction, duration: 2400 });
  }

  function error(title: string, description?: string, actionLabel?: string, onAction?: () => void) {
    return show({ variant: 'error', title, description, actionLabel, onAction });
  }

  function undo(title: string, onAction: () => void, actionLabel = 'Urungkan') {
    return show({ variant: 'undo', title, actionLabel, onAction, duration: 4500 });
  }

  return {
    toasts,
    show,
    dismiss,
    success,
    copied,
    error,
    undo,
  };
});
