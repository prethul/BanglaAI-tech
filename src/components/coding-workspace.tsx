"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { ArrowLeft, Bug, Check, Code2, Copy, Eye, FileCode2, LoaderCircle, Play, Sparkles, WandSparkles } from "lucide-react";
import { PilotMarkdown } from "@/components/pilot-markdown";
import type { ProviderInfo } from "@/lib/ai/providers";

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => <div className="editor-loading"><LoaderCircle size={18} className="spin" /> Loading editor…</div>,
});

const starterCode: Record<string, string> = {
  Python: 'def greet(name: str) -> str:\n    """Return a friendly greeting."""\n    return f"Hello, {name}!"\n\n\nprint(greet("PilotX"))\n',
  HTML: '<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="UTF-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n    <title>My page</title>\n  </head>\n  <body>\n    <main>\n      <h1>Hello, PilotX</h1>\n      <p>Your next idea starts here.</p>\n    </main>\n  </body>\n</html>\n',
  CSS: 'body {\n  font-family: system-ui, sans-serif;\n  margin: 0;\n  min-height: 100vh;\n  display: grid;\n  place-items: center;\n  background: #f4f1ff;\n}\n\nmain {\n  padding: 3rem;\n  border-radius: 1.5rem;\n  background: white;\n  box-shadow: 0 20px 60px #30256820;\n}\n',
  JavaScript: 'const greet = (name) => `Hello, ${name}!`;\n\nconsole.log(greet("PilotX"));\n',
};
const editorLanguage: Record<string, string> = { Python: "python", HTML: "html", CSS: "css", JavaScript: "javascript" };

export function CodingWorkspace({
  providers, provider, model, onProviderChange, onModelChange, onBack, onQuota, onLimit,
}: {
  providers: ProviderInfo[]; provider: string; model: string;
  onProviderChange: (value: string) => void; onModelChange: (value: string) => void;
  onBack: () => void; onQuota: (remaining: number | null) => void; onLimit: () => void;
}) {
  const [language, setLanguage] = useState("Python");
  const [code, setCode] = useState(starterCode.Python);
  const [task, setTask] = useState("");
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [action, setAction] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const selectedProvider = providers.find((item) => item.id === provider);
  const availableModels = selectedProvider?.models || [];
  const canPreview = language !== "Python";

  const previewDocument = useMemo(() => {
    const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'">`;
    const wrapStyle = (value: string) => `<style>${value.replace(/<\/style/gi, "<\\/style")}</style>`;
    const wrapScript = (value: string) => `<script>${value.replace(/<\/script/gi, "<\\/script")}</script>`;
    let documentText = code;
    if (language === "CSS") documentText = `<!doctype html><html><head>${policy}${wrapStyle(code)}</head><body><main><h1>PilotX preview</h1><p>Your CSS is styled in this isolated preview frame.</p></main></body></html>`;
    if (language === "JavaScript") documentText = `<!doctype html><html><head>${policy}</head><body><main><h1>PilotX preview</h1><p>Open the browser console for script output.</p></main>${wrapScript(code)}</body></html>`;
    if (language === "HTML") {
      documentText = documentText.replace(/<head([^>]*)>/i, `<head$1>${policy}`);
      if (!/<head/i.test(documentText)) documentText = `<!doctype html><html><head>${policy}</head><body>${documentText}</body></html>`;
    }
    return documentText;
  }, [code, language]);

  const run = async (nextAction: "generate" | "fix" | "explain") => {
    if (busy) return;
    setAction(nextAction);
    setBusy(true);
    setError("");
    setAnswer("");
    try {
      const response = await fetch("/api/coding", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ task, code, language, action: nextAction, provider, model }),
      });
      const payload = await response.json();
      if (!response.ok) {
        if (payload.code === "GUEST_LIMIT_REACHED") onLimit();
        throw new Error(payload.error || "The coding request could not be completed.");
      }
      setAnswer(payload.answer || "");
      onQuota(payload.remainingPrompts ?? null);
      if (nextAction !== "explain") {
        const block = String(payload.answer || "").match(/```(?:[\w+-]+)?\s*\n([\s\S]*?)```/);
        if (block?.[1]) setCode(block[1].replace(/\n+$/, ""));
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The coding request could not be completed.");
    } finally {
      setBusy(false);
    }
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch { setCopied(false); }
  };

  return (
    <section className="workspace-page coding-page">
      <header className="workspace-header">
        <div className="workspace-heading">
          <button type="button" className="icon-button workspace-back" onClick={onBack} aria-label="Back to chat"><ArrowLeft size={18} /></button>
          <span className="workspace-heading-icon code-icon"><Code2 size={19} /></span>
          <div><p className="eyebrow">PILOTX WORKSPACE</p><h1>Coding assistant</h1></div>
        </div>
        <div className="workspace-model-controls">
          <select value={provider} onChange={(event) => onProviderChange(event.target.value)} aria-label="AI provider">{providers.map((item) => <option key={item.id} value={item.id} disabled={!item.enabled}>{item.name}{item.enabled ? "" : " · Not configured"}</option>)}</select>
          <select value={model} onChange={(event) => onModelChange(event.target.value)} aria-label="AI model">{availableModels.map((item) => <option key={item} value={item}>{item}</option>)}</select>
        </div>
      </header>
      <div className="coding-intro"><span className="coding-intro-icon"><WandSparkles size={17} /></span><div><strong>A focused space to build, debug, and understand.</strong><span>Code generation and review only. PilotX never executes your code on the server.</span></div></div>
      <div className="coding-grid">
        <div className="coding-editor-column">
          <div className="coding-controls">
            <label className="select-label">Language<select value={language} onChange={(event) => { const next = event.target.value; setLanguage(next); setCode(starterCode[next]); setAnswer(""); }}><option>Python</option><option>HTML</option><option>CSS</option><option>JavaScript</option></select></label>
            <div className="editor-actions"><button type="button" className="subtle-button" onClick={copyCode}>{copied ? <Check size={14} /> : <Copy size={14} />}{copied ? "Copied" : "Copy"}</button><button type="button" className="subtle-button" onClick={() => setCode("")}>Clear</button></div>
          </div>
          <div className="monaco-shell"><div className="editor-filebar"><span><FileCode2 size={13} /> untitled.{language === "Python" ? "py" : language.toLowerCase() === "javascript" ? "js" : language.toLowerCase()}</span><span>NO CODE EXECUTION</span></div><MonacoEditor height="390px" language={editorLanguage[language]} value={code} onChange={(value) => setCode(value || "")} theme="vs-dark" options={{ minimap: { enabled: false }, fontSize: 13, lineHeight: 22, padding: { top: 16 }, scrollBeyondLastLine: false, automaticLayout: true, tabSize: 4, wordWrap: "on", roundedSelection: false, renderLineHighlight: "gutter", scrollbar: { verticalScrollbarSize: 7, horizontalScrollbarSize: 7 } }} /></div>
          <div className="task-card"><label htmlFor="coding-task">What should PilotX help with?</label><textarea id="coding-task" value={task} onChange={(event) => setTask(event.target.value)} rows={3} placeholder="Describe what you want to create, explain, or fix…" /><div className="coding-action-row"><button type="button" className="button-primary" disabled={busy || !selectedProvider?.enabled || !task.trim()} onClick={() => void run("generate")}>{busy && action === "generate" ? <LoaderCircle size={15} className="spin" /> : <Sparkles size={15} />} Generate code</button><button type="button" className="button-secondary" disabled={busy || !selectedProvider?.enabled || !code.trim()} onClick={() => void run("fix")}><Bug size={14} /> Fix bug</button><button type="button" className="button-secondary" disabled={busy || !selectedProvider?.enabled || !code.trim()} onClick={() => void run("explain")}><MessageSquareTiny /> Explain</button></div></div>
          {error && <div className="inline-error">{error}</div>}
        </div>
        <div className="coding-output-column">
          <div className="output-heading"><div><p className="eyebrow">AI WORKSPACE</p><h2>Solution &amp; explanation</h2></div>{canPreview && <button type="button" className={`preview-toggle ${showPreview ? "active" : ""}`} onClick={() => setShowPreview((value) => !value)}><Eye size={14} /> {showPreview ? "Hide preview" : "Preview"}</button>}</div>
          {busy ? <div className="output-loading"><span className="loading-orbit"><Sparkles size={17} /></span><strong>Working through your request</strong><span>Building a clear, practical response…</span><div className="progress-line"><i /></div></div> : answer ? <div className="coding-answer"><PilotMarkdown content={answer} /></div> : <div className="output-empty"><span><Code2 size={22} /></span><h3>Your solution will appear here</h3><p>Describe your goal and choose an action. PilotX returns code with a clear explanation and important notes.</p></div>}
          {showPreview && canPreview && <div className="preview-panel"><div className="preview-panel-head"><span><Play size={13} /> Sandboxed preview</span><span>scripts + network isolated</span></div><iframe title="Sandboxed HTML/CSS/JavaScript preview" sandbox="allow-scripts" srcDoc={previewDocument} referrerPolicy="no-referrer" /></div>}
          <div className="sandbox-note"><span className="note-dot" /> The workspace generates code but does not run submitted programs. HTML preview is sandboxed and network-restricted.</div>
        </div>
      </div>
      <div className="workspace-footer"><span>Keep secrets and credentials out of code prompts</span><button type="button" onClick={onBack}><ArrowLeft size={13} /> Return to PilotX</button></div>
    </section>
  );
}

function MessageSquareTiny() { return <Sparkles size={14} />; }
