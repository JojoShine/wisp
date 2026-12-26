import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronsUpDown,
  Download,
  ExternalLink,
  Minus,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import type { Update } from '@tauri-apps/plugin-updater';
import { getTranslations } from '../i18n';
import { useWispStore } from '../store/useWispStore';
import type { Locale, MarkdownViewMode, ThemePreference } from '../types';
import {
  checkAppUpdate,
  isTauriRuntime,
  openExternalUrl,
  relaunchApp,
} from '../utils/tauriBridge';

const APP_VERSION = '0.1.6';

const FONT_OPTIONS = [
  {
    label: 'SF Mono',
    value: '"SF Mono", "JetBrains Mono", "Cascadia Mono", Consolas, ui-monospace, Menlo, monospace',
  },
  {
    label: 'JetBrains Mono',
    value: '"JetBrains Mono", "SF Mono", "Cascadia Mono", Consolas, ui-monospace, Menlo, monospace',
  },
  {
    label: 'Cascadia Mono',
    value: '"Cascadia Mono", Consolas, "SF Mono", ui-monospace, monospace',
  },
  {
    label: 'Menlo',
    value: 'Menlo, "SF Mono", Consolas, ui-monospace, monospace',
  },
];

interface SelectOption<T extends string> {
  label: string;
  value: T;
}

interface SelectMenuProps<T extends string> {
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  minWidth?: number;
  placement?: 'down' | 'up';
}

function SelectMenu<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  minWidth = 136,
  placement = 'down',
}: SelectMenuProps<T>) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  const active = options.find((opt) => opt.value === value) ?? options[0];

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((v) => !v)}
        className="flex items-center justify-between gap-2 rounded-[7px] px-2.5 text-[12.5px] transition-colors cursor-pointer"
        style={{
          minWidth,
          height: 28,
          backgroundColor: open ? 'var(--bg-hover)' : 'var(--bg-canvas)',
          color: 'var(--text-primary)',
          border: `1px solid ${open ? 'var(--text-muted)' : 'var(--border-subtle)'}`,
        }}
        onMouseEnter={(e) => {
          if (!open) e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
        }}
        onMouseLeave={(e) => {
          if (!open) e.currentTarget.style.backgroundColor = 'var(--bg-canvas)';
        }}
      >
        <span className="truncate">{active?.label}</span>
        <ChevronsUpDown size={13} strokeWidth={1.7} style={{ color: 'var(--icon-muted)', flexShrink: 0 }} />
      </button>

      {open && (
        <div
          role="listbox"
          className={`absolute right-0 z-50 py-1 overflow-hidden ${
            placement === 'up' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
          style={{
            minWidth: Math.max(minWidth, 144),
            borderRadius: 8,
            backgroundColor: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            boxShadow: 'var(--shadow-floating)',
          }}
        >
          {options.map((opt) => {
            const selected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className="w-full flex items-center justify-between px-2.5 text-left text-[12.5px] transition-colors cursor-pointer"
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
                <span className="truncate pr-2">{opt.label}</span>
                {selected && <Check size={13} strokeWidth={2} style={{ color: 'var(--icon-active)', flexShrink: 0 }} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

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
      width: 34,
      height: 19,
      backgroundColor: checked ? 'var(--switch-on-bg)' : 'var(--switch-off-bg)',
      border: checked ? '1px solid transparent' : '1px solid var(--switch-off-border)',
      padding: 2,
    }}
  >
    <span
      className="rounded-full transition-transform duration-150"
      style={{
        width: 13,
        height: 13,
        backgroundColor: checked ? 'var(--switch-on-thumb)' : 'var(--switch-off-thumb)',
        boxShadow: '0 1px 2px rgba(0, 0, 0, 0.22)',
        transform: checked ? 'translateX(15px)' : 'translateX(0)',
      }}
    />
  </button>
);

type UpdateStatus =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'up-to-date' }
  | { kind: 'available'; update: Update }
  | { kind: 'downloading'; percent: number }
  | { kind: 'installing' }
  | { kind: 'error'; detail: string };

export const SettingsModal: React.FC = () => {
  const settingsOpen = useWispStore((s) => s.settingsOpen);
  const settings = useWispStore((s) => s.settings);
  const updateCheckTrigger = useWispStore((s) => s.updateCheckTrigger);
  const setSettingsOpen = useWispStore((s) => s.setSettingsOpen);
  const updateSettings = useWispStore((s) => s.updateSettings);

  const t = getTranslations(settings.locale);

  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>({ kind: 'idle' });
  const lastTriggerRef = useRef(0);

  const handleCheckUpdates = useCallback(async () => {
    if (!isTauriRuntime()) {
      setUpdateStatus({ kind: 'error', detail: t.updateNotInDesktop });
      return;
    }
    setUpdateStatus({ kind: 'checking' });
    try {
      const result = await checkAppUpdate();
      if (result) {
        setUpdateStatus({ kind: 'available', update: result });
      } else {
        setUpdateStatus({ kind: 'up-to-date' });
      }
    } catch {
      setUpdateStatus({ kind: 'error', detail: t.updateError });
    }
  }, [t.updateError, t.updateNotInDesktop]);

  const handleInstallUpdate = async (update: Update) => {
    try {
      let downloaded = 0;
      let total = 0;
      setUpdateStatus({ kind: 'downloading', percent: 0 });
      await update.downloadAndInstall((ev) => {
        if (ev.event === 'Started') {
          total = ev.data.contentLength ?? 0;
        } else if (ev.event === 'Progress') {
          downloaded += ev.data.chunkLength;
          const pct = total > 0 ? Math.min(99, Math.round((downloaded / total) * 100)) : 50;
          setUpdateStatus({ kind: 'downloading', percent: pct });
        } else if (ev.event === 'Finished') {
          setUpdateStatus({ kind: 'installing' });
        }
      });
      await relaunchApp();
    } catch {
      setUpdateStatus({ kind: 'error', detail: t.updateError });
    }
  };

  useEffect(() => {
    if (updateCheckTrigger > 0 && updateCheckTrigger !== lastTriggerRef.current) {
      lastTriggerRef.current = updateCheckTrigger;
      void handleCheckUpdates();
    }
  }, [updateCheckTrigger, handleCheckUpdates]);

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

  const markdownViewOptions: SelectOption<MarkdownViewMode>[] = [
    { label: t.viewEdit, value: 'edit' },
    { label: t.viewSplit, value: 'split' },
    { label: t.viewPreview, value: 'preview' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center select-none"
      style={{ backgroundColor: 'rgba(20, 20, 18, 0.28)', backdropFilter: 'blur(2px)' }}
      onClick={() => setSettingsOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.settingsTitle}
        className="w-full overflow-hidden"
        style={{
          maxWidth: 468,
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
            {t.settingsTitle}
          </span>
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            aria-label={t.close}
            className="flex items-center justify-center rounded-[6px] cursor-pointer transition-colors"
            style={{ width: 24, height: 24, color: 'var(--icon-muted)' }}
            onMouseEnter={(e) => {
              e.currentTarget.style.color = 'var(--icon-active)';
              e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.color = 'var(--icon-muted)';
              e.currentTarget.style.backgroundColor = 'transparent';
            }}
          >
            <X size={15} />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 py-4 space-y-5 max-h-[72vh] overflow-y-auto text-[13px]">
          {/* Section 1: Appearance & Language */}
          <section className="space-y-3.5">
            <h3 className="text-[11.5px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              {t.sectionAppearance}
            </h3>

            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--text-primary)' }}>{t.themeMode}</span>
              <div
                className="flex items-center rounded-[7px] p-[2px]"
                style={{
                  backgroundColor: 'var(--bg-pill-track)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                {(
                  [
                    { value: 'system', label: t.themeSystem },
                    { value: 'light', label: t.themeLight },
                    { value: 'dark', label: t.themeDark },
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
                        border: selected
                          ? '1px solid var(--border-pill-active)'
                          : '1px solid transparent',
                        boxShadow: selected ? 'var(--shadow-pill-active)' : 'none',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--text-primary)' }}>{t.languageLabel}</span>
              <div
                className="flex items-center rounded-[7px] p-[2px]"
                style={{
                  backgroundColor: 'var(--bg-pill-track)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                {(
                  [
                    { value: 'zh', label: '中文' },
                    { value: 'en', label: 'English' },
                  ] as { value: Locale; label: string }[]
                ).map((opt) => {
                  const selected = settings.locale === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => updateSettings({ locale: opt.value })}
                      className="px-3 py-1 rounded-[5px] text-[12px] transition-all cursor-pointer"
                      style={{
                        backgroundColor: selected ? 'var(--bg-pill-active)' : 'transparent',
                        color: selected ? 'var(--text-primary)' : 'var(--text-muted)',
                        fontWeight: selected ? 500 : 400,
                        border: selected
                          ? '1px solid var(--border-pill-active)'
                          : '1px solid transparent',
                        boxShadow: selected ? 'var(--shadow-pill-active)' : 'none',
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
              {t.sectionEditor}
            </h3>

            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--text-primary)' }}>{t.monoFont}</span>
              <SelectMenu
                value={settings.fontFamily}
                options={FONT_OPTIONS}
                onChange={(val) => updateSettings({ fontFamily: val })}
                ariaLabel={t.monoFont}
                minWidth={148}
              />
            </div>

            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--text-primary)' }}>{t.fontSize}</span>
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
              <span style={{ color: 'var(--text-primary)' }}>{t.tabWidth}</span>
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
                        border: selected
                          ? '1px solid var(--border-pill-active)'
                          : '1px solid transparent',
                        boxShadow: selected ? 'var(--shadow-pill-active)' : 'none',
                      }}
                    >
                      {t.spacesUnit(size)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--text-primary)' }}>{t.defaultNewFile}</span>
              <div
                className="flex items-center rounded-[7px] p-[2px]"
                style={{
                  backgroundColor: 'var(--bg-pill-track)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                {(
                  [
                    { value: 'plain', label: t.plainTextOption },
                    { value: 'markdown', label: t.markdownOption },
                  ] as const
                ).map((opt) => {
                  const selected = settings.defaultNewFileType === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => updateSettings({ defaultNewFileType: opt.value })}
                      className="px-2.5 py-0.5 rounded-[5px] text-[12px] cursor-pointer"
                      style={{
                        backgroundColor: selected ? 'var(--bg-pill-active)' : 'transparent',
                        color: selected ? 'var(--text-primary)' : 'var(--text-muted)',
                        fontWeight: selected ? 500 : 400,
                        border: selected
                          ? '1px solid var(--border-pill-active)'
                          : '1px solid transparent',
                        boxShadow: selected ? 'var(--shadow-pill-active)' : 'none',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--text-primary)' }}>{t.showLineNumbers}</span>
              <ToggleSwitch
                checked={settings.showLineNumbers}
                onChange={(v) => updateSettings({ showLineNumbers: v })}
                ariaLabel={t.showLineNumbers}
              />
            </div>

            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--text-primary)' }}>{t.wordWrap}</span>
              <ToggleSwitch
                checked={settings.wordWrap}
                onChange={(v) => updateSettings({ wordWrap: v })}
                ariaLabel={t.wordWrap}
              />
            </div>
          </section>

          <hr style={{ border: 'none', borderTop: '1px solid var(--border-hairline)' }} />

          {/* Section 3: Markdown */}
          <section className="space-y-3.5">
            <h3 className="text-[11.5px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              {t.sectionMarkdown}
            </h3>

            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--text-primary)' }}>{t.defaultView}</span>
              <SelectMenu
                value={settings.defaultMarkdownView}
                options={markdownViewOptions}
                onChange={(val) => updateSettings({ defaultMarkdownView: val })}
                ariaLabel={t.defaultView}
                minWidth={128}
                placement="up"
              />
            </div>

            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--text-primary)' }}>{t.katexRender}</span>
              <ToggleSwitch
                checked={settings.enableKatex}
                onChange={(v) => updateSettings({ enableKatex: v })}
                ariaLabel={t.katexRender}
              />
            </div>
          </section>

          <hr style={{ border: 'none', borderTop: '1px solid var(--border-hairline)' }} />

          {/* Section 4: Saving */}
          <section className="space-y-3">
            <h3 className="text-[11.5px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              {t.sectionSaving}
            </h3>
            <div className="flex items-center justify-between gap-4">
              <div>
                <div style={{ color: 'var(--text-primary)' }}>{t.autoSaveOnBlur}</div>
                <div className="text-[11.5px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {t.autoSaveHint}
                </div>
              </div>
              <ToggleSwitch
                checked={settings.autoSaveOnBlur}
                onChange={(v) => updateSettings({ autoSaveOnBlur: v })}
                ariaLabel={t.autoSaveOnBlur}
              />
            </div>
          </section>

          <hr style={{ border: 'none', borderTop: '1px solid var(--border-hairline)' }} />

          {/* Section 5: Version & Updates (Unified Refined Card) */}
          <section className="space-y-2.5">
            <h3 className="text-[11.5px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              {t.sectionUpdates}
            </h3>

            <div
              className="rounded-[10px] overflow-hidden"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <div className="flex items-center justify-between gap-3 px-3.5 py-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-[13px] leading-none">
                    <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                      {t.currentVersion}
                    </span>
                    <span
                      className="inline-flex items-center rounded-[5px] px-1.5 py-0.5 text-[11.5px] font-mono"
                      style={{
                        backgroundColor: 'var(--bg-hover)',
                        color: 'var(--text-secondary)',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      v{APP_VERSION}
                    </span>

                    {updateStatus.kind === 'available' && (
                      <>
                        <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                          →
                        </span>
                        <span
                          className="inline-flex items-center gap-1.5 rounded-[5px] px-1.5 py-0.5 text-[11.5px] font-mono font-medium"
                          style={{
                            backgroundColor: 'var(--bg-active-item)',
                            color: 'var(--text-primary)',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          <span
                            className="rounded-full shrink-0"
                            style={{
                              width: 5.5,
                              height: 5.5,
                              backgroundColor: 'var(--dirty-dot)',
                            }}
                          />
                          v{updateStatus.update.version}
                        </span>
                      </>
                    )}
                  </div>

                  {updateStatus.kind === 'up-to-date' && (
                    <div className="text-[12px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                      {t.upToDate}
                    </div>
                  )}
                  {updateStatus.kind === 'available' && (
                    <div className="text-[12px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                      {t.updateAvailable(updateStatus.update.version)}
                    </div>
                  )}
                  {updateStatus.kind === 'downloading' && (
                    <div className="text-[12px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                      {t.downloadingUpdate(updateStatus.percent)}
                    </div>
                  )}
                  {updateStatus.kind === 'installing' && (
                    <div className="text-[12px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                      {t.installingUpdate}
                    </div>
                  )}
                  {updateStatus.kind === 'error' && (
                    <div className="text-[12px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                      {updateStatus.detail}
                    </div>
                  )}
                </div>

                {updateStatus.kind === 'available' ? (
                  <button
                    type="button"
                    onClick={() => void handleInstallUpdate(updateStatus.update)}
                    className="inline-flex items-center gap-1.5 px-3 rounded-[7px] text-[12px] font-medium cursor-pointer transition-opacity shrink-0"
                    style={{
                      height: 30,
                      backgroundColor: 'var(--switch-on-bg)',
                      color: 'var(--switch-on-thumb)',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.opacity = '0.9';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.opacity = '1';
                    }}
                  >
                    <Download size={12.5} strokeWidth={1.9} />
                    <span>{t.downloadAndInstall}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={
                      updateStatus.kind === 'checking' ||
                      updateStatus.kind === 'downloading' ||
                      updateStatus.kind === 'installing'
                    }
                    onClick={() => void handleCheckUpdates()}
                    className="inline-flex items-center gap-1.5 px-3 rounded-[7px] text-[12px] cursor-pointer transition-colors shrink-0"
                    style={{
                      height: 30,
                      backgroundColor: 'var(--bg-elevated)',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--border-subtle)',
                      opacity:
                        updateStatus.kind === 'checking' || updateStatus.kind === 'downloading'
                          ? 0.6
                          : 1,
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = 'var(--bg-elevated)';
                    }}
                  >
                    <RefreshCw
                      size={12}
                      className={updateStatus.kind === 'checking' ? 'animate-spin' : ''}
                    />
                    <span>
                      {updateStatus.kind === 'checking' ? t.checkingUpdates : t.checkUpdates}
                    </span>
                  </button>
                )}
              </div>

              {updateStatus.kind === 'available' && updateStatus.update.body && (
                <div
                  className="px-3.5 py-2.5 text-[12px] whitespace-pre-wrap leading-relaxed"
                  style={{
                    borderTop: '1px solid var(--border-hairline)',
                    color: 'var(--text-muted)',
                  }}
                >
                  {updateStatus.update.body}
                </div>
              )}

              {updateStatus.kind === 'downloading' && (
                <div
                  className="px-3.5 pb-3"
                >
                  <div
                    className="w-full h-1.5 rounded-full overflow-hidden"
                    style={{ backgroundColor: 'var(--bg-pill-track)' }}
                  >
                    <div
                      className="h-full transition-all duration-150"
                      style={{
                        width: `${updateStatus.percent}%`,
                        backgroundColor: 'var(--switch-on-bg)',
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Footer (Monochrome hover) */}
        <div
          className="flex items-center justify-between px-5 py-2.5 text-[11.5px]"
          style={{
            borderTop: '1px solid var(--border-hairline)',
            color: 'var(--text-muted)',
          }}
        >
          <span>Wisp v{APP_VERSION}</span>
          <button
            type="button"
            onClick={() => void openExternalUrl('https://tbtparent.me')}
            title="https://tbtparent.me"
            className="inline-flex items-center gap-1 transition-colors cursor-pointer"
            style={{ color: 'var(--icon-muted)' }}
            onMouseEnter={(e) => {
              e.currentTarget.style.color = 'var(--link-footer-hover)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.color = 'var(--icon-muted)';
            }}
          >
            <span>{t.poweredBy}</span>
            <span className="font-medium underline underline-offset-2">TBTParent</span>
            <ExternalLink size={10.5} strokeWidth={1.8} />
          </button>
        </div>
      </div>
    </div>
  );
};
