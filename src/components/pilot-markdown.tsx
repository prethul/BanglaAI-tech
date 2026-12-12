"use client";

import { useState } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check, Copy } from "lucide-react";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism";

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="markdown-code-shell">
      <div className="markdown-code-topline">
        <span>{language}</span>
        <button type="button" onClick={copy} aria-label="Copy code">
          {copied ? <Check size={13} /> : <Copy size={13} />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <SyntaxHighlighter language={language} style={oneDark} customStyle={{ margin: 0, padding: "18px 20px", fontSize: "12px", lineHeight: 1.7, background: "#111321" }}>
        {code}
      </SyntaxHighlighter>
    </div>
  );
}

const components: Components = {
  pre({ children }) { return <>{children}</>; },
  code({ className, children, ...props }) {
    const language = /language-([\w-]+)/.exec(className || "")?.[1];
    const value = String(children).replace(/\n$/, "");
    if (language) return <CodeBlock language={language} code={value} />;
    return <code className="markdown-inline-code" {...props}>{children}</code>;
  },
  a({ href, children, ...props }) {
    const safeHref = href && /^(https?:|mailto:)/i.test(href) ? href : undefined;
    return <a href={safeHref} target={safeHref?.startsWith("http") ? "_blank" : undefined} rel={safeHref?.startsWith("http") ? "noreferrer noopener" : undefined} {...props}>{children}</a>;
  },
  table({ children }) { return <div className="markdown-table-wrap"><table>{children}</table></div>; },
};

export function PilotMarkdown({ content }: { content: string }) {
  return <div className="markdown-content"><ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>{content}</ReactMarkdown></div>;
}
