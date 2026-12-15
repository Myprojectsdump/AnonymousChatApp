import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { useStore } from '../hooks/useStore.ts'
import { toasts } from '../lib/toasts.ts'

export function Toaster() {
  const visible = useStore(toasts)
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(6.5rem+env(safe-area-inset-bottom))] z-50 flex flex-col items-center gap-2 px-4"
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {visible.map((toast) => (
          <motion.div
            key={toast.id}
            layout
            initial={{ opacity: 0, y: 36, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.15 } }}
            transition={{ type: 'spring', stiffness: 520, damping: 30 }}
            className="pointer-events-auto flex max-w-full items-center gap-1 rounded-2xl border border-violet/50 bg-surface-raised py-1 pr-1 pl-4 shadow-xl shadow-black/50"
          >
            <p className="min-w-0 py-2 text-sm wrap-anywhere">{toast.text}</p>
            {toast.action && (
              <button
                type="button"
                onClick={() => {
                  toast.action?.run()
                  toasts.dismiss(toast.id)
                }}
                className="min-h-11 shrink-0 rounded-xl px-3 text-sm font-semibold text-cyan hover:bg-line-strong"
              >
                {toast.action.label}
              </button>
            )}
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => toasts.dismiss(toast.id)}
              className="btn-icon"
            >
              <X aria-hidden className="size-4" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
