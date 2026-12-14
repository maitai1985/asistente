import React, { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileCode2,
  FileJson,
  FileSpreadsheet,
  FileText,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Conversation } from '../types/chat';
import {
  buildMarkdownExport,
  exportAllConversationsBackup,
  exportConversation,
  ExportFormat,
} from '../services/exportChat';
import { parseImportedConversations } from '../services/storage';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  conversation: Conversation | null;
  allConversations: Conversation[];
  assistantName: string;
  onImportConversations: (imported: Conversation[]) => void;
  onClearAllHistory: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  conversation,
  allConversations,
  assistantName,
  onImportConversations,
  onClearAllHistory,
}) => {
  const [copiedMd, setCopiedMd] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const formats: {
    id: ExportFormat;
    label: string;
    ext: string;
    desc: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'markdown',
      label: 'Markdown',
      ext: '.md',
      desc: 'Ideal para documentación, Notion u Obsidian',
      icon: <FileText className="w-4 h-4" />,
    },
    {
      id: 'json',
      label: 'JSON estructurado',
      ext: '.json',
      desc: 'Conserva metadatos y permite reimportar',
      icon: <FileJson className="w-4 h-4" />,
    },
    {
      id: 'html',
      label: 'Documento HTML',
      ext: '.html',
      desc: 'Página autónoma lista para imprimir o archivar',
      icon: <FileCode2 className="w-4 h-4" />,
    },
    {
      id: 'txt',
      label: 'Texto plano',
      ext: '.txt',
      desc: 'Transcripción limpia y universal',
      icon: <FileText className="w-4 h-4" />,
    },
    {
      id: 'csv',
      label: 'Tabla CSV',
      ext: '.csv',
      desc: 'Compatible con Excel y Google Sheets',
      icon: <FileSpreadsheet className="w-4 h-4" />,
    },
  ];

  const handleCopyMarkdown = async () => {
    if (!conversation) return;
    try {
      await navigator.clipboard.writeText(
        buildMarkdownExport(conversation, assistantName)
      );
      setCopiedMd(true);
      setTimeout(() => setCopiedMd(false), 1800);
    } catch {
      setStatusMsg('No se pudo copiar al portapapeles.');
    }
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseImportedConversations(text);
      if (imported.length === 0) {
        setStatusMsg('No se encontraron conversaciones válidas en el archivo.');
      } else {
        onImportConversations(imported);
        setStatusMsg(`Se importaron ${imported.length} conversaciones correctamente.`);
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Error al importar archivo.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Exportar e historial"
        className="relative z-10 w-full max-w-lg max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white/95 dark:bg-[#0D1019]/95 backdrop-blur-xl shadow-2xl overflow-hidden"
      >
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-white/20 mx-auto mt-2.5 sm:hidden shrink-0" aria-hidden="true" />
        <header className="px-5 sm:px-6 py-4 flex items-center justify-between border-b border-slate-200/80 dark:border-white/[0.07] shrink-0">
          <div className="min-w-0 pr-2">
            <h2 className="font-display font-semibold text-lg tracking-tight text-slate-900 dark:text-slate-100">
              Exportar chat y respaldo local
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {conversation
                ? `${conversation.title} · ${conversation.messages.length} mensajes`
                : 'Gestiona tus exportaciones y respaldos locales'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-5 overflow-y-auto">
          {conversation && conversation.messages.length > 0 ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Exportar conversación actual
                </span>
                <button
                  type="button"
                  onClick={handleCopyMarkdown}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                >
                  {copiedMd ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedMd ? 'Copiado como Markdown' : 'Copiar Markdown'}</span>
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2">
                {formats.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      exportConversation(conversation, f.id, assistantName);
                      setStatusMsg(`Archivo ${f.ext} generado.`);
                    }}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900/70 transition-colors text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200">
                        {f.icon}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                          {f.label} <span className="font-mono text-xs text-zinc-400">{f.ext}</span>
                        </div>
                        <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                          {f.desc}
                        </div>
                      </div>
                    </div>
                    <Download className="w-4 h-4 text-zinc-400 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500 dark:text-zinc-400">
              Envía al menos un mensaje en la conversación actual para exportarla en Markdown, JSON, HTML, TXT o CSV.
            </div>
          )}

          <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
            <div className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Respaldo completo del historial local ({allConversations.length} chats)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={allConversations.length === 0}
                onClick={() => {
                  exportAllConversationsBackup(allConversations);
                  setStatusMsg('Respaldo JSON descargado.');
                }}
                className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-900 cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Respaldar todo (.json)</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-900 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Importar respaldo</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileImport}
                className="hidden"
              />
            </div>

            {allConversations.length > 0 && (
              <div className="pt-2">
                {!confirmClear ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="inline-flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Eliminar todo el historial local</span>
                  </button>
                ) : (
                  <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-red-300 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30 text-xs">
                    <span className="text-red-800 dark:text-red-200">
                      ¿Borrar todas las conversaciones?
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="px-2.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClearAllHistory();
                          setConfirmClear(false);
                          setStatusMsg('Historial local borrado.');
                        }}
                        className="px-2.5 py-1 rounded bg-red-600 text-white font-medium cursor-pointer"
                      >
                        Confirmar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {statusMsg && (
            <div className="text-xs text-emerald-700 dark:text-emerald-300">{statusMsg}</div>
          )}
        </div>
      </section>
    </div>
  );
};
