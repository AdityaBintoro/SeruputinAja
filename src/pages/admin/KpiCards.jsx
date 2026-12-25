import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export default function KpiCards({ stats }) {
  const items = stats ?? [
    { id: 'orders', label: 'Pesanan Hari Ini', value: '0', sub: 'Antrean & transaksi masuk' },
    { id: 'revenue', label: 'Pendapatan', value: 'Rp 0', sub: 'Akumulasi hari ini' },
    { id: 'menu', label: 'Menu Aktif', value: '0', sub: 'Siap dijual di kasir & katalog' },
  ]

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {items.map((item) => (
        <Card key={item.id ?? item.label} className="rounded-2xl border-[#e5dccb] bg-white">
          <CardHeader className="pb-1">
            <CardTitle className="text-xs font-medium text-[#6f5847]">{item.label}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            <p className="text-2xl font-bold tracking-tight text-[#2b1e16]">{item.value}</p>
            {item.sub && <p className="text-xs text-[#8d7663]">{item.sub}</p>}
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
