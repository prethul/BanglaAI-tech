"use client";

import Image from "next/image";
import { useState, type FormEvent } from "react";
import { Eye, EyeOff, LockKeyhole, Sparkles, X } from "lucide-react";

type User = { id: string; username: string; email: string };

export function AuthModal({
  open, initialMode = "login", onClose, onSuccess,
}: {
  open: boolean; initialMode?: "login" | "register"; onClose: () => void; onSuccess: (user: User) => void;
}) {
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!open) return null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: name, email, password }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Authentication failed.");
      onSuccess(payload.user as User);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Authentication failed. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const changeMode = (next: "login" | "register") => {
    setMode(next);
    setError("");
  };

  return (
    <div className="modal-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button type="button" className="icon-button modal-close" onClick={onClose} aria-label="Close sign in"><X size={18} /></button>
        <div className="auth-brand-mark"><Image src="/banglaai-mark.svg" width={42} height={42} alt="" /></div>
        <p className="eyebrow auth-eyebrow">YOUR BANGLAAI WORKSPACE</p>
        <h2 id="auth-title">{mode === "login" ? "Welcome back" : "Create your account"}</h2>
        <p className="auth-subtitle">{mode === "login" ? "Sign in to pick up right where you left off." : "Save your work and keep exploring with BanglaAI."}</p>
        <div className="auth-tabs"><button type="button" className={mode === "login" ? "active" : ""} onClick={() => changeMode("login")}>Sign in</button><button type="button" className={mode === "register" ? "active" : ""} onClick={() => changeMode("register")}>Create account</button></div>
        <form onSubmit={submit} className="auth-form">
          {mode === "register" && <label>Your name<input value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={60} autoComplete="name" required placeholder="How should we address you?" /></label>}
          <label>Email address<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required placeholder="you@example.com" /></label>
          <label>Password<span className="password-field"><input type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} maxLength={128} autoComplete={mode === "login" ? "current-password" : "new-password"} required placeholder={mode === "login" ? "Enter your password" : "At least 8 characters"} /><button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></span></label>
          {error && <div className="auth-error"><LockKeyhole size={14} />{error}</div>}
          <button type="submit" className="button-primary auth-submit" disabled={busy}>{busy ? <span className="spin-dot" /> : <Sparkles size={16} />}{busy ? "One moment…" : mode === "login" ? "Sign in to BanglaAI" : "Create account"}</button>
        </form>
        <p className="auth-terms">Your conversations stay private to your account. We never use your password as an AI prompt.</p>
      </section>
    </div>
  );
}
