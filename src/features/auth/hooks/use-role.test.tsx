import { renderHook, act } from '@testing-library/react'
import { describe, it, expect, beforeEach } from 'vitest'
import { useRole } from './use-role'

describe('useRole', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('empieza sin perfil cuando no hay nada guardado', () => {
    const { result } = renderHook(() => useRole())
    expect(result.current.role).toBeNull()
  })

  it('lee el perfil guardado en localStorage', () => {
    localStorage.setItem('zeia-role', 'especialista')
    const { result } = renderHook(() => useRole())
    expect(result.current.role).toBe('especialista')
  })

  it('ignora un valor guardado que no es un perfil', () => {
    localStorage.setItem('zeia-role', 'otro')
    const { result } = renderHook(() => useRole())
    expect(result.current.role).toBeNull()
  })

  it('guarda el perfil elegido', () => {
    const { result } = renderHook(() => useRole())

    act(() => {
      result.current.setRole('gerencia')
    })

    expect(result.current.role).toBe('gerencia')
    expect(localStorage.getItem('zeia-role')).toBe('gerencia')
  })
})
