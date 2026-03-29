/**
 * AuthContext — simple localStorage-based auth for demo purposes.
 *
 * Stores registered users in localStorage. On login, loads the user's
 * profile into UserProfileContext. On signup, redirects to onboarding.
 *
 * TODO: replace with real JWT auth once the backend has auth endpoints.
 */

import { createContext, useContext, useState, useCallback } from 'react'

const AUTH_STORAGE_KEY = 'tonealign_auth'
const USERS_STORAGE_KEY = 'tonealign_users'

function loadAuth() {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch { return null }
}

function loadUsers() {
  try {
    const raw = localStorage.getItem(USERS_STORAGE_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch { return {} }
}

const Ctx = createContext(null)

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(loadAuth)

  const signup = useCallback((username, password) => {
    const users = loadUsers()
    if (users[username]) {
      return { success: false, error: 'Username already exists' }
    }
    users[username] = { username, password, createdAt: new Date().toISOString() }
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users))
    const auth = { username, loggedInAt: new Date().toISOString() }
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(auth))
    setCurrentUser(auth)
    return { success: true, isNewUser: true }
  }, [])

  const login = useCallback((username, password) => {
    const users = loadUsers()
    const user = users[username]
    if (!user) return { success: false, error: 'User not found' }
    if (user.password !== password) return { success: false, error: 'Incorrect password' }
    const auth = { username, loggedInAt: new Date().toISOString() }
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(auth))
    setCurrentUser(auth)
    return { success: true, isNewUser: false }
  }, [])

  const logout = useCallback(() => {
    localStorage.removeItem(AUTH_STORAGE_KEY)
    localStorage.removeItem('tonealign_profile')
    setCurrentUser(null)
  }, [])

  return (
    <Ctx.Provider value={{ currentUser, signup, login, logout }}>
      {children}
    </Ctx.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useAuth must be inside <AuthProvider>')
  return ctx
}
