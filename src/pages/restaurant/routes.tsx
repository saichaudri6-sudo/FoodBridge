import { Placeholder } from '../../components/shared/Placeholder'

export const restaurantRoutes = [
  { index: true as const, element: <Placeholder title="Restaurant dashboard" /> },
  { path: 'create', element: <Placeholder title="Create donation" /> },
  { path: 'donations', element: <Placeholder title="My donations" /> },
]
