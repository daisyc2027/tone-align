import { Bluetooth, BatteryMedium, BatteryLow, BatteryFull, WifiOff } from 'lucide-react'
import clsx from 'clsx'

/**
 * DeviceStatusBadge — compact inline device state chip shown in the header.
 * Props: connected (bool), battery (0–100)
 */
export default function DeviceStatusBadge({ connected = false, battery = null }) {
  const BattIcon = battery == null ? BatteryMedium : battery > 60 ? BatteryFull : battery > 25 ? BatteryMedium : BatteryLow
  const battColor = battery == null ? 'text-gray-400' : battery > 60 ? 'text-emerald-400' : battery > 25 ? 'text-yellow-400' : 'text-red-400'

  return (
    <div className={clsx(
      'flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium border',
      connected
        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
        : 'bg-red-500/10 border-red-500/30 text-red-400',
    )}>
      {connected
        ? <Bluetooth className="w-3.5 h-3.5" />
        : <WifiOff className="w-3.5 h-3.5" />}
      <span>{connected ? 'Headband' : 'Disconnected'}</span>
      {connected && battery != null && (
        <>
          <span className="text-gray-600">·</span>
          <BattIcon className={clsx('w-3.5 h-3.5', battColor)} />
          <span className={battColor}>{battery}%</span>
        </>
      )}
    </div>
  )
}
