import type { Stream } from './types'

export const ptsdStream: Stream = {
  id: 'ptsd',
  name: 'IFS for PTSD',
  short: 'PTSD',
  description:
    'IFS adapted for trauma. Tracks trauma-related parts (hypervigilant protectors, frozen exiles), window-of-tolerance, and post-traumatic symptom load between sessions.',
  evidenceLevel: 'rct',
  citations: [
    {
      text: 'Hodgdon, H. B., Anderson, F. G., Southwell, E., Hrubec, W., & Schwartz, R. (2022). Internal Family Systems (IFS) Therapy for Posttraumatic Stress Disorder (PTSD) among Survivors of Multiple Childhood Trauma: A Pilot Effectiveness Study. Journal of Aggression, Maltreatment & Trauma, 31(1), 22-43.',
      year: 2022,
    },
    {
      text: 'IFS Institute. Internal Family Systems Therapy listed on the National Registry of Evidence-Based Programs and Practices (NREPP) for improvements in general functioning and well-being (2015).',
      year: 2015,
    },
  ],
  partTemplates: [
    { name: 'Hypervigilant Protector', role: 'manager', emotions: ['fear', 'wariness'], bodyLocations: ['chest', 'shoulders'] },
    { name: 'Freezer / Dissociator', role: 'firefighter', emotions: ['numbness'], beliefs: ['If I disappear, I survive'] },
    { name: 'Inner survivor (young)', role: 'exile', emotions: ['terror', 'helplessness'] },
    { name: 'Shamed one', role: 'exile', emotions: ['shame'], beliefs: ['What happened was my fault'] },
  ],
  checkInPrompts: [
    {
      id: 'window-of-tolerance',
      label: 'Where are you in your window of tolerance right now?',
      type: 'scale',
      scale: { min: 0, max: 10, minLabel: 'shut down / hypoarousal', maxLabel: 'overwhelmed / hyperarousal' },
      help: '5 = inside your window. Lower = hypoarousal. Higher = hyperarousal.',
    },
    {
      id: 'flashback-today',
      label: 'Any flashbacks, intrusions, or trauma-linked dreams in the last 24h?',
      type: 'text',
    },
    {
      id: 'grounding-used',
      label: 'Grounding tools used today',
      type: 'multi',
      options: ['5-4-3-2-1', 'paced breath', 'cold water', 'movement', 'orienting', 'co-regulation', 'none needed'],
    },
  ],
  instruments: [
    {
      id: 'pcl5',
      label: 'PCL-5 total (optional weekly self-rating, 0–80). Not a diagnosis.',
      type: 'scale',
      scale: { min: 0, max: 80, minLabel: '0', maxLabel: '80' },
      help: 'The PTSD Checklist for DSM-5 is a self-report screener — not a diagnostic tool. Use only with your clinician.',
    },
  ],
  suggestedCadence: 'daily',
}
