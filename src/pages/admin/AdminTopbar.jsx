import { useLocation, useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'

const BASE_PATH = '/panel-admin'
const LOGIN_PATH = '/login-staff-seruputin'

const HEADER_META = [
    { path: `${BASE_PATH}/orders`, eyebrow: 'ANTREAN AKTIF', title: 'Pesanan' },
    { path: `${BASE_PATH}/history`, eyebrow: 'ARSIP', title: 'Riwayat' },
    { path: `${BASE_PATH}/reports`, eyebrow: 'REKAP', title: 'Laporan' },
    { path: `${BASE_PATH}/menu`, eyebrow: 'KATALOG', title: 'Menu' },
    { path: `${BASE_PATH}/categories`, eyebrow: 'KATALOG', title: 'Kategori' },
    { path: `${BASE_PATH}/users`, eyebrow: 'AKSES', title: 'Pengguna' },
]

export default function AdminTopbar({
    eyebrow,
    title,
    onOpenMenu,
    onRefresh,
    onLogout,
}) {
    const { pathname } = useLocation()
    const navigate = useNavigate()

    const matched = HEADER_META.find(
        (item) => pathname === item.path || pathname.startsWith(`${item.path}/`)
    )
    const resolvedEyebrow = eyebrow ?? matched?.eyebrow ?? 'ADMINISTRASI'
    const resolvedTitle = title ?? matched?.title ?? 'Ringkasan KPI'

    const handleRefresh = () => {
        if (onRefresh) {
            onRefresh()
            return
        }
        navigate(0)
    }

    const handleLogout = () => {
        if (onLogout) {
            onLogout()
            return
        }
        localStorage.removeItem('staff_token')
        localStorage.removeItem('staff_user')
        navigate(LOGIN_PATH, { replace: true })
    }

    return (
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[#e4dac9] bg-[#f6f1e7]/95 px-4 backdrop-blur md:px-6">
            <div className="flex min-w-0 items-center gap-3">
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="shrink-0 rounded-lg border-[#dfd4c2] bg-white text-[#39291f] hover:bg-[#efe7da] md:hidden"
                    onClick={() => onOpenMenu?.()}
                >
                    Menu
                </Button>
                <div className="min-w-0 leading-tight">
                    <p className="truncate text-[10px] font-semibold tracking-[0.14em] text-[#8a684d] uppercase">
                        {resolvedEyebrow}
                    </p>
                    <h1 className="truncate text-sm font-bold text-[#2b1e16]">{resolvedTitle}</h1>
                </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-lg border-[#dfd4c2] bg-white text-[#39291f] hover:bg-[#efe7da]"
                    onClick={handleRefresh}
                >
                    Refresh
                </Button>
                <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="rounded-lg text-[#6b5342] hover:bg-[#efe7da] hover:text-[#2b1e16]"
                    onClick={handleLogout}
                >
                    Keluar
                </Button>
            </div>
        </header>
    )
}