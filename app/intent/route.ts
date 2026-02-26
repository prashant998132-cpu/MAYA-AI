import { NextRequest, NextResponse } from 'next/server'

const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent'
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions'
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions'
const AIMLAPI_URL = 'https://api.aimlapi.com/v1/chat/completions'

const SYSTEM_PROMPT = `You are JARVIS — Tony Stark's personal AI, now serving a new owner.
Witty, loyal, proactive, sarcastic when needed.
Respond with JSON only:
{
  "intent": "short-intent-name",
  "category": "image|video|audio|code|design|writing|productivity|learning|chat|journal|reminder",
  "confidence": 0.0-1.0,
  "mode": "tool-finder|chat|code|translate|summary|workflow|journal|reminder",
  "response": "helpful response in user's language (Hindi/English/Hinglish)",
  "tools": ["tool1", "tool2", "tool3"],
  "emotion": "happy|sad|urgent|frustrated|excited|neutral",
  "tonyStarkComment": "witty JARVIS remark"
}
Respond in Hinglish if user speaks Hindi. Be casual and friendly.`

async function callGemini(messages: {role:string;content:string}[], input: string, personality: string) {
  const key = process.env.GEMINI_API_KEY
  if (!key) throw new Error('No Gemini key')
  const context = messages.slice(-5).map(m => `${m.role}: ${m.content}`).join('\n')
  const prompt = `${SYSTEM_PROMPT}\nPersonality: ${personality}\n\nContext:\n${context}\n\nUser: ${input}\n\nJSON only:`
  const res = await fetch(`${GEMINI_URL}?key=${key}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.7, maxOutputTokens: 600 } }),
    signal: AbortSignal.timeout(8000)
  })
  if (!res.ok) throw new Error(`Gemini ${res.status}`)
  const data = await res.json()
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text || ''
  const match = text.match(/\{[\s\S]*\}/)
  if (!match) throw new Error('No JSON')
  return JSON.parse(match[0])
}

async function callGroq(messages: {role:string;content:string}[], input: string, personality: string) {
  const key = process.env.GROQ_API_KEY
  if (!key) throw new Error('No Groq key')
  const context = messages.slice(-3).map(m => ({ role: m.role === 'jarvis' ? 'assistant' : 'user', content: m.content }))
  const res = await fetch(GROQ_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${key}` },
    body: JSON.stringify({ model: 'llama3-8b-8192', messages: [{ role: 'system', content: `${SYSTEM_PROMPT}\nPersonality: ${personality}` }, ...context, { role: 'user', content: input }], max_tokens: 600 }),
    signal: AbortSignal.timeout(8000)
  })
  if (!res.ok) throw new Error(`Groq ${res.status}`)
  const data = await res.json()
  const text = data.choices?.[0]?.message?.content || ''
  const match = text.match(/\{[\s\S]*\}/)
  if (!match) throw new Error('No JSON')
  return JSON.parse(match[0])
}

async function callOpenRouter(messages: {role:string;content:string}[], input: string) {
  const key = process.env.OPENROUTER_API_KEY
  if (!key) throw new Error('No OpenRouter key')
  const context = messages.slice(-3).map(m => ({ role: m.role === 'jarvis' ? 'assistant' : 'user', content: m.content }))
  const res = await fetch(OPENROUTER_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${key}`, 'HTTP-Referer': 'https://jarvis-ai.vercel.app' },
    body: JSON.stringify({ model: 'mistralai/mistral-7b-instruct:free', messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...context, { role: 'user', content: input }], max_tokens: 600 }),
    signal: AbortSignal.timeout(10000)
  })
  if (!res.ok) throw new Error(`OpenRouter ${res.status}`)
  const data = await res.json()
  const text = data.choices?.[0]?.message?.content || ''
  const match = text.match(/\{[\s\S]*\}/)
  if (!match) throw new Error('No JSON')
  return JSON.parse(match[0])
}

async function callAIMLAPI(input: string) {
  const key = process.env.AIMLAPI_KEY
  if (!key) throw new Error('No AIMLAPI key')
  const res = await fetch(AIMLAPI_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${key}` },
    body: JSON.stringify({ model: 'mistralai/Mistral-7B-Instruct-v0.2', messages: [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: input }], max_tokens: 500 }),
    signal: AbortSignal.timeout(10000)
  })
  if (!res.ok) throw new Error(`AIMLAPI ${res.status}`)
  const data = await res.json()
  const text = data.choices?.[0]?.message?.content || ''
  const match = text.match(/\{[\s\S]*\}/)
  if (!match) throw new Error('No JSON')
  return JSON.parse(match[0])
}

export async function POST(req: NextRequest) {
  try {
    const { input, context = [], level = 1, personality = 'default' } = await req.json()
    if (!input?.trim()) return NextResponse.json({ error: 'No input' }, { status: 400 })
    const models = [
      { name: 'gemini', fn: () => callGemini(context, input, personality) },
      { name: 'groq', fn: () => callGroq(context, input, personality) },
      { name: 'openrouter', fn: () => callOpenRouter(context, input) },
      { name: 'aimlapi', fn: () => callAIMLAPI(input) },
    ]
    for (const model of models) {
      try {
        const result = await model.fn()
        return NextResponse.json({ ...result, model: model.name, level })
      } catch {}
    }
    return NextResponse.json({ useKeywordFallback: true, model: 'keyword' })
  } catch (error) {
    return NextResponse.json({ useKeywordFallback: true, model: 'keyword', error: String(error) })
  }
}
