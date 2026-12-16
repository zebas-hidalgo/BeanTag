import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Share2, ClipboardCopy, X, ArrowRight } from 'lucide-react';
import TagoCompanion from './TagoCompanion';
import { WRAPPED_STORY_THEMES, generateRitualShareCardImage } from '../utils/cardGenerator';
import { shareImageNative, copyToClipboard, STICKER_HINTS } from '../utils/clipboard';

export default function RitualStreakCard({
  stats,
  compact = false,
  showToast,
  onOpenHistory
}) {
  const [shareOpen, setShareOpen] = useState(false);
  const [themeId, setThemeId] = useState('aqua27');
  const [shareImg, setShareImg] = useState(null);
  const [rendering, setRendering] = useState(false);
  const [shareStatus, setShareStatus] = useState('');

  useEffect(() => {
    if (!shareOpen || typeof document === 'undefined') return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setShareOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [shareOpen]);

  if (!stats) return null;

  const days = Array.isArray(stats.activeDaysThisWeek) ? stats.activeDaysThisWeek : [];
  const streakDays = Number(stats.currentStreakDays) || 0;
  const weekActive = Number(stats.weekActiveCount) || 0;
  const tagoMood = (stats.brewedToday || streakDays >= 2) ? 'streak' : 'idle';

  const headline = streakDays > 0
    ? `${streakDays} ${streakDays === 1 ? 'día en ritmo' : 'días en ritmo'}`
    : `${weekActive} de 7 días esta semana`;

  const renderCard = async (nextTheme = themeId) => {
    setRendering(true);
    setShareStatus('');
    try {
      const url = await generateRitualShareCardImage(stats, nextTheme);
      setShareImg(url);
      setShareOpen(true);
    } catch (_) {
      if (showToast) showToast('No se pudo generar tu tarjeta de ritual.', { type: 'error' });
    } finally {
      setRendering(false);
    }
  };

  const handleNativeShare = async () => {
    if (!shareImg) return;
    setShareStatus('Abriendo compartir...');
    try {
      const how = await shareImageNative(shareImg, {
        filename: 'beantag-ritual.png',
        title: 'Mi Ritual de Café en BeanTag'
      });
      if (how === 'cancelled') setShareStatus('Compartido cancelado.');
      else if (STICKER_HINTS[how]) setShareStatus(STICKER_HINTS[how]);
      else setShareStatus('Listo.');
    } catch (err) {
      setShareStatus('No se pudo compartir la imagen.');
    }
  };

  const handleCopySummary = async () => {
    const summary = `BeanTag · Mi Ritual de Café\n${headline} (${stats.monthBrews || stats.totalBrews || 0} tazas este mes)\nMétodo favorito: ${stats.favoriteMethod || 'Filtro'} · Café: ${stats.favoriteCoffee || 'Especialidad'}`;
    const ok = await copyToClipboard(summary);
    setShareStatus(ok ? 'Resumen copiado al portapapeles.' : 'No se pudo copiar.');
  };

  return (
    <>
      <section
        aria-label="Ritual semanal de café"
        style={{
          padding: compact ? '12px 14px' : '14px 16px',
          borderRadius: 'var(--r-tile)',
          background: 'var(--surface)',
          border: '1px solid var(--line)',
          marginBottom: '14px',
          display: 'flex',
          flexDirection: 'column',
          gap: compact ? '10px' : '12px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: '1 1 200px' }}>
            <TagoCompanion mood={tagoMood} size={compact ? 56 : 72} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontFamily: 'var(--font-heading)', fontSize: compact ? '15px' : '16.5px', fontWeight: 700, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums', lineHeight: 1.25 }}>
                {headline}
              </div>
              {!compact && stats.ritualMessage && (
                <div style={{ fontSize: '12.5px', color: 'var(--ink-muted)', marginTop: '2px', lineHeight: 1.35 }}>
                  {stats.ritualMessage}
                </div>
              )}
            </div>
          </div>

          {onOpenHistory && compact ? (
            <button
              type="button"
              onClick={onOpenHistory}
              className="barista-btn-secondary"
              style={{ minHeight: '44px', padding: '0 12px', margin: 0, fontSize: '12px', flexShrink: 0 }}
            >
              <span>Ver historial</span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              disabled={rendering}
              onClick={() => renderCard(themeId)}
              className="barista-btn-secondary"
              style={{ minHeight: '44px', padding: '0 14px', margin: 0, fontSize: '12px', flexShrink: 0 }}
            >
              <Share2 size={14} aria-hidden="true" />
              <span>{rendering ? 'Creando…' : 'Compartir ritual'}</span>
            </button>
          )}
        </div>

        {/* Weekly Rhythm Strip Mon-Sun */}
        {days.length > 0 && (
          <div
            role="list"
            aria-label="Días activos de la semana"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
              gap: '6px'
            }}
          >
            {days.map((d) => {
              const active = Number(d.count) > 0;
              return (
                <div
                  key={d.key}
                  role="listitem"
                  aria-label={`${d.label}: ${active ? `${d.count} taza${d.count > 1 ? 's' : ''}` : 'sin preparaciones'}`}
                  style={{
                    height: '38px',
                    borderRadius: '10px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: active ? 'var(--accent-bg)' : 'var(--fill)',
                    border: d.isToday
                      ? '1.5px solid var(--brand)'
                      : active
                        ? '1px solid var(--accent-line)'
                        : '1px solid transparent',
                    color: active ? 'var(--accent-text)' : 'var(--ink-muted)',
                    fontFamily: 'var(--font-mono)',
                    fontVariantNumeric: 'tabular-nums',
                    fontSize: '11.5px',
                    fontWeight: active || d.isToday ? 700 : 500
                  }}
                >
                  <span>{d.label}</span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {shareOpen && shareImg && typeof document !== 'undefined' && createPortal(
        <div
          className="bento-modal-overlay"
          style={{
            zIndex: 'calc(var(--z-modal) + 10)',
            padding: 'calc(16px + env(safe-area-inset-top, 0px)) 16px calc(16px + env(safe-area-inset-bottom, 0px)) 16px'
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Compartir ritual de café"
          tabIndex={-1}
          onClick={() => setShareOpen(false)}
        >
          <div
            className="candy-card static animate-entrance"
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: '400px',
              width: '100%',
              margin: 'auto',
              padding: '18px',
              maxHeight: '90dvh',
              overflowY: 'auto',
              background: 'var(--surface)',
              cursor: 'default'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: '16px', fontWeight: 700 }}>
                Tu tarjeta de ritual (Story 9:16)
              </h3>
              <button
                type="button"
                className="bt-icon-btn"
                aria-label="Cerrar"
                onClick={() => setShareOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            {/* Theme Pills */}
            <div style={{ display: 'flex', gap: '6px', marginBottom: '12px', flexWrap: 'wrap' }}>
              {Object.values(WRAPPED_STORY_THEMES).map((t) => {
                const active = themeId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setThemeId(t.id);
                      renderCard(t.id);
                    }}
                    style={{
                      flex: 1,
                      minHeight: '44px',
                      padding: '0 10px',
                      borderRadius: 'var(--r-pill)',
                      border: active ? '1.5px solid var(--accent)' : '1px solid var(--line)',
                      background: active ? 'var(--accent-bg)' : 'var(--fill)',
                      color: active ? 'var(--accent-text)' : 'var(--ink-2)',
                      fontSize: '12px',
                      fontWeight: active ? 700 : 500,
                      cursor: 'pointer'
                    }}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            <div style={{ background: 'var(--bg-canvas)', borderRadius: '14px', padding: '8px', textAlign: 'center', marginBottom: '12px' }}>
              <img
                src={shareImg}
                alt="Tarjeta de ritual de café"
                style={{ maxWidth: '100%', maxHeight: '46dvh', height: 'auto', borderRadius: '10px', display: 'block', margin: '0 auto' }}
              />
            </div>

            {shareStatus && (
              <p role="status" aria-live="polite" style={{ fontSize: '12px', color: 'var(--accent-text)', textAlign: 'center', margin: '0 0 10px 0', fontWeight: 600 }}>
                {shareStatus}
              </p>
            )}

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                onClick={handleCopySummary}
                className="barista-btn-secondary"
                style={{ flex: 1, minHeight: '44px', margin: 0, fontSize: '12.5px' }}
              >
                <ClipboardCopy size={15} aria-hidden="true" />
                <span>Copiar texto</span>
              </button>
              <button
                type="button"
                onClick={handleNativeShare}
                className="barista-btn-primary"
                style={{ flex: 1.3, minHeight: '44px', margin: 0, fontSize: '12.5px' }}
              >
                <Share2 size={15} aria-hidden="true" />
                <span>Compartir Story</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
