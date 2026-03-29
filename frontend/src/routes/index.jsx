import { createBrowserRouter, Navigate } from 'react-router-dom'
import AppLayout from '../layout/AppLayout.jsx'
import AuthGuard from '../components/AuthGuard.jsx'
import Login from '../pages/Login.jsx'
import Onboarding from '../pages/Onboarding.jsx'
import PassiveRelief from '../pages/PassiveRelief.jsx'
import TrainingDashboard from '../pages/TrainingMode.jsx'
import FrequencyDiscrimination from '../pages/games/FrequencyDiscrimination.jsx'
import ReactionTime from '../pages/games/ReactionTime.jsx'
import ToneMemory from '../pages/games/ToneMemory.jsx'
import SessionSummary from '../pages/SessionSummary.jsx'
import Profile from '../pages/Profile.jsx'
import DevicePairing from '../pages/DevicePairing.jsx'

const router = createBrowserRouter([
  {
    // Default — redirect to login
    index: true,
    path: '/',
    element: <Navigate to="/login" replace />,
  },
  {
    path: '/login',
    element: <Login />,
  },
  {
    path: '/onboarding',
    element: <AuthGuard><Onboarding /></AuthGuard>,
  },
  {
    // All app pages — require auth
    path: '/app',
    element: <AuthGuard><AppLayout /></AuthGuard>,
    children: [
      { index: true, element: <Navigate to="/app/relief" replace /> },
      { path: 'relief',   element: <PassiveRelief /> },

      {
        path: 'training',
        children: [
          { index: true,           element: <TrainingDashboard /> },
          { path: 'frequency',     element: <FrequencyDiscrimination /> },
          { path: 'reaction',      element: <ReactionTime /> },
          { path: 'memory',        element: <ToneMemory /> },
        ],
      },

      { path: 'summary',  element: <SessionSummary /> },
      { path: 'profile',  element: <Profile /> },
      { path: 'device',   element: <DevicePairing /> },
    ],
  },
])

export default router
