import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { SessionLayout } from './pages/auth/SessionLayout'
import './styles/accounts.css'
import { Landing } from './pages/Landing'
import { RoleBoundary } from './pages/auth/RoleBoundary'
import { authRoutes } from './pages/auth/routes'
import { restaurantRoutes } from './pages/restaurant/routes'
import { ngoRoutes } from './pages/ngo/routes'

const router = createBrowserRouter([{
  path: '/', element: <Landing />,
}, {
  element: <SessionLayout />,
  children: [
    ...authRoutes,
    {
      path: 'restaurant',
      element: <RoleBoundary role="restaurant" />,
      children: restaurantRoutes,
    },
    {
      path: 'ngo',
      element: <RoleBoundary role="ngo" />,
      children: ngoRoutes,
    },
    { path: '*', element: <h1>Page not found</h1> },
  ],
}])

export default function App() {
  return <RouterProvider router={router} />
}
