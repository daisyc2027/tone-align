import { createBrowserRouter, Navigate } from 'react-router-dom'
import AppLayout from '../layout/AppLayout.jsx'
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
    // Full-screen onboarding — no sidebar layout
    path: '/onboarding',
    element: <Onboarding />,
  },
  {
    // All other pages use the sidebar layout
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: <Navigate to="/relief" replace /> },
      { path: 'relief',   element: <PassiveRelief /> },

      // Training — dashboard at /training, games at sub-routes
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
