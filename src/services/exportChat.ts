import { Conversation } from '../types/chat';
import { getProviderLabel } from './storage';

export type ExportFormat = 'markdown' | 'json' | 'txt' | 'html' | 'csv';

function formatDate(ts: number): string {
  return new Date(ts).toLocaleString('es-ES', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function sanitizeFilename(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9áéíóúñü\s_-]/gi, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 60) || 'conversacion'
  );
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeCsvCell(value: string): string {
  const escaped = value.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function buildMarkdownExport(
  conversation: Conversation,
  assistantName: string
): string {
  const lines: string[] = [
    `# ${conversation.title}`,
    '',
    `- **Motor:** ${getProviderLabel(conversation.provider)} (${conversation.model})`,
    `- **Fecha de creación:** ${formatDate(conversation.createdAt)}`,
    `- **Última actualización:** ${formatDate(conversation.updatedAt)}`,
    `- **Mensajes:** ${conversation.messages.length}`,
    '',
    '---',
    '',
  ];

  for (const msg of conversation.messages) {
    const author = msg.role === 'user' ? 'Usuario' : assistantName;
    lines.push(`### ${author} · ${formatDate(msg.createdAt)}`);
    lines.push('');
    lines.push(msg.content);
    lines.push('');
  }

  return lines.join('\n');
}

export function buildTextExport(
  conversation: Conversation,
  assistantName: string
): string {
  const lines: string[] = [
    `${conversation.title}`,
    `Motor: ${getProviderLabel(conversation.provider)} (${conversation.model})`,
    `Exportado: ${formatDate(Date.now())}`,
    '='.repeat(56),
    '',
  ];

  for (const msg of conversation.messages) {
    const author = msg.role === 'user' ? 'USUARIO' : assistantName.toUpperCase();
    lines.push(`[${formatDate(msg.createdAt)}] ${author}:`);
    lines.push(msg.content);
    lines.push('');
    lines.push('-'.repeat(40));
    lines.push('');
  }

  return lines.join('\n');
}

export function buildJSONExport(conversation: Conversation): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      formatVersion: 1,
      conversation,
    },
    null,
    2
  );
}

export function buildCSVExport(
  conversation: Conversation,
  assistantName: string
): string {
  const header = ['timestamp_iso', 'fecha_legible', 'autor', 'rol', 'motor', 'modelo', 'contenido'].join(',');
  const rows = conversation.messages.map((msg) => {
    const author = msg.role === 'user' ? 'Usuario' : assistantName;
    return [
      escapeCsvCell(new Date(msg.createdAt).toISOString()),
      escapeCsvCell(formatDate(msg.createdAt)),
      escapeCsvCell(author),
      escapeCsvCell(msg.role),
      escapeCsvCell(getProviderLabel(msg.provider || conversation.provider)),
      escapeCsvCell(msg.model || conversation.model),
      escapeCsvCell(msg.content),
    ].join(',');
  });
  return '\uFEFF' + [header, ...rows].join('\n');
}

function formatHtmlMessageBody(raw: string): string {
  const parts = raw.split(/(```[\s\S]*?```)/g);
  return parts
    .map((part) => {
      if (part.startsWith('```') && part.endsWith('```')) {
        const inner = part.slice(3, -3);
        const firstNewline = inner.indexOf('\n');
        const lang = firstNewline >= 0 ? inner.slice(0, firstNewline).trim() : '';
        const code = firstNewline >= 0 ? inner.slice(firstNewline + 1) : inner;
        return `<pre class="code-block">${lang ? `<div class="code-lang">${escapeHtml(lang)}</div>` : ''}<code>${escapeHtml(code)}</code></pre>`;
      }
      return escapeHtml(part)
        .replace(/`([^`\n]+)`/g, '<code class="inline-code">$1</code>')
        .replace(/\n/g, '<br />');
    })
    .join('');
}

export function buildHTMLExport(
  conversation: Conversation,
  assistantName: string
): string {
  const items = conversation.messages
    .map((msg) => {
      const isUser = msg.role === 'user';
      const author = isUser ? 'Usuario' : escapeHtml(assistantName);
      return `
      <article class="msg ${isUser ? 'user' : 'assistant'}">
        <header class="meta">
          <strong>${author}</strong>
          <span>${escapeHtml(formatDate(msg.createdAt))}</span>
        </header>
        <div class="body">${formatHtmlMessageBody(msg.content)}</div>
      </article>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(conversation.title)}</title>
  <style>
    :root { color-scheme: light dark; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      max-width: 820px;
      margin: 40px auto;
      padding: 0 20px;
      line-height: 1.6;
      background: #fafafa;
      color: #18181b;
    }
    @media (prefers-color-scheme: dark) {
      body { background: #0b0f17; color: #f4f4f5; }
      .msg { border-color: #27272a !important; background: #111827 !important; }
      .msg.user { background: #1e1b4b !important; border-color: #312e81 !important; }
      .subtitle, .meta { color: #a1a1aa !important; }
      .inline-code { background: #27272a !important; }
    }
    h1 { font-size: 1.6rem; margin-bottom: 6px; }
    .subtitle { color: #71717a; font-size: 0.9rem; margin-bottom: 28px; }
    .msg {
      border: 1px solid #e4e4e7;
      background: #ffffff;
      border-radius: 12px;
      padding: 16px 20px;
      margin-bottom: 16px;
    }
    .msg.user {
      background: #eef2ff;
      border-color: #c7d2fe;
    }
    .meta {
      display: flex;
      justify-content: space-between;
      font-size: 0.8rem;
      color: #71717a;
      margin-bottom: 8px;
    }
    .body { word-break: break-word; }
    .code-block {
      margin: 12px 0;
      padding: 12px 14px;
      border-radius: 8px;
      background: #09090b;
      color: #f4f4f5;
      overflow-x: auto;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 0.85rem;
      line-height: 1.5;
    }
    .code-lang {
      font-size: 0.72rem;
      color: #a1a1aa;
      margin-bottom: 6px;
      text-transform: lowercase;
    }
    .inline-code {
      padding: 2px 6px;
      border-radius: 5px;
      background: #e4e4e7;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 0.88em;
    }
  </style>
</head>
<body>
  <h1>${escapeHtml(conversation.title)}</h1>
  <div class="subtitle">
    ${escapeHtml(getProviderLabel(conversation.provider))} (${escapeHtml(conversation.model)}) · ${conversation.messages.length} mensajes · Exportado el ${escapeHtml(formatDate(Date.now()))}
  </div>
  ${items}
</body>
</html>`;
}

export function triggerDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportConversation(
  conversation: Conversation,
  format: ExportFormat,
  assistantName: string
): void {
  const base = sanitizeFilename(conversation.title);
  switch (format) {
    case 'markdown':
      triggerDownload(
        buildMarkdownExport(conversation, assistantName),
        `${base}.md`,
        'text/markdown'
      );
      break;
    case 'json':
      triggerDownload(
        buildJSONExport(conversation),
        `${base}.json`,
        'application/json'
      );
      break;
    case 'txt':
      triggerDownload(
        buildTextExport(conversation, assistantName),
        `${base}.txt`,
        'text/plain'
      );
      break;
    case 'html':
      triggerDownload(
        buildHTMLExport(conversation, assistantName),
        `${base}.html`,
        'text/html'
      );
      break;
    case 'csv':
      triggerDownload(
        buildCSVExport(conversation, assistantName),
        `${base}.csv`,
        'text/csv'
      );
      break;
  }
}

export function exportAllConversationsBackup(conversations: Conversation[]): void {
  const payload = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      formatVersion: 1,
      conversations,
    },
    null,
    2
  );
  const dateStr = new Date().toISOString().slice(0, 10);
  triggerDownload(payload, `nexo-respaldo-${dateStr}.json`, 'application/json');
}
