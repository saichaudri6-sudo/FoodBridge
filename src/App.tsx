import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { AppLayout } from './layouts/AppLayout'
import { Landing } from './pages/Landing'
import { RoleBoundary } from './pages/auth/RoleBoundary'
import { authRoutes } from './pages/auth/routes'
import { restaurantRoutes } from './pages/restaurant/routes'
import { ngoRoutes } from './pages/ngo/routes'

const router = createBrowserRouter([{
  path: '/', element: <Landing />,
}, {
  element: <AppLayout />,
  children: [
    ...authRoutes,
    {
      path: 'restaurant',
      element: <RoleBoundary role="restaurant" session="preview" />,
      children: restaurantRoutes,
    },
    {
      path: 'ngo',
      element: <RoleBoundary role="ngo" session="preview" />,
      children: ngoRoutes,
    },
    { path: '*', element: <h1>Page not found</h1> },
  ],
}])

export default function App() {
  return <RouterProvider router={router} />
}
