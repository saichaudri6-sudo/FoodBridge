import { RestaurantLayout } from './RestaurantLayout'
import { RestaurantDashboard } from './RestaurantDashboard'
import { CreateDonationPage } from './CreateDonationPage'
import { DonationsHistoryPage } from './DonationsHistoryPage'
import { RestaurantProfilePage } from './RestaurantProfilePage'

export const restaurantRoutes = [
  { path: 'profile', element: <RestaurantProfilePage /> },
  {
    element: <RestaurantLayout />,
    children: [
      { index: true as const, element: <RestaurantDashboard /> },
      { path: 'create', element: <CreateDonationPage /> },
      { path: 'donations', element: <DonationsHistoryPage /> },
    ],
  },
]
