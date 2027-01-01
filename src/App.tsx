import { Navigate, Route, Routes } from 'react-router-dom'
import { Center, Loader } from '@mantine/core'
import { lazy, Suspense } from 'react'
import { ProtectedRoute } from './components/auth/ProtectedRoute'
import { AppFrame } from './components/layout/AppFrame'
import { LoginPage } from './pages/LoginPage'
import { RegisterPage } from './pages/RegisterPage'

const DashboardPage = lazy(() => import('./pages/DashboardPage').then(({ DashboardPage: page }) => ({ default: page })))
const EventEditorPage = lazy(() => import('./pages/EventEditorPage').then(({ EventEditorPage: page }) => ({ default: page })))
const CalendarPage = lazy(() => import('./pages/CalendarPage').then(({ CalendarPage: page }) => ({ default: page })))
const GiftsPage = lazy(() => import('./pages/GiftsPage').then(({ GiftsPage: page }) => ({ default: page })))
const FutureMomentsPage = lazy(() => import('./pages/FutureMomentsPage').then(({ FutureMomentsPage: page }) => ({ default: page })))
const MiniGamesPage = lazy(() => import('./pages/MiniGamesPage').then(({ MiniGamesPage: page }) => ({ default: page })))
const ProfilePage = lazy(() => import('./pages/ProfilePage').then(({ ProfilePage: page }) => ({ default: page })))
const TimelinePage = lazy(() => import('./pages/TimelinePage').then(({ TimelinePage: page }) => ({ default: page })))
const TruthOrDarePage = lazy(() => import('./pages/TruthOrDarePage').then(({ TruthOrDarePage: page }) => ({ default: page })))
const CoupleQuizPage = lazy(() => import('./pages/CoupleQuizPage').then(({ CoupleQuizPage: page }) => ({ default: page })))
const RelationshipRulesPage = lazy(() => import('./pages/RelationshipRulesPage').then(({ RelationshipRulesPage: page }) => ({ default: page })))
const MemoriesPage = lazy(() => import('./pages/MemoriesPage').then(({ MemoriesPage: page }) => ({ default: page })))
const YearlyGoalsPage = lazy(() => import('./pages/YearlyGoalsPage').then(({ YearlyGoalsPage: page }) => ({ default: page })))
const MonthlyPlansPage = lazy(() => import('./pages/MonthlyPlansPage').then(({ MonthlyPlansPage: page }) => ({ default: page })))

function PageLoading() {
  return (
    <Center mih="55vh">
      <Loader color="pink" aria-label="Carregando página" />
    </Center>
  )
}

export default function App() {
  return (
    <AppFrame>
      <Suspense fallback={<PageLoading />}>
        <Routes>
          <Route path="/" element={<LoginPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/perfil"
            element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/presentes"
            element={
              <ProtectedRoute>
                <GiftsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/calendario"
            element={
              <ProtectedRoute>
                <CalendarPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/planos-do-mes"
            element={
              <ProtectedRoute>
                <Suspense fallback={<PageLoading />}>
                  <MonthlyPlansPage />
                </Suspense>
              </ProtectedRoute>
            }
          />
          <Route
            path="/memorias"
            element={<ProtectedRoute><Suspense fallback={<PageLoading />}><MemoriesPage /></Suspense></ProtectedRoute>}
          />
          <Route
            path="/metas-do-ano"
            element={<ProtectedRoute><Suspense fallback={<PageLoading />}><YearlyGoalsPage /></Suspense></ProtectedRoute>}
          />
          <Route
            path="/nossas-regras"
            element={<ProtectedRoute><Suspense fallback={<PageLoading />}><RelationshipRulesPage /></Suspense></ProtectedRoute>}
          />
          <Route
            path="/futuro"
            element={
              <ProtectedRoute>
                <FutureMomentsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/jogos"
            element={
              <ProtectedRoute>
                <MiniGamesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/jogos/verdade-ou-desafio"
            element={
              <ProtectedRoute>
                <TruthOrDarePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/jogos/quem-conhece-melhor"
            element={
              <ProtectedRoute>
                <Suspense fallback={<PageLoading />}>
                  <CoupleQuizPage />
                </Suspense>
              </ProtectedRoute>
            }
          />
          <Route
            path="/jogos/quiz-do-casal"
            element={
              <ProtectedRoute>
                <Suspense fallback={<PageLoading />}>
                  <CoupleQuizPage />
                </Suspense>
              </ProtectedRoute>
            }
          />
          <Route path="/timeline/:coupleId" element={<TimelinePage />} />
          <Route
            path="/timeline/:coupleId/novo-evento"
            element={
              <ProtectedRoute>
                <EventEditorPage mode="create" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/timeline/:coupleId/eventos/:eventId/editar"
            element={
              <ProtectedRoute>
                <EventEditorPage mode="edit" />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </AppFrame>
  )
}
