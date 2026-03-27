/**
 * UserProfileContext — shared profile state across the entire app.
 *
 * On first load the profile is initialised from localStorage (if an onboarding
 * was completed) or falls back to mockUserProfile for demo purposes.
 *
 * The Onboarding page calls `setProfile()` to persist the user-entered data.
 * Every other page reads from `useUserProfile()` instead of importing mockUserProfile.
 *
 * TODO: replace localStorage with a real GET /api/profile/:userId call once auth is wired.
 */

import { createContext, useContext, useState, useCallback } from 'react'
import { mockUserProfile } from '../mock/userProfile.js'

const STORAGE_KEY = 'tonealign_profile'

function loadProfile() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return JSON.parse(raw)
  } catch { /* ignore corrupt data */ }
  return { ...mockUserProfile }
}

function persistProfile(profile) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(profile)) } catch { /* noop */ }
}

const Ctx = createContext(null)

export function UserProfileProvider({ children }) {
  const [profile, _setProfile] = useState(loadProfile)

  const setProfile = useCallback((updater) => {
    _setProfile(prev => {
      const next = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater }
      persistProfile(next)
      return next
    })
  }, [])

  return <Ctx.Provider value={{ profile, setProfile }}>{children}</Ctx.Provider>
}

export function useUserProfile() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useUserProfile must be used inside <UserProfileProvider>')
  return ctx
}
