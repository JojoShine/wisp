import React from 'react';
import { Columns2, Eye, PanelLeft, PenLine, Plus, X } from 'lucide-react';
import { useWispStore } from '../store/useWispStore';
import type { MarkdownViewMode } from '../types';

const VIEW_MODES: { mode: MarkdownViewMode; label: string; shortcut: string; Icon: typeof PenLine }[] = [
  { mode: 'edit', label: '源码编辑', shortcut: '⌘1', Icon: PenLine },
  { mode: 'split', label: '分屏同步', shortcut: '⌘2', Icon: Columns2 },
  { mode: 'preview', label: '纯阅读', shortcut: '⌘3', Icon: Eye },
];

export const TitleBar: React.FC = () => {
  const tabs = useWispStore((s) => s.tabs);
  const activeTabId = useWispStore((s) => s.activeTabId);
  const sidebarOpen = useWispStore((s) => s.sidebarOpen);
  const setActiveTab = useWispStore((s) => s.setActiveTab);
  const closeTab = useWispStore((s) => s.closeTab);
  const createNewTab = useWispStore((s) => s.createNewTab);
  const toggleSidebar = useWispStore((s) => s.toggleSidebar);
  const setTabViewMode = useWispStore((s) => s.setTabViewMode);

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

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
      {/* macOS Traffic Lights Safe Area (76px) + Sidebar Toggle */}
      <div
        className="flex items-center h-full shrink-0"
        style={{ paddingLeft: 76, paddingRight: 8 }}
        data-tauri-drag-region
      >
        <button
          type="button"
          onClick={toggleSidebar}
          title="切换侧边栏 (⌘⇧L)"
          aria-label="切换侧边栏"
          className="flex items-center justify-center rounded-[6px] transition-colors cursor-pointer"
          style={{
            width: 28,
            height: 28,
            color: sidebarOpen ? 'var(--accent)' : 'var(--text-secondary)',
            backgroundColor: sidebarOpen ? 'var(--bg-hover)' : 'transparent',
          }}
          onMouseEnter={(e) => {
            if (!sidebarOpen) e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
          }}
          onMouseLeave={(e) => {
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
                aria-label={`关闭 ${tab.title}`}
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
            onClick={() => createNewTab(false)}
            title="新建标签页 (⌘N)"
            aria-label="新建标签页"
            className="flex items-center justify-center rounded-[6px] transition-colors cursor-pointer"
            style={{
              width: 26,
              height: 26,
              color: 'var(--text-muted)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
              e.currentTarget.style.color = 'var(--text-primary)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'transparent';
              e.currentTarget.style.color = 'var(--text-muted)';
            }}
          >
            <Plus size={14} strokeWidth={1.8} />
          </button>
        </div>

        {/* Flexible drag spacer */}
        <div className="flex-1 min-w-[24px] h-full" data-tauri-drag-region />
      </div>

      {/* Right Context-Aware Markdown View Switcher (Hidden in Plain Text Mode) */}
      {activeTab?.isMarkdown ? (
        <div className="flex items-center h-full pr-3 pl-2 shrink-0" data-tauri-drag-region>
          <div
            className="flex items-center rounded-[7px] p-[2px]"
            style={{
              height: 26,
              backgroundColor: 'var(--bg-pill-track)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            {VIEW_MODES.map(({ mode, label, shortcut, Icon }) => {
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
                    color: selected ? 'var(--accent)' : 'var(--text-muted)',
                    boxShadow: selected ? '0 1px 2px rgba(0, 0, 0, 0.08)' : 'none',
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
