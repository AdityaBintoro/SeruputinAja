import { BrowserRouter, Route, Routes, useLocation } from 'react-router'
import './App.css'
import Footer from './components/footer'
import Header from './components/header'
import Main from './components/main'
import { useCart } from './hooks/useCart'
import CheckoutPage from './pages/checkout/CheckoutPage'
import OrderStatusView from './pages/checkout/OrderStatusView'
import StaffLoginPage from './pages/login/StaffLoginPage'
import StaffPage from './pages/Staff_operasional/StaffPage'
import AdminPage from './pages/admin/AdminPage'
import ProtectedRoute from './components/ProtectedRoute'

function AppLayout({
  cartItems,
  cartCount,
  cartTotal,
  handleAddItem,
  handleRemoveItem,
  handleIncreaseItem,
  handleDecreaseItem,
  handleClearCart,
}) {
  const { pathname } = useLocation()
  const isStaffPage =
    pathname === '/Staff_operasional' ||
    pathname.startsWith('/Staff_operasional/')
  const isAdminPage =
    pathname === '/panel-admin' ||
    pathname.startsWith('/panel-admin/')
  const isLoginPage = pathname === '/login-staff-seruputin'
  const isOrderStatusPage =
    pathname === '/checkout' ||
    pathname.startsWith('/checkout/') ||
    pathname.startsWith('/order-status/')

  const hideChrome = isStaffPage || isAdminPage || isLoginPage || isOrderStatusPage
  const showHeader = !hideChrome

  return (
    <div className="min-h-screen bg-ink text-[#39291f] font-sans antialiased">
      {showHeader && (
        <Header
          cartItems={cartItems}
          cartCount={cartCount}
          cartTotal={cartTotal}
          onRemoveItem={handleRemoveItem}
          onIncreaseItem={handleIncreaseItem}
          onDecreaseItem={handleDecreaseItem}
        />
      )}

      <Routes>
        <Route path="/" element={<Main onAddItem={handleAddItem} />} />
        <Route
          path="/checkout"
          element={
            <CheckoutPage
              cartItems={cartItems}
              cartTotal={cartTotal}
              onClearCart={handleClearCart}
            />
          }
        />
        <Route path="/order-status/:orderId" element={<OrderStatusView />} />
        <Route path="/login-staff-seruputin" element={<StaffLoginPage />} />
        <Route
          path="/Staff_operasional/*"
          element={
            <ProtectedRoute allowedRoles={['staff']}>
              <StaffPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/panel-admin/*"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminPage />
            </ProtectedRoute>
          }
        />
      </Routes>

      {!hideChrome && <Footer />}
    </div>
  )
}

function App() {
  const {
    cartItems,
    cartCount,
    cartTotal,
    handleAddItem,
    handleRemoveItem,
    handleIncreaseItem,
    handleDecreaseItem,
    handleClearCart,
  } = useCart()

  return (
    <BrowserRouter>
      <AppLayout
        cartItems={cartItems}
        cartCount={cartCount}
        cartTotal={cartTotal}
        handleAddItem={handleAddItem}
        handleRemoveItem={handleRemoveItem}
        handleIncreaseItem={handleIncreaseItem}
        handleDecreaseItem={handleDecreaseItem}
        handleClearCart={handleClearCart}
      />
    </BrowserRouter>
  )
}

export default App
