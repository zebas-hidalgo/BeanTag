import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Share2, Download, Sparkles, X, Award, Coffee, Globe, Flame } from 'lucide-react';
import { computeWrappedStats } from '../utils/wrappedStats';
import { generateWrappedStoryImage } from '../utils/cardGenerator';
import { shareImageNative, STICKER_HINTS } from '../utils/clipboard';

export default function Wrapped2026Modal({ isOpen, onClose, recipes = [], batches = [] }) {
  const [slide, setSlide] = useState(0);
  const [storyPng, setStoryPng] = useState(null);
  const [status, setStatus] = useState('');
  const [generating, setGenerating] = useState(false);

  const stats = useMemo(() => computeWrappedStats(recipes, batches, 2026), [recipes, batches]);

  useEffect(() => {
    if (!isOpen) return;
    setSlide(0);
    setStatus('');
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || slide !== 4 || storyPng || stats.isEmpty) return;
    let alive = true;
    setGenerating(true);
    generateWrappedStoryImage(stats)
      .then((url) => {
        if (alive) setStoryPng(url);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setGenerating(false);
      });
    return () => { alive = false; };
  }, [isOpen, slide, storyPng, stats]);

  if (!isOpen) return null;

  const slides = [
    {
      badge: `BEANTAG · ${stats.periodLabel.toUpperCase()}`,
      icon: <Coffee size={24} aria-hidden="true" />,
      kicker: 'Ritual diario',
      headline: `${stats.totalBrews} extracciones`,
      body: `Pesaste ${stats.totalCoffeeGrams} g de café de especialidad y preparaste ${stats.totalWaterLiters} L entre ${stats.uniqueBatches} lotes distintos.`,
      metric: `${stats.totalCoffeeGrams} g`,
      metricSub: `${stats.totalWaterLiters} L en taza`
    },
    {
      badge: 'MÉTODO PROTAGONISTA',
      icon: <Flame size={24} aria-hidden="true" />,
      kicker: 'Tu firma en barra',
      headline: stats.topMethod?.name || 'V60',
      body: stats.topMethodPct
        ? `Representó el ${stats.topMethodPct}% de todas tus preparaciones registradas este año.`
        : 'Tu herramienta de cabecera para explorar cada origen.',
      metric: stats.topMethodPct ? `${stats.topMethodPct}%` : '—',
      metricSub: stats.topMethod?.count ? `${stats.topMethod.count} tazas` : 'Sin registros'
    },
    {
      badge: 'MAPA SENSORIAL',
      icon: <Globe size={24} aria-hidden="true" />,
      kicker: 'Origen y tostador',
      headline: stats.topOrigin?.name || 'Especialidad',
      body: stats.topRoaster
        ? `Tu tostador más repetido fue ${stats.topRoaster.name} (${stats.topRoaster.count} ${stats.topRoaster.count === 1 ? 'taza' : 'tazas'}).`
        : 'Explora distintos orígenes y procesos en tu cava.',
      metric: stats.avgRating ? `${stats.avgRating} / 5` : '5 / 5',
      metricSub: 'Valoración promedio'
    },
    {
      badge: 'MEJOR TAZA',
      icon: <Award size={24} aria-hidden="true" />,
      kicker: 'Punto dulce del año',
      headline: stats.bestCup?.name || 'Sin registros aún',
      body: stats.bestCup
        ? `${stats.bestCup.origin} · ${stats.bestCup.method}${stats.bestCup.grind ? ` · ${stats.bestCup.grind}` : ''}`
        : 'Registra tu primera extracción para descubrir tu mejor taza.',
      metric: stats.bestCup?.sca ? `SCA ${stats.bestCup.sca}` : `${stats.bestCup?.rating || 5}/5`,
      metricSub: stats.bestCup?.brew_time || 'Calibración estrella'
    },
    {
      badge: 'TU ARQUETIPO 2026',
      icon: <Sparkles size={24} aria-hidden="true" />,
      kicker: 'Perfil de barista',
      headline: stats.archetype?.title || 'Barista de Autor',
      body: stats.archetype?.subtitle || 'Listo para recibir el 2027 con agua calibrada y nuevas cosechas.',
      metric: '2027',
      metricSub: 'PANTONE 14-4812 Aqua Splash'
    }
  ];

  const current = slides[slide] || slides[0];

  const handleShare = async () => {
    setStatus('');
    try {
      const url = storyPng || await generateWrappedStoryImage(stats);
      setStoryPng(url);
      const how = await shareImageNative(url, {
        filename: `BeanTag_${stats.periodLabel.replace(/\s+/g, '_')}_2027.png`,
        title: `Mi ${stats.periodLabel} en BeanTag`
      });
      if (how === 'shared') setStatus(STICKER_HINTS.shared);
      else if (how === 'downloaded') setStatus(STICKER_HINTS.downloaded);
    } catch (_) {
      setStatus('No se pudo compartir la story.');
    }
  };

  const handleDownload = async () => {
    setStatus('');
    try {
      const url = storyPng || await generateWrappedStoryImage(stats);
      setStoryPng(url);
      const a = document.createElement('a');
      a.href = url;
      a.download = `BeanTag_${stats.periodLabel.replace(/\s+/g, '_')}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setStatus('Imagen descargada.');
    } catch (_) {
      setStatus('No se pudo descargar la imagen.');
    }
  };

  return createPortal(
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wrapped-2026-title"
      style={{
        zIndex: 'calc(var(--z-modal) + 12)',
        padding: 'calc(16px + env(safe-area-inset-top, 0px)) 16px calc(16px + env(safe-area-inset-bottom, 0px)) 16px'
      }}
      onClick={onClose}
    >
      <div
        className="candy-card static animate-entrance"
        style={{
          maxWidth: '420px',
          width: '100%',
          margin: 'auto',
          padding: '20px',
          background: '#0B1416',
          color: '#ECF6F6',
          border: '1px solid rgba(133, 206, 209, 0.32)',
          cursor: 'default',
          maxHeight: '90dvh',
          overflowY: 'auto'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Story progress segments */}
        <div style={{ display: 'flex', gap: '5px', marginBottom: '14px' }}>
          {slides.map((_, idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`Ir a lámina ${idx + 1}`}
              onClick={() => setSlide(idx)}
              style={{
                flex: 1,
                height: '6px',
                minHeight: '28px',
                background: 'transparent',
                border: 'none',
                padding: '11px 0',
                cursor: 'pointer'
              }}
            >
              <span
                style={{
                  display: 'block',
                  width: '100%',
                  height: '4px',
                  borderRadius: '999px',
                  background: idx <= slide ? '#85CED1' : 'rgba(133, 206, 209, 0.22)'
                }}
              />
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '4px 10px',
            borderRadius: '999px',
            background: '#85CED1',
            color: '#091719',
            fontSize: '11px',
            fontFamily: 'var(--font-data)',
            fontWeight: 700
          }}>
            {current.badge}
          </span>
          <button
            type="button"
            aria-label="Cerrar BeanTag Wrapped 2026"
            onClick={onClose}
            style={{
              minWidth: '44px',
              minHeight: '44px',
              borderRadius: '50%',
              border: '1px solid rgba(133, 206, 209, 0.25)',
              background: 'rgba(133, 206, 209, 0.1)',
              color: '#ECF6F6',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {stats.isEmpty ? (
          <div style={{ padding: '24px 8px', textAlign: 'center' }}>
            <h3 id="wrapped-2026-title" style={{ margin: '0 0 8px 0', color: '#ECF6F6', fontSize: '1.2rem' }}>
              Aún no hay preparaciones registradas
            </h3>
            <p style={{ margin: '0 0 16px 0', fontSize: '13px', color: '#8FAEB1', lineHeight: 1.5 }}>
              Guarda algunas extracciones en tu bitácora y volveremos a armar tu resumen anual con tarjeta Story exportable.
            </p>
          </div>
        ) : (
          <div style={{ padding: '8px 2px 14px' }}>
            <div style={{ color: '#85CED1', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              {current.icon}
              <span>{current.kicker}</span>
            </div>

            <h3
              id="wrapped-2026-title"
              style={{
                margin: '0 0 10px 0',
                fontSize: '1.65rem',
                lineHeight: 1.12,
                fontFamily: 'var(--font-heading)',
                color: '#ECF6F6'
              }}
            >
              {current.headline}
            </h3>

            <p style={{ margin: '0 0 16px 0', fontSize: '13.5px', lineHeight: 1.5, color: '#C2D8DA' }}>
              {current.body}
            </p>

            <div style={{
              padding: '14px 16px',
              borderRadius: '16px',
              background: '#121E21',
              border: '1px solid rgba(133, 206, 209, 0.25)',
              display: 'flex',
              alignItems: 'baseline',
              justifyContent: 'space-between',
              gap: '10px',
              marginBottom: '12px'
            }}>
              <strong style={{ fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', fontSize: '24px', color: '#85CED1' }}>
                {current.metric}
              </strong>
              <span style={{ fontSize: '12px', color: '#8FAEB1', textAlign: 'right' }}>
                {current.metricSub}
              </span>
            </div>

            {slide === 4 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    disabled={generating}
                    onClick={handleShare}
                    style={{
                      flex: 1,
                      minHeight: '44px',
                      borderRadius: 'var(--r-pill)',
                      border: 'none',
                      background: '#85CED1',
                      color: '#091719',
                      fontWeight: 800,
                      fontSize: '13px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '7px',
                      cursor: 'pointer'
                    }}
                  >
                    <Share2 size={16} aria-hidden="true" />
                    <span>{generating ? 'Generando…' : 'Compartir Story 2026'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={generating}
                    aria-label="Descargar PNG"
                    onClick={handleDownload}
                    style={{
                      minWidth: '44px',
                      minHeight: '44px',
                      padding: '0 14px',
                      borderRadius: 'var(--r-pill)',
                      border: '1px solid rgba(133, 206, 209, 0.35)',
                      background: '#121E21',
                      color: '#85CED1',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      fontWeight: 700,
                      fontSize: '12.5px',
                      cursor: 'pointer'
                    }}
                  >
                    <Download size={16} aria-hidden="true" />
                    <span>PNG</span>
                  </button>
                </div>
                {status && (
                  <p role="status" style={{ margin: 0, fontSize: '12px', color: '#85CED1', textAlign: 'center' }}>
                    {status}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Navigation controls */}
        <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
          <button
            type="button"
            disabled={slide === 0}
            onClick={() => setSlide((s) => Math.max(0, s - 1))}
            style={{
              flex: 1,
              minHeight: '44px',
              borderRadius: 'var(--r-pill)',
              border: '1px solid rgba(133, 206, 209, 0.25)',
              background: '#121E21',
              color: slide === 0 ? '#557074' : '#ECF6F6',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '5px',
              fontSize: '13px',
              fontWeight: 600,
              cursor: slide === 0 ? 'default' : 'pointer'
            }}
          >
            <ChevronLeft size={16} aria-hidden="true" />
            <span>Anterior</span>
          </button>
          <button
            type="button"
            onClick={() => (slide < slides.length - 1 ? setSlide((s) => s + 1) : onClose())}
            style={{
              flex: 1,
              minHeight: '44px',
              borderRadius: 'var(--r-pill)',
              border: 'none',
              background: slide < slides.length - 1 ? '#19292D' : 'rgba(133, 206, 209, 0.16)',
              color: '#85CED1',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '5px',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            <span>{slide < slides.length - 1 ? 'Siguiente' : 'Cerrar'}</span>
            {slide < slides.length - 1 && <ChevronRight size={16} aria-hidden="true" />}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
