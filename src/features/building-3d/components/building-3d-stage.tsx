import { Component, Suspense, lazy, type ReactNode } from 'react'
import type { Building3dViewProps } from './three/building-3d-view'

/**
 * El 3D va en su propio archivo (three.js y React Three Fiber): se descarga solo
 * al abrir este módulo con un navegador que puede dibujarlo.
 */
const Building3dView = lazy(() => import('./three/building-3d-view'))

interface FailureBoundaryProps {
  fallback: ReactNode
  onFailure?: () => void
  children: ReactNode
}

/** Si el 3D no se puede cargar o no arranca (sin WebGL, archivo que no llegó), se ve la vista 2D. */
class FailureBoundary extends Component<FailureBoundaryProps, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch() {
    this.props.onFailure?.()
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

function Loading() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      <p className="text-sm text-text-muted">Cargando la vista 3D...</p>
    </div>
  )
}

export function Building3dStage({ fallback, onFailure, ...props }: Building3dViewProps & { fallback: ReactNode; onFailure?: () => void }) {
  return (
    <FailureBoundary fallback={fallback} onFailure={onFailure}>
      <Suspense fallback={<Loading />}>
        <Building3dView {...props} />
      </Suspense>
    </FailureBoundary>
  )
}
