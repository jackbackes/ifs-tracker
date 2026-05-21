import type { Stream } from './types'

export const ifioStream: Stream = {
  id: 'ifio',
  name: 'Intimacy from the Inside Out (IFIO)',
  short: 'IFIO',
  description:
    'Toni Herbine-Blank’s IFS adaptation for couples and intimate relationships. Tracks which parts surface in which relationships, and the patterns between your parts and another person’s parts.',
  evidenceLevel: 'clinical-practice',
  citations: [
    {
      text: 'Herbine-Blank, T., Kerpelman, D. M., & Sweezy, M. (2016). Intimacy from the Inside Out: Courage and Compassion in Couple Therapy. Routledge.',
      year: 2016,
    },
  ],
  partTemplates: [
    { name: 'Pursuer (in conflict)', role: 'manager', emotions: ['anxiety', 'longing'], beliefs: ['If I push, I’ll be heard'] },
    { name: 'Distancer (in conflict)', role: 'manager', emotions: ['overwhelm'], beliefs: ['I need space to stay safe'] },
    { name: 'Abandoned one', role: 'exile', emotions: ['terror of being left'] },
    { name: 'Reactive defender', role: 'firefighter', emotions: ['anger'] },
  ],
  checkInPrompts: [
    {
      id: 'relationship-context',
      label: 'Whose presence (or whose absence) was in the room when this came up?',
      type: 'text',
    },
    {
      id: 'partner-part',
      label: 'What part of the other person do you think your part was responding to?',
      type: 'text',
      help: 'IFIO calls these “parts in conversation” — your protector often responds to their protector.',
    },
    {
      id: 'speak-for-vs-from',
      label: 'Did you speak FOR your part (Self-led) or FROM your part (blended)?',
      type: 'multi',
      options: ['Spoke FOR', 'Spoke FROM', 'Stayed silent', 'Mix'],
    },
  ],
  suggestedCadence: 'as-needed',
}
