import { ReactNode, useEffect } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { useAuthStore } from './stores/authStore'
import { authService } from './services/authService'
import { usePermissions } from './hooks/usePermissions'
import type { Area } from './lib/permissions'

import { Layout } from './components/Layout'
import { LoginPage } from './pages/LoginPage'
import { RegisterPage } from './pages/RegisterPage'
import { DashboardPage } from './pages/DashboardPage'
import { ProductsPage } from './pages/ProductsPage'
import { InventoryPage } from './pages/InventoryPage'
import { PartnersPage } from './pages/PartnersPage'
import { OrdersPage } from './pages/OrdersPage'
import { FinancialPage } from './pages/FinancialPage'
import { ReportsPage } from './pages/ReportsPage'
import { SettingsPage } from './pages/SettingsPage'
import { NoAccessPage } from './pages/NoAccessPage'

function RequireAuth({ children, area }: { children: ReactNode; area?: Area }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const { role, can } = usePermissions()
  const location = useLocation()
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  // Role still loading (old session): render nothing in the area instead of flashing "no access".
  const content = !area || can(area, 'view') ? children : role ? <NoAccessPage /> : null
  return <Layout>{content}</Layout>
}

function PublicOnly({ children }: { children: ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  return isAuthenticated ? <Navigate to="/dashboard" replace /> : <>{children}</>
}

const protectedRoutes: { path: string; element: ReactNode; area?: Area }[] = [
  { path: '/dashboard', element: <DashboardPage /> },
  { path: '/products', element: <ProductsPage />, area: 'produtos' },
  { path: '/inventory', element: <InventoryPage />, area: 'estoque' },
  { path: '/partners', element: <PartnersPage />, area: 'parceiros' },
  { path: '/orders', element: <OrdersPage />, area: 'pedidos' },
  { path: '/financial', element: <FinancialPage />, area: 'financeiro' },
  { path: '/reports', element: <ReportsPage />, area: 'relatorios' },
  { path: '/settings', element: <SettingsPage /> },
]

function App() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)

  // Role may be missing (old session) or stale (changed by an admin): reload it once per login.
  useEffect(() => {
    if (isAuthenticated) void authService.refreshProfile()
  }, [isAuthenticated])

  return (
    <Routes>
      <Route path="/login" element={<PublicOnly><LoginPage /></PublicOnly>} />
      <Route path="/register" element={<PublicOnly><RegisterPage /></PublicOnly>} />
      {protectedRoutes.map(({ path, element, area }) => (
        <Route key={path} path={path} element={<RequireAuth area={area}>{element}</RequireAuth>} />
      ))}
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  )
}

export default App
