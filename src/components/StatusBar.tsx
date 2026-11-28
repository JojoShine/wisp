import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronUp } from 'lucide-react';
import { getTranslations } from '../i18n';
import { useWispStore } from '../store/useWispStore';
import { SUPPORTED_LANGUAGES } from '../utils/fileTypes';

export const StatusBar: React.FC = () => {
  const tabs = useWispStore((s) => s.tabs);
  const activeTabId = useWispStore((s) => s.activeTabId);
  const locale = useWispStore((s) => s.settings.locale);
  const setTabLanguage = useWispStore((s) => s.setTabLanguage);

  const t = getTranslations(locale);

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  if (!activeTab) return null;

  const { line, col, words, chars } = activeTab.cursor;

  return (
    <footer
      className="relative flex items-center justify-between select-none shrink-0"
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
        <span>
          {words.toLocaleString()} {t.wordsUnit}
        </span>
        <span>
          {chars.toLocaleString()} {t.charsUnit}
        </span>
      </div>

      <div className="flex items-center gap-3.5">
        {/* Interactive Language / Format Picker */}
        <div ref={menuRef} className="relative flex items-center">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            title={t.switchFormatTitle}
            className="flex items-center gap-1 rounded-[4px] px-1.5 py-0.5 transition-colors cursor-pointer"
            style={{
              color: menuOpen ? 'var(--text-primary)' : 'var(--text-secondary)',
              backgroundColor: menuOpen ? 'var(--bg-hover)' : 'transparent',
            }}
            onMouseEnter={(e) => {
              if (!menuOpen) e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
            }}
            onMouseLeave={(e) => {
              if (!menuOpen) e.currentTarget.style.backgroundColor = 'transparent';
            }}
          >
            <span>{activeTab.languageLabel}</span>
            <ChevronUp size={11} style={{ opacity: 0.7 }} />
          </button>

          {menuOpen && (
            <div
              className="absolute right-0 z-40 py-1 overflow-y-auto"
              style={{
                bottom: 28,
                width: 176,
                maxHeight: 320,
                borderRadius: 9,
                backgroundColor: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
                boxShadow: 'var(--shadow-floating)',
              }}
            >
              <div
                className="px-2.5 py-1 text-[10.5px] font-medium uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}
              >
                {t.switchFormatHeader}
              </div>
              {SUPPORTED_LANGUAGES.map((opt) => {
                const selected = activeTab.language === opt.language;
                return (
                  <button
                    key={opt.language}
                    type="button"
                    onClick={() => {
                      setTabLanguage(activeTab.id, opt.language);
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center justify-between px-2.5 text-left text-[12px] transition-colors cursor-pointer"
                    style={{
                      height: 28,
                      color: selected ? 'var(--text-primary)' : 'var(--text-secondary)',
                      fontWeight: selected ? 500 : 400,
                      backgroundColor: selected ? 'var(--bg-active-item)' : 'transparent',
                    }}
                    onMouseEnter={(e) => {
                      if (!selected) e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
                    }}
                    onMouseLeave={(e) => {
                      if (!selected) e.currentTarget.style.backgroundColor = 'transparent';
                    }}
                  >
                    <span className="flex items-center gap-1.5">
                      <span>{opt.label}</span>
                      <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                        .{opt.ext}
                      </span>
                    </span>
                    {selected && <Check size={12.5} style={{ color: 'var(--icon-active)' }} />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <span>UTF-8</span>
        <span>{activeTab.lineEnding}</span>
      </div>
    </footer>
  );
};
