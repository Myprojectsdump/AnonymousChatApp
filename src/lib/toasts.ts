import { Store } from './store.ts'

export type Toast = {
  id: number
  text: string
  action?: { label: string; run: () => void }
}

const PLAIN_MS = 4_000
/** Long enough to read and to reach the button. */
const WITH_ACTION_MS = 9_000
const MAX_VISIBLE = 3

class ToastStore extends Store<readonly Toast[]> {
  #nextId = 1

  constructor() {
    super([])
  }

  show(text: string, action?: Toast['action']): void {
    const id = this.#nextId++
    const toast: Toast = action ? { id, text, action } : { id, text }
    // Repeating the same text replaces the older one.
    const others = this.getSnapshot().filter((item) => item.text !== text)
    this.setState([...others, toast].slice(-MAX_VISIBLE))
    setTimeout(() => this.dismiss(id), action ? WITH_ACTION_MS : PLAIN_MS)
  }

  readonly dismiss = (id: number): void => {
    const next = this.getSnapshot().filter((toast) => toast.id !== id)
    if (next.length !== this.getSnapshot().length) this.setState(next)
  }
}

export const toasts = new ToastStore()
