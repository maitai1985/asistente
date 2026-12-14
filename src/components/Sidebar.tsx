import React, { useMemo, useState } from 'react';
import {
  Check,
  Download,
  MessageSquarePlus,
  Pencil,
  Pin,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { AppSettings, Conversation } from '../types/chat';
import { getProviderLabel } from '../services/storage';
import { AssistantAvatar } from './AssistantAvatar';

interface SidebarProps {
  isOpen: boolean;
  onCloseMobile: () => void;
  conversations: Conversation[];
  activeId: string | null;
  settings: AppSettings;
  storageSize: string;
  onSelectChat: (id: string) => void;
  onNewChat: () => void;
  onDeleteChat: (id: string) => void;
  onRenameChat: (id: string, title: string) => void;
  onTogglePin: (id: string) => void;
  onOpenSettings: () => void;
  onOpenExport: () => void;
}

function getDateBucket(timestamp: number): string {
  const now = new Date();
  const target = new Date(timestamp);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86400000;
  const startOfWeek = startOfToday - 6 * 86400000;

  const t = target.getTime();
  if (t >= startOfToday) return 'Hoy';
  if (t >= startOfYesterday) return 'Ayer';
  if (t >= startOfWeek) return 'Últimos 7 días';
  return 'Anteriores';
}

export const Sidebar: React.FC<SidebarProps> = ({
  isOpen,
  onCloseMobile,
  conversations,
  activeId,
  settings,
  storageSize,
  onSelectChat,
  onNewChat,
  onDeleteChat,
  onRenameChat,
  onTogglePin,
  onOpenSettings,
  onOpenExport,
}) => {
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt);
    if (!q) return sorted;
    return sorted.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  }, [conversations, query]);

  const grouped = useMemo(() => {
    const order = ['Fijadas', 'Hoy', 'Ayer', 'Últimos 7 días', 'Anteriores'];
    const buckets: Record<string, Conversation[]> = {};
    for (const conv of filtered) {
      const bucket = conv.pinned ? 'Fijadas' : getDateBucket(conv.updatedAt);
      if (!buckets[bucket]) buckets[bucket] = [];
      buckets[bucket].push(conv);
    }
    return order
      .filter((label) => buckets[label] && buckets[label].length > 0)
      .map((label) => ({ label, items: buckets[label] }));
  }, [filtered]);

  const commitRename = (id: string) => {
    const trimmed = draftTitle.trim();
    if (trimmed) {
      onRenameChat(id, trimmed);
    }
    setEditingId(null);
  };

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/45 backdrop-blur-xs lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 h-dvh lg:h-full w-[86vw] max-w-[300px] lg:w-[276px] shrink-0 flex flex-col border-r border-slate-200/80 dark:border-white/[0.07] bg-[#ECEFF6]/95 lg:bg-[#ECEFF6]/85 dark:bg-[#05070B]/95 lg:dark:bg-[#05070B]/92 backdrop-blur-xl transition-transform duration-200 ease-out ${
          isOpen ? 'translate-x-0' : '-translate-x-full lg:hidden'
        }`}
      >
        <div className="px-4 h-14 flex items-center justify-between gap-2 border-b border-slate-200/80 dark:border-white/[0.07] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <AssistantAvatar style={settings.avatarStyle} name={settings.assistantName} size="sm" />
            <span className="font-display font-semibold text-[17px] tracking-tight text-slate-900 dark:text-slate-100 truncate">
              {settings.assistantName}
            </span>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-white/10 cursor-pointer"
            aria-label="Cerrar barra lateral"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 space-y-2.5">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onCloseMobile();
            }}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-medium shadow-sm hover:opacity-95 transition-all cursor-pointer whitespace-nowrap shrink-0"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-fg)',
            }}
          >
            <MessageSquarePlus className="w-4 h-4" />
            <span>Nueva conversación</span>
          </button>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar conversaciones..."
              aria-label="Buscar en el historial"
              className="w-full pl-8 pr-7 py-2 text-xs rounded-xl border border-slate-200/90 dark:border-white/[0.08] bg-white/80 dark:bg-white/[0.04] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/30"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                aria-label="Limpiar búsqueda"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 pb-4 space-y-5" aria-label="Historial de chats">
          {grouped.length === 0 ? (
            <div className="px-3 py-10 text-center text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {query
                ? 'Sin conversaciones coincidentes.'
                : 'Tus conversaciones guardadas localmente aparecerán aquí.'}
            </div>
          ) : (
            grouped.map((group) => (
              <div key={group.label}>
                <div className="px-2.5 pb-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-500">
                  {group.label}
                </div>
                <div className="space-y-1">
                  {group.items.map((conv) => {
                    const isActive = conv.id === activeId;
                    const isEditing = editingId === conv.id;

                    return (
                      <div
                        key={conv.id}
                        className={`group relative rounded-xl transition-all ${
                          isActive
                            ? 'bg-white dark:bg-white/[0.08] border border-slate-200/90 dark:border-white/[0.1] shadow-2xs'
                            : 'hover:bg-white/60 dark:hover:bg-white/[0.04] border border-transparent'
                        }`}
                      >
                        {isEditing ? (
                          <div className="flex items-center gap-1 p-1.5">
                            <input
                              type="text"
                              autoFocus
                              value={draftTitle}
                              onChange={(e) => setDraftTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitRename(conv.id);
                                if (e.key === 'Escape') setEditingId(null);
                              }}
                              className="flex-1 min-w-0 px-2 py-1 text-xs rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#111521] text-slate-900 dark:text-slate-100 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => commitRename(conv.id)}
                              className="p-1 text-emerald-600 dark:text-emerald-400 hover:bg-slate-100 dark:hover:bg-white/10 rounded cursor-pointer"
                              aria-label="Guardar nombre"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-1 px-3 py-2.5">
                            <button
                              type="button"
                              onClick={() => {
                                onSelectChat(conv.id);
                                onCloseMobile();
                              }}
                              className="flex-1 min-w-0 text-left cursor-pointer"
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                {conv.pinned && (
                                  <Pin
                                    className="w-3 h-3 shrink-0"
                                    style={{ color: 'var(--accent)' }}
                                    aria-hidden="true"
                                  />
                                )}
                                <span className="text-[13px] font-medium text-slate-900 dark:text-slate-100 truncate">
                                  {conv.title}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums mt-0.5">
                                {getProviderLabel(conv.provider)} · {conv.messages.length} msgs
                              </div>
                            </button>

                            <div className="flex items-center gap-0.5 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-within:opacity-100 transition-opacity shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onTogglePin(conv.id);
                                }}
                                className={`p-2 lg:p-1.5 rounded-md hover:bg-slate-200/70 dark:hover:bg-white/10 cursor-pointer ${
                                  conv.pinned
                                    ? 'text-slate-800 dark:text-slate-100'
                                    : 'text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                                }`}
                                aria-label={conv.pinned ? 'Desfijar conversación' : 'Fijar conversación'}
                                title={conv.pinned ? 'Desfijar' : 'Fijar arriba'}
                              >
                                <Pin className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingId(conv.id);
                                  setDraftTitle(conv.title);
                                }}
                                className="p-2 lg:p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-white/10 cursor-pointer"
                                aria-label="Renombrar conversación"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteChat(conv.id);
                                }}
                                className="p-2 lg:p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-200/70 dark:hover:bg-white/10 cursor-pointer"
                                aria-label="Eliminar conversación"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </nav>

        <div className="p-3.5 border-t border-slate-200/80 dark:border-white/[0.07] space-y-2.5">
          <div className="flex items-center justify-between px-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            <span>Historial local</span>
            <span className="font-mono">{storageSize}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenExport}
              className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-medium border border-slate-200/90 dark:border-white/[0.08] bg-white/80 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-white/[0.08] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar</span>
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-medium border border-slate-200/90 dark:border-white/[0.08] bg-white/80 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-white/[0.08] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Ajustes</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
