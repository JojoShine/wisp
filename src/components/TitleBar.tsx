import React, { useEffect, useRef, useState } from 'react';
import {
  Columns2,
  Eye,
  FileCode,
  FileImage,
  FileText,
  PanelLeft,
  PenLine,
  Plus,
  Share,
  X,
} from 'lucide-react';
import { getTranslations } from '../i18n';
import { useWispStore } from '../store/useWispStore';
import type { ExportFormat, MarkdownViewMode } from '../types';
import { isMacOS } from '../utils/fileTypes';

interface TitleBarProps {
  onExportMarkdown: (format: ExportFormat) => void;
  exporting: boolean;
}

export const TitleBar: React.FC<TitleBarProps> = ({ onExportMarkdown, exporting }) => {
  const tabs = useWispStore((s) => s.tabs);
  const activeTabId = useWispStore((s) => s.activeTabId);
  const sidebarOpen = useWispStore((s) => s.sidebarOpen);
  const locale = useWispStore((s) => s.settings.locale);
  const setActiveTab = useWispStore((s) => s.setActiveTab);
  const closeTab = useWispStore((s) => s.closeTab);
  const createNewTab = useWispStore((s) => s.createNewTab);
  const toggleSidebar = useWispStore((s) => s.toggleSidebar);
  const setTabViewMode = useWispStore((s) => s.setTabViewMode);

  const t = getTranslations(locale);
  const activeTab = tabs.find((tItem) => tItem.id === activeTabId) ?? tabs[0];

  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportMenuOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [exportMenuOpen]);

  const mac = isMacOS();
  const modKey = mac ? '⌘' : 'Ctrl+';

  const viewModes: { mode: MarkdownViewMode; label: string; shortcut: string; Icon: typeof PenLine }[] = [
    { mode: 'edit', label: t.viewEdit, shortcut: `${modKey}1`, Icon: PenLine },
    { mode: 'split', label: t.viewSplit, shortcut: `${modKey}2`, Icon: Columns2 },
    { mode: 'preview', label: t.viewPreview, shortcut: `${modKey}3`, Icon: Eye },
  ];

  return (
    <header
      className="relative flex items-end select-none shrink-0"
      style={{
        height: 38,
        backgroundColor: 'var(--bg-titlebar)',
        borderBottom: '1px solid var(--border-hairline)',
      }}
      data-tauri-drag-region
    >
      {/* macOS Traffic Lights Safe Area (76px) on macOS; compact padding on Windows/Linux */}
      <div
        className="flex items-center h-full shrink-0"
        style={{ paddingLeft: mac ? 76 : 10, paddingRight: 8 }}
        data-tauri-drag-region
      >
        <button
          type="button"
          onClick={toggleSidebar}
          title={t.toggleSidebar}
          aria-label={t.toggleSidebar}
          className="flex items-center justify-center rounded-[6px] transition-colors cursor-pointer"
          style={{
            width: 28,
            height: 28,
            color: sidebarOpen ? 'var(--icon-active)' : 'var(--icon-muted)',
            backgroundColor: sidebarOpen ? 'var(--bg-hover)' : 'transparent',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.color = 'var(--icon-active)';
            if (!sidebarOpen) e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.color = sidebarOpen ? 'var(--icon-active)' : 'var(--icon-muted)';
            if (!sidebarOpen) e.currentTarget.style.backgroundColor = 'transparent';
          }}
        >
          <PanelLeft size={15} strokeWidth={1.7} />
        </button>
      </div>

      {/* Integrated Minimal Tabs */}
      <div
        className="wisp-tab-strip flex items-end flex-1 min-w-0 overflow-x-auto h-full pt-[7px] gap-[1px]"
        data-tauri-drag-region
      >
        {tabs.map((tab, index) => {
          const isActive = tab.id === activeTabId;
          const nextIsActive = tabs[index + 1]?.id === activeTabId;
          return (
            <div
              key={tab.id}
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              onAuxClick={(e) => {
                if (e.button === 1) {
                  e.preventDefault();
                  void closeTab(tab.id);
                }
              }}
              title={tab.path ?? tab.title}
              className="group relative flex items-center justify-between shrink-0 cursor-pointer transition-colors"
              style={{
                height: 31,
                minWidth: 104,
                maxWidth: 192,
                paddingLeft: 12,
                paddingRight: 8,
                borderTopLeftRadius: 7,
                borderTopRightRadius: 7,
                marginBottom: isActive ? -1 : 0,
                backgroundColor: isActive ? 'var(--bg-canvas)' : 'transparent',
                color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
                fontWeight: isActive ? 500 : 400,
                fontSize: 12.5,
                borderLeft: isActive ? '1px solid var(--border-hairline)' : '1px solid transparent',
                borderRight: isActive ? '1px solid var(--border-hairline)' : '1px solid transparent',
                borderTop: isActive ? '1px solid var(--border-hairline)' : '1px solid transparent',
              }}
              onMouseEnter={(e) => {
                if (!isActive) e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
              }}
              onMouseLeave={(e) => {
                if (!isActive) e.currentTarget.style.backgroundColor = 'transparent';
              }}
            >
              <span className="truncate pr-2">{tab.title}</span>

              {/* Dirty amber dot / Close button */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void closeTab(tab.id);
                }}
                aria-label={t.closeTab(tab.title)}
                className="relative flex items-center justify-center rounded-[4px] shrink-0 cursor-pointer"
                style={{ width: 18, height: 18 }}
              >
                {tab.isDirty && (
                  <span
                    className="rounded-full group-hover:hidden"
                    style={{
                      width: 6,
                      height: 6,
                      backgroundColor: 'var(--dirty-dot)',
                    }}
                  />
                )}
                <X
                  size={12}
                  strokeWidth={1.8}
                  className={
                    tab.isDirty
                      ? 'hidden group-hover:block'
                      : isActive
                        ? 'opacity-55 group-hover:opacity-100'
                        : 'opacity-0 group-hover:opacity-80'
                  }
                  style={{ color: 'var(--text-secondary)' }}
                />
              </button>

              {/* Subtle divider between inactive tabs */}
              {!isActive && !nextIsActive && index < tabs.length - 1 && (
                <span
                  className="pointer-events-none absolute right-[-1px] top-1/2 -translate-y-1/2"
                  style={{
                    width: 1,
                    height: 14,
                    backgroundColor: 'var(--border-hairline)',
                  }}
                />
              )}
            </div>
          );
        })}

        {/* New Tab (+) Button */}
        <div className="flex items-center self-center pl-1 pr-2 shrink-0" data-tauri-drag-region>
          <button
            type="button"
            onClick={() => createNewTab()}
            title={t.newTabTitle}
            aria-label={t.newTabTitle}
            className="flex items-center justify-center rounded-[6px] transition-colors cursor-pointer"
            style={{
              width: 26,
              height: 26,
              color: 'var(--icon-muted)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
              e.currentTarget.style.color = 'var(--icon-active)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'transparent';
              e.currentTarget.style.color = 'var(--icon-muted)';
            }}
          >
            <Plus size={14} strokeWidth={1.8} />
          </button>
        </div>

        {/* Flexible drag spacer */}
        <div className="flex-1 min-w-[24px] h-full" data-tauri-drag-region />
      </div>

      {/* Right Context-Aware Markdown Controls (Hidden in Plain Text Mode) */}
      {activeTab?.isMarkdown ? (
        <div className="flex items-center gap-1.5 h-full pr-3 pl-2 shrink-0" data-tauri-drag-region>
          {/* Minimal Export Menu */}
          <div ref={exportRef} className="relative">
            <button
              type="button"
              disabled={exporting}
              onClick={() => setExportMenuOpen((v) => !v)}
              title={t.exportTitle}
              aria-label={t.exportTitle}
              className="flex items-center justify-center rounded-[6px] transition-colors cursor-pointer"
              style={{
                width: 26,
                height: 26,
                color: exportMenuOpen ? 'var(--icon-active)' : 'var(--icon-muted)',
                backgroundColor: exportMenuOpen ? 'var(--bg-hover)' : 'transparent',
                opacity: exporting ? 0.5 : 1,
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.color = 'var(--icon-active)';
                if (!exportMenuOpen) e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.color = exportMenuOpen ? 'var(--icon-active)' : 'var(--icon-muted)';
                if (!exportMenuOpen) e.currentTarget.style.backgroundColor = 'transparent';
              }}
            >
              <Share size={13.5} strokeWidth={1.75} />
            </button>

            {exportMenuOpen && (
              <div
                className="absolute right-0 mt-1.5 z-50 py-1 overflow-hidden"
                style={{
                  width: 196,
                  borderRadius: 9,
                  backgroundColor: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  boxShadow: 'var(--shadow-floating)',
                }}
              >
                <div
                  className="px-3 py-1 text-[10.5px] font-medium uppercase tracking-wider"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {t.exportTitle}
                </div>
                {(
                  [
                    { format: 'pdf', label: t.exportPdf, Icon: FileText },
                    { format: 'html', label: t.exportHtml, Icon: FileCode },
                    { format: 'png', label: t.exportPng, Icon: FileImage },
                  ] as const
                ).map(({ format, label, Icon }) => (
                  <button
                    key={format}
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      onExportMarkdown(format);
                    }}
                    className="w-full flex items-center gap-2 px-3 text-left text-[12.5px] transition-colors cursor-pointer"
                    style={{ height: 30, color: 'var(--text-primary)' }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = 'transparent';
                    }}
                  >
                    <Icon size={13.5} strokeWidth={1.7} style={{ color: 'var(--icon-muted)' }} />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 3-Segment View Mode Switcher (Monochrome) */}
          <div
            className="flex items-center rounded-[7px] p-[2px] gap-[1px]"
            style={{
              height: 26,
              backgroundColor: 'var(--bg-pill-track)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            {viewModes.map(({ mode, label, shortcut, Icon }) => {
              const selected = activeTab.viewMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setTabViewMode(mode)}
                  title={`${label} (${shortcut})`}
                  aria-label={label}
                  className="flex items-center justify-center rounded-[5px] transition-all cursor-pointer"
                  style={{
                    width: 26,
                    height: 20,
                    backgroundColor: selected ? 'var(--bg-pill-active)' : 'transparent',
                    color: selected ? 'var(--icon-active)' : 'var(--icon-muted)',
                    border: selected
                      ? '1px solid var(--border-pill-active)'
                      : '1px solid transparent',
                    boxShadow: selected ? 'var(--shadow-pill-active)' : 'none',
                  }}
                  onMouseEnter={(e) => {
                    if (!selected) e.currentTarget.style.color = 'var(--icon-hover)';
                  }}
                  onMouseLeave={(e) => {
                    if (!selected) e.currentTarget.style.color = 'var(--icon-muted)';
                  }}
                >
                  <Icon size={13.5} strokeWidth={1.8} />
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="w-3 h-full shrink-0" data-tauri-drag-region />
      )}
    </header>
  );
};
