import { useMemo } from 'react'
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { format, startOfDay } from 'date-fns'
import type { CheckIn } from '@/domain/types'

export default function SelfEnergyChart({ checkins, height = 220 }: { checkins: CheckIn[]; height?: number }) {
  const data = useMemo(() => {
    const buckets = new Map<number, { sum: number; n: number }>()
    for (const c of checkins) {
      const day = startOfDay(c.timestamp).getTime()
      const b = buckets.get(day) ?? { sum: 0, n: 0 }
      b.sum += c.selfEnergy
      b.n += 1
      buckets.set(day, b)
    }
    return [...buckets.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([ts, { sum, n }]) => ({ ts, label: format(ts, 'MMM d'), self: +(sum / n).toFixed(2) }))
  }, [checkins])

  if (data.length < 1) return <div className="text-sm text-stone-500">No data yet.</div>

  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data}>
        <CartesianGrid stroke="#f3f4f6" />
        <XAxis dataKey="label" fontSize={11} />
        <YAxis domain={[0, 10]} fontSize={11} />
        <Tooltip />
        <Line type="monotone" dataKey="self" stroke="#f59e0b" strokeWidth={2} dot={{ r: 3 }} />
      </LineChart>
    </ResponsiveContainer>
  )
}
