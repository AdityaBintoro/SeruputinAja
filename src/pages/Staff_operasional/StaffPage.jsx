

import { Navigate, Route, Routes } from 'react-router'
import StaffFooter from './StaffFooter'
import StaffHeader from './StaffHeader'
import Antrean from './Antrean'
import BuatPesanan from './BuatPesanan'
import DaftarMenu from './DaftarMenu'
import Riwayat from './Riwayat'

function StaffPage() {
  const basePath = '/Staff_operasional'

  return (
    <div className="flex min-h-screen flex-col">
      <StaffHeader />
      <Routes>
        <Route index element={<Antrean />} />
        <Route path="buat-pesanan" element={<BuatPesanan />} />
        <Route path="menu" element={<DaftarMenu />} />
        <Route path="riwayat" element={<Riwayat />} />
        <Route path="*" element={<Navigate to={basePath} replace />} />
      </Routes>
      <StaffFooter />
    </div>
  )
}

export default StaffPage