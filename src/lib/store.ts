/** Minimal observable state, shaped for React's useSyncExternalStore. */
export class Store<State> {
  #state: State
  readonly #listeners = new Set<() => void>()

  constructor(initial: State) {
    this.#state = initial
  }

  readonly getSnapshot = (): State => this.#state

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener)
    return () => {
      this.#listeners.delete(listener)
    }
  }

  protected setState(next: State): void {
    this.#state = next
    for (const listener of this.#listeners) listener()
  }
}
