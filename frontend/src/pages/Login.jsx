/**
 * Login — default landing page for ToneAlign.
 *
 * Two modes:
 *   - Login:  enter username + password → go to /relief
 *   - Sign Up: enter username + password → go to /onboarding
 *
 * Uses localStorage-based auth (AuthContext) for demo purposes.
 */

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { Waves, LogIn, UserPlus, AlertCircle } from 'lucide-react'
import clsx from 'clsx'

export default function Login() {
  const navigate = useNavigate()
  const { signup, login } = useAuth()

  const [mode, setMode] = useState('login') // 'login' | 'signup'
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)

    if (!username.trim() || !password.trim()) {
      setError('Please fill in both fields')
      return
    }

    if (mode === 'signup') {
      const result = signup(username.trim(), password)
      if (!result.success) {
        setError(result.error)
        return
      }
      // New user → onboarding flow
      navigate('/onboarding')
    } else {
      const result = login(username.trim(), password)
      if (!result.success) {
        setError(result.error)
        return
      }
      // Existing user → main app
      navigate('/app/relief')
    }
  }

  return (
    <div className="min-h-screen bg-surface-900 flex items-center justify-center p-6">
      <div className="w-full max-w-sm flex flex-col gap-8">

        {/* Logo */}
        <div className="flex flex-col items-center gap-3">
          <div className="w-16 h-16 rounded-2xl bg-brand-500 flex items-center justify-center">
            <Waves className="w-8 h-8 text-white" />
          </div>
          <div className="text-center">
            <h1 className="text-2xl font-bold text-white">ToneAlign</h1>
            <p className="text-sm text-gray-500 mt-1">Personalised Tinnitus Relief</p>
          </div>
        </div>

        {/* Mode toggle */}
        <div className="flex bg-surface-800 rounded-xl p-1">
          <button
            onClick={() => { setMode('login'); setError(null) }}
            className={clsx(
              'flex-1 py-2.5 rounded-lg text-sm font-medium transition-colors',
              mode === 'login'
                ? 'bg-brand-500 text-white'
                : 'text-gray-400 hover:text-white',
            )}
          >
            Log In
          </button>
          <button
            onClick={() => { setMode('signup'); setError(null) }}
            className={clsx(
              'flex-1 py-2.5 rounded-lg text-sm font-medium transition-colors',
              mode === 'signup'
                ? 'bg-brand-500 text-white'
                : 'text-gray-400 hover:text-white',
            )}
          >
            Sign Up
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-1.5 block">
              Username
            </label>
            <input
              type="text"
              value={username}
              onChange={e => setUsername(e.target.value)}
              className="input w-full"
              placeholder="Enter your username"
              autoComplete="username"
              autoFocus
            />
          </div>

          <div>
            <label className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-1.5 block">
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              className="input w-full"
              placeholder="Enter your password"
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            />
          </div>

          {error && (
            <div className="flex items-center gap-2 text-sm text-red-400 bg-red-500/10 rounded-xl px-4 py-2.5 border border-red-500/20">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button type="submit" className="btn-primary flex items-center justify-center gap-2 py-3 mt-2">
            {mode === 'login' ? (
              <><LogIn className="w-4 h-4" /> Log In</>
            ) : (
              <><UserPlus className="w-4 h-4" /> Create Account</>
            )}
          </button>
        </form>

        {mode === 'signup' && (
          <p className="text-xs text-gray-600 text-center leading-relaxed">
            After signing up, you'll complete a quick onboarding to set up your
            tinnitus profile, pair your headband, and calibrate your stress baseline.
          </p>
        )}
      </div>
    </div>
  )
}
