import { useLocation, useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'

const BASE_PATH = '/panel-admin'

const NAV_ITEMS = [
  { id: 'overview', label: 'Ringkasan', to: BASE_PATH, end: true },
  { id: 'orders', label: 'Pesanan', to: `${BASE_PATH}/orders` },
  // { id: 'history', label: 'Riwayat', to: `${BASE_PATH}/history` },
  { id: 'reports', label: 'Laporan', to: `${BASE_PATH}/reports` },
  { id: 'menu', label: 'Menu', to: `${BASE_PATH}/menu` },
  { id: 'categories', label: 'Kategori', to: `${BASE_PATH}/categories` },
  { id: 'users', label: 'Pengguna', to: `${BASE_PATH}/users` },
]

function isItemActive(pathname, item, activeTab) {
  if (activeTab) return activeTab === item.id
  if (item.end) return pathname === item.to || pathname === `${item.to}/`
  return pathname === item.to || pathname.startsWith(`${item.to}/`)
}

function NavList({ activeTab, onSelect, onAfterSelect }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()

  const handleClick = (item) => {
    if (onSelect) {
      onSelect(item.to)
    } else {
      navigate(item.to)
    }
    onAfterSelect?.()
  }

  return (
    <nav className="flex flex-col gap-1.5 p-3">
      {NAV_ITEMS.map((item) => {
        const isActive = isItemActive(pathname, item, activeTab)
        return (
          <Button
            key={item.id}
            variant="ghost"
            onClick={() => handleClick(item)}
            className={
              isActive
                ? 'justify-start rounded-xl bg-[#39291f] font-medium text-[#fdfbf7] hover:bg-[#4a3525] hover:text-[#fdfbf7]'
                : 'justify-start rounded-xl text-[#5c483a] hover:bg-[#efe7da] hover:text-[#2b1e16]'
            }
          >
            {item.label}
          </Button>
        )
      })}
    </nav>
  )
}

export default function AdminSidebar({ activeTab, onSelect, mobileOpen, onMobileOpenChange }) {
  return (
    <>
      <aside className="hidden w-60 shrink-0 border-r border-[#e4dac9] bg-[#f8f4ec] md:block">
        <div className="border-b border-[#e4dac9] px-4 py-3.5">
          <div className="flex items-baseline gap-2">
           <span className="text-xl font-bold italic tracking-tight">
              Seruputin<span className="text-tan">aja</span>
            </span>
            <span className="text-[11px] font-semibold tracking-wider text-[#7c5c43] uppercase">
              Admin
            </span>
          </div>
        </div>
        <NavList activeTab={activeTab} onSelect={onSelect} />
      </aside>

      <Sheet open={mobileOpen} onOpenChange={onMobileOpenChange}>
        <SheetContent side="left" className="w-64 border-[#e4dac9] bg-[#f8f4ec] p-0">
          <SheetHeader className="border-b border-[#e4dac9] px-4 py-3.5 text-left">
            <SheetTitle className="text-[#2b1e16]">SeruputinAja Admin</SheetTitle>
          </SheetHeader>
          <NavList
            activeTab={activeTab}
            onSelect={onSelect}
            onAfterSelect={() => onMobileOpenChange?.(false)}
          />
        </SheetContent>
      </Sheet>
    </>
  )
}