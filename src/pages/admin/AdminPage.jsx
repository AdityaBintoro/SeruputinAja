import { Navigate, Route, Routes } from 'react-router'
import AdminSidebar from './AdminSidebar'
import AdminTopbar from './AdminTopbar'
import OverviewPage from './OverviewPage'
import OrdersPage from './OrdersPage'
import HistoryPage from './HistoryPage'
import ReportsPage from './ReportsPage'
import MenuPage from './MenuPage'
import CategoriesPage from './CategoryManager'
import UsersPage from './UsersPage'

function AdminPage() {
  const basePath = '/panel-admin'

  return (
    <div className="flex min-h-screen bg-[#f3eee5] text-[#2b1e16]">
      <AdminSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <AdminTopbar />
        <main className="mx-auto w-full max-w-6xl flex-1 space-y-5 p-4 md:p-6">
          <Routes>
            <Route index element={<OverviewPage />} />
            <Route path="orders" element={<OrdersPage />} />
            <Route path="history" element={<HistoryPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="menu" element={<MenuPage />} />
            <Route path="categories" element={<CategoriesPage />} />
            <Route path="users" element={<UsersPage />} />
            <Route path="*" element={<Navigate to={basePath} replace />} />
          </Routes>
        </main>
      </div>
    </div>
  )
}

export default AdminPage