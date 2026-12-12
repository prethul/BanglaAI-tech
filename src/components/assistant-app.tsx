"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  Activity, ArrowUp, BarChart3, Check, ChevronDown, ChevronRight,
  CircleHelp, Clock3, Code2, Compass, Copy, FileUp, Globe2, Layers3,
  Menu, MessageSquare, PanelLeftClose, PanelLeftOpen, ShieldCheck,
  Sparkles, Square, Sun, Moon, X,
} from "lucide-react";
import { AnalyticsWorkspace } from "@/components/analytics-workspace";
import { AuthModal } from "@/components/auth-modal";
import { CodingWorkspace } from "@/components/coding-workspace";
import { PilotMarkdown } from "@/components/pilot-markdown";
import { Sidebar } from "@/components/sidebar";
import type { ProviderInfo } from "@/lib/ai/providers";

type User = { id: string; username: string; email: string } | null;
type AppView = "home" | "chat" | "coding" | "analytics" | "settings";
type Mode = "chat" | "research" | "recent";
type Conversation = { id: string; title: string; updatedAt: string | Date; createdAt?: string | Date };
type Source = { title: string; url: string; content?: string; publishedDate?: string | null; number?: number };
type ChatMessage = {
  id: string; role: "user" | "assistant"; content: string; provider?: string; model?: string; mode?: string;
  createdAt?: string | Date; sources?: Source[]; isError?: boolean;
};
type Theme = "light" | "dark";

function shortDate(value?: string | Date) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date);
}

function makeId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function providerLabel(provider: string | undefined, providers: ProviderInfo[]) {
  return providers.find((item) => item.id === provider)?.name || provider || "PilotX AI";
}

function ModelControl({
  providers, provider, model, onProviderChange, onModelChange, compact = false,
}: {
  providers: ProviderInfo[]; provider: string; model: string;
  onProviderChange: (provider: string) => void; onModelChange: (model: string) => void; compact?: boolean;
}) {
  const selected = providers.find((item) => item.id === provider);
  return (
    <div className={`model-control ${compact ? "model-control-compact" : ""}`}>
      <label className="model-provider-select"><span className={`provider-dot provider-${provider}`} /><select aria-label="AI provider" value={provider} onChange={(event) => onProviderChange(event.target.value)}>{providers.map((item) => <option key={item.id} value={item.id} disabled={!item.enabled}>{item.name}{item.enabled ? "" : " · Add API key"}</option>)}</select><ChevronDown size={12} /></label>
      <span className="model-control-divider" />
      <label className="model-name-select"><span className="sr-only">AI model</span><select aria-label="AI model" value={model} onChange={(event) => onModelChange(event.target.value)}>{(selected?.models || []).map((item) => <option key={item} value={item}>{item}</option>)}</select><ChevronDown size={12} /></label>
    </div>
  );
}

export function AssistantApp() {
  const [user, setUser] = useState<User>(null);
  const [guestRemaining, setGuestRemaining] = useState<number | null>(5);
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [researchEnabled, setResearchEnabled] = useState(false);
  const [provider, setProvider] = useState("groq");
  const [model, setModel] = useState("llama-3.3-70b-versatile");
  const [theme, setTheme] = useState<Theme>("light");
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<AppView>("home");
  const [mode, setMode] = useState<Mode>("chat");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<"login" | "register">("login");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [conversationTitle, setConversationTitle] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);

  const selectedProvider = useMemo(() => providers.find((item) => item.id === provider), [providers, provider]);
  const lastAssistantIndex = useMemo(() => messages.reduce((last, message, index) => message.role === "assistant" && message.content ? index : last, -1), [messages]);
  const enabledProviderCount = useMemo(() => providers.filter((item) => item.enabled).length, [providers]);
  const guestExhausted = guestRemaining === 0 && !user;

  const showSignIn = useCallback((nextMode: "login" | "register" = "login") => {
    setAuthModalMode(nextMode);
    setAuthOpen(true);
  }, []);

  const loadConversations = useCallback(async () => {
    try {
      const response = await fetch("/api/conversations", { cache: "no-store" });
      if (!response.ok) return;
      const payload = await response.json();
      setConversations(Array.isArray(payload.conversations) ? payload.conversations : []);
    } catch {
      // The chat UI stays usable if conversation history is temporarily unavailable.
    }
  }, []);

  const loadSession = useCallback(async () => {
    let response = await fetch("/api/auth/me", { cache: "no-store" });
    let payload = await response.json().catch(() => ({}));
    if (!payload.user) {
      const refreshed = await fetch("/api/auth/refresh", { method: "POST" }).catch(() => null);
      if (refreshed?.ok) {
        response = await fetch("/api/auth/me", { cache: "no-store" });
        payload = await response.json().catch(() => ({}));
      }
    }
    if (response.ok) {
      setUser(payload.user || null);
      setGuestRemaining(typeof payload.guestPromptsRemaining === "number" ? payload.guestPromptsRemaining : payload.user ? null : 5);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    const bootstrap = async () => {
      try {
        const [modelResponse] = await Promise.all([
          fetch("/api/models", { cache: "no-store" }).catch(() => null),
          loadSession(),
        ]);
        if (modelResponse?.ok) {
          const modelPayload = await modelResponse.json();
          if (mounted) {
            const catalog = (modelPayload.providers || []) as ProviderInfo[];
            setProviders(catalog);
            setResearchEnabled(Boolean(modelPayload.researchEnabled));
            const savedProvider = typeof window !== "undefined" ? localStorage.getItem("pilotx-provider") : null;
            const savedModel = typeof window !== "undefined" ? localStorage.getItem("pilotx-model") : null;
            const chosenProvider = catalog.find((item) => item.id === savedProvider && item.enabled)
              || catalog.find((item) => item.enabled)
              || catalog[0];
            if (chosenProvider) {
              setProvider(chosenProvider.id);
              setModel(savedModel && chosenProvider.models.includes(savedModel) ? savedModel : chosenProvider.defaultModel);
            }
          }
        }
        if (typeof window !== "undefined") {
          const savedTheme = localStorage.getItem("pilotx-theme");
          if (savedTheme === "dark" || savedTheme === "light") setTheme(savedTheme);
        }
        await loadConversations();
      } catch {
        if (mounted) setToast("PilotX couldn't reach the server. Check your database and environment settings.");
      } finally {
        if (mounted) setReady(true);
      }
    };
    void bootstrap();
    return () => { mounted = false; };
  }, [loadConversations, loadSession]);

  useEffect(() => {
    const query = window.matchMedia("(max-width: 820px)");
    const update = () => setIsMobile(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") localStorage.setItem("pilotx-theme", theme);
  }, [theme]);
  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem("pilotx-provider", provider);
      localStorage.setItem("pilotx-model", model);
    }
  }, [provider, model]);
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: pending ? "smooth" : "auto", block: "end" });
  }, [messages, pending]);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 4300);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const changeProvider = (next: string) => {
    setProvider(next);
    const selected = providers.find((item) => item.id === next);
    if (selected) setModel(selected.defaultModel);
  };

  const updateQuota = (remaining: number | null | undefined) => {
    if (typeof remaining === "number") setGuestRemaining(remaining);
  };

  const resetChat = () => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setPending(false);
    setPendingId(null);
    setActiveId(null);
    setConversationTitle("");
    setMessages([]);
    setInput("");
    setMode("chat");
    setView("home");
    setMobileSidebarOpen(false);
    window.setTimeout(() => composerRef.current?.focus(), 60);
  };

  const openConversation = async (id: string) => {
    controllerRef.current?.abort();
    setPending(false);
    try {
      const response = await fetch(`/api/conversations/${id}`, { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to open this conversation.");
      setActiveId(id);
      setConversationTitle(payload.conversation.title);
      setMessages((payload.messages || []).map((message: ChatMessage) => ({ ...message, isError: false })));
      setView("chat");
      setMode("chat");
      setInput("");
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Unable to open this conversation.");
    }
  };

  const renameConversation = async (conversation: Conversation) => {
    const nextTitle = window.prompt("Choose a new title", conversation.title);
    if (!nextTitle?.trim()) return;
    try {
      const response = await fetch(`/api/conversations/${conversation.id}`, {
        method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: nextTitle }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to rename conversation.");
      if (activeId === conversation.id) setConversationTitle(payload.conversation.title);
      await loadConversations();
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Unable to rename conversation.");
    }
  };

  const deleteConversation = async (conversation: Conversation) => {
    if (!window.confirm(`Delete “${conversation.title}”? This also removes its messages and saved summary.`)) return;
    try {
      const response = await fetch(`/api/conversations/${conversation.id}`, { method: "DELETE" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to delete conversation.");
      if (activeId === conversation.id) resetChat();
      await loadConversations();
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Unable to delete conversation.");
    }
  };

  const handleAuthSuccess = async (signedInUser: NonNullable<User>) => {
    setUser(signedInUser);
    setGuestRemaining(null);
    setAuthOpen(false);
    setToast(`Welcome to PilotX, ${signedInUser.username}.`);
    await loadConversations();
  };

  const logout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      setUser(null);
      setGuestRemaining(5);
      setActiveId(null);
      setMessages([]);
      setConversationTitle("");
      setView("home");
      await loadSession();
      await loadConversations();
      setToast("You have signed out.");
    } catch {
      setToast("We couldn't sign out right now. Please try again.");
    }
  };

  const handleGuestLimit = () => {
    setGuestRemaining(0);
    showSignIn("register");
  };

  const handleSend = async (event?: FormEvent, options?: { regenerate?: boolean; content?: string }) => {
    event?.preventDefault();
    if (pending) return;
    const prompt = (options?.content ?? input).trim();
    if (!prompt) return;
    const wasRegenerate = Boolean(options?.regenerate);
    if (!selectedProvider?.enabled) {
      setToast(`${selectedProvider?.name || "An AI provider"} is not configured. Add a provider API key in your server environment first.`);
      return;
    }
    const activeMode = mode;
    const localUserId = makeId();
    const localAssistantId = makeId();
    if (wasRegenerate) {
      setMessages((previous) => [
        ...previous.filter((message, index) => !(index === previous.length - 1 && message.role === "assistant")),
        { id: localAssistantId, role: "assistant", content: "", provider, model, mode: "chat", createdAt: new Date() },
      ]);
    } else {
      setMessages((previous) => [...previous,
        { id: localUserId, role: "user", content: prompt, createdAt: new Date() },
        { id: localAssistantId, role: "assistant", content: "", provider, model, mode: activeMode, createdAt: new Date() },
      ]);
    }
    setView("chat");
    setInput("");
    setMode("chat");
    setPending(true);
    setPendingId(localAssistantId);
    const controller = new AbortController();
    controllerRef.current = controller;

    if (activeMode === "research" || activeMode === "recent") {
      const steps = activeMode === "research"
        ? ["Planning focused search queries…", "Searching live sources…", "Comparing evidence across sources…", "Preparing a sourced report…"]
        : ["Searching the latest coverage…", "Checking publication dates…", "Summarizing fresh information…"];
      setMessages((previous) => previous.map((message) => message.id === localAssistantId ? { ...message, content: steps[0] } : message));
      let stepIndex = 0;
      const timer = window.setInterval(() => {
        stepIndex = (stepIndex + 1) % steps.length;
        setMessages((previous) => previous.map((message) => message.id === localAssistantId ? { ...message, content: steps[stepIndex] } : message));
      }, 1700);
      try {
        const response = await fetch("/api/research", {
          method: "POST", headers: { "content-type": "application/json" }, signal: controller.signal,
          body: JSON.stringify({ question: prompt, mode: activeMode, provider, model, conversationId: activeId }),
        });
        const payload = await response.json();
        if (!response.ok) {
          if (payload.code === "GUEST_LIMIT_REACHED") handleGuestLimit();
          throw new Error(payload.error || "Research couldn't be completed.");
        }
        updateQuota(payload.remainingPrompts);
        setActiveId(payload.conversationId);
        setConversationTitle(payload.title || prompt.slice(0, 70));
        setMessages((previous) => previous.map((message) => message.id === localAssistantId ? {
          ...message, content: payload.answer || "No report was returned.", sources: payload.sources || [], provider, model, mode: activeMode,
        } : message));
        await loadConversations();
      } catch (error) {
        if (!controller.signal.aborted) {
          const message = error instanceof Error ? error.message : "Research couldn't be completed.";
          setMessages((previous) => previous.map((item) => item.id === localAssistantId ? { ...item, content: message, isError: true } : item));
        }
      } finally {
        window.clearInterval(timer);
        if (controllerRef.current === controller) {
          controllerRef.current = null;
          setPending(false);
          setPendingId(null);
        }
      }
      return;
    }

    let streamError = "";
    let sawDone = false;
    let streamedConversationId = activeId;
    const handleEvent = (event: { type?: string; conversationId?: string; title?: string; remainingPrompts?: number | null; text?: string; message?: string }) => {
      if (event.type === "meta") {
        if (event.conversationId) { streamedConversationId = event.conversationId; setActiveId(event.conversationId); }
        if (event.title) setConversationTitle(event.title);
        updateQuota(event.remainingPrompts);
        void loadConversations();
      }
      if (event.type === "token" && event.text) {
        setMessages((previous) => previous.map((message) => message.id === localAssistantId ? { ...message, content: message.content + event.text } : message));
      }
      if (event.type === "error") streamError = event.message || "The AI provider could not complete this response.";
      if (event.type === "done") {
        sawDone = true;
        if (event.conversationId) { streamedConversationId = event.conversationId; setActiveId(event.conversationId); }
        updateQuota(event.remainingPrompts);
      }
    };
    try {
      const response = await fetch("/api/chat/stream", {
        method: "POST", headers: { "content-type": "application/json" }, signal: controller.signal,
        body: JSON.stringify({ content: prompt, provider, model, conversationId: activeId, regenerate: wasRegenerate }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        if (payload.code === "GUEST_LIMIT_REACHED") handleGuestLimit();
        throw new Error(payload.error || "The message could not be sent.");
      }
      if (!response.body) throw new Error("Streaming is not available in this browser. Please try a current browser.");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      const consumeFrame = (frame: string) => {
        const data = frame.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trim()).join("\n");
        if (!data) return;
        try { handleEvent(JSON.parse(data)); } catch { /* ignore malformed heartbeat data */ }
      };
      while (true) {
        const { done, value } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        const frames = buffer.split(/\r?\n\r?\n/);
        buffer = frames.pop() || "";
        frames.forEach(consumeFrame);
        if (done) break;
      }
      if (buffer.trim()) consumeFrame(buffer);
      if (streamError) throw new Error(streamError);
      if (!sawDone && !controller.signal.aborted) throw new Error("The response stream ended before completion. You can retry the message.");
      if (sawDone) {
        const activeConversation = streamedConversationId;
        if (activeConversation) {
          const refreshed = await fetch(`/api/conversations/${activeConversation}`, { cache: "no-store" }).catch(() => null);
          if (refreshed?.ok) {
            const history = await refreshed.json();
            setConversationTitle(history.conversation?.title || "");
          }
        }
        await loadConversations();
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        const message = error instanceof Error ? error.message : "The response couldn't be completed.";
        setMessages((previous) => previous.map((item) => item.id === localAssistantId ? { ...item, content: message, isError: true } : item));
      }
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
        setPending(false);
        setPendingId(null);
      }
    }
  };

  const stopGeneration = () => {
    const stoppedId = pendingId;
    controllerRef.current?.abort();
    controllerRef.current = null;
    setPending(false);
    setPendingId(null);
    setMessages((previous) => previous.flatMap((message) => {
      if (message.id !== stoppedId) return [message];
      if (!message.content) return [];
      return [{ ...message, content: `${message.content}\n\nGeneration stopped. This partial response was not saved.` }];
    }));
  };

  const changeMode = (nextMode: Mode) => {
    if ((nextMode === "research" || nextMode === "recent") && !researchEnabled) {
      setToast("Live search is not configured yet. Add TAVILY_API_KEY to your server environment.");
      return;
    }
    setMode(nextMode);
    setView("home");
    setTimeout(() => composerRef.current?.focus(), 40);
  };

  const onComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void handleSend();
    }
  };

  const copyMessage = async (message: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedMessageId(message.id);
      window.setTimeout(() => setCopiedMessageId(null), 1500);
    } catch { setToast("Your browser blocked clipboard access."); }
  };

  const modeLabel = mode === "research" ? "Deep research" : mode === "recent" ? "Recent data" : "Ask anything";
  const currentHeading = view === "coding" ? "Coding assistant" : view === "analytics" ? "Analytics data" : view === "settings" ? "Settings" : activeId ? conversationTitle : "New conversation";

  const renderComposer = (hero = false) => (
    <form className={`composer-card ${hero ? "composer-hero" : "composer-docked"} ${mode !== "chat" ? "composer-has-mode" : ""}`} onSubmit={(event) => void handleSend(event)}>
      {mode !== "chat" && <div className="active-mode-strip"><span className="mode-strip-icon">{mode === "research" ? <Compass size={14} /> : <Clock3 size={14} />}</span><span>{mode === "research" ? "Deep Research" : "Recent Data"}</span><span className="mode-strip-desc">{mode === "research" ? "Multi-source report with clickable citations" : "Live web search for the latest information"}</span><button type="button" onClick={() => setMode("chat")} aria-label="Clear mode"><X size={14} /></button></div>}
      <textarea ref={hero ? composerRef : undefined} value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={onComposerKeyDown} maxLength={12000} rows={hero ? 2 : 1} placeholder={mode === "research" ? "What would you like to research in depth?" : mode === "recent" ? "What current information are you looking for?" : "Ask anything — PilotX is ready to think with you…"} aria-label="Message PilotX AI" disabled={pending} />
      <div className="composer-bottom">
        <div className="composer-tools">
          <ModelControl providers={providers} provider={provider} model={model} onProviderChange={changeProvider} onModelChange={setModel} compact />
          <span className="composer-tools-divider" />
          <label className="mode-picker-wrap"><Layers3 size={14} /><select aria-label="Assistant mode" value={mode} onChange={(event) => changeMode(event.target.value as Mode)}><option value="chat">Standard chat</option><option value="research" disabled={!researchEnabled}>Deep research{researchEnabled ? "" : " · Setup needed"}</option><option value="recent" disabled={!researchEnabled}>Recent data{researchEnabled ? "" : " · Setup needed"}</option></select><ChevronDown size={11} /></label>
          <button type="button" className="composer-attach" onClick={() => setView("analytics")} title="Analyze a CSV or Excel file"><FileUp size={15} /><span>Data</span></button>
        </div>
        <div className="composer-submit-group">
          <span className="composer-char-count">{input.length > 0 ? `${input.length}/12000` : "↵"}</span>
          {pending ? <button type="button" className="stop-button" aria-label="Stop generating" onClick={stopGeneration}><Square size={14} fill="currentColor" /></button> : <button type="submit" className="send-button" aria-label="Send message" disabled={!input.trim() || !selectedProvider?.enabled}><ArrowUp size={17} strokeWidth={2.4} /></button>}
        </div>
      </div>
      {!selectedProvider?.enabled && <div className="composer-provider-warning"><ShieldCheck size={13} /> Add a provider API key on the server to enable model responses.</div>}
    </form>
  );

  if (!ready) {
    return <div className="pilotx-loading"><div className="brand-icon"><Sparkles size={19} /></div><div className="loading-dots"><i /><i /><i /></div><span>Preparing your PilotX workspace…</span></div>;
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="pilotx-app" data-theme={theme}>
        <Sidebar
          open={isMobile ? mobileSidebarOpen : sidebarOpen} mobile={isMobile} view={view} conversations={conversations} activeId={activeId}
          user={user} remainingPrompts={guestRemaining}
          onClose={() => setMobileSidebarOpen(false)} onNewChat={resetChat} onOpenConversation={(id) => void openConversation(id)}
          onOpenCoding={() => setView("coding")} onOpenAnalytics={() => setView("analytics")} onOpenSettings={() => setView("settings")}
          onLogin={() => showSignIn("login")} onLogout={() => void logout()} onRename={(conversation) => void renameConversation(conversation)} onDelete={(conversation) => void deleteConversation(conversation)}
        />
        <main className={`main-area ${sidebarOpen ? "main-with-sidebar" : "main-sidebar-hidden"}`}>
          <header className="topbar">
            <div className="topbar-left">
              <button type="button" className="icon-button desktop-sidebar-toggle" aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"} onClick={() => setSidebarOpen((open) => !open)}>{sidebarOpen ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}</button>
              <button type="button" className="icon-button mobile-menu-button" aria-label="Open sidebar" onClick={() => setMobileSidebarOpen(true)}><Menu size={19} /></button>
              <div className="topbar-breadcrumb"><span className="breadcrumb-primary">{view === "home" || view === "chat" ? "Workspace" : "PilotX workspace"}</span>{(view !== "home" && view !== "chat") && <><ChevronRight size={13} /><span>{currentHeading}</span></>}</div>
            </div>
            <div className="topbar-right"><span className="system-status"><i />{enabledProviderCount ? "Models ready" : "Setup needed"}</span><button type="button" className="theme-toggle" title={theme === "light" ? "Switch to dark theme" : "Switch to light theme"} onClick={() => setTheme((current) => current === "light" ? "dark" : "light")}>{theme === "light" ? <Moon size={15} /> : <Sun size={15} />}</button>{user ? <button type="button" className="topbar-user" onClick={() => setView("settings")} title={user.email}><span>{user.username.slice(0, 1).toUpperCase()}</span><b>{user.username.split(" ")[0]}</b></button> : <button type="button" className="topbar-signin" onClick={() => showSignIn("login")}>Sign in <ChevronRight size={13} /></button>}</div>
          </header>

          <div className={`main-content ${view === "chat" ? "conversation-screen" : ""}`}>
            {view === "home" && <div className="home-scroll">
              <motion.section className="welcome-hero" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: "easeOut" }}>
                <div className="hero-eyebrow"><span className="hero-eyebrow-dot" /><span>YOUR THOUGHT PARTNER</span><span className="hero-eyebrow-line" /></div>
                <p className="welcome-line">Nice to see you, <strong>{user?.username || "there"}</strong></p>
                <h1>What do you want<br className="desktop-break" /> <span>to know?</span></h1>
                <p className="hero-description">One curious question can take you somewhere new.<br className="desktop-break" /> Explore ideas, find clarity, and make your next move.</p>
                <div className="hero-orbit" aria-hidden="true"><span className="orbit-ring orbit-ring-one" /><span className="orbit-ring orbit-ring-two" /><span className="orbit-core"><Sparkles size={22} /></span><i className="orbit-star orbit-star-one" /><i className="orbit-star orbit-star-two" /></div>
              </motion.section>
              <motion.div className="hero-composer-area" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.1 }}>
                {renderComposer(true)}
                <div className="composer-helper"><span>Press <kbd>Enter</kbd> to send · <kbd>Shift + Enter</kbd> for a new line</span><span className="context-note"><ShieldCheck size={12} /> Private, by design</span></div>
              </motion.div>
              <section className="feature-section">
                <div className="feature-section-heading"><div><p className="eyebrow">PICK A DIRECTION</p><h2>More than a chat box</h2></div><span className="feature-caption">A workspace for every kind of question</span></div>
                <div className="feature-grid">
                  <motion.button type="button" className={`feature-card feature-research ${!researchEnabled ? "feature-unavailable" : ""}`} whileHover={{ y: -3 }} whileTap={{ scale: 0.99 }} onClick={() => changeMode("research")}>
                    <span className="feature-icon feature-icon-research"><Compass size={19} /></span><span className="feature-card-copy"><strong>Deep research</strong><span>Explore complex questions across multiple sources.</span></span><span className="feature-card-arrow"><ChevronRight size={16} /></span><span className="feature-tag">{researchEnabled ? "CITED REPORTS" : "TAVILY SETUP NEEDED"}</span>
                  </motion.button>
                  <motion.button type="button" className="feature-card feature-analytics" whileHover={{ y: -3 }} whileTap={{ scale: 0.99 }} onClick={() => setView("analytics")}>
                    <span className="feature-icon feature-icon-analytics"><BarChart3 size={19} /></span><span className="feature-card-copy"><strong>Analytics data</strong><span>Upload a spreadsheet and uncover its story.</span></span><span className="feature-card-arrow"><ChevronRight size={16} /></span><span className="feature-tag">CSV · EXCEL · 5 MB MAX</span>
                  </motion.button>
                  <motion.button type="button" className={`feature-card feature-recent ${!researchEnabled ? "feature-unavailable" : ""}`} whileHover={{ y: -3 }} whileTap={{ scale: 0.99 }} onClick={() => changeMode("recent")}>
                    <span className="feature-icon feature-icon-recent"><Globe2 size={19} /></span><span className="feature-card-copy"><strong>Recent data</strong><span>Search live coverage and the latest developments.</span></span><span className="feature-card-arrow"><ChevronRight size={16} /></span><span className="feature-tag">{researchEnabled ? "LIVE WEB SEARCH" : "TAVILY SETUP NEEDED"}</span>
                  </motion.button>
                </div>
                <button type="button" className="coding-shortcut" onClick={() => setView("coding")}><span className="coding-shortcut-icon"><Code2 size={17} /></span><span><strong>Building something?</strong><small>Open the Coding Assistant for generation, debugging, and safe previews.</small></span><span className="coding-shortcut-go">Open workspace <ChevronRight size={14} /></span></button>
              </section>
              <div className="home-footer"><span>Thoughtful intelligence, at your pace.</span><span>{user ? "Your conversations are saved to your account" : `${guestRemaining ?? 5} of 5 guest prompts remaining`}</span></div>
            </div>}

            {view === "chat" && <div className="chat-workspace">
              <div className="chat-conversation-header"><div><span className="chat-title-dot" /><div><p className="eyebrow">CONVERSATION</p><h1>{conversationTitle || "New conversation"}</h1></div></div><ModelControl providers={providers} provider={provider} model={model} onProviderChange={changeProvider} onModelChange={setModel} compact /></div>
              <div className="message-list">
                {messages.length === 0 && <div className="empty-conversation"><span><MessageSquare size={19} /></span><h2>Start with a question</h2><p>Your conversation will be saved here as soon as you send a message.</p></div>}
                {messages.map((message, index) => {
                  const isPending = pending && message.id === pendingId && !message.content;
                  return <article key={message.id} className={`message-row ${message.role === "user" ? "message-user" : "message-assistant"} ${message.isError ? "message-error" : ""}`}>
                    <span className={`message-avatar ${message.role === "user" ? "user-message-avatar" : "assistant-message-avatar"}`}>{message.role === "user" ? (user?.username.slice(0, 1).toUpperCase() || "Y") : <Sparkles size={15} />}</span>
                    <div className="message-main">
                      <div className="message-heading"><div><strong>{message.role === "user" ? user?.username || "You" : "PilotX"}</strong>{message.role === "assistant" && message.provider && <span className="message-model-pill">{providerLabel(message.provider, providers)} · {message.model}</span>}</div><time>{shortDate(message.createdAt)}</time></div>
                      <div className={`message-content ${isPending ? "message-thinking" : ""}`}>{isPending ? <span className="thinking-indicator"><i /><i /><i /> Preparing a response</span> : message.role === "assistant" && !message.isError ? <PilotMarkdown content={message.content} /> : <p className="plain-message">{message.content}</p>}</div>
                      {message.sources?.length ? <div className="source-cards"><span className="source-cards-title">SOURCES FROM LIVE SEARCH</span>{message.sources.map((source, sourceIndex) => <a key={source.url} href={source.url} target="_blank" rel="noreferrer noopener" className="source-card"><span className="source-number">{source.number || sourceIndex + 1}</span><span><strong>{source.title}</strong><small>{source.publishedDate ? `Published ${source.publishedDate}` : new URL(source.url).hostname}</small></span><ChevronRight size={13} /></a>)}</div> : null}
                      {message.role === "assistant" && message.content && !message.isError && <div className="message-actions"><button type="button" onClick={() => void copyMessage(message)}>{copiedMessageId === message.id ? <Check size={13} /> : <Copy size={13} />}{copiedMessageId === message.id ? "Copied" : "Copy"}</button>{index === lastAssistantIndex && !pending && <button type="button" onClick={() => { const latestUser = [...messages].slice(0, index).reverse().find((item) => item.role === "user"); if (latestUser) void handleSend(undefined, { regenerate: true, content: latestUser.content }); }}><Activity size={13} /> Regenerate</button>}</div>}
                    </div>
                  </article>;
                })}
                <div ref={messagesEndRef} />
              </div>
              <div className="chat-composer-dock">{renderComposer(false)}<div className="dock-footnote">PilotX can make mistakes. Verify important details, especially in sourced reports.</div></div>
            </div>}

            {view === "coding" && <CodingWorkspace providers={providers} provider={provider} model={model} onProviderChange={changeProvider} onModelChange={setModel} onBack={() => setView(activeId ? "chat" : "home")} onQuota={updateQuota} onLimit={handleGuestLimit} />}
            {view === "analytics" && <AnalyticsWorkspace providers={providers} provider={provider} model={model} onProviderChange={changeProvider} onModelChange={setModel} onBack={() => setView(activeId ? "chat" : "home")} onQuota={updateQuota} onLimit={handleGuestLimit} />}
            {view === "settings" && <section className="settings-page">
              <div className="settings-heading"><p className="eyebrow">PILOTX PREFERENCES</p><h1>Settings</h1><p>Make your workspace feel like yours.</p></div>
              <div className="settings-grid">
                <div className="settings-card profile-settings-card"><span className="settings-card-icon"><ShieldCheck size={18} /></span><div><p className="eyebrow">ACCOUNT</p><h2>{user ? "Your profile" : "Guest workspace"}</h2><p>{user ? "Your profile is securely stored with PilotX." : "Sign in to save conversations and sync your account."}</p></div>{user ? <div className="settings-profile"><span>{user.username.slice(0, 1).toUpperCase()}</span><div><strong>{user.username}</strong><small>{user.email}</small></div></div> : <button type="button" className="button-primary" onClick={() => showSignIn("register")}>Create account</button>}</div>
                <div className="settings-card"><span className="settings-card-icon theme-settings-icon">{theme === "light" ? <Sun size={18} /> : <Moon size={18} />}</span><div><p className="eyebrow">APPEARANCE</p><h2>Color theme</h2><p>Choose a comfortable look for your studio.</p></div><div className="theme-choice-row"><button type="button" className={theme === "light" ? "theme-choice active" : "theme-choice"} onClick={() => setTheme("light")}><Sun size={15} />Light</button><button type="button" className={theme === "dark" ? "theme-choice active" : "theme-choice"} onClick={() => setTheme("dark")}><Moon size={15} />Dark</button></div></div>
                <div className="settings-card model-settings-card"><span className="settings-card-icon model-settings-icon"><Layers3 size={18} /></span><div><p className="eyebrow">DEFAULT MODEL</p><h2>Choose your thinking partner</h2><p>Use this provider and model for new requests. Keys are held securely on the server.</p></div><ModelControl providers={providers} provider={provider} model={model} onProviderChange={changeProvider} onModelChange={setModel} /></div>
                <div className="settings-card privacy-settings-card"><span className="settings-card-icon privacy-settings-icon"><LockShieldIcon /></span><div><p className="eyebrow">PRIVACY &amp; MEMORY</p><h2>Conversation context</h2><p>Chat uses the latest 18 messages and a rolling, database-backed recap for long conversations. Chats are isolated to their owner and deleted with their messages.</p></div><span className="memory-label"><i /> PostgreSQL-backed</span></div>
              </div>
              <div className="settings-status-row"><span><i />{researchEnabled ? "Live research connected" : "Live research needs a Tavily key"}</span><span>{enabledProviderCount} AI provider{enabledProviderCount === 1 ? "" : "s"} configured</span>{user && <button type="button" className="settings-logout" onClick={() => void logout()}>Sign out</button>}</div>
            </section>}
          </div>
        </main>
        <AuthModal key={authModalMode} open={authOpen} initialMode={authModalMode} onClose={() => setAuthOpen(false)} onSuccess={(signedInUser) => void handleAuthSuccess(signedInUser)} />
        <AnimatePresence>{toast && <motion.div className="toast-message" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}><CircleHelp size={15} /><span>{toast}</span><button type="button" aria-label="Dismiss message" onClick={() => setToast("")}><X size={14} /></button></motion.div>}</AnimatePresence>
        {!user && guestExhausted && !authOpen && <button type="button" className="guest-limit-banner" onClick={() => showSignIn("register")}><Sparkles size={14} />Your free prompts are used up · Sign in to continue<ChevronRight size={14} /></button>}
      </div>
    </MotionConfig>
  );
}

function LockShieldIcon() {
  return <ShieldCheck size={18} />;
}
