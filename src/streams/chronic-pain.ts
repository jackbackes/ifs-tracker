import type { Stream } from './types'

export const chronicPainStream: Stream = {
  id: 'chronic-pain',
  name: 'IFS for Chronic Pain',
  short: 'Pain',
  description:
    'Adapted from Nancy Sowell & Frank Anderson’s work and the Shadick et al. (2013) RA RCT. Tracks parts that hold or react to pain, and pain–emotion relationships over time.',
  evidenceLevel: 'rct',
  citations: [
    {
      text: 'Shadick, N. A., Sowell, N. F., Frits, M. L., et al. (2013). A randomized controlled trial of an internal family systems-based psychotherapeutic intervention on outcomes in rheumatoid arthritis: a proof-of-concept study. Journal of Rheumatology, 40(11), 1831-1841.',
      year: 2013,
    },
    {
      text: 'Anderson, F. G., Sweezy, M., & Schwartz, R. C. (2017). Internal Family Systems Skills Training Manual. PESI Publishing.',
      year: 2017,
    },
  ],
  partTemplates: [
    { name: 'Pain-bearer', role: 'exile', bodyLocations: ['site of pain'], emotions: ['exhaustion', 'grief'] },
    { name: 'Pain-fearing protector', role: 'manager', emotions: ['fear', 'vigilance'], beliefs: ['I must monitor pain at all times'] },
    { name: 'Push-through-er', role: 'manager', beliefs: ['Slowing down means losing'] },
    { name: 'Catastrophizer', role: 'firefighter', beliefs: ['This will only get worse'] },
  ],
  checkInPrompts: [
    {
      id: 'pain-level',
      label: 'Pain right now (0–10)',
      type: 'scale',
      scale: { min: 0, max: 10, minLabel: 'no pain', maxLabel: 'worst imaginable' },
    },
    {
      id: 'pain-location',
      label: 'Where is the pain located today?',
      type: 'text',
    },
    {
      id: 'pain-part-message',
      label: 'If the pain or the part around it had a message, what would it be?',
      type: 'text',
      help: 'Pain need not be the part itself — often a protector reacts to it, and an exile carries the burden underneath.',
    },
  ],
  suggestedCadence: 'daily',
}
