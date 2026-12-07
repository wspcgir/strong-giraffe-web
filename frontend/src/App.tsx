import { Route, Routes } from 'react-router-dom'
import { RequireAuth } from './auth/RequireAuth'
import { ComingSoonPage } from './pages/ComingSoonPage'
import { EditExercisePage } from './pages/EditExercisePage'
import { EditLocationPage } from './pages/EditLocationPage'
import { EditMusclePage } from './pages/EditMusclePage'
import { EditVariationPage } from './pages/EditVariationPage'
import { ExercisesPage } from './pages/ExercisesPage'
import { HomePage } from './pages/HomePage'
import { LocationsPage } from './pages/LocationsPage'
import { LoginPage } from './pages/LoginPage'
import { MusclesPage } from './pages/MusclesPage'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/locations" element={<LocationsPage />} />
        <Route path="/locations/:id" element={<EditLocationPage />} />
        <Route path="/muscles" element={<MusclesPage />} />
        <Route path="/muscles/:id" element={<EditMusclePage />} />
        <Route path="/exercises" element={<ExercisesPage />} />
        <Route path="/exercises/:id" element={<EditExercisePage />} />
        <Route path="/exercise_variations/:id" element={<EditVariationPage />} />
        <Route path="/sets" element={<ComingSoonPage title="Sets" />} />
      </Route>
    </Routes>
  )
}
