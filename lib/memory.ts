import Dexie, { type Table } from 'dexie'

export const KEYS = {
  CHATS: 'jarvis_chats',
  ACTIVE: 'jarvis_active_chat',
  LINK_PREFS: 'jarvis_link_prefs',
  PREFS: 'jarvis_preferences',
  RELATIONSHIP: 'jarvis_relationship',
  ANALYTICS: 'jarvis_owner_analytics',
  PROFILE: 'jarvis_user_profile',
  WORKFLOWS: 'jarvis_workflows',
  DEAD_LINKS: 'jarvis_dead_links',
  STREAK: 'jarvis_streak',
}

class JarvisDB extends Dexie {
  memories!: Table<MemoryEntry>
  voiceNotes!: Table<VoiceNote>
  journals!: Table<JournalEntry>

  constructor() {
    super('JarvisDB')
    this.version(1).stores({
      memories: '++id, type, timestamp, text',
      voiceNotes: '++id, timestamp, duration',
      journals: '++id, date, mood',
    })
  }
}

export const db = new JarvisDB()

export interface Message {
  id: string
  role: 'user' | 'jarvis'
  content: string
  timestamp: number
  intent?: string
  confidence?: number
  tools?: { id: string; name: string; url: string }[]
  emotion?: string
  mode?: string
}

export interface Chat {
  id: string
  title: string
  messages: Message[]
  createdAt: number
  updatedAt: number
}

export interface Relationship {
  level: number
  totalInteractions: number
  lastSeen: number
  xp: number
}

export interface UserProfile {
  name?: string
  language: 'hindi' | 'english' | 'hinglish'
  goals: string[]
  likes: string[]
  dislikes: string[]
  habits: string[]
  chatStyle: string
  lastUpdated: number
}

export interface SmartStorageStatus {
  used: number
  total: number
  percent: number
  warning: boolean
  critical: boolean
}

export interface MemoryEntry {
  id?: number
  type: 'fact' | 'preference' | 'goal' | 'habit' | 'emotion'
  text: string
  timestamp: number
}

export interface VoiceNote {
  id?: number
  timestamp: number
  duration: number
  transcript: string
  mood: string
}

export interface JournalEntry {
  id?: number
  date: string
  mood: string
  summary: string
  highlights: string[]
  streakDay: number
}

function lsGet<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key)
    return v ? JSON.parse(v) : fallback
  } catch { return fallback }
}

function lsSet(key: string, value: unknown): void {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch {}
}

export async function getStorageStatus(): Promise<SmartStorageStatus> {
  try {
    const estimate = await navigator.storage?.estimate()
    const used = estimate?.usage || 0
    const total = estimate?.quota || 50 * 1024 * 1024
    const percent = Math.round((used / total) * 100)
    return { used, total, percent, warning: percent >= 70, critical: percent >= 90 }
  } catch {
    let size = 0
    for (const key in localStorage) {
      if (localStorage.hasOwnProperty(key)) {
        size += (localStorage[key].length + key.length) * 2
      }
    }
    const percent = Math.round((size / (5 * 1024 * 1024)) * 100)
    return { used: size, total: 5 * 1024 * 1024, percent, warning: percent >= 70, critical: percent >= 90 }
  }
}

export function autoCleanStorage(): void {
  const chats = getChats()
  if (chats.length > 5) {
    const sorted = [...chats].sort((a, b) => a.updatedAt - b.updatedAt)
    const toDelete = sorted.slice(0, Math.ceil(sorted.length / 3))
    const remaining = chats.filter(c => !toDelete.find(d => d.id === c.id))
    lsSet(KEYS.CHATS, remaining)
  }
}

export function getProfile(): UserProfile {
  return lsGet<UserProfile>(KEYS.PROFILE, {
    language: 'hinglish', goals: [], likes: [],
    dislikes: [], habits: [], chatStyle: 'casual', lastUpdated: Date.now(),
  })
}

export function updateProfile(updates: Partial<UserProfile>): void {
  const profile = getProfile()
  lsSet(KEYS.PROFILE, { ...profile, ...updates, lastUpdated: Date.now() })
}

export function extractProfileInfo(message: string): void {
  const profile = getProfile()
  const lower = message.toLowerCase()
  const nameMatch = message.match(/mera naam (.+?) hai|my name is (.+?)[\.\,\!]/i)
  if (nameMatch) updateProfile({ name: (nameMatch[1] || nameMatch[2]).trim() })
  const goalMatch = message.match(/mujhe (.+?) banana hai|i want to (.+?)[\.!]/i)
  if (goalMatch) {
    const goal = (goalMatch[1] || goalMatch[2]).trim()
    const existing = profile.goals || []
    if (!existing.includes(goal)) updateProfile({ goals: [...existing.slice(-4), goal] })
  }
}

export function getChats(): Chat[] { return lsGet<Chat[]>(KEYS.CHATS, []) }

export function saveChat(chat: Chat): void {
  const chats = getChats()
  const idx = chats.findIndex(c => c.id === chat.id)
  if (idx >= 0) chats[idx] = chat
  else chats.push(chat)
  lsSet(KEYS.CHATS, chats)
}

export function newChat(): Chat {
  const chat: Chat = {
    id: `chat_${Date.now()}`, title: 'New Chat',
    messages: [], createdAt: Date.now(), updatedAt: Date.now(),
  }
  saveChat(chat)
  lsSet(KEYS.ACTIVE, chat.id)
  return chat
}

export function getActiveChat(): Chat | null {
  const id = lsGet<string>(KEYS.ACTIVE, '')
  if (!id) return null
  return getChats().find(c => c.id === id) || null
}

export function deleteChat(chatId: string): void {
  lsSet(KEYS.CHATS, getChats().filter(c => c.id !== chatId))
}

export function getRelationship(): Relationship {
  return lsGet<Relationship>(KEYS.RELATIONSHIP, {
    level: 1, totalInteractions: 0, lastSeen: Date.now(), xp: 0,
  })
}

const XP_PER_LEVEL = [0, 0, 20, 60, 150, 300]

export function getLevelProgress(rel: Relationship): number {
  const currentXP = rel.xp - XP_PER_LEVEL[rel.level] || 0
  const neededXP = (XP_PER_LEVEL[rel.level + 1] || 500) - XP_PER_LEVEL[rel.level]
  return Math.min(100, Math.round((currentXP / neededXP) * 100))
}

export function incrementInteraction(): { relationship: Relationship; justLeveledUp: boolean } {
  const rel = getRelationship()
  const newXP = rel.xp + 1
  const newTotal = rel.totalInteractions + 1
  let newLevel = rel.level
  let justLeveledUp = false
  if (newLevel < 5 && newXP >= XP_PER_LEVEL[newLevel + 1]) { newLevel++; justLeveledUp = true }
  const updated: Relationship = { level: newLevel, totalInteractions: newTotal, lastSeen: Date.now(), xp: newXP }
  lsSet(KEYS.RELATIONSHIP, updated)
  return { relationship: updated, justLeveledUp }
}

export function updateStreak(): { currentStreak: number; isNewDay: boolean } {
  const stored = lsGet<{ lastDate: string; currentStreak: number }>(KEYS.STREAK, { lastDate: '', currentStreak: 0 })
  const today = new Date().toDateString()
  const yesterday = new Date(Date.now() - 86400000).toDateString()
  if (stored.lastDate === today) return { currentStreak: stored.currentStreak, isNewDay: false }
  const newStreak = stored.lastDate === yesterday ? stored.currentStreak + 1 : 1
  lsSet(KEYS.STREAK, { lastDate: today, currentStreak: newStreak })
  return { currentStreak: newStreak, isNewDay: true }
}

export interface Preferences {
  theme: 'dark' | 'light'
  personalityMode: 'default' | 'motivation' | 'chill' | 'focus' | 'philosopher' | 'roast'
  voiceEnabled: boolean
  hapticEnabled: boolean
  notificationsEnabled: boolean
  lowPowerMode: boolean
}

export function getPreferences(): Preferences {
  return lsGet<Preferences>(KEYS.PREFS, {
    theme: 'dark', personalityMode: 'default',
    voiceEnabled: true, hapticEnabled: true,
    notificationsEnabled: false, lowPowerMode: false,
  })
}

export function setPreferences(prefs: Partial<Preferences>): void {
  lsSet(KEYS.PREFS, { ...getPreferences(), ...prefs })
}

export function trackToolClick(toolId: string): void {
  const analytics = lsGet<Record<string, number>>(KEYS.ANALYTICS, {})
  analytics[toolId] = (analytics[toolId] || 0) + 1
  lsSet(KEYS.ANALYTICS, analytics)
}

export function getToolUsage(toolId: string): number {
  return lsGet<Record<string, number>>(KEYS.ANALYTICS, {})[toolId] || 0
}

export async function saveMemory(entry: Omit<MemoryEntry, 'id'>): Promise<void> {
  await db.memories.add(entry)
  const count = await db.memories.count()
  if (count > 500) {
    const oldest = await db.memories.orderBy('timestamp').first()
    if (oldest?.id) await db.memories.delete(oldest.id)
  }
}

export async function searchMemories(query: string): Promise<MemoryEntry[]> {
  const all = await db.memories.toArray()
  return all.filter(m => m.text.toLowerCase().includes(query.toLowerCase())).slice(-10)
}

export async function getAllMemories(): Promise<MemoryEntry[]> {
  return db.memories.orderBy('timestamp').reverse().limit(50).toArray()
}

export async function saveVoiceNote(note: Omit<VoiceNote, 'id'>): Promise<void> {
  await db.voiceNotes.add(note)
}

export async function getVoiceNotes(): Promise<VoiceNote[]> {
  return db.voiceNotes.orderBy('timestamp').reverse().limit(20).toArray()
}

export async function saveJournalEntry(entry: Omit<JournalEntry, 'id'>): Promise<void> {
  const existing = await db.journals.where('date').equals(entry.date).first()
  if (existing?.id) await db.journals.update(existing.id, entry)
  else await db.journals.add(entry)
}

export function exportAllData(): void {
  const data = {
    chats: lsGet(KEYS.CHATS, []),
    preferences: lsGet(KEYS.PREFS, {}),
    relationship: lsGet(KEYS.RELATIONSHIP, {}),
    streak: lsGet(KEYS.STREAK, {}),
    analytics: lsGet(KEYS.ANALYTICS, {}),
    profile: lsGet(KEYS.PROFILE, {}),
    exported: new Date().toISOString(),
    version: '6.0.0',
  }
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `JARVIS-backup-${Date.now()}.json`
  a.click()
}

export function deleteAllData(): void {
  Object.values(KEYS).forEach(k => localStorage.removeItem(k))
  db.memories.clear()
  db.voiceNotes.clear()
  db.journals.clear()
}
