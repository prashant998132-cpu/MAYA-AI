'use client'
import { useState, useEffect, useRef, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useSwipeable } from 'react-swipeable'
import { Mic, Send, Slash, X, Sun, Moon } from 'lucide-react'

import JarvisAvatar from './JarvisAvatar'
import RelationshipBar from './RelationshipBar'
import ToolCard from './ToolCard'
import TypewriterText from './TypewriterText'
import SoundWave from './SoundWave'
import CommandPalette from './CommandPalette'
import LiveStats from './LiveStats'
import SmartStorageAlert from './SmartStorageAlert'
import SmartSettings from './SmartSettings'
import SmartHistory from './SmartHistory'

import {
  getRelationship, incrementInteraction, updateStreak,
  getChats, saveChat, newChat, getPreferences, setPreferences,
  deleteAllData, exportAllData, type Message, type Chat, type Relationship
} from '@/lib/memory'
import { TOOLS, filterTools, CATEGORIES, CATEGORY_LABELS, type Tool } from '@/lib/links'
import { detectMode, detectTone, getGreeting, keywordFallback } from '@/lib/intelligence'

function TypingIndicator() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '10px 14px' }}>
      <div className="glass" style={{ padding: '10px 16px', borderRadius: '4px 18px 18px 18px', display: 'flex', gap: 5 }}>
        {[0, 1, 2].map(i => (
          <motion.div key={i} className="typing-dot"
            animate={{ y: [0, -6, 0] }}
            transition={{ duration: 0.6, repeat: Infinity, delay: i * 0.15 }}
          />
        ))}
      </div>
    </div>
  )
}

function ChatBubble({ msg, isNew }: { msg: Message; isNew?: boolean }) {
  const isUser = msg.role === 'user'
  return (
    <motion.div
      initial={isNew ? { opacity: 0, y: 16, scale: 0.96 } : false}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 300, damping: 25 }}
      style={{ display: 'flex', justifyContent: isUser ? 'flex-end' : 'flex-start', padding: '4px 12px' }}
    >
      <div className={isUser ? 'bubble-user' : 'bubble-jarvis'}>
        {isNew && !isUser
          ? <TypewriterText text={msg.content} speed={12} />
          : <span style={{ whiteSpace: 'pre-wrap', fontSize: 14, lineHeight: 1.5 }}>{msg.content}</span>
        }
        {msg.confidence && !isUser && (
          <span className="confidence-badge">{Math.round(msg.confidence * 100)}% sure</span>
        )}
        {msg.tools && msg.tools.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
            {msg.tools.map(t => (
              <a key={t.id} href={t.url} target="_blank" rel="noopener noreferrer"
                onClick={() => import('@/lib/memory').then(m => m.trackToolClick(t.id))}
                style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 10, background: 'rgba(255,26,136,0.15)', border: '1px solid rgba(255,26,136,0.3)', color: 'var(--text)', textDecoration: 'none', fontSize: 12 }}
              >
                🔗 {t.name} <span style={{ fontSize: 10, color: 'var(--cyan)' }}>↗</span>
              </a>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  )
}

function ToolsPanel({ show, onClose, category, onCategoryChange }: { show: boolean; onClose: () => void; category: string; onCategoryChange: (c: string) => void }) {
  const [search, setSearch] = useState('')
  const tools = filterTools(category, search)

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
          transition={{ type: 'spring', stiffness: 300, damping: 35 }}
          style={{ position: 'fixed', top: 0, right: 0, bottom: 0, width: 'min(320px, 90vw)', zIndex: 200, background: 'rgba(5,5,15,0.97)', backdropFilter: 'blur(24px)', borderLeft: '1px solid rgba(255,26,136,0.2)', display: 'flex', flexDirection: 'column' }}
        >
          <div style={{ padding: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,26,136,0.15)' }}>
            <span style={{ fontWeight: 700, color: 'var(--pink)' }}>🛠️ Tools ({tools.length})</span>
            <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--muted)', cursor: 'pointer' }}><X size={18} /></button>
          </div>
          <div style={{ padding: '8px 16px' }}>
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search tools..." style={{ width: '100%', padding: '8px 12px', borderRadius: 10, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,26,136,0.2)', color: 'var(--text)', fontSize: 13, outline: 'none' }} />
          </div>
          <div style={{ display: 'flex', gap: 6, padding: '4px 16px', overflowX: 'auto', scrollbarWidth: 'none' }}>
            {CATEGORIES.map(cat => (
              <button key={cat} onClick={() => onCategoryChange(cat)}
                style={{ padding: '6px 12px', borderRadius: 10, background: category === cat ? 'linear-gradient(135deg, #ff1a88, #7c3aed)' : 'rgba(255,255,255,0.08)', border: 'none', color: 'var(--text)', cursor: 'pointer', fontSize: 12, whiteSpace: 'nowrap' }}>
                {(CATEGORY_LABELS as Record<string,string>)[cat] || cat}
              </button>
            ))}
          </div>
          <div style={{ flex: 1, overflowY: 'auto', padding: '8px 12px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {tools.map(tool => <ToolCard key={tool.id} tool={tool} />)}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export default function ChatInterface() {
  const [chat, setChat] = useState<Chat | null>(null)
  const [input, setInput] = useState('')
  const [isThinking, setIsThinking] = useState(false)
  const [showTools, setShowTools] = useState(false)
  const [toolCategory, setToolCategory] = useState('all')
  const [relationship, setRelationship] = useState<Relationship | null>(null)
  const [justLeveledUp, setJustLeveledUp] = useState(false)
  const [showCmdPalette, setShowCmdPalette] = useState(false)
  const [isListening, setIsListening] = useState(false)
  const [streak, setStreak] = useState(0)
  const [theme, setTheme] = useState<'dark' | 'light'>('dark')
  const [newMsgIds, setNewMsgIds] = useState<Set<string>>(new Set())
  const [proactiveSuggestion, setProactiveSuggestion] = useState('')
  const [activeTab, setActiveTab] = useState<'chat' | 'tools' | 'history' | 'settings'>('chat')
  const [showSettings, setShowSettings] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const recognitionRef = useRef<unknown>(null)

  useEffect(() => {
    const rel = getRelationship()
    setRelationship(rel)
    const s = updateStreak()
    setStreak(s.currentStreak)
    let c = import('@/lib/memory').then(m => m.getActiveChat()).then(c => {
      if (!c) { import('@/lib/memory').then(m => { const nc = m.newChat(); setChat(nc) }) }
      else setChat(c)
    })
    const prefs = getPreferences()
    setTheme(prefs.theme)
    if (rel.totalInteractions > 0) setProactiveSuggestion(getGreeting(rel.level))
  }, [])

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [chat?.messages])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.key === '/' || (e.ctrlKey && e.key === 'k')) && e.target === document.body) {
        e.preventDefault(); setShowCmdPalette(true)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  useEffect(() => {
    import('@/lib/memory').then(m => {
      const c = m.getActiveChat() || m.newChat()
      setChat(c)
    })
  }, [])

  const swipeHandlers = useSwipeable({
    onSwipedLeft: () => setShowTools(true),
    onSwipedRight: () => setShowTools(false),
    onSwipedUp: () => startVoice(),
    trackMouse: false, delta: 60,
  })

  const addMessage = useCallback((msg: Message) => {
    setChat(prev => {
      if (!prev) return prev
      const updated = { ...prev, messages: [...prev.messages, msg], title: prev.messages.length === 0 ? msg.content.slice(0, 40) : prev.title, updatedAt: Date.now() }
      saveChat(updated)
      return updated
    })
    if (msg.role === 'jarvis') {
      setNewMsgIds(prev => new Set([...prev, msg.id]))
      setTimeout(() => setNewMsgIds(prev => { const s = new Set(prev); s.delete(msg.id); return s }), 5000)
    }
  }, [])

  const sendMessage = async (text: string = input.trim()) => {
    if (!text || isThinking) return
    setInput('')
    setProactiveSuggestion('')
    const userMsg: Message = { id: `u_${Date.now()}`, role: 'user', content: text, timestamp: Date.now() }
    addMessage(userMsg)
    setIsThinking(true)
    const { relationship: newRel, justLeveledUp: lu } = incrementInteraction()
    setRelationship(newRel)
    if (lu) { setJustLeveledUp(true); setTimeout(() => setJustLeveledUp(false), 4000) }
    const messages = [...(chat?.messages || []), userMsg]

    try {
      const res = await fetch('/api/intent', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input: text, context: messages.slice(-5).map(m => ({ role: m.role, content: m.content })), level: newRel.level })
      })
      const data = await res.json()

      if (data.useKeywordFallback) {
        const fallback = keywordFallback(text)
        const tools = fallback ? TOOLS.filter(t => fallback.tools.includes(t.name)).slice(0, 3).map(t => ({ id: t.id, name: t.name, url: t.url })) : []
        addMessage({ id: `j_${Date.now()}`, role: 'jarvis', content: fallback ? fallback.response : 'Main samajh nahi paya — thoda clear bolo? 😊', timestamp: Date.now(), tools })
      } else {
        const relevantTools = data.category ? TOOLS.filter(t => t.category === data.category).slice(0, 3).map(t => ({ id: t.id, name: t.name, url: t.url })) : []
        addMessage({ id: `j_${Date.now()}`, role: 'jarvis', content: data.response || 'Ho jayega! Yeh dekho 👇', timestamp: Date.now(), intent: data.intent, confidence: data.confidence, tools: relevantTools })
        if (data.category) setToolCategory(data.category)
      }
    } catch {
      const fallback = keywordFallback(text)
      addMessage({ id: `j_${Date.now()}`, role: 'jarvis', content: fallback ? fallback.response : 'Offline mode — keyword se: ' + (fallback?.tools.join(', ') || 'kuch nahi mila'), timestamp: Date.now(), tools: fallback ? TOOLS.filter(t => fallback.tools.includes(t.name)).map(t => ({ id: t.id, name: t.name, url: t.url })) : [] })
    } finally {
      setIsThinking(false)
    }
  }

  const startVoice = () => {
    const SR = (window as unknown as Record<string, unknown>).SpeechRecognition || (window as unknown as Record<string, unknown>).webkitSpeechRecognition
    if (!SR) return
    if (isListening) { (recognitionRef.current as { stop: () => void })?.stop(); setIsListening(false); return }
    const recognition = new (SR as new () => { lang: string; continuous: boolean; onresult: (e: unknown) => void; onend: () => void; start: () => void })()
    recognition.lang = 'hi-IN'; recognition.continuous = false
    recognition.onresult = (e: unknown) => { setInput((e as { results: { transcript: string }[][] }).results[0][0].transcript) }
    recognition.onend = () => setIsListening(false)
    recognition.start(); recognitionRef.current = recognition; setIsListening(true)
  }

  const handleCommand = (action: string) => {
    if (action.startsWith('filter:')) { setToolCategory(action.replace('filter:', '')); setShowTools(true) }
    else if (action === 'clear') { import('@/lib/memory').then(m => { const c = m.newChat(); setChat(c) }) }
    else if (action === 'export') exportChatPDF()
    else if (action === 'privacy') alert(`JARVIS jaanta hai:\nLevel: ${relationship?.level}\nInteractions: ${relationship?.totalInteractions}\nStreak: ${streak} days`)
    else if (action === 'streak') alert(`🔥 Current streak: ${streak} days!`)
    else if (action === 'level') alert(`⭐ Level ${relationship?.level}\n${relationship?.totalInteractions} total interactions`)
  }

  const exportChatPDF = async () => {
    if (!chat) return
    const { default: jsPDF } = await import('jspdf')
    const doc = new jsPDF()
    doc.setFontSize(18); doc.setTextColor(255, 26, 136)
    doc.text('JARVIS AI — Chat Export', 15, 20)
    doc.setFontSize(9); doc.setTextColor(150, 150, 170)
    doc.text(`${chat.title} | ${new Date().toLocaleDateString()}`, 15, 28)
    let y = 40
    chat.messages.forEach(msg => {
      const isUser = msg.role === 'user'
      doc.setFillColor(isUser ? 30 : 15, isUser ? 15 : 25, isUser ? 50 : 35)
      const lines = doc.splitTextToSize(msg.content, 160)
      const h = lines.length * 6 + 8
      doc.roundedRect(isUser ? 35 : 10, y - 4, 165, h, 3, 3, 'F')
      doc.setTextColor(isUser ? 180 : 255, isUser ? 130 : 26, isUser ? 255 : 136)
      doc.setFontSize(7); doc.text(isUser ? 'You' : 'JARVIS', isUser ? 37 : 12, y + 2)
      doc.setTextColor(230, 230, 240); doc.setFontSize(9); doc.text(lines, isUser ? 37 : 12, y + 8)
      y += h + 5
      if (y > 270) { doc.addPage(); y = 15 }
    })
    doc.save(`JARVIS-${Date.now()}.pdf`)
  }

  if (!chat || !relationship) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh' }}>
      <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
        style={{ width: 40, height: 40, border: '3px solid rgba(255,26,136,0.3)', borderTopColor: '#ff1a88', borderRadius: '50%' }} />
    </div>
  )

  return (
    <div {...swipeHandlers} style={{ display: 'flex', flexDirection: 'column', height: '100vh', position: 'relative', zIndex: 2 }}>
      <SmartStorageAlert />
      
      {/* Header */}
      <div className="glass" style={{ padding: '10px 16px', display: 'flex', alignItems: 'center', gap: 12, borderRadius: 0, borderBottom: '1px solid rgba(255,26,136,0.15)', flexShrink: 0 }}>
        <JarvisAvatar isThinking={isThinking} level={relationship.level} size={40} />
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontWeight: 800, fontSize: 16, fontFamily: 'Courier New', letterSpacing: 2 }} className="glow-text">JARVIS</span>
            <span style={{ fontSize: 10, padding: '2px 8px', borderRadius: 10, background: isThinking ? 'rgba(0,212,255,0.15)' : 'rgba(0,255,136,0.15)', color: isThinking ? 'var(--cyan)' : '#00ff88' }}>
              {isThinking ? '🧠 Thinking...' : '🟢 Online'}
            </span>
            {streak > 1 && <span className="streak-counter">🔥 {streak}</span>}
          </div>
          <RelationshipBar relationship={relationship} justLeveledUp={justLeveledUp} />
        </div>
        <button onClick={() => setShowCmdPalette(true)} style={{ background: 'none', border: 'none', color: 'var(--muted)', cursor: 'pointer', padding: 6 }} title="Command Palette (/)">
          <Slash size={16} />
        </button>
        <button onClick={() => { const t = theme === 'dark' ? 'light' : 'dark'; setTheme(t); setPreferences({ theme: t }) }} style={{ background: 'none', border: 'none', color: 'var(--muted)', cursor: 'pointer', padding: 6 }}>
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>
      </div>

      {/* Chat messages */}
      <div style={{ flex: 1, overflowY: 'auto', paddingBottom: 8 }}>
        <AnimatePresence>
          {proactiveSuggestion && (
            <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              style={{ margin: '12px 16px', padding: '10px 14px', borderRadius: 12, background: 'rgba(255,26,136,0.08)', border: '1px solid rgba(255,26,136,0.2)', fontSize: 13, color: 'var(--text)', cursor: 'pointer' }}
              onClick={() => sendMessage(proactiveSuggestion)}
            >
              💡 {proactiveSuggestion}
            </motion.div>
          )}
        </AnimatePresence>

        {chat.messages.length === 0 && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }}>
            <LiveStats />
            <div style={{ textAlign: 'center', padding: '20px 24px', color: 'var(--muted)', fontSize: 13 }}>
              <div style={{ fontSize: 32, marginBottom: 8 }}>🤖</div>
              <div>{getGreeting(relationship.level)}</div>
              <div style={{ marginTop: 8, fontSize: 11 }}>Type, speak, or swipe left for tools · / for commands</div>
            </div>
          </motion.div>
        )}

        {chat.messages.map(msg => (
          <ChatBubble key={msg.id} msg={msg} isNew={newMsgIds.has(msg.id)} />
        ))}
        {isThinking && <TypingIndicator />}
        <div ref={bottomRef} />
      </div>

      {/* Input bar */}
      <div style={{ padding: '8px 12px', flexShrink: 0, borderTop: '1px solid rgba(255,26,136,0.1)' }}>
        <div className="input-wrapper">
          <motion.button onClick={startVoice} whileTap={{ scale: 0.9 }}
            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 6, color: isListening ? 'var(--pink)' : 'var(--muted)', flexShrink: 0 }}>
            {isListening ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <Mic size={18} color="var(--pink)" />
                <SoundWave isActive={true} bars={12} height={20} />
              </div>
            ) : <Mic size={18} />}
          </motion.button>
          <textarea className="chat-input" value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage() } if (e.key === '/' && !input) setShowCmdPalette(true) }}
            placeholder="Message JARVIS... (/ for commands)"
            rows={1} style={{ lineHeight: 1.5 }}
          />
          <motion.button onClick={() => sendMessage()} whileTap={{ scale: 0.9 }}
            disabled={!input.trim() || isThinking} className="jarvis-btn"
            style={{ padding: '8px 14px', opacity: input.trim() ? 1 : 0.4, flexShrink: 0 }}>
            <Send size={16} />
          </motion.button>
        </div>
      </div>

      {/* Bottom nav */}
      <div className="bottom-nav">
        {([
          { tab: 'chat', icon: '💬', label: 'Chat' },
          { tab: 'tools', icon: '🛠️', label: 'Tools' },
          { tab: 'history', icon: '📋', label: 'History' },
          { tab: 'settings', icon: '⚙️', label: 'Settings' },
        ] as const).map(({ tab, icon, label }) => (
          <button key={tab} className={activeTab === tab ? 'active' : ''}
            onClick={() => {
              setActiveTab(tab)
              if (tab === 'tools') setShowTools(true)
              if (tab === 'chat') setShowTools(false)
              if (tab === 'history') setShowHistory(true)
              if (tab === 'settings') setShowSettings(true)
            }}>
            <span style={{ fontSize: 18 }}>{icon}</span>
            <span>{label}</span>
          </button>
        ))}
      </div>

      <ToolsPanel show={showTools} onClose={() => setShowTools(false)} category={toolCategory} onCategoryChange={setToolCategory} />
      <CommandPalette isOpen={showCmdPalette} onClose={() => setShowCmdPalette(false)} onAction={handleCommand} />
      <SmartSettings isOpen={showSettings} onClose={() => setShowSettings(false)} />
      <SmartHistory isOpen={showHistory} onClose={() => setShowHistory(false)} onSelectChat={(c) => setChat(c)} />
    </div>
  )
}
