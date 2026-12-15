import { Component, Suspense, type ReactNode } from 'react'

type Props = {
  children: ReactNode
  /** Shown while the code for this part is loading. */
  loading?: ReactNode
  /** Shown if it cannot be loaded, for example offline. The rest of the app keeps working. */
  failed: ReactNode
}

export class LazyBoundary extends Component<Props, { hasFailed: boolean }> {
  override state = { hasFailed: false }

  static getDerivedStateFromError(): { hasFailed: boolean } {
    return { hasFailed: true }
  }

  override render(): ReactNode {
    if (this.state.hasFailed) return this.props.failed
    return <Suspense fallback={this.props.loading ?? null}>{this.props.children}</Suspense>
  }
}
