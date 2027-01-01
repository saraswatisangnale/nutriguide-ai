import { useCallback, useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Copy,
  Edit3,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  Send,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest, getAuthToken } from '../services/api.ts';

interface SessionRow {
  id: string;
  title: string;
  provider: string;
  updatedAt?: string;
}

interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  provider?: string;
}

const SUGGESTED_PROMPTS = [
  'Suggest a high-protein vegetarian breakfast.',
  'Create a balanced Indian meal plan.',
  'What can I eat instead of rice?',
  'Suggest healthy meals within ₹150 per day.',
  'Compare paneer, tofu, and soya chunks.',
  'Suggest a healthy pre-workout snack.',
  'What can I cook using potatoes, tomatoes, and rice?',
  'Suggest affordable sources of protein for students.',
];

export function ChatAssistantPage() {
  const { showToast } = useToast();
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');
  const [includeProfile, setIncludeProfile] = useState(true);
  const [streaming, setStreaming] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  const abortRef = useRef<AbortController | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  const loadSessions = useCallback(async () => {
    try {
      const res = await apiRequest<{ sessions: SessionRow[] }>('/ai/sessions');
      setSessions(res.sessions);
      return res.sessions;
    } catch {
      return [];
    }
  }, []);

  const loadMessages = useCallback(async (sessionId: string) => {
    try {
      const res = await apiRequest<{ messages: ChatMsg[] }>(`/ai/sessions/${sessionId}/messages`);
      setMessages(res.messages);
    } catch {
      setMessages([]);
    }
  }, []);

  useEffect(() => {
    loadSessions().then((list) => {
      if (list.length > 0) {
        setActiveId(list[0].id);
        loadMessages(list[0].id);
      }
    });
  }, [loadSessions, loadMessages]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streaming]);

  const createNewSession = async (): Promise<string | null> => {
    try {
      const res = await apiRequest<{ session: SessionRow }>('/ai/sessions', {
        method: 'POST',
        body: JSON.stringify({ title: 'New Conversation' }),
      });
      setSessions((prev) => [res.session, ...prev]);
      setActiveId(res.session.id);
      setMessages([]);
      setErrorMsg('');
      return res.session.id;
    } catch (err) {
      showToast('Could not create chat', 'error', err instanceof Error ? err.message : undefined);
      return null;
    }
  };

  const sendMessage = async (textOverride?: string) => {
    const prompt = (textOverride ?? input).trim();
    if (!prompt || streaming) return;

    let sessionId = activeId;
    if (!sessionId) {
      sessionId = await createNewSession();
      if (!sessionId) return;
    }

    setInput('');
    setErrorMsg('');
    setStatusNotice('');
    setStreaming(true);

    const userMsg: ChatMsg = { id: `tmp-u-${Date.now()}`, role: 'user', content: prompt };
    const assistantTempId = `tmp-a-${Date.now()}`;
    setMessages((prev) => [...prev, userMsg, { id: assistantTempId, role: 'assistant', content: '' }]);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'NutriGuide-Client',
      };
      const token = getAuthToken();
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers,
        credentials: 'include',
        signal: controller.signal,
        body: JSON.stringify({ sessionId, message: prompt, includeProfile }),
      });

      if (!res.ok || !res.body) {
        const errPayload = await res.json().catch(() => ({ error: 'AI chat request failed.' }));
        throw new Error(String(errPayload.error || 'Could not reach AI assistant.'));
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let currentEvent = 'message';
      let eventData: string[] = [];
      let receivedText = false;
      let receivedDone = false;
      let receivedError = false;

      const dispatchEvent = () => {
        if (!eventData.length) {
          currentEvent = 'message';
          return;
        }
        try {
          const data = JSON.parse(eventData.join('\n')) as Record<string, unknown>;
          if (currentEvent === 'delta' && typeof data.text === 'string') {
            receivedText ||= Boolean(data.text);
            setStatusNotice('');
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantTempId ? { ...m, content: m.content + data.text } : m))
            );
          } else if ((currentEvent === 'status' || currentEvent === 'notice') && typeof data.message === 'string') {
            setStatusNotice(data.message);
          } else if (currentEvent === 'done') {
            receivedDone = true;
            if (!receivedText) {
              receivedError = true;
              setErrorMsg('The AI finished without returning text. Please try again.');
              setMessages((prev) => prev.filter((m) => m.id !== assistantTempId));
            } else {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantTempId
                    ? { ...m, id: String(data.messageId || assistantTempId), provider: String(data.provider || '') }
                    : m
                )
              );
            }
          } else if (currentEvent === 'error') {
            receivedError = true;
            setErrorMsg(String(data.error || 'Streaming error occurred.'));
            setMessages((prev) => prev.filter((m) => !(m.id === assistantTempId && !m.content)));
          }
        } catch {
          setErrorMsg('The AI response contained an unreadable stream event. Please try again.');
        }
        currentEvent = 'message';
        eventData = [];
      };

      const processLine = (rawLine: string) => {
        const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
        if (!line) {
          dispatchEvent();
          return;
        }
        if (line.startsWith(':')) return;
        const separator = line.indexOf(':');
        const field = separator < 0 ? line : line.slice(0, separator);
        const value = separator < 0 ? '' : line.slice(separator + 1).replace(/^ /, '');
        if (field === 'event') currentEvent = value;
        if (field === 'data') eventData.push(value);
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) processLine(line);
      }
      buffer += decoder.decode();
      if (buffer) processLine(buffer);
      processLine('');
      if (!receivedDone && !receivedError && !controller.signal.aborted) {
        throw new Error('The AI response ended before it was complete. Please try again.');
      }
      if (receivedDone) {
        setSessions((prev) => prev.map((session) =>
          session.id === sessionId && session.title === 'New Conversation'
            ? { ...session, title: prompt.replace(/\s+/g, ' ').slice(0, 46) }
            : session
        ));
      }
    } catch (err) {
      if (!controller.signal.aborted && (err as Error)?.name !== 'AbortError') {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to send message.');
        setMessages((prev) => prev.filter((m) => !(m.id === assistantTempId && !m.content)));
      } else {
        setMessages((prev) => prev.filter((m) => !(m.id === assistantTempId && !m.content)));
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  const stopGeneration = () => {
    abortRef.current?.abort();
    setStreaming(false);
  };

  const deleteSession = async (id: string) => {
    await apiRequest(`/ai/sessions/${id}`, { method: 'DELETE' }).catch(() => {});
    const remaining = sessions.filter((s) => s.id !== id);
    setSessions(remaining);
    if (activeId === id) {
      if (remaining.length > 0) {
        setActiveId(remaining[0].id);
        loadMessages(remaining[0].id);
      } else {
        setActiveId(null);
        setMessages([]);
      }
    }
  };

  const saveRename = async (id: string) => {
    if (!renameText.trim()) return;
    await apiRequest(`/ai/sessions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ title: renameText.trim() }),
    }).catch(() => {});
    setSessions((prev) => prev.map((s) => (s.id === id ? { ...s, title: renameText.trim() } : s)));
    setRenamingId(null);
  };

  const toggleVoiceInput = () => {
    const SpeechRec = (window as unknown as {
      SpeechRecognition?: new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; onerror: () => void; start: () => void; stop: () => void };
      webkitSpeechRecognition?: new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; onerror: () => void; start: () => void; stop: () => void };
    }).SpeechRecognition || (window as unknown as { webkitSpeechRecognition?: new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; onerror: () => void; start: () => void; stop: () => void } }).webkitSpeechRecognition;

    if (!SpeechRec) {
      showToast('Voice input unavailable', 'info', 'Your browser does not support speech recognition.');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = 'en-IN';
    setListening(true);
    rec.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript;
      if (transcript) setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    rec.start();
  };

  const toggleSpeak = (msg: ChatMsg) => {
    if (!('speechSynthesis' in window)) {
      showToast('Text-to-speech unavailable in this browser', 'info');
      return;
    }
    if (speakingId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(msg.content.replace(/[#*_`]/g, ''));
    utter.onend = () => setSpeakingId(null);
    setSpeakingId(msg.id);
    window.speechSynthesis.speak(utter);
  };

  const copyMessage = (text: string) => {
    navigator.clipboard?.writeText(text);
    showToast('Copied to clipboard', 'success');
  };

  const regenerateLast = () => {
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    if (lastUser && !streaming) {
      sendMessage(lastUser.content);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 h-[calc(100vh-11rem)] min-h-[540px]">
      {/* Conversation History Sidebar */}
      <aside className="lg:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col overflow-hidden">
        <div className="p-3.5 border-b border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={createNewSession}
            className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
          >
            <Plus className="w-4 h-4" /> New Chat
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {sessions.length === 0 ? (
            <p className="text-xs text-slate-400 p-3 text-center">No saved conversations yet.</p>
          ) : (
            sessions.map((s) => (
              <div
                key={s.id}
                className={`group rounded-lg px-2.5 py-2 flex items-center justify-between gap-2 text-xs cursor-pointer ${
                  activeId === s.id
                    ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                onClick={() => {
                  setActiveId(s.id);
                  loadMessages(s.id);
                }}
              >
                {renamingId === s.id ? (
                  <input
                    autoFocus
                    value={renameText}
                    onChange={(e) => setRenameText(e.target.value)}
                    onBlur={() => saveRename(s.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') saveRename(s.id);
                    }}
                    onClick={(e) => e.stopPropagation()}
                    className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-emerald-500 rounded px-1.5 py-0.5 text-xs"
                  />
                ) : (
                  <span className="truncate font-medium flex-1">{s.title}</span>
                )}
                <div className="hidden group-hover:flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    aria-label="Rename chat"
                    onClick={() => {
                      setRenamingId(s.id);
                      setRenameText(s.title);
                    }}
                    className="p-0.5 hover:text-emerald-600"
                  >
                    <Edit3 className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    aria-label="Delete chat"
                    onClick={() => deleteSession(s.id)}
                    className="p-0.5 hover:text-rose-600"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
        <div className="p-3 border-t border-slate-200 dark:border-slate-800">
          <label className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
            <input
              type="checkbox"
              checked={includeProfile}
              onChange={(e) => setIncludeProfile(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600"
            />
            Share profile preferences with AI
          </label>
        </div>
      </aside>

      {/* Main Chat Panel */}
      <section className="lg:col-span-9 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold text-slate-900 dark:text-white text-sm">NutriGuide Assistant</h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              General nutrition education only · Never replaces medical care
            </p>
          </div>
          {statusNotice && <span className="text-xs text-amber-600 dark:text-amber-400">{statusNotice}</span>}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {messages.length === 0 ? (
            <div className="max-w-2xl mx-auto py-8">
              <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white text-center">
                Ask about meals, substitutions, recipes, or budgets
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 text-center mt-1">
                Responses personalize to your diet, allergies, cuisines, and INR budget when profile sharing is enabled.
              </p>
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {SUGGESTED_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendMessage(q)}
                    className="text-left px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-emerald-400 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/30 transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {m.role === 'assistant' ? (
                    m.content ? (
                      <div className="prose prose-sm dark:prose-invert max-w-none prose-p:my-1.5 prose-ul:my-1.5 prose-headings:my-2">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-500">{statusNotice || 'Waiting for the first response token...'}</span>
                    )
                  ) : (
                    <p className="whitespace-pre-wrap">{m.content}</p>
                  )}

                  {m.role === 'assistant' && m.content && !streaming && (
                    <div className="mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-700 flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                      <button type="button" onClick={() => copyMessage(m.content)} className="inline-flex items-center gap-1 hover:text-emerald-600">
                        <Copy className="w-3 h-3" /> Copy
                      </button>
                      <button type="button" onClick={() => toggleSpeak(m)} className="inline-flex items-center gap-1 hover:text-emerald-600">
                        {speakingId === m.id ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                        {speakingId === m.id ? 'Stop' : 'Read'}
                      </button>
                      <button type="button" onClick={regenerateLast} className="inline-flex items-center gap-1 hover:text-emerald-600">
                        <RefreshCw className="w-3 h-3" /> Regenerate
                      </button>
                      {m.provider && <span className="ml-auto capitalize">{m.provider}</span>}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}

          {errorMsg && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-800/50 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          )}
          <div ref={scrollEndRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="p-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
        >
          <button
            type="button"
            onClick={toggleVoiceInput}
            aria-label={listening ? 'Listening' : 'Voice input'}
            className={`p-2.5 rounded-lg border transition-colors ${
              listening
                ? 'border-rose-500 bg-rose-50 text-rose-600'
                : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask NutriGuide Assistant about nutrition, meals, or budget swaps..."
            className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
          />
          {streaming ? (
            <button
              type="button"
              onClick={stopGeneration}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-sm font-medium"
            >
              <Square className="w-3.5 h-3.5 fill-current" /> Stop
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50"
            >
              <Send className="w-4 h-4" /> Send
            </button>
          )}
        </form>
      </section>
    </div>
  );
}
