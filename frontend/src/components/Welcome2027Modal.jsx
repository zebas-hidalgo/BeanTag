import React from 'react';
import { createPortal } from 'react-dom';
import { Sparkles, Snowflake, Droplets, Award, X } from 'lucide-react';
import ThemedArt from './ThemedArt';

export default function Welcome2027Modal({ isOpen, currentTheme, onSelectTheme, onClose }) {
  if (!isOpen) return null;

  const choose = (nextTheme) => {
    try { localStorage.setItem('beantag-v4-2027-seen', '1'); } catch (_) {}
    if (nextTheme && onSelectTheme) onSelectTheme(nextTheme);
    if (onClose) onClose();
  };

  return createPortal(
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-2027-title"
      style={{
        zIndex: 'calc(var(--z-modal) + 12)',
        padding: 'calc(16px + env(safe-area-inset-top, 0px)) 16px calc(16px + env(safe-area-inset-bottom, 0px)) 16px'
      }}
      onClick={() => choose(null)}
    >
      <div
        className="candy-card static animate-entrance"
        style={{
          maxWidth: '420px',
          width: '100%',
          margin: 'auto',
          padding: '22px',
          cursor: 'default',
          position: 'relative',
          maxHeight: '88dvh',
          overflowY: 'auto'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="bt-icon-btn"
          aria-label="Cerrar novedades 2027"
          onClick={() => choose(null)}
          style={{ position: 'absolute', top: '14px', right: '14px', minWidth: '44px', minHeight: '44px' }}
        >
          <X size={18} aria-hidden="true" />
        </button>

        {/* Pantone 2027 Swatch Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            padding: '12px 14px',
            borderRadius: 'var(--r-tile)',
            background: '#85CED1',
            color: '#0D2022',
            marginBottom: '16px',
            paddingRight: '44px'
          }}
        >
          <Sparkles size={20} aria-hidden="true" style={{ flexShrink: 0 }} />
          <div>
            <div style={{ fontSize: '11px', fontFamily: 'var(--font-data)', fontWeight: 700, letterSpacing: '0.06em' }}>
              PANTONE 14-4812 · AQUA SPLASH 2027
            </div>
            <div style={{ fontSize: '15px', fontWeight: 800, lineHeight: 1.2 }}>
              Bienvenido a BeanTag V4.0
            </div>
          </div>
        </div>

        <ThemedArt
          src="art/hero-welcome-2027.webp"
          alt="Cápsulas de café criogénico y extracción de precisión BeanTag V4"
          aspectRatio="16 / 9"
          scrim="left"
          style={{ marginBottom: '14px', borderRadius: 'var(--r-tile)', maxHeight: '164px' }}
        />

        <h3
          id="welcome-2027-title"
          style={{ margin: '0 0 8px 0', fontSize: '1.1rem', fontFamily: 'var(--font-heading)', color: 'var(--ink)' }}
        >
          Listo para un nuevo año de extracciones
        </h3>
        <p style={{ margin: '0 0 14px 0', fontSize: '13px', lineHeight: 1.5, color: 'var(--ink-muted)' }}>
          Calibración más precisa, modo verano con hielo, agua configurable y tu resumen anual en historias.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '18px' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', fontSize: '13px', color: 'var(--ink-2)' }}>
            <Snowflake size={16} aria-hidden="true" style={{ color: 'var(--accent)', marginTop: '2px', flexShrink: 0 }} />
            <span><strong>Flash Brew (Hielo)</strong> y <strong>Agua Seleccionable</strong> con ajuste de molienda por método.</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', fontSize: '13px', color: 'var(--ink-2)' }}>
            <Droplets size={16} aria-hidden="true" style={{ color: 'var(--accent)', marginTop: '2px', flexShrink: 0 }} />
            <span><strong>Modo Carta de Barra</strong> para invitados NFC y <strong>Receta Oficial</strong> en 1 toque.</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', fontSize: '13px', color: 'var(--ink-2)' }}>
            <Award size={16} aria-hidden="true" style={{ color: 'var(--accent)', marginTop: '2px', flexShrink: 0 }} />
            <span><strong>BeanTag Wrapped 2026</strong> y tarjetas en el nuevo estilo <strong>Aqua 27</strong>.</span>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '10px' }}>
          <button
            type="button"
            className="barista-btn-primary"
            style={{ minHeight: '44px', fontSize: '12.5px', padding: '0 10px', margin: 0, background: '#0F6B70', color: '#FFFFFF', border: 'none' }}
            onClick={() => choose('aqua')}
          >
            Probar Aqua 27
          </button>
          <button
            type="button"
            className="barista-btn-secondary"
            style={{ minHeight: '44px', fontSize: '12.5px', padding: '0 10px', margin: 0, background: '#0B1416', color: '#85CED1', border: '1px solid rgba(133, 206, 209, 0.5)' }}
            onClick={() => choose('aqua-dark')}
          >
            Probar Kissa Aqua
          </button>
        </div>

        <button
          type="button"
          className="barista-btn-secondary"
          style={{ width: '100%', minHeight: '44px', fontSize: '12.5px', margin: 0 }}
          onClick={() => choose(null)}
        >
          {currentTheme === 'aqua' || currentTheme === 'aqua-dark' ? 'Continuar' : 'Mantener mi tema'}
        </button>
      </div>
    </div>,
    document.body
  );
}
