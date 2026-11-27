import React from 'react';
import { useWispStore } from '../store/useWispStore';

export const StatusBar: React.FC = () => {
  const tabs = useWispStore((s) => s.tabs);
  const activeTabId = useWispStore((s) => s.activeTabId);
  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

  if (!activeTab) return null;

  const { line, col, words, chars } = activeTab.cursor;

  return (
    <footer
      className="flex items-center justify-between select-none shrink-0"
      style={{
        height: 26,
        paddingLeft: 14,
        paddingRight: 14,
        fontSize: 11.5,
        backgroundColor: 'var(--bg-canvas)',
        color: 'var(--text-muted)',
        borderTop: '1px solid var(--border-hairline)',
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      <div className="flex items-center gap-3.5">
        <span>
          Ln {line}, Col {col}
        </span>
        <span>{words.toLocaleString()} 词</span>
        <span>{chars.toLocaleString()} 字符</span>
      </div>

      <div className="flex items-center gap-3.5">
        <span>{activeTab.languageLabel}</span>
        <span>UTF-8</span>
        <span>{activeTab.lineEnding}</span>
      </div>
    </footer>
  );
};
