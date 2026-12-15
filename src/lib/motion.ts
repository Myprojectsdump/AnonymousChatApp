/** Spring curves for animations started from code. The curves themselves live in index.css. */

export function prefersCalm(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** The same curves as in the stylesheet, so that everything in the app moves alike. */
export function springCurve(name: '--spring' | '--spring-firm'): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || 'ease-out'
}

/**
 * Plays a dialog's way out. React has already removed the real one, so a copy that nobody can
 * touch, focus or hear leaves the screen in its place.
 */
export function playDialogExit(dialog: HTMLDialogElement, scrollTop: number): void {
  if (prefersCalm() || typeof dialog.showPopover !== 'function') return
  const ghost = dialog.cloneNode(true)
  if (!(ghost instanceof HTMLDialogElement)) return
  ghost.removeAttribute('open')
  ghost.removeAttribute('aria-labelledby')
  for (const element of ghost.querySelectorAll('[id], [name]')) {
    element.removeAttribute('id')
    element.removeAttribute('name')
  }
  ghost.setAttribute('aria-hidden', 'true')
  ghost.inert = true
  ghost.popover = 'manual'
  ghost.classList.remove('sheet-in', 'modal-in')
  ghost.classList.add('dialog-out')
  document.body.append(ghost)
  ghost.showPopover()
  ghost.scrollTop = scrollTop
  const remove = () => ghost.remove()
  ghost.addEventListener('animationend', (event) => event.target === ghost && remove())
  setTimeout(remove, 400) // In case the animation never runs, such as in a hidden tab.
}
