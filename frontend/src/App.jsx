import { RouterProvider } from 'react-router-dom'
import router from './routes/index.jsx'
import { UserProfileProvider } from './context/UserProfileContext.jsx'
import { PassiveSessionProvider } from './context/PassiveSessionContext.jsx'

export default function App() {
  return (
    <UserProfileProvider>
      <PassiveSessionProvider>
        <RouterProvider router={router} />
      </PassiveSessionProvider>
    </UserProfileProvider>
  )
}
