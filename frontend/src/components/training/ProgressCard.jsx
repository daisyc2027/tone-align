/**
 * ProgressCard — titled container for a progress chart on the Training Dashboard.
 * Accepts children so any recharts component can be dropped in.
 */

export default function ProgressCard({ title, subtitle, children }) {
  return (
    <div className="card flex flex-col gap-4">
      <div>
        <h3 className="text-sm font-semibold text-white">{title}</h3>
        {subtitle && <p className="text-xs text-gray-500 mt-0.5">{subtitle}</p>}
      </div>
      <div className="w-full">
        {children}
      </div>
    </div>
  )
}
