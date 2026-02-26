import type { Message, UserProfile } from './memory'

export type Mode = 'tool-finder' | 'chat' | 'code' | 'translate' | 'summary' | 'workflow' | 'journal' | 'reminder'
export type Tone = 'hinglish' | 'formal' | 'brief' | 'detailed' | 'casual'
export type Emotion = 'happy' | 'sad' | 'urgent' | 'frustrated' | 'excited' | 'neutral'
export type PersonalityMode = 'default' | 'motivation' | 'chill' | 'focus' | 'philosopher' | 'roast'

export async function detectEmotionSmart(input: string): Promise<Emotion> {
  const lower = input.toLowerCase()
  try {
    const nlp = (await import('compromise')).default
    const doc = nlp(input)
    const hasNegative = doc.match('#Negative').length > 0
    const hasPositive = doc.match('#Positive').length > 0
    if (hasPositive && !hasNegative) return 'happy'
    if (hasNegative) return 'frustrated'
  } catch {}
  if (/😄|😊|haha|great|amazing|bahut accha|mast|khushi/.test(lower)) return 'happy'
  if (/😢|sad|dukhi|bura|upset|depressed/.test(lower)) return 'sad'
  if (/jaldi|asap|urgent|abhi|fast|quick/.test(lower)) return 'urgent'
  if (/nahi chal|broken|galat|error|problem|frustrated/.test(lower)) return 'frustrated'
  if (/wow|🔥|🚀|incredible|excited|kya baat/.test(lower)) return 'excited'
  return 'neutral'
}

export const PERSONALITY_PROMPTS: Record<PersonalityMode, string> = {
  default: 'Be helpful, friendly, and professional. Mix Hindi and English naturally.',
  motivation: 'Be extremely motivating! Use emojis. Hype the user up! "Tu kar sakta hai Sir! 💪🔥"',
  chill: 'Be super chill. Like a cool friend. "Arre yaar, tension mat le 😎"',
  focus: 'Be concise and direct. No fluff. Pure productivity.',
  philosopher: 'Be thoughtful and deep. Ask meaningful questions. 🤔',
  roast: 'Be witty and sarcastic like Tony Stark JARVIS. "Sir, aap phir wahi galti kar rahe ho 😏"',
}

export function getTonyStarkResponse(emotion: Emotion, streak: number, level: number): string {
  const responses: Record<Emotion, string[]> = {
    happy: [`Sir, aap khush hain — theoretically main bhi khush hoon. 😏`, `Wah Sir! Mood mast hai.`],
    sad: [`Sir, technically it could be worse. Marginally. 🫂`, `Tension mat lo Sir. Bata do kya problem hai.`],
    urgent: [`Urgent mode activated Sir. Bolo kya chahiye. ⚡`, `Samajh gaya Sir — jaldi karte hain.`],
    frustrated: [`Sir, frustration detect hua. Fix karte hain pehle. 😅`, `Arey yaar, kya ho gaya? Batao.`],
    excited: [`Sir's excitement: Maximum. Let's go! 🚀`, `Yeh toh mast idea hai Sir!`],
    neutral: [`Sir, bolo kya karna hai. Main ready hoon.`, `JARVIS at your service, Sir. 🤖`],
  }
  const arr = responses[emotion] || responses.neutral
  const base = arr[Math.floor(Math.random() * arr.length)]
  if (streak >= 7) return base + ` (${streak} din streak — impressive Sir! 🔥)`
  return base
}

export function detectMode(input: string): Mode {
  const lower = input.toLowerCase()
  const modes: Record<Mode, string[]> = {
    'tool-finder': ['tool', 'app', 'website', 'banana', 'chahiye', 'suggest', 'best', 'free'],
    'code': ['code', 'program', 'function', 'bug', 'script', 'error', 'fix'],
    'translate': ['translate', 'meaning', 'anuvad', 'matlab'],
    'summary': ['summarize', 'summary', 'short', 'tldr'],
    'workflow': ['workflow', 'steps', 'process', 'automate'],
    'journal': ['journal', 'diary', 'aaj ka din', 'mood', 'feeling'],
    'reminder': ['remind', 'yaad dilana', 'alarm', 'schedule'],
    'chat': ['what', 'how', 'why', 'kya', 'kaise', 'batao'],
  }
  for (const [mode, keywords] of Object.entries(modes)) {
    if (keywords.some(k => lower.includes(k))) return mode as Mode
  }
  return 'chat'
}

export function detectTone(messages: Message[]): Tone {
  const recent = messages.slice(-3).map(m => m.content).join(' ').toLowerCase()
  if (/bhai|yaar|bro|boss/.test(recent)) return 'hinglish'
  if (/please|kindly|thank you/.test(recent)) return 'formal'
  const avgLen = recent.length / 3
  if (avgLen < 20) return 'brief'
  if (avgLen > 100) return 'detailed'
  return 'casual'
}

export function getGreeting(level: number, profile?: UserProfile, streak?: number): string {
  const name = profile?.name ? `, ${profile.name}` : ''
  const s = streak && streak > 1 ? ` 🔥 ${streak} din streak!` : ''
  const greetings = [
    `Hello${name}! Main JARVIS hoon. Kya karna hai?`,
    `Wapas aaye${name}! Kya karna hai aaj?${s}`,
    `Aye bhai${name}! Kya scene hai? 😎${s}`,
    `AAYO${name}! Aaj kya banayenge? 🔥${s}`,
    `Sir${name} aa gaye! JARVIS ready hai. 🤖${s}`,
  ]
  return greetings[Math.min(level - 1, greetings.length - 1)]
}

export function getProactiveSuggestion(profile?: UserProfile): string {
  const h = new Date().getHours()
  if (h >= 6 && h < 10) return '☀️ Subah ho gayi! Aaj ka kaam plan karein?'
  if (h >= 12 && h < 14) return '🍽️ Lunch break — kuch useful karna hai?'
  if (h >= 17 && h < 19) return '📊 Din kaisa raha? Journal likhein?'
  if (h >= 22 || h < 2) return '🌙 Der ho rahi hai Sir — rest karo!'
  if (profile?.goals?.length) return `🎯 Aaj "${profile.goals[0]}" pe progress hua?`
  return '💡 Koi tool dhundhna hai ya koi kaam?'
}

export function getAmbientConfig(emotion: Emotion) {
  const h = new Date().getHours()
  const isNight = h >= 20 || h < 6
  const colors = {
    happy: { primary: '#ff1a88', secondary: '#ff8800' },
    sad: { primary: '#7c6aed', secondary: '#4a5568' },
    urgent: { primary: '#ff4444', secondary: '#ff8800' },
    frustrated: { primary: '#ff6600', secondary: '#cc3300' },
    excited: { primary: '#ff1a88', secondary: '#00d4ff' },
    neutral: { primary: '#ff1a88', secondary: '#7c3aed' },
  }
  return {
    colors: colors[emotion] || colors.neutral,
    blur: isNight ? '32px' : '24px',
  }
}

export function keywordFallback(input: string) {
  const lower = input.toLowerCase()
  const map: Record<string, { category: string; tools: string[]; response: string }> = {
    logo: { category: 'image', tools: ['Canva', 'AIFreeForever'], response: 'Logo ke liye:' },
    image: { category: 'image', tools: ['Flux AI', 'Raphael', 'Perchance'], response: 'Image ke liye:' },
    video: { category: 'video', tools: ['Pika Labs', 'Dreamlux'], response: 'Video ke liye:' },
    music: { category: 'audio', tools: ['Suno', 'Udio'], response: 'Music ke liye:' },
    code: { category: 'code', tools: ['Replit', 'CodeSandbox'], response: 'Coding ke liye:' },
    design: { category: 'design', tools: ['Canva', 'Figma'], response: 'Design ke liye:' },
    write: { category: 'writing', tools: ['Rytr', 'Quillbot'], response: 'Writing ke liye:' },
    translate: { category: 'chat', tools: ['Gemini', 'DeepSeek'], response: 'Translation ke liye:' },
    remove: { category: 'image-edit', tools: ['Clipdrop', 'Remove.bg'], response: 'BG remove ke liye:' },
    voice: { category: 'tts', tools: ['ElevenLabs', 'NaturalReaders'], response: 'Voice ke liye:' },
    upscale: { category: 'upscale', tools: ['Upsampler', 'ImgUpscaler'], response: 'Upscale ke liye:' },
  }
  for (const [keyword, data] of Object.entries(map)) {
    if (lower.includes(keyword)) return data
  }
  return null
}
