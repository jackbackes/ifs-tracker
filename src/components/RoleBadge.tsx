import { PART_ROLES, type PartRole } from '@/domain/types'

export default function RoleBadge({ role, size = 'sm' }: { role: PartRole; size?: 'sm' | 'md' }) {
  const r = PART_ROLES.find((x) => x.id === role) ?? PART_ROLES[PART_ROLES.length - 1]
  return (
    <span
      className={`chip text-white ${size === 'md' ? 'text-sm px-2.5 py-1' : ''}`}
      style={{ backgroundColor: r.color }}
    >
      {r.label}
    </span>
  )
}
