
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { 
  Mail, RefreshCcw, Copy, Trash2, Shield, Zap, Sparkles, Globe, 
  Database, Plus, CheckCircle2, AlertCircle, ChevronRight, X, 
  Settings, LayoutDashboard, ExternalLink, Activity, Terminal, 
  AlertTriangle, Instagram, Send, Check, Clock, FileText,
  MessageSquareQuote, Wand2, History, Laptop
} from 'lucide-react';
import { EmailMessage, Mailbox, UserDomain } from './types';
import { summarizeEmail, draftReply } from './services/geminiService';

const ADJECTIVES = ['silent', 'swift', 'brave', 'neon', 'bright', 'cyber', 'smart', 'wild', 'lucky', 'epic', 'bold', 'kind', 'ocean', 'cosmic', 'urban', 'crystal', 'digital', 'quantum', 'stellar'];
const NOUNS = ['fox', 'tiger', 'hawk', 'wolf', 'shark', 'pilot', 'ninja', 'expert', 'coder', 'ghost', 'nova', 'pulse', 'orbit', 'flux', 'node', 'link', 'core', 'stream', 'wave'];

// Helper to copy text to clipboard
const copyToClipboard = async (text: string): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (err) {
    const textArea = document.createElement("textarea");
    textArea.value = text;
    document.body.appendChild(textArea);
    textArea.select();
    const success = document.execCommand('copy');
    document.body.removeChild(textArea);
    return success;
  }
};

const App: React.FC = () => {
  // Persistence States
  const [domains, setDomains] = useState<UserDomain[]>(() => {
    const saved = localStorage.getItem('dcode_domains');
    return saved ? JSON.parse(saved) : [];
  });
  
  const [activeDomainId, setActiveDomainId] = useState<string>(() => {
    return localStorage.getItem('dcode_active_domain') || '';
  });

  // Functional States
  const [mailbox, setMailbox] = useState<Mailbox | null>(null);
  const [emails, setEmails] = useState<EmailMessage[]>([]);
  const [selectedEmail, setSelectedEmail] = useState<EmailMessage | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isAiProcessing, setIsAiProcessing] = useState(false);
  const [showSetup, setShowSetup] = useState(false);
  const [testStatus, setTestStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [errorNotification, setErrorNotification] = useState<string | null>(null);
  
  // Feedback States
  const [copiedStates, setCopiedStates] = useState<Record<string, boolean>>({});

  const activeDomain = domains.find(d => d.id === activeDomainId) || null;

  // Persistence Effects
  useEffect(() => {
    localStorage.setItem('dcode_domains', JSON.stringify(domains));
    if (activeDomainId) localStorage.setItem('dcode_active_domain', activeDomainId);
  }, [domains, activeDomainId]);

  const triggerCopyFeedback = (key: string) => {
    setCopiedStates(prev => ({ ...prev, [key]: true }));
    setTimeout(() => setCopiedStates(prev => ({ ...prev, [key]: false })), 2000);
  };

  const generateReadableName = () => {
    const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
    const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
    const num = Math.floor(Math.random() * 999) + 1;
    return `${adj}-${noun}-${num}`;
  };

  const generateMailbox = useCallback(() => {
    const domainName = activeDomain?.name || 'temp.d-code.dev';
    const randomName = generateReadableName();
    
    const newMailbox: Mailbox = {
      address: `${randomName}@${domainName}`.toLowerCase(),
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 60 * 60 * 1000)
    };
    setMailbox(newMailbox);
    setEmails([]);
    setSelectedEmail(null);
    setErrorNotification(null);

    if (!activeDomain) {
      setTimeout(() => {
        const welcome: EmailMessage = {
          id: 'welcome-' + Date.now(),
          from: 'System <bot@d-code.dev>',
          subject: 'Mode Simulasi Aktif 🚀',
          body: `Halo! Selamat datang di D-Code Temp Mail.\n\nAnda sedang menggunakan "Mode Simulasi". Dalam mode ini, Anda tidak akan menerima email asli dari internet.\n\nCara menerima email asli:\n1. Klik ikon Settings di pojok kanan atas.\n2. Hubungkan Domain Anda via Cloudflare Workers.\n3. Ikuti petunjuk yang disediakan di modal pengaturan.\n\nKlik "Check Mail" untuk mensimulasikan email masuk baru!`,
          timestamp: new Date(),
          isRead: false
        };
        setEmails([welcome]);
      }, 300);
    }
  }, [activeDomain]);

  useEffect(() => {
    generateMailbox();
  }, [activeDomainId, generateMailbox]);

  const checkNewEmails = useCallback(async () => {
    if (!mailbox) return;
    setIsRefreshing(true);
    
    if (!activeDomain?.workerUrl) {
      await new Promise(r => setTimeout(r, 800));
      if (Math.random() > 0.5) {
        const newMsg: EmailMessage = {
          id: 'sim-' + Math.random().toString(36).substr(2, 9),
          from: 'Service <no-reply@example.com>',
          subject: 'Verifikasi Akun Baru #' + Math.floor(Math.random() * 1000),
          body: 'Terima kasih telah mendaftar. Kode verifikasi Anda adalah: ' + Math.floor(Math.random() * 999999),
          timestamp: new Date(),
          isRead: false
        };
        setEmails(prev => [newMsg, ...prev]);
      }
      setIsRefreshing(false);
      return;
    }
    
    try {
      const response = await fetch(`${activeDomain.workerUrl}?address=${mailbox.address.toLowerCase()}`);
      if (response.ok) {
        const data = await response.json();
        const formatted: EmailMessage[] = data.map((msg: any) => ({
          ...msg,
          timestamp: new Date(msg.timestamp)
        }));
        setEmails(formatted.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime()));
        setErrorNotification(null);
      } else {
        throw new Error("Worker Error");
      }
    } catch (error) {
      console.error("Fetch failed", error);
      setErrorNotification("Gagal menghubungi Cloudflare Worker. Pastikan Worker aktif dan mengizinkan CORS.");
    } finally {
      setIsRefreshing(false);
    }
  }, [mailbox, activeDomain]);

  const handleAiSummarize = async (email: EmailMessage) => {
    if (email.aiSummary || isAiProcessing) return;
    setIsAiProcessing(true);
    try {
      const summary = await summarizeEmail(email.body, email.subject);
      setEmails(prev => prev.map(e => e.id === email.id ? { ...e, aiSummary: summary } : e));
      setSelectedEmail(prev => prev?.id === email.id ? { ...prev, aiSummary: summary } : prev);
    } catch (err) {
      setErrorNotification("Gagal membuat ringkasan AI.");
    } finally {
      setIsAiProcessing(false);
    }
  };

  const handleAiReply = async (email: EmailMessage) => {
    if (email.aiReply || isAiProcessing) return;
    setIsAiProcessing(true);
    try {
      const reply = await draftReply(email.body, 'professional');
      setEmails(prev => prev.map(e => e.id === email.id ? { ...e, aiReply: reply } : e));
      setSelectedEmail(prev => prev?.id === email.id ? { ...prev, aiReply: reply } : prev);
    } catch (err) {
      setErrorNotification("Gagal membuat draf balasan AI.");
    } finally {
      setIsAiProcessing(false);
    }
  };

  useEffect(() => {
    const interval = setInterval(() => {
        if (activeDomain) checkNewEmails();
    }, 15000);
    return () => clearInterval(interval);
  }, [checkNewEmails, activeDomain]);

  const testConnection = async (url: string) => {
    setTestStatus('loading');
    try {
      const res = await fetch(`${url}?address=test@ping.com`);
      setTestStatus(res.ok ? 'success' : 'error');
    } catch {
      setTestStatus('error');
    }
  };

  return (
    <div className="min-h-screen bg-[#FDFEFF] text-slate-900 selection:bg-indigo-100 flex flex-col font-sans antialiased">
      {errorNotification && (
        <div className="bg-rose-500 text-white px-6 py-3 flex items-center justify-between animate-in slide-in-from-top duration-300 fixed top-0 left-0 w-full z-[100] shadow-xl">
          <div className="flex items-center gap-3 max-w-7xl mx-auto w-full">
            <AlertTriangle className="w-5 h-5" />
            <p className="text-sm font-bold">{errorNotification}</p>
            <button onClick={() => setErrorNotification(null)} className="ml-auto p-1 hover:bg-rose-600 rounded-lg">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      <nav className="h-20 bg-white/70 backdrop-blur-2xl border-b border-slate-100 sticky top-0 z-50 px-6">
        <div className="max-w-7xl mx-auto h-full flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div 
              className="w-12 h-12 bg-indigo-600 rounded-[1.25rem] shadow-xl shadow-indigo-100 flex items-center justify-center text-white cursor-pointer hover:rotate-6 transition-transform active:scale-95"
              onClick={generateMailbox}
            >
              <Mail className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-black tracking-tight leading-none">temp mail</h1>
              <span className="text-[10px] font-black text-indigo-500 uppercase tracking-[0.2em]">by d-code</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden md:flex flex-col items-end mr-2">
              <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Environment</span>
              <span className="text-xs font-bold text-slate-700">{activeDomain?.name || 'Local Simulation'}</span>
            </div>
            <select 
              value={activeDomainId} 
              onChange={(e) => setActiveDomainId(e.target.value)}
              className="bg-slate-100 hover:bg-slate-200 border-none rounded-xl px-4 py-2.5 text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer min-w-[140px]"
            >
              <option value="">Simulation Mode</option>
              {domains.map(d => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
            <button 
              onClick={() => setShowSetup(true)}
              className="p-3 bg-slate-900 text-white rounded-xl hover:bg-slate-800 transition-all active:scale-90 group"
            >
              <Settings className="w-5 h-5 group-hover:rotate-45 transition-transform" />
            </button>
          </div>
        </div>
      </nav>

      <main className="flex-1 max-w-7xl mx-auto w-full px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <aside className="lg:col-span-4 space-y-8">
          <section className="bg-white rounded-[2.5rem] border border-slate-200/60 p-8 shadow-[0_32px_64px_-16px_rgba(0,0,0,0.05)] relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-50/50 rounded-full blur-3xl -mr-16 -mt-16"></div>
            <div className="relative z-10">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full ${isRefreshing ? 'bg-indigo-500 animate-ping' : 'bg-emerald-500'}`}></div>
                  <h2 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">Generated Address</h2>
                </div>
                <Activity className={`w-4 h-4 ${isRefreshing ? 'text-indigo-500' : 'text-slate-200'}`} />
              </div>

              <div 
                className="bg-slate-50 border border-slate-100 rounded-2xl p-6 font-mono text-lg text-slate-800 break-all mb-8 group relative transition-all hover:border-indigo-200 cursor-pointer shadow-inner"
                onClick={async () => {
                  if (mailbox && await copyToClipboard(mailbox.address)) triggerCopyFeedback('addr');
                }}
              >
                {mailbox?.address}
                <div className={`absolute right-3 top-3 p-2 rounded-lg transition-all ${copiedStates['addr'] ? 'bg-emerald-500 text-white' : 'bg-white text-slate-400 opacity-0 group-hover:opacity-100 shadow-sm'}`}>
                  {copiedStates['addr'] ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                </div>
              </div>

              <div className="flex gap-3">
                <button onClick={generateMailbox} className="flex-1 h-14 bg-white border border-slate-200 text-slate-600 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-slate-50 transition-all flex items-center justify-center gap-2">
                  <Trash2 className="w-4 h-4" /> Reset
                </button>
                <button onClick={checkNewEmails} disabled={isRefreshing} className="flex-[1.5] h-14 bg-indigo-600 text-white rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-indigo-700 shadow-xl shadow-indigo-100 transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2">
                  <RefreshCcw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} /> 
                  {isRefreshing ? 'Syncing...' : 'Check Mail'}
                </button>
              </div>
            </div>
          </section>

          <section className="bg-slate-900 rounded-[2.5rem] p-8 text-white shadow-2xl relative overflow-hidden">
            <div className="absolute bottom-0 right-0 w-40 h-40 bg-indigo-500/10 rounded-full blur-3xl -mb-20 -mr-20"></div>
            <div className="flex items-center gap-4 mb-8">
              <div className="w-12 h-12 bg-indigo-500/20 rounded-2xl flex items-center justify-center">
                <Shield className="w-6 h-6 text-indigo-400" />
              </div>
              <h3 className="text-lg font-black tracking-tight">Privacy Shield</h3>
            </div>
            <div className="space-y-6">
              {[
                { icon: Zap, label: "Instant Delivery", sub: "Cloudflare Edge" },
                { icon: Globe, label: "Global Presence", sub: "Anycast Network" },
                { icon: Database, label: "Zero Retention", sub: "TTL Purge" }
              ].map((stat, i) => (
                <div key={i} className="flex items-center gap-4">
                  <stat.icon className="w-5 h-5 text-indigo-400" />
                  <div>
                    <p className="text-sm font-bold leading-none">{stat.label}</p>
                    <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest mt-1">{stat.sub}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <div className="bg-slate-50 rounded-3xl p-6 border border-slate-100 flex items-center justify-between group">
            <div className="flex items-center gap-3">
              <Send className="w-5 h-5 text-blue-500" />
              <div>
                <p className="text-xs font-black text-slate-800">Support via Telegram</p>
                <p className="text-[10px] font-bold text-slate-400">@dcodeweb</p>
              </div>
            </div>
            <a href="https://t.me/dcodeweb" target="_blank" className="p-2.5 bg-white rounded-xl shadow-sm hover:scale-110 transition-transform">
              <ExternalLink className="w-4 h-4 text-slate-400" />
            </a>
          </div>
        </aside>

        <section className="lg:col-span-8">
          <div className="bg-white rounded-[2.5rem] border border-slate-200 shadow-sm min-h-[600px] flex flex-col overflow-hidden">
            <div className="px-8 py-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center shadow-sm border border-slate-100">
                  <LayoutDashboard className="w-5 h-5 text-slate-600" />
                </div>
                <h2 className="text-lg font-black tracking-tight">Inbox Hub</h2>
              </div>
              <div className="flex items-center gap-2 px-4 py-1.5 bg-white border border-slate-200 rounded-full text-[10px] font-black text-slate-600 shadow-sm">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
                {emails.length} MESSAGES
              </div>
            </div>

            <div className="flex-1 flex flex-col lg:flex-row h-full overflow-hidden">
              <div className={`w-full lg:w-[24rem] border-r border-slate-100 overflow-y-auto ${selectedEmail ? 'hidden lg:block' : 'block'}`}>
                {emails.length === 0 ? (
                  <div className="p-20 text-center">
                    <div className="w-24 h-24 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-6">
                      <Mail className="w-10 h-10 text-slate-200" />
                    </div>
                    <p className="text-xs font-black text-slate-300 uppercase tracking-widest">Waiting for emails...</p>
                  </div>
                ) : (
                  emails.map(email => (
                    <button 
                      key={email.id}
                      onClick={() => setSelectedEmail(email)}
                      className={`w-full p-8 text-left border-b border-slate-50 transition-all relative ${selectedEmail?.id === email.id ? 'bg-indigo-50/50' : 'hover:bg-slate-50/50'}`}
                    >
                      {selectedEmail?.id === email.id && <div className="absolute left-0 top-0 bottom-0 w-1 bg-indigo-600"></div>}
                      <div className="flex justify-between items-start mb-2">
                        <span className="text-[10px] font-black text-indigo-500 uppercase tracking-widest truncate max-w-[140px]">{email.from.split('<')[0] || email.from}</span>
                        <span className="text-[10px] font-bold text-slate-400 whitespace-nowrap">{email.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                      <h4 className="text-sm font-black text-slate-800 truncate mb-1 leading-tight">{email.subject}</h4>
                      <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed font-medium">{email.body}</p>
                    </button>
                  ))
                )}
              </div>

              <div className={`flex-1 bg-[#FCFDFF] overflow-y-auto ${!selectedEmail ? 'hidden lg:flex items-center justify-center' : 'block'}`}>
                {!selectedEmail ? (
                  <div className="text-center p-20 opacity-20">
                    <Laptop className="w-20 h-20 mx-auto mb-6" />
                    <p className="text-[10px] font-black uppercase tracking-[0.3em]">Selection Required</p>
                  </div>
                ) : (
                  <div className="p-10 lg:p-16 max-w-4xl mx-auto">
                    <button onClick={() => setSelectedEmail(null)} className="lg:hidden flex items-center gap-2 text-indigo-600 font-black text-[10px] mb-10 uppercase tracking-widest bg-indigo-50 px-4 py-2 rounded-xl">
                      <ChevronRight className="w-4 h-4 rotate-180" /> Back to Feed
                    </button>

                    <div className="space-y-10">
                      <header className="space-y-6">
                        <div className="inline-flex px-4 py-1.5 bg-indigo-50 text-indigo-600 rounded-full text-[10px] font-black uppercase tracking-widest border border-indigo-100/50">
                          Secure Channel Active
                        </div>
                        <h1 className="text-3xl font-black text-slate-900 leading-tight tracking-tight">{selectedEmail.subject}</h1>
                        <div className="flex items-center gap-4">
                          <div className="w-10 h-10 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 font-black uppercase text-sm">{selectedEmail.from[0]}</div>
                          <div>
                            <p className="text-sm font-bold text-slate-800 leading-none">{selectedEmail.from}</p>
                            <p className="text-[10px] font-bold text-slate-400 mt-1 uppercase tracking-widest">{selectedEmail.timestamp.toLocaleString()}</p>
                          </div>
                        </div>
                      </header>

                      <div className="flex flex-wrap gap-3">
                        <button 
                          onClick={() => handleAiSummarize(selectedEmail)}
                          disabled={isAiProcessing || !!selectedEmail.aiSummary}
                          className="px-6 h-12 bg-slate-900 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest flex items-center gap-3 hover:bg-slate-800 transition-all disabled:opacity-50"
                        >
                          <Sparkles className="w-4 h-4 text-indigo-400" /> 
                          {isAiProcessing ? 'Processing...' : selectedEmail.aiSummary ? 'Summary Ready' : 'Summarize with AI'}
                        </button>
                        <button 
                          onClick={() => handleAiReply(selectedEmail)}
                          disabled={isAiProcessing || !!selectedEmail.aiReply}
                          className="px-6 h-12 bg-white border border-slate-200 text-slate-700 rounded-2xl text-[10px] font-black uppercase tracking-widest flex items-center gap-3 hover:bg-slate-50 transition-all disabled:opacity-50"
                        >
                          <Wand2 className="w-4 h-4 text-violet-500" />
                          {selectedEmail.aiReply ? 'Reply Ready' : 'Draft AI Reply'}
                        </button>
                      </div>

                      {(selectedEmail.aiSummary || selectedEmail.aiReply) && (
                        <div className="space-y-6">
                          {selectedEmail.aiSummary && (
                            <div className="bg-indigo-600 rounded-[2rem] p-8 text-white shadow-xl relative overflow-hidden group">
                              <Zap className="absolute top-0 right-0 w-32 h-32 -mr-8 -mt-8 opacity-10 group-hover:scale-110 transition-transform duration-700" />
                              <h5 className="text-[10px] font-black uppercase tracking-[0.2em] text-indigo-200 mb-4 flex items-center gap-2">
                                <Terminal className="w-4 h-4" /> D-Code Intelligence Summary
                              </h5>
                              <p className="text-lg font-medium leading-relaxed italic">"{selectedEmail.aiSummary}"</p>
                            </div>
                          )}
                        </div>
                      )}

                      <article className="bg-white border border-slate-100 rounded-[2rem] p-10 shadow-sm min-h-[300px]">
                        <div className="prose prose-slate max-w-none text-slate-700 whitespace-pre-wrap font-medium leading-[1.8] text-base">
                          {selectedEmail.body}
                        </div>
                      </article>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      {showSetup && (
        <div className="fixed inset-0 z-[100] bg-slate-900/40 backdrop-blur-2xl flex items-center justify-center p-4 md:p-8 animate-in fade-in duration-500">
          <div className="bg-white rounded-[3rem] w-full max-w-6xl shadow-2xl flex flex-col lg:flex-row overflow-hidden max-h-[90vh]">
            <div className="lg:w-96 bg-slate-950 p-12 text-white border-r border-white/5 flex flex-col relative shrink-0">
              <div className="mb-14">
                <div className="w-16 h-16 bg-indigo-600 rounded-[1.5rem] flex items-center justify-center mb-8 shadow-2xl shadow-indigo-500/20">
                  <Globe className="w-8 h-8" />
                </div>
                <h2 className="text-3xl font-black tracking-tight leading-tight">Edge Registry</h2>
              </div>
              <div className="space-y-10 flex-1 overflow-y-auto pr-4 scrollbar-thin scrollbar-thumb-slate-800">
                {[
                  { step: '01', title: 'Create KV Store', sub: 'Namespace: TEMP_MAIL_KV', link: 'https://dash.cloudflare.com/' },
                  { step: '02', title: 'Deploy Worker', sub: 'Copy script & Bind KV', link: 'https://dash.cloudflare.com/' },
                ].map((item, i) => (
                  <a key={i} href={item.link} target="_blank" className="flex items-start gap-5 group">
                    <div className="w-10 h-10 rounded-2xl bg-white/5 flex items-center justify-center font-black text-xs shrink-0 group-hover:bg-indigo-600 transition-all border border-white/5">{item.step}</div>
                    <div>
                      <h4 className="font-black text-sm uppercase tracking-widest flex items-center gap-2 group-hover:text-indigo-400">{item.title}</h4>
                      <p className="text-[10px] text-slate-500 mt-1 font-bold">{item.sub}</p>
                    </div>
                  </a>
                ))}
              </div>
            </div>

            <div className="flex-1 p-12 overflow-y-auto bg-white">
              <div className="flex justify-between items-center mb-12">
                <h3 className="text-2xl font-black tracking-tight text-slate-900">System Integration</h3>
                <button onClick={() => setShowSetup(false)} className="p-4 bg-slate-50 rounded-full hover:bg-slate-100 transition-all">
                  <X className="w-6 h-6 text-slate-400" />
                </button>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-12">
                <div className="space-y-10">
                  <div className="bg-slate-50 p-8 rounded-[2.5rem] border border-slate-100">
                    <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 mb-8">Domain Registration</h4>
                    <div className="space-y-6">
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">Domain Name</label>
                        <input id="add-dom-name" placeholder="mail.yourdomain.com" className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold shadow-sm outline-none" />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">Worker API URL</label>
                        <input id="add-dom-url" placeholder="https://worker.name.workers.dev" className="w-full h-14 bg-white border border-slate-200 rounded-2xl px-5 text-sm font-bold shadow-sm outline-none" />
                      </div>
                      <button 
                        onClick={() => {
                          const n = (document.getElementById('add-dom-name') as HTMLInputElement).value;
                          const u = (document.getElementById('add-dom-url') as HTMLInputElement).value;
                          if (n && u) {
                            const newDom: UserDomain = { id: Math.random().toString(36).substr(2, 9), name: n, workerUrl: u, isActive: true };
                            setDomains(p => [...p, newDom]);
                            setActiveDomainId(newDom.id);
                          }
                        }}
                        className="w-full h-14 bg-indigo-600 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest"
                      >
                        Mount Domain
                      </button>
                    </div>
                  </div>
                </div>

                <div className="space-y-6">
                  <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-400">Cloudflare Script</h4>
                  <div className="bg-slate-950 rounded-[2rem] p-6 font-mono text-[10px] text-indigo-300/70 overflow-y-auto h-[400px]">
                    <pre className="whitespace-pre-wrap">{`export default {
  async email(message, env, ctx) {
    const id = crypto.randomUUID();
    const raw = await new Response(message.raw).text();
    const emailData = {
      id, from: message.from, subject: message.headers.get("subject"), body: raw, timestamp: new Date().toISOString()
    };
    await env.TEMP_MAIL_KV.put(message.to.toLowerCase() + ":" + id, JSON.stringify(emailData), { expirationTtl: 3600 });
  },
  async fetch(request, env) {
    const url = new URL(request.url);
    const address = url.searchParams.get("address")?.toLowerCase();
    const keys = await env.TEMP_MAIL_KV.list({ prefix: address + ":" });
    const messages = await Promise.all(keys.keys.map(k => env.TEMP_MAIL_KV.get(k.name, "json")));
    return new Response(JSON.stringify(messages), { headers: { "Access-Control-Allow-Origin": "*", "Content-Type": "application/json" } });
  }
}`}</pre>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <footer className="py-12 border-t border-slate-100 bg-white">
        <div className="max-w-7xl mx-auto px-6 text-center">
          <p className="text-[10px] text-slate-400 font-black uppercase tracking-[0.2em]">© 2025 D-CODE TECHNOLOGIES</p>
        </div>
      </footer>
    </div>
  );
};

export default App;
