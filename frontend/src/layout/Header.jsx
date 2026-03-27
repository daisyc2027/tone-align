import { Bell, Wifi } from 'lucide-react'
import DeviceStatusBadge from '../components/DeviceStatusBadge.jsx'

export default function Header({ title, subtitle }) {
  return (
    <header className="flex items-center justify-between px-8 py-4 border-b border-surface-600 bg-surface-800/50 backdrop-blur sticky top-0 z-10">
      <div>
        <h1 className="text-lg font-semibold text-white leading-tight">{title}</h1>
        {subtitle && <p className="text-sm text-gray-400 leading-tight mt-0.5">{subtitle}</p>}
      </div>
      <div className="flex items-center gap-3">
        <DeviceStatusBadge connected={true} battery={78} />
        <button className="btn-ghost p-2 rounded-xl relative">
          <Bell className="w-4.5 h-4.5" />
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-brand-400" />
        </button>
      </div>
    </header>
  )
}
