import { Route, Routes } from 'react-router-dom'
import { RequireAuth } from './auth/RequireAuth'
import { ComingSoonPage } from './pages/ComingSoonPage'
import { HomePage } from './pages/HomePage'
import { LocationsPage } from './pages/LocationsPage'
import { LoginPage } from './pages/LoginPage'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/locations" element={<LocationsPage />} />
        <Route path="/muscles" element={<ComingSoonPage title="Muscles" />} />
        <Route path="/exercises" element={<ComingSoonPage title="Exercises" />} />
        <Route path="/sets" element={<ComingSoonPage title="Sets" />} />
      </Route>
    </Routes>
  )
}
