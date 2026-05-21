import { useMemo } from 'react'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from 'recharts'
import { format, startOfDay } from 'date-fns'
import type { Part, CheckIn } from '@/domain/types'

type Mode = 'count' | 'intensity'

export default function ActivationTimeline({
  parts,
  checkins,
  mode = 'intensity',
  topN = 6,
  height = 280,
}: {
  parts: Part[]
  checkins: CheckIn[]
  mode?: Mode
  topN?: number
  height?: number
}) {
  const { data, keys, colors } = useMemo(() => {
    // Pick top N parts by total activation count
    const counts = new Map<string, number>()
    for (const c of checkins) {
      for (const a of c.activations) {
        counts.set(a.partId, (counts.get(a.partId) ?? 0) + 1)
      }
    }
    const top = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, topN)
      .map(([id]) => id)

    const partsById = new Map(parts.map((p) => [p.id, p]))
    const keys = top.map((id) => partsById.get(id)?.name ?? id)
    const colors = top.map((id) => partsById.get(id)?.color ?? '#999')

    // Group by day
    const buckets = new Map<number, Record<string, number>>()
    for (const c of checkins) {
      const day = startOfDay(c.timestamp).getTime()
      const b = buckets.get(day) ?? {}
      for (const a of c.activations) {
        if (!top.includes(a.partId)) continue
        const name = partsById.get(a.partId)?.name ?? a.partId
        const v = mode === 'intensity' ? a.intensity : 1
        b[name] = (b[name] ?? 0) + v
      }
      buckets.set(day, b)
    }
    const data = [...buckets.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([ts, vals]) => ({ ts, label: format(ts, 'MMM d'), ...vals }))

    return { data, keys, colors }
  }, [parts, checkins, mode, topN])

  if (data.length < 1) {
    return <div className="text-sm text-stone-500">No data yet.</div>
  }

  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data}>
        <XAxis dataKey="label" fontSize={11} />
        <YAxis fontSize={11} />
        <Tooltip />
        <Legend wrapperStyle={{ fontSize: 11 }} />
        {keys.map((k, i) => (
          <Area
            key={k}
            type="monotone"
            dataKey={k}
            stackId="1"
            stroke={colors[i]}
            fill={colors[i]}
            fillOpacity={0.55}
          />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  )
}
