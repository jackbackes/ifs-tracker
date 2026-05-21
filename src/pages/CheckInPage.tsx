import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { format } from 'date-fns'
import PageHeader from '@/components/PageHeader'
import CheckInEditor from '@/components/CheckInEditor'
import { newCheckIn, saveCheckIn, useCheckIns } from '@/store/checkins'
import { useEnabledStreams } from '@/store/streams'

export default function CheckInPage() {
  const navigate = useNavigate()
  const enabledStreams = useEnabledStreams()
  const recent = useCheckIns(1)

  const [initial] = useState(() => newCheckIn({ streamId: enabledStreams[0]?.id ?? 'core' }))

  return (
    <div className="p-8 max-w-3xl mx-auto">
      <PageHeader
        title="Check in"
        subtitle="A snapshot of who’s active right now, how blended you are, and how much Self-energy is online."
      />

      {recent.length > 0 && (
        <div className="text-xs text-stone-500 mb-4">
          Last check-in: {format(recent[0].timestamp, 'PPp')}
        </div>
      )}

      <div className="card p-5">
        <CheckInEditor
          initial={initial}
          onSave={async (c) => {
            await saveCheckIn(c)
            navigate('/insights')
          }}
          onCancel={() => navigate(-1)}
        />
      </div>
    </div>
  )
}
