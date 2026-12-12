"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, BarChart3, CheckCircle2, FileSpreadsheet, FileUp, LoaderCircle, MessageSquareText, Sparkles, X } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PilotMarkdown } from "@/components/pilot-markdown";
import type { ProviderInfo } from "@/lib/ai/providers";

type DatasetColumn = { name: string; type: string; missing: number; unique: number; numericStats?: { min: number; max: number; mean: number; median: number } };
type Dataset = {
  filename: string; sheet: string; rows: number; columnCount: number; duplicateRows: number;
  columns: DatasetColumn[];
  sampleRows: Record<string, string | number | boolean | null>[];
  chartRows: Record<string, string | number | boolean | null>[];
};

export function AnalyticsWorkspace({
  providers, provider, model, onProviderChange, onModelChange, onBack, onQuota, onLimit,
}: {
  providers: ProviderInfo[]; provider: string; model: string;
  onProviderChange: (value: string) => void; onModelChange: (value: string) => void;
  onBack: () => void; onQuota: (remaining: number | null) => void; onLimit: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [answer, setAnswer] = useState("");
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const numericColumn = dataset?.columns.find((column) => column.type === "number");
  const chartData = useMemo(() => dataset && numericColumn
    ? dataset.chartRows.map((row, index) => ({ record: `#${index + 1}`, value: Number(row[numericColumn.name]) })).filter((row) => Number.isFinite(row.value)).slice(0, 30)
    : [], [dataset, numericColumn]);
  const selectedProvider = providers.find((item) => item.id === provider);
  const availableModels = selectedProvider?.models || [];

  const analyzeFile = async (selectedFile: File) => {
    setFile(selectedFile);
    setDataset(null);
    setAnswer("");
    setError("");
    setBusy(true);
    const form = new FormData();
    form.set("file", selectedFile);
    try {
      const response = await fetch("/api/analytics", { method: "POST", body: form });
      const payload = await response.json();
      if (!response.ok) {
        if (payload.code === "GUEST_LIMIT_REACHED") onLimit();
        throw new Error(payload.error || "The file could not be analyzed.");
      }
      setDataset(payload.dataset as Dataset);
      onQuota(payload.remainingPrompts ?? null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The file could not be analyzed.");
    } finally {
      setBusy(false);
    }
  };

  const askQuestion = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!file || !question.trim() || busy) return;
    setBusy(true);
    setError("");
    const form = new FormData();
    form.set("file", file);
    form.set("question", question.trim());
    form.set("provider", provider);
    form.set("model", model);
    try {
      const response = await fetch("/api/analytics", { method: "POST", body: form });
      const payload = await response.json();
      if (!response.ok) {
        if (payload.code === "GUEST_LIMIT_REACHED") onLimit();
        throw new Error(payload.error || "The analysis could not be completed.");
      }
      setDataset(payload.dataset as Dataset);
      setAnswer(payload.answer || "");
      onQuota(payload.remainingPrompts ?? null);
      setQuestion("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The analysis could not be completed.");
    } finally {
      setBusy(false);
    }
  };

  const acceptsFile = (candidate: File) => /\.(csv|xlsx)$/i.test(candidate.name);

  return (
    <section className="workspace-page">
      <header className="workspace-header">
        <div className="workspace-heading">
          <button type="button" className="icon-button workspace-back" onClick={onBack} aria-label="Back to chat"><ArrowLeft size={18} /></button>
          <span className="workspace-heading-icon analytics-icon"><BarChart3 size={19} /></span>
          <div><p className="eyebrow">PILOTX WORKSPACE</p><h1>Analytics data</h1></div>
        </div>
        <div className="workspace-model-controls">
          <select value={provider} onChange={(event) => onProviderChange(event.target.value)} aria-label="AI provider">
            {providers.map((item) => <option key={item.id} value={item.id} disabled={!item.enabled}>{item.name}{item.enabled ? "" : " · Not configured"}</option>)}
          </select>
          <select value={model} onChange={(event) => onModelChange(event.target.value)} aria-label="AI model">
            {availableModels.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </div>
      </header>

      <div className="analytics-layout">
        <div className="analytics-main-column">
          {!dataset ? (
            <div className={`upload-card ${dragging ? "is-dragging" : ""}`} onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); const selected = event.dataTransfer.files[0]; if (selected && acceptsFile(selected)) void analyzeFile(selected); else setError("Choose a CSV or XLSX file."); }}>
              <input id="dataset-upload" className="visually-hidden" type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(event) => { const selected = event.target.files?.[0]; if (selected && acceptsFile(selected)) void analyzeFile(selected); else if (selected) setError("Choose a CSV or XLSX file."); }} />
              <div className="upload-illustration"><FileSpreadsheet size={25} /></div>
              <h2>Bring your data into focus</h2>
              <p>Drop a CSV or XLSX file here. PilotX will profile the real data, then help you explore it in plain language.</p>
              <label htmlFor="dataset-upload" className="button-primary upload-button"><FileUp size={16} /> Choose a file</label>
              <span className="upload-footnote">CSV · XLSX · Up to 5 MB · Processed in memory</span>
            </div>
          ) : (
            <>
              <div className="dataset-titlebar">
                <div className="file-ident"><span className="file-icon"><FileSpreadsheet size={18} /></span><div><strong>{dataset.filename}</strong><span>{dataset.sheet} sheet · {dataset.rows.toLocaleString()} rows · {dataset.columnCount} columns</span></div></div>
                <button type="button" className="subtle-button" onClick={() => { setDataset(null); setFile(null); setAnswer(""); }}><X size={14} /> Replace file</button>
              </div>
              <div className="metric-grid">
                <div className="metric-card"><span>Data rows</span><strong>{dataset.rows.toLocaleString()}</strong><small><CheckCircle2 size={13} /> Parsed from your file</small></div>
                <div className="metric-card"><span>Columns</span><strong>{dataset.columnCount}</strong><small><BarChart3 size={13} /> Types inferred from values</small></div>
                <div className={`metric-card ${dataset.duplicateRows ? "metric-warn" : ""}`}><span>Duplicate rows</span><strong>{dataset.duplicateRows}</strong><small><CheckCircle2 size={13} /> Checked across all rows</small></div>
              </div>
              <div className="analytics-section-card">
                <div className="section-title-row"><div><p className="eyebrow">DATA PROFILE</p><h2>Columns &amp; quality</h2></div><span className="section-count">{dataset.columns.length} fields</span></div>
                <div className="columns-table-wrap"><table className="columns-table"><thead><tr><th>Column</th><th>Type</th><th>Missing</th><th>Unique</th><th>Numeric range</th></tr></thead><tbody>{dataset.columns.map((column) => <tr key={column.name}><td><strong>{column.name}</strong></td><td><span className="type-pill">{column.type}</span></td><td className={column.missing ? "warn-text" : ""}>{column.missing}</td><td>{column.unique.toLocaleString()}</td><td>{column.numericStats ? `${column.numericStats.min.toLocaleString()} – ${column.numericStats.max.toLocaleString()}` : "—"}</td></tr>)}</tbody></table></div>
              </div>
              {numericColumn && chartData.length > 1 && <div className="analytics-section-card chart-card"><div className="section-title-row"><div><p className="eyebrow">QUICK VISUAL</p><h2>{numericColumn.name} across records</h2></div><span className="chart-tag">First {chartData.length} values</span></div><div className="chart-wrap"><ResponsiveContainer width="100%" height={220}><BarChart data={chartData} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e9eaf1" /><XAxis dataKey="record" tickLine={false} axisLine={false} tick={{ fill: "#8a8d9a", fontSize: 10 }} /><YAxis tickLine={false} axisLine={false} tick={{ fill: "#8a8d9a", fontSize: 10 }} /><Tooltip cursor={{ fill: "#f0eeff" }} contentStyle={{ borderRadius: 12, border: "1px solid #e8e6f1", fontSize: 12 }} /><Bar dataKey="value" fill="#7663e8" radius={[5, 5, 0, 0]} maxBarSize={36} /></BarChart></ResponsiveContainer></div></div>}
              <div className="analytics-section-card preview-card"><div className="section-title-row"><div><p className="eyebrow">LIVE PREVIEW</p><h2>First rows</h2></div><span className="section-count">{dataset.sampleRows.length} shown</span></div><div className="columns-table-wrap"><table className="columns-table preview-table"><thead><tr>{dataset.columns.map((column) => <th key={column.name}>{column.name}</th>)}</tr></thead><tbody>{dataset.sampleRows.map((row, index) => <tr key={index}>{dataset.columns.map((column) => <td key={column.name}>{row[column.name] === null ? <span className="muted-cell">Empty</span> : String(row[column.name])}</td>)}</tr>)}</tbody></table></div></div>
            </>
          )}
          {error && <div className="inline-error"><X size={15} />{error}</div>}
        </div>

        <aside className="analytics-assistant-card">
          <div className="analytics-assistant-head"><span className="assistant-sparkle"><Sparkles size={17} /></span><div><strong>Ask about your data</strong><span>Answers use your uploaded file</span></div></div>
          <div className="assistant-data-note"><span className="note-dot" /> Statistics are computed from the actual rows. File contents are not saved to your account.</div>
          {answer ? <div className="analytics-answer"><PilotMarkdown content={answer} /></div> : <div className="analytics-empty-hint"><MessageSquareText size={20} /><p>{dataset ? "Try asking for patterns, outliers, or a plain-language summary of your columns." : "Upload a dataset first, then ask questions grounded in its actual values."}</p></div>}
          <form className="analytics-question-form" onSubmit={askQuestion}>
            <textarea value={question} onChange={(event) => setQuestion(event.target.value)} disabled={!dataset || busy} placeholder="What stands out in this dataset?" rows={3} />
            <button type="submit" className="button-primary analytics-ask-button" disabled={!dataset || !question.trim() || busy || !selectedProvider?.enabled}>
              {busy ? <LoaderCircle size={15} className="spin" /> : <Sparkles size={15} />} {busy ? "Working…" : "Analyze with AI"}
            </button>
            {!selectedProvider?.enabled && <span className="provider-hint">Configure an AI provider key to ask natural-language questions.</span>}
          </form>
        </aside>
      </div>
      <div className="workspace-footer"><span>Dataset analysis runs on the server for this request only</span><button type="button" onClick={onBack}><ArrowLeft size={13} /> Return to PilotX</button></div>
    </section>
  );
}
