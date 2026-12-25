import type { ModuleName } from '../types/api'

export interface PromptItem {
  id: string
  module: ModuleName
  text: string
}

export const SPEECH_PROMPTS: PromptItem[] = [
  { id: 'speech_room', module: 'speech', text: 'Describe the room around you.' },
  { id: 'speech_morning', module: 'speech', text: 'Describe your morning from when you woke up.' },
  { id: 'speech_meal', module: 'speech', text: 'Describe a meal you enjoyed recently.' },
  { id: 'speech_college', module: 'speech', text: 'Describe your college or workplace.' },
  { id: 'speech_journey', module: 'speech', text: 'Describe a journey you remember well.' },
  { id: 'speech_market', module: 'speech', text: 'Describe a visit to a local market.' },
  { id: 'speech_festival', module: 'speech', text: 'Describe a festival you like to celebrate.' },
  { id: 'speech_hobby', module: 'speech', text: 'Describe a hobby you enjoy doing.' },
]

export const TYPING_PROMPTS: PromptItem[] = [
  { id: 'typing_day', module: 'text', text: 'Describe your day so far in your own words.' },
  { id: 'typing_home', module: 'text', text: 'Describe your home or the area where you live.' },
  { id: 'typing_weekend', module: 'text', text: 'Describe how you usually spend a weekend.' },
  { id: 'typing_food', module: 'text', text: 'Describe how to make a simple meal you like.' },
  { id: 'typing_place', module: 'text', text: 'Describe a place you like to visit to relax.' },
  { id: 'typing_weather', module: 'text', text: 'Describe the weather today and the season you prefer.' },
  { id: 'typing_memory', module: 'text', text: 'Describe a good memory with friends or family.' },
  { id: 'typing_plans', module: 'text', text: 'Describe your plans for the next few days.' },
]

export const EYES_PROMPT: PromptItem = {
  id: 'eyes_center_dot',
  module: 'eyes',
  text: 'Look steadily at the centre dot while blinking naturally.',
}

const PROMPT_LOOKUP = new Map<string, PromptItem>(
  [...SPEECH_PROMPTS, ...TYPING_PROMPTS, EYES_PROMPT].map((item) => [item.id, item]),
)

export function getPromptsForModule(module: ModuleName): PromptItem[] {
  if (module === 'speech') return SPEECH_PROMPTS
  if (module === 'text') return TYPING_PROMPTS
  return [EYES_PROMPT]
}

export function pickNextPrompt(
  module: ModuleName,
  lastPromptId?: string | null,
  rng: () => number = Math.random,
): PromptItem {
  if (module === 'eyes') return EYES_PROMPT
  const bank = getPromptsForModule(module)
  const pool = lastPromptId ? bank.filter((item) => item.id !== lastPromptId) : bank
  const candidates = pool.length > 0 ? pool : bank
  const idx = Math.min(candidates.length - 1, Math.max(0, Math.floor(rng() * candidates.length)))
  return candidates[idx]
}

export function getPromptText(promptId?: string | null): string | null {
  if (!promptId) return null
  return PROMPT_LOOKUP.get(promptId)?.text ?? null
}
