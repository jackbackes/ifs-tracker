import type { Stream } from './types'

export const coreStream: Stream = {
  id: 'core',
  name: 'Core IFS (Schwartz)',
  short: 'Core',
  description:
    'The foundational IFS model: Self, managers, firefighters, and exiles; the 8 Cs and 5 Ps of Self-energy; the 6F protocol for working with protectors.',
  evidenceLevel: 'foundational',
  citations: [
    {
      text: 'Schwartz, R. C., & Sweezy, M. (2020). Internal Family Systems Therapy (2nd ed.). Guilford Press.',
      year: 2020,
    },
    {
      text: 'Schwartz, R. C. (2021). No Bad Parts: Healing Trauma and Restoring Wholeness with the Internal Family Systems Model. Sounds True.',
      year: 2021,
    },
  ],
  partTemplates: [
    { name: 'Inner Critic', role: 'manager', emotions: ['contempt', 'fear'], beliefs: ['I must be perfect to be loved'] },
    { name: 'Perfectionist / Planner', role: 'manager', emotions: ['anxiety'], beliefs: ['If I anticipate everything, nothing bad will happen'] },
    { name: 'People-pleaser', role: 'manager', emotions: ['fear', 'shame'], beliefs: ['If I displease them, I’ll be abandoned'] },
    { name: 'Numb-er / Distractor', role: 'firefighter', emotions: ['flat'], beliefs: ['I can’t bear what I’d feel if I stopped'] },
    { name: 'Inner child / Young one', role: 'exile', emotions: ['loneliness', 'grief'] },
  ],
  checkInPrompts: [
    { id: 'feel-toward', label: 'How do you feel toward the most activated part right now?', type: 'text', help: 'In IFS, the qualities of Self (curiosity, compassion…) tell you whether you’re in Self or another part has taken over.' },
    { id: 'parts-step-back', label: 'Did any parts agree to step back today?', type: 'text' },
  ],
  suggestedCadence: 'as-needed',
}
