import React, { useEffect } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { useWispStore } from '../store/useWispStore';
import type { MarkdownViewMode, ThemePreference } from '../types';

const FONT_OPTIONS = [
  {
    label: 'SF Mono',
    value: '"SF Mono", "JetBrains Mono", ui-monospace, Menlo, monospace',
  },
  {
    label: 'JetBrains Mono',
    value: '"JetBrains Mono", "SF Mono", ui-monospace, Menlo, monospace',
  },
  {
    label: 'Menlo',
    value: 'Menlo, "SF Mono", ui-monospace, monospace',
  },
];

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel: string;
}

const ToggleSwitch: React.FC<ToggleSwitchProps> = ({ checked, onChange, ariaLabel }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    onClick={() => onChange(!checked)}
    className="relative inline-flex items-center rounded-full transition-colors cursor-pointer shrink-0"
    style={{
      width: 36,
      height: 20,
      backgroundColor: checked ? 'var(--accent)' : 'var(--border-subtle)',
      padding: 2,
    }}
  >
    <span
      className="rounded-full transition-transform"
      style={{
        width: 16,
        height: 16,
        backgroundColor: '#FAF9F5',
        boxShadow: '0 1px 2px rgba(0, 0, 0, 0.2)',
        transform: checked ? 'translateX(16px)' : 'translateX(0)',
      }}
    />
  </button>
);

export const SettingsModal: React.FC = () => {
  const settingsOpen = useWispStore((s) => s.settingsOpen);
  const settings = useWispStore((s) => s.settings);
  const setSettingsOpen = useWispStore((s) => s.setSettingsOpen);
  const updateSettings = useWispStore((s) => s.updateSettings);

  useEffect(() => {
    if (!settingsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setSettingsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settingsOpen, setSettingsOpen]);

  if (!settingsOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center select-none"
      style={{ backgroundColor: 'rgba(20, 20, 18, 0.24)', backdropFilter: 'blur(2px)' }}
      onClick={() => setSettingsOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="偏好设置"
        className="w-full overflow-hidden"
        style={{
          maxWidth: 460,
          borderRadius: 12,
          backgroundColor: 'var(--bg-elevated)',
          border: '1px solid var(--border-subtle)',
          boxShadow: 'var(--shadow-modal)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-5 py-3.5"
          style={{ borderBottom: '1px solid var(--border-hairline)' }}
        >
          <span className="text-[14px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            偏好设置
          </span>
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            aria-label="关闭设置"
            className="flex items-center justify-center rounded-[6px] cursor-pointer"
            style={{ width: 24, height: 24, color: 'var(--text-muted)' }}
          >
            <X size={15} />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 py-4 space-y-5 max-h-[75vh] overflow-y-auto text-[13px]">
          {/* Section 1: Appearance */}
          <section className="space-y-3">
            <h3 className="text-[11.5px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              外观
            </h3>
            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--text-primary)' }}>主题模式</span>
              <div
                className="flex items-center rounded-[7px] p-[2px]"
                style={{
                  backgroundColor: 'var(--bg-pill-track)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                {(
                  [
                    { value: 'system', label: '跟随系统' },
                    { value: 'light', label: '浅色' },
                    { value: 'dark', label: '深色' },
                  ] as { value: ThemePreference; label: string }[]
                ).map((opt) => {
                  const selected = settings.theme === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => updateSettings({ theme: opt.value })}
                      className="px-2.5 py-1 rounded-[5px] text-[12px] transition-all cursor-pointer"
                      style={{
                        backgroundColor: selected ? 'var(--bg-pill-active)' : 'transparent',
                        color: selected ? 'var(--text-primary)' : 'var(--text-muted)',
                        fontWeight: selected ? 500 : 400,
                        boxShadow: selected ? '0 1px 2px rgba(0, 0, 0, 0.08)' : 'none',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <hr style={{ border: 'none', borderTop: '1px solid var(--border-hairline)' }} />

          {/* Section 2: Editor */}
          <section className="space-y-3.5">
            <h3 className="text-[11.5px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              编辑器
            </h3>

            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--text-primary)' }}>等宽字体</span>
              <select
                value={settings.fontFamily}
                onChange={(e) => updateSettings({ fontFamily: e.target.value })}
                className="rounded-[6px] px-2.5 py-1 text-[12.5px] outline-none cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                {FONT_OPTIONS.map((f) => (
                  <option key={f.label} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--text-primary)' }}>字号大小</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    updateSettings({ fontSize: Math.max(11, settings.fontSize - 1) })
                  }
                  className="flex items-center justify-center rounded-[6px] cursor-pointer"
                  style={{
                    width: 26,
                    height: 26,
                    backgroundColor: 'var(--bg-canvas)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <Minus size={13} />
                </button>
                <span
                  className="text-center text-[12.5px]"
                  style={{
                    width: 46,
                    color: 'var(--text-primary)',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {settings.fontSize} px
                </span>
                <button
                  type="button"
                  onClick={() =>
                    updateSettings({ fontSize: Math.min(24, settings.fontSize + 1) })
                  }
                  className="flex items-center justify-center rounded-[6px] cursor-pointer"
                  style={{
                    width: 26,
                    height: 26,
                    backgroundColor: 'var(--bg-canvas)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <Plus size={13} />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--text-primary)' }}>Tab 缩进宽度</span>
              <div
                className="flex items-center rounded-[7px] p-[2px]"
                style={{
                  backgroundColor: 'var(--bg-pill-track)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                {([2, 4] as const).map((size) => {
                  const selected = settings.tabSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      onClick={() => updateSettings({ tabSize: size })}
                      className="px-3 py-0.5 rounded-[5px] text-[12px] cursor-pointer"
                      style={{
                        backgroundColor: selected ? 'var(--bg-pill-active)' : 'transparent',
                        color: selected ? 'var(--text-primary)' : 'var(--text-muted)',
                        fontWeight: selected ? 500 : 400,
                      }}
                    >
                      {size} 空格
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--text-primary)' }}>显示行号</span>
              <ToggleSwitch
                checked={settings.showLineNumbers}
                onChange={(v) => updateSettings({ showLineNumbers: v })}
                ariaLabel="显示行号"
              />
            </div>

            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--text-primary)' }}>自动折行</span>
              <ToggleSwitch
                checked={settings.wordWrap}
                onChange={(v) => updateSettings({ wordWrap: v })}
                ariaLabel="自动折行"
              />
            </div>
          </section>

          <hr style={{ border: 'none', borderTop: '1px solid var(--border-hairline)' }} />

          {/* Section 3: Markdown */}
          <section className="space-y-3.5">
            <h3 className="text-[11.5px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Markdown
            </h3>

            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--text-primary)' }}>打开时默认视图</span>
              <select
                value={settings.defaultMarkdownView}
                onChange={(e) =>
                  updateSettings({ defaultMarkdownView: e.target.value as MarkdownViewMode })
                }
                className="rounded-[6px] px-2.5 py-1 text-[12.5px] outline-none cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <option value="edit">源码编辑</option>
                <option value="split">分屏同步</option>
                <option value="preview">纯阅读</option>
              </select>
            </div>

            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--text-primary)' }}>数学公式渲染（KaTeX）</span>
              <ToggleSwitch
                checked={settings.enableKatex}
                onChange={(v) => updateSettings({ enableKatex: v })}
                ariaLabel="数学公式渲染"
              />
            </div>
          </section>

          <hr style={{ border: 'none', borderTop: '1px solid var(--border-hairline)' }} />

          {/* Section 4: Saving */}
          <section className="space-y-3">
            <h3 className="text-[11.5px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              保存
            </h3>
            <div className="flex items-center justify-between">
              <div>
                <div style={{ color: 'var(--text-primary)' }}>失焦自动保存</div>
                <div className="text-[11.5px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  窗口失去焦点时自动保存已有路径的已修改文档
                </div>
              </div>
              <ToggleSwitch
                checked={settings.autoSaveOnBlur}
                onChange={(v) => updateSettings({ autoSaveOnBlur: v })}
                ariaLabel="失焦自动保存"
              />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
