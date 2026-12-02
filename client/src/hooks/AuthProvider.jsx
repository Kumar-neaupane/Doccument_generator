import { useCallback, useEffect, useMemo, useState } from 'react'
import { AuthContext } from './authContext'
import { authService, extractUser } from '../services/authService'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [isRestoring, setIsRestoring] = useState(true)

  useEffect(() => {
    let active = true

    async function restoreSession() {
      try {
        const data = await authService.me()
        if (active) setUser(extractUser(data))
      } catch {
        if (active) setUser(null)
      } finally {
        if (active) setIsRestoring(false)
      }
    }

    restoreSession()
    return () => {
      active = false
    }
  }, [])

  const login = useCallback(async (credentials) => {
    const data = await authService.login(credentials)
    let nextUser = extractUser(data)

    if (!nextUser) {
      const session = await authService.me()
      nextUser = extractUser(session)
    }

    if (!nextUser) {
      const error = new Error('We could not verify your session. Please try again.')
      error.code = 'UNVERIFIED_SESSION'
      throw error
    }

    setUser(nextUser)
    return nextUser
  }, [])

  const register = useCallback((payload) => authService.register(payload), [])

  const logout = useCallback(async () => {
    try {
      await authService.logout()
    } catch {
      setUser(null)
      return
    }
    setUser(null)
  }, [])

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading: isRestoring,
      login,
      register,
      logout,
    }),
    [user, isRestoring, login, register, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export default AuthProvider
