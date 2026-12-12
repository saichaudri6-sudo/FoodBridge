import { Outlet } from 'react-router-dom'
import './restaurant.css'

export function RestaurantLayout() {
  return <div className="restaurant"><Outlet /></div>
}
