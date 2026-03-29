import { RouterProvider } from 'react-router-dom'
import router from './routes/index.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import { UserProfileProvider } from './context/UserProfileContext.jsx'
import { PassiveSessionProvider } from './context/PassiveSessionContext.jsx'

export default function App() {
  return (
    <AuthProvider>
      <UserProfileProvider>
        <PassiveSessionProvider>
          <RouterProvider router={router} />
        </PassiveSessionProvider>
      </UserProfileProvider>
    </AuthProvider>
  )
}
