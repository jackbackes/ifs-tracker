import type { Stream } from './types'

export const somaticStream: Stream = {
  id: 'somatic',
  name: 'Somatic IFS (McConnell)',
  short: 'Somatic',
  description:
    'Susan McConnell’s integration of body awareness into IFS. Tracks where parts live in the body, breath/posture/movement signals, and somatic resources.',
  evidenceLevel: 'clinical-practice',
  citations: [
    {
      text: 'McConnell, S. (2020). Somatic Internal Family Systems Therapy: Awareness, Breath, Resonance, Movement, and Touch in Practice. North Atlantic Books.',
      year: 2020,
    },
  ],
  partTemplates: [
    { name: 'Constricted breath', role: 'manager', bodyLocations: ['chest', 'diaphragm'] },
    { name: 'Collapsed posture', role: 'exile', bodyLocations: ['shoulders', 'spine'] },
    { name: 'Bracing / armoring', role: 'manager', bodyLocations: ['jaw', 'shoulders', 'belly'] },
  ],
  checkInPrompts: [
    {
      id: 'breath-quality',
      label: 'Breath quality right now',
      type: 'multi',
      options: ['shallow', 'held', 'full', 'paced', 'sighing'],
    },
    {
      id: 'posture-impulse',
      label: 'If your body had an impulse right now, it would be to…',
      type: 'text',
      help: 'McConnell’s five practices: awareness, breath, resonance, movement, touch.',
    },
    {
      id: 'somatic-resource',
      label: 'Was a somatic resource available? (a place in the body that feels okay)',
      type: 'text',
    },
  ],
  suggestedCadence: 'daily',
}
