import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, Copy, X } from 'lucide-react';
import type { TopicStatus } from '../../types/api';
import { formatStatusLabel } from '../../utils/formatters';

export const StatusBadge: React.FC<{ status: TopicStatus; manual?: boolean }> = ({ status, manual }) => (
  <span className={`badge status-${status}`} title={manual ? 'Manual status override active' : undefined}>
    <span
      style={{
        width: 7,
        height: 7,
        borderRadius: '50%',
        background: 'currentColor',
        display: 'inline-block',
      }}
    />
    {formatStatusLabel(status)}
    {manual ? ' (Manual)' : ''}
  </span>
);

export const EmptyState: React.FC<{
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div
    className="glass-card"
    style={{
      textAlign: 'center',
      padding: '38px 24px',
      borderStyle: 'dashed',
    }}
  >
    <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 6 }}>{title}</div>
    <p style={{ color: 'var(--text-muted)', maxWidth: 460, margin: '0 auto 16px' }}>{description}</p>
    {action}
  </div>
);

export const Modal: React.FC<{
  open: boolean;
  title: string;
  wide?: boolean;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ open, title, wide, onClose, children }) => {
  if (!open) return null;
  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`modal-panel ${wide ? 'wide' : ''}`}>
        <div className="flex-between" style={{ marginBottom: 18 }}>
          <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>{title}</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

export const CodeBlockCard: React.FC<{ code: string; language?: string }> = ({ code, language }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  return (
    <div style={{ position: 'relative' }}>
      <div
        className="flex-between"
        style={{
          background: '#080e20',
          border: '1px solid var(--border-glass)',
          borderBottom: 'none',
          borderTopLeftRadius: 13,
          borderTopRightRadius: 13,
          padding: '6px 12px',
          fontSize: 11.5,
          color: '#9aa6c4',
        }}
      >
        <span style={{ fontFamily: 'var(--font-mono)', textTransform: 'uppercase' }}>
          {language || 'code'}
        </span>
        <button type="button" className="btn btn-ghost btn-sm" onClick={handleCopy} style={{ padding: '2px 8px' }}>
          {copied ? <Check size={13} /> : <Copy size={13} />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre
        className="code-block-pre"
        style={{
          marginTop: 0,
          borderTopLeftRadius: 0,
          borderTopRightRadius: 0,
        }}
      >
        <code>{code}</code>
      </pre>
    </div>
  );
};

export const MarkdownView: React.FC<{ content: string }> = ({ content }) => {
  if (!content?.trim()) {
    return <span style={{ color: 'var(--text-subtle)' }}>No content written yet.</span>;
  }
  return (
    <div className="markdown-body">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
    </div>
  );
};
