"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import { BarChart3, Code2, ImagePlus, LogIn, LogOut, MessageSquare, MoreHorizontal, Pencil, Plus, Search, Settings2, Sparkles, Trash2, X } from "lucide-react";

type Conversation = { id: string; title: string; updatedAt: string | Date; createdAt?: string | Date };
type User = { id: string; username: string; email: string } | null;
type AppView = "home" | "chat" | "coding" | "analytics" | "settings" | "images";

function relativeDate(value: string | Date) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(date);
}

export function Sidebar({
  open, mobile, view, conversations, activeId, user, remainingPrompts,
  onClose, onNewChat, onOpenChat, onOpenConversation, onOpenCoding, onOpenAnalytics, onOpenImages, onOpenSettings, onLogin, onLogout, onRename, onDelete,
}: {
  open: boolean; mobile: boolean; view: AppView; conversations: Conversation[]; activeId: string | null; user: User; remainingPrompts: number | null;
  onClose: () => void; onNewChat: () => void; onOpenChat: () => void; onOpenConversation: (id: string) => void; onOpenCoding: () => void; onOpenAnalytics: () => void; onOpenImages: () => void; onOpenSettings: () => void;
  onLogin: () => void; onLogout: () => void; onRename: (conversation: Conversation) => void; onDelete: (conversation: Conversation) => void;
}) {
  const [search, setSearch] = useState("");
  const [menuId, setMenuId] = useState<string | null>(null);
  const filtered = useMemo(() => conversations.filter((conversation) => conversation.title.toLowerCase().includes(search.trim().toLowerCase())), [conversations, search]);
  const grouped = useMemo(() => {
    const today: Conversation[] = [];
    const older: Conversation[] = [];
    for (const item of filtered) (relativeDate(item.updatedAt) === "Today" ? today : older).push(item);
    return [{ title: "TODAY", list: today }, { title: "EARLIER", list: older }].filter((group) => group.list.length);
  }, [filtered]);
  const closeIfMobile = () => { if (mobile) onClose(); };

  return (
    <>
      {mobile && open && <button className="sidebar-backdrop" type="button" aria-label="Close navigation" onClick={onClose} />}
      <aside className={`sidebar ${mobile ? "sidebar-mobile" : ""} ${open ? "sidebar-open" : "sidebar-collapsed"}`} aria-label="Main navigation">
        <div className="sidebar-top">
          <button type="button" className="brand-lockup" onClick={onNewChat} aria-label="BanglaAI home"><span className="brand-icon"><Image src="/banglaai-mark.svg" width={36} height={36} alt="" /></span><span><strong>BanglaAI</strong><small>by BanglaAI Tech</small></span></button>
          {mobile && <button type="button" className="icon-button sidebar-close" aria-label="Close sidebar" onClick={onClose}><X size={18} /></button>}
          <button type="button" className="new-chat-button" onClick={() => { onNewChat(); closeIfMobile(); }}><Plus size={17} /><span>New chat</span><kbd>⌘ K</kbd></button>
          <button type="button" className={`sidebar-nav-link ${view === "home" || view === "chat" ? "selected" : ""}`} onClick={() => { onOpenChat(); closeIfMobile(); }}><span className="nav-icon"><MessageSquare size={16} /></span><span>AI Chat</span></button>
          <button type="button" className={`sidebar-nav-link ${view === "images" ? "selected" : ""}`} onClick={() => { onOpenImages(); closeIfMobile(); }}><span className="nav-icon image-nav-icon"><ImagePlus size={16} /></span><span>Image Generation</span></button>
          <button type="button" className={`sidebar-nav-link ${view === "coding" ? "selected" : ""}`} onClick={() => { onOpenCoding(); closeIfMobile(); }}><span className="nav-icon coding-nav-icon"><Code2 size={16} /></span><span>Coding assistant</span><span className="nav-new">NEW</span></button>
          <button type="button" className={`sidebar-nav-link ${view === "analytics" ? "selected" : ""}`} onClick={() => { onOpenAnalytics(); closeIfMobile(); }}><span className="nav-icon analytics-nav-icon"><BarChart3 size={16} /></span><span>Analytics data</span></button>
        </div>
        <div className="history-heading"><span>RECENT CHATS</span><span className="history-total">{conversations.length || "—"}</span></div>
        <div className="sidebar-search"><Search size={14} /><input aria-label="Search conversation history" placeholder="Search your chats" value={search} onChange={(event) => setSearch(event.target.value)} />{search && <button type="button" onClick={() => setSearch("")} aria-label="Clear search"><X size={13} /></button>}</div>
        <div className="conversation-scroll">
          {grouped.length ? grouped.map((group) => <div className="conversation-group" key={group.title}><span className="conversation-group-title">{group.title}</span>{group.list.map((conversation) => <div className={`conversation-item ${activeId === conversation.id ? "conversation-active" : ""}`} key={conversation.id} onMouseLeave={() => setMenuId((current) => current === conversation.id ? null : current)}><button type="button" className="conversation-open" onClick={() => { onOpenConversation(conversation.id); closeIfMobile(); }} title={conversation.title}><MessageSquare size={14} /><span>{conversation.title || "New conversation"}</span></button><button type="button" className="conversation-more" aria-label={`Options for ${conversation.title}`} onClick={() => setMenuId((current) => current === conversation.id ? null : conversation.id)}><MoreHorizontal size={16} /></button>{menuId === conversation.id && <div className="conversation-menu"><button type="button" onClick={() => { onRename(conversation); setMenuId(null); }}><Pencil size={13} /> Rename</button><button type="button" className="delete-action" onClick={() => { onDelete(conversation); setMenuId(null); }}><Trash2 size={13} /> Delete</button></div>}<span className="conversation-date">{relativeDate(conversation.updatedAt)}</span></div>)}</div>) : <div className="history-empty"><MessageSquare size={18} /><span>{search ? "No matching conversations" : "Your chats will appear here"}</span></div>}
        </div>
        <div className="sidebar-bottom">
          <button type="button" className={`sidebar-nav-link ${view === "settings" ? "selected" : ""}`} onClick={() => { onOpenSettings(); closeIfMobile(); }}><span className="nav-icon"><Settings2 size={16} /></span><span>Settings</span></button>
          <div className="sidebar-divider" />
          {user ? <div className="sidebar-profile"><span className="profile-avatar">{user.username.slice(0, 1).toUpperCase()}</span><div className="profile-copy"><strong>{user.username}</strong><span>{user.email}</span></div><button type="button" className="profile-action" onClick={onLogout} aria-label="Sign out"><LogOut size={15} /></button></div> : <div className="guest-profile"><span className="guest-avatar"><Sparkles size={15} /></span><div className="guest-profile-copy"><strong>Guest workspace</strong><span>{remainingPrompts === null ? "Sign in for saved history" : `${remainingPrompts} free prompt${remainingPrompts === 1 ? "" : "s"} left`}</span></div><button type="button" className="guest-signin" onClick={() => { onLogin(); closeIfMobile(); }} aria-label="Sign in"><LogIn size={15} /></button></div>}
          
        </div>
      </aside>
    </>
  );
}
