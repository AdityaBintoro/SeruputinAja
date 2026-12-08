import { BrowserRouter, Route, Routes, useLocation } from 'react-router'
import './App.css'
import Footer from './components/footer'
import Header from './components/header'
import Main from './components/main'
import { useCart } from './hooks/useCart'
import CheckoutPage from './pages/checkout/CheckoutPage'
import StaffLoginPage from './pages/login/StaffLoginPage'
import KasirPage from './pages/kasir/KasirPage'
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
  const isCashierPage =
  pathname === '/meja-antrean-kasir' ||
  pathname.startsWith('/meja-antrean-kasir/')
  const isLoginPage = pathname === '/login-staff-seruputin'

  return (
    <div className="min-h-screen bg-ink text-[#39291f] font-sans antialiased">
      {!isCashierPage && !isLoginPage && (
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
        <Route path="/login-staff-seruputin" element={<StaffLoginPage />} />
        <Route
          path="/meja-antrean-kasir/*"
          element={
            <ProtectedRoute allowedRoles={['kasir']}>
              <KasirPage />
            </ProtectedRoute>
          }
        />
      </Routes>

      {!isCashierPage && !isLoginPage && <Footer />}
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
