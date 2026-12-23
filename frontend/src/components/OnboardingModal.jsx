import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, ChevronDown, ChevronUp, X, Sparkles, Check } from 'lucide-react';
import { MethodIcon } from './icons/CoffeeIcons';
import TagoCompanion from './TagoCompanion';
import { GRINDERS } from '../utils/grinders';
import { COMPANIONS, getActiveCompanionId } from '../utils/companions';
import { getUserBrewProfile, saveUserBrewProfile, setExpertMode } from '../utils/userProfile';

const POPULAR_METHODS = [
  { id: 'Cafetera de Goteo', label: 'Cafetera de Goteo', desc: 'Filtro clásico o eléctrica' },
  { id: 'Prensa Francesa', label: 'Prensa Francesa', desc: 'Cuerpo rico, sin papel' },
  { id: 'Moka Italiana', label: 'Moka Italiana', desc: 'Intenso al fuego, tipo espresso' },
  { id: 'V60 (Filtrado)', label: 'V60 / Filtrado manual', desc: 'Taza limpia y aromática' },
  { id: 'AeroPress', label: 'AeroPress', desc: 'Versátil y rápida' },
  { id: 'Espresso', label: 'Espresso', desc: 'Extracción corta a presión' }
];

const SPECIALTY_METHODS = [
  { id: 'Hario Switch', label: 'Hario Switch', desc: 'Inmersión + goteo controlado' },
  { id: 'Kalita Wave', label: 'Kalita Wave', desc: 'Fondo plano equilibrado' },
  { id: 'Chemex', label: 'Chemex', desc: 'Jarra limpia para compartir' },
  { id: 'Origami', label: 'Origami Dripper', desc: 'Cónico con flujos rápidos' },
  { id: 'NextLevel Pulsar Mini', label: 'NextLevel Pulsar', desc: 'Cero bypass con válvula' }
];

const GRIND_OPTIONS = [
  {
    id: 'specialty',
    label: 'Moliendo café',
    desc: 'Calibración por clicks para J-Max, K-Ultra, Ode, Comandante, Timemore, Kingrinder y más'
  },
  {
    id: 'preground',
    label: 'Café molido',
    desc: 'Adaptamos agua y tiempo sin pedirte ajustes de molino'
  }
];

const MEASUREMENT_OPTIONS = [
  {
    id: 'everyday',
    label: 'Cucharadas y tazas',
    desc: 'Medidas simples de cocina junto al peso de referencia'
  },
  {
    id: 'precision',
    label: 'Balanza en gramos',
    desc: 'Ratios 1:15, gramos exactos, temporizador y Bluetooth'
  }
];

const CUP_STYLES = [
  { id: 'clarity', label: 'Suave y aromático', desc: 'Más frutal, floral y ligero' },
  { id: 'balanced', label: 'Equilibrado', desc: 'Dulce, redondo y fácil de tomar' },
  { id: 'body', label: 'Intenso y con cuerpo', desc: 'Chocolate, notas tostadas y textura densa' }
];

export default function OnboardingModal({ isOpen, onClose, onComplete }) {
  const [step, setStep] = useState(0);
  const [showMoreMethods, setShowMoreMethods] = useState(false);
  const [draft, setDraft] = useState(() => {
    const existing = getUserBrewProfile();
    const savedGrinder = (typeof localStorage !== 'undefined' && localStorage.getItem('default-grinder')) || 'jmax';
    return {
      method: existing.method || 'Cafetera de Goteo',
      grinderMode: existing.grinderMode === 'preground' ? 'preground' : 'specialty',
      grinder: savedGrinder,
      measurement: existing.measurement || 'everyday',
      cupStyle: existing.cupStyle || 'balanced',
      companion: existing.companion || getActiveCompanionId()
    };
  });

  useEffect(() => {
    if (!isOpen) return;
    const existing = getUserBrewProfile();
    const savedGrinder = (typeof localStorage !== 'undefined' && localStorage.getItem('default-grinder')) || 'jmax';
    setDraft({
      method: existing.method || 'Cafetera de Goteo',
      grinderMode: existing.grinderMode === 'preground' ? 'preground' : 'specialty',
      grinder: savedGrinder,
      measurement: existing.measurement || 'everyday',
      cupStyle: existing.cupStyle || 'balanced',
      companion: existing.companion || getActiveCompanionId()
    });
    setShowMoreMethods(SPECIALTY_METHODS.some((m) => m.id === existing.method));
    setStep(0);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape') handleSkip();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleSkip = () => {
    const saved = saveUserBrewProfile({ completed: true });
    if (onComplete) onComplete(saved);
    if (onClose) onClose();
  };

  const handleFinish = () => {
    const wantsExpert = draft.measurement === 'precision';
    if (draft.grinder && typeof localStorage !== 'undefined') {
      try { localStorage.setItem('default-grinder', draft.grinder); } catch (_) {}
    }
    if (typeof sessionStorage !== 'undefined') {
      try { sessionStorage.removeItem('beantag-quickbrew-draft'); } catch (_) {}
    }
    const saved = saveUserBrewProfile({
      method: draft.method,
      grinderMode: draft.grinderMode,
      measurement: draft.measurement,
      cupStyle: draft.cupStyle,
      companion: draft.companion,
      completed: true
    });
    setExpertMode(wantsExpert);
    if (onComplete) onComplete(saved);
    if (onClose) onClose();
  };

  const pillBtnStyle = (active) => ({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '12px',
    width: '100%',
    minHeight: '48px',
    padding: '10px 13px',
    borderRadius: 'min(var(--r-tile), 14px)',
    border: active ? '1.5px solid var(--brand)' : '1px solid var(--line, var(--color-border))',
    background: active
      ? 'color-mix(in oklab, var(--brand) 10%, var(--surface, var(--color-surface)))'
      : 'var(--surface, var(--color-surface))',
    color: 'var(--ink, var(--color-text))',
    textAlign: 'left',
    cursor: 'pointer',
    transition: 'border-color 180ms ease, background 180ms ease'
  });

  return createPortal(
    <div
      className="bento-modal-overlay"
      style={{
        zIndex: 'var(--z-modal)',
        padding: 'calc(16px + env(safe-area-inset-top, 0px)) 16px calc(16px + env(safe-area-inset-bottom, 0px)) 16px'
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      onClick={handleSkip}
      tabIndex={-1}
    >
      <div
        className="candy-card static animate-entrance"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: '460px',
          width: '100%',
          margin: 'auto',
          padding: 0,
          maxHeight: '88dvh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          background: 'var(--surface, var(--color-surface))',
          cursor: 'default'
        }}
      >
        {/* Top bar: progress dots + step label + close */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 20px 10px', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }} aria-label={`Paso ${step + 1} de 3`}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              {[0, 1, 2].map((idx) => (
                <span
                  key={idx}
                  style={{
                    width: idx === step ? '22px' : '8px',
                    height: '8px',
                    borderRadius: 'var(--r-pill)',
                    background: idx <= step ? 'var(--brand)' : 'var(--line, var(--color-border))',
                    transition: 'width 220ms cubic-bezier(0.16, 1, 0.3, 1), background 180ms ease'
                  }}
                />
              ))}
            </div>
            <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--ink-muted, var(--color-text-muted))', fontFamily: 'var(--font-mono)' }}>
              {step + 1}/3
            </span>
          </div>
          <button
            type="button"
            onClick={handleSkip}
            aria-label="Omitir configuración inicial"
            style={{
              minHeight: '44px',
              padding: '0 10px',
              border: 'none',
              background: 'transparent',
              color: 'var(--ink-muted, var(--color-text-muted))',
              fontSize: '13px',
              fontWeight: '600',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px'
            }}
          >
            <span>Saltar</span>
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch', padding: '0 20px 24px' }}>
        {/* Step 1: Method */}
        {step === 0 && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '6px' }}>
              <TagoCompanion companionId={draft.companion} mood="idle" size={72} />
              <h2 id="onboarding-title" style={{ margin: 0, fontSize: '21px', fontFamily: 'var(--font-heading)', fontWeight: '800', color: 'var(--ink, var(--color-text))', lineHeight: 1.2 }}>
                ¿Cómo preparas tu café en casa?
              </h2>
            </div>
            <p style={{ margin: '0 0 16px 0', fontSize: '14px', color: 'var(--ink-muted, var(--color-text-muted))', lineHeight: 1.45 }}>
              Lo usaremos para sugerir recetas a tu medida desde el primer toque.
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
              {POPULAR_METHODS.map((m) => {
                const active = draft.method === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDraft((prev) => ({ ...prev, method: m.id }))}
                    style={{
                      ...pillBtnStyle(active),
                      padding: '10px 11px',
                      flexDirection: 'column',
                      alignItems: 'flex-start',
                      justifyContent: 'center',
                      gap: '6px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: '6px' }}>
                      <div style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: 'min(var(--r-tile), 9px)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: active ? 'var(--brand)' : 'var(--bg-subtle, var(--color-bg))',
                        color: active ? 'var(--brand-ink, #fff)' : 'var(--ink, var(--color-text))',
                        flexShrink: 0
                      }}>
                        <MethodIcon method={m.id} size={16} />
                      </div>
                      {active && <Check size={16} style={{ color: 'var(--brand)', flexShrink: 0 }} aria-hidden="true" />}
                    </div>
                    <div style={{ minWidth: 0, width: '100%' }}>
                      <div style={{ fontSize: '13.5px', fontWeight: '700', color: 'var(--ink, var(--color-text))', lineHeight: 1.2 }}>{m.label}</div>
                      <div style={{ fontSize: '11.5px', color: 'var(--ink-muted, var(--color-text-muted))', lineHeight: 1.25 }}>{m.desc}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setShowMoreMethods((v) => !v)}
              aria-expanded={showMoreMethods}
              style={{
                marginTop: '10px',
                width: '100%',
                minHeight: '44px',
                borderRadius: 'min(var(--r-tile), 12px)',
                border: '1px dashed var(--line, var(--color-border))',
                background: 'transparent',
                color: 'var(--ink-muted, var(--color-text-muted))',
                fontSize: '13px',
                fontWeight: '600',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px'
              }}
            >
              <span>{showMoreMethods ? 'Ocultar métodos de especialidad' : 'Más métodos de especialidad (Switch, Kalita, Chemex...)'}</span>
              {showMoreMethods ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
            </button>

            {showMoreMethods && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '8px', marginTop: '8px' }}>
                {SPECIALTY_METHODS.map((m) => {
                  const active = draft.method === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setDraft((prev) => ({ ...prev, method: m.id }))}
                      style={pillBtnStyle(active)}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: 'min(var(--r-tile), 10px)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          background: active ? 'var(--brand)' : 'var(--bg-subtle, var(--color-bg))',
                          color: active ? 'var(--brand-ink, #fff)' : 'var(--ink, var(--color-text))',
                          flexShrink: 0
                        }}>
                          <MethodIcon method={m.id} size={18} />
                        </div>
                        <div>
                          <div style={{ fontSize: '14.5px', fontWeight: '700' }}>{m.label}</div>
                          <div style={{ fontSize: '12.5px', color: 'var(--ink-muted, var(--color-text-muted))' }}>{m.desc}</div>
                        </div>
                      </div>
                      {active && <Check size={18} style={{ color: 'var(--brand)', flexShrink: 0 }} aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Step 2: Grind & Measurement */}
        {step === 1 && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '6px' }}>
              <TagoCompanion companionId={draft.companion} mood="idle" size={72} />
              <h2 id="onboarding-title" style={{ margin: 0, fontSize: '21px', fontFamily: 'var(--font-heading)', fontWeight: '800', color: 'var(--ink, var(--color-text))', lineHeight: 1.2 }}>
                ¿Cómo mides y mueles tu café?
              </h2>
            </div>
            <p style={{ margin: '0 0 16px 0', fontSize: '14px', color: 'var(--ink-muted, var(--color-text-muted))', lineHeight: 1.45 }}>
              Elige si mueles tu café en casa o si usas café ya molido.
            </p>

            <div style={{ fontSize: '13px', fontWeight: '700', marginBottom: '8px', color: 'var(--ink, var(--color-text))' }}>
              Tu molienda
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '8px', marginBottom: draft.grinderMode === 'specialty' ? '10px' : '16px' }}>
              {GRIND_OPTIONS.map((opt) => {
                const active = draft.grinderMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDraft((prev) => ({
                      ...prev,
                      grinderMode: opt.id
                    }))}
                    style={pillBtnStyle(active)}
                  >
                    <div>
                      <div style={{ fontSize: '14px', fontWeight: '700' }}>{opt.label}</div>
                      <div style={{ fontSize: '12.5px', color: 'var(--ink-muted, var(--color-text-muted))', marginTop: '2px' }}>{opt.desc}</div>
                    </div>
                    {active && <Check size={18} style={{ color: 'var(--brand)', flexShrink: 0 }} aria-hidden="true" />}
                  </button>
                );
              })}
            </div>

            {draft.grinderMode === 'specialty' && (
              <div style={{ marginBottom: '16px' }}>
                <label htmlFor="onboarding-grinder-select" style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', color: 'var(--ink, var(--color-text))' }}>
                  Elige tu molino
                </label>
                <select
                  id="onboarding-grinder-select"
                  className="candy-input"
                  value={draft.grinder || 'jmax'}
                  onChange={(e) => setDraft((prev) => ({ ...prev, grinder: e.target.value }))}
                  style={{ margin: 0, minHeight: '44px', fontSize: '15px', width: '100%' }}
                >
                  {GRINDERS.map((g) => (
                    <option key={g.id} value={g.id}>{g.name}</option>
                  ))}
                </select>
              </div>
            )}

            <div style={{ fontSize: '13px', fontWeight: '700', marginBottom: '8px', color: 'var(--ink, var(--color-text))' }}>
              Cómo prefieres medir
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '8px' }}>
              {MEASUREMENT_OPTIONS.map((opt) => {
                const active = draft.measurement === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDraft((prev) => ({ ...prev, measurement: opt.id }))}
                    style={pillBtnStyle(active)}
                  >
                    <div>
                      <div style={{ fontSize: '14px', fontWeight: '700' }}>{opt.label}</div>
                      <div style={{ fontSize: '12.5px', color: 'var(--ink-muted, var(--color-text-muted))', marginTop: '2px' }}>{opt.desc}</div>
                    </div>
                    {active && <Check size={18} style={{ color: 'var(--brand)', flexShrink: 0 }} aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Step 3: Cup flavor preference */}
        {step === 2 && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '6px' }}>
              <TagoCompanion companionId={draft.companion} mood="happy" size={72} />
              <h2 id="onboarding-title" style={{ margin: 0, fontSize: '21px', fontFamily: 'var(--font-heading)', fontWeight: '800', color: 'var(--ink, var(--color-text))', lineHeight: 1.2 }}>
                ¿Cómo disfrutas más tu taza?
              </h2>
            </div>
            <p style={{ margin: '0 0 16px 0', fontSize: '14px', color: 'var(--ink-muted, var(--color-text-muted))', lineHeight: 1.45 }}>
              Ajustaremos la intensidad, el ratio de agua y las sugerencias de cada mañana.
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '10px', marginBottom: '14px' }}>
              {CUP_STYLES.map((opt) => {
                const active = draft.cupStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDraft((prev) => ({ ...prev, cupStyle: opt.id }))}
                    style={pillBtnStyle(active)}
                  >
                    <div>
                      <div style={{ fontSize: '14.5px', fontWeight: '700' }}>{opt.label}</div>
                      <div style={{ fontSize: '12.5px', color: 'var(--ink-muted, var(--color-text-muted))', marginTop: '2px' }}>{opt.desc}</div>
                    </div>
                    {active && <Check size={18} style={{ color: 'var(--brand)', flexShrink: 0 }} aria-hidden="true" />}
                  </button>
                );
              })}
            </div>

            <div style={{ fontSize: '13px', fontWeight: '700', marginBottom: '8px', color: 'var(--ink, var(--color-text))' }}>
              Elige tu compañero
            </div>
            <div
              role="radiogroup"
              aria-label="Compañero barista"
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: '8px',
                marginBottom: '14px'
              }}
            >
              {COMPANIONS.map((c) => {
                const active = draft.companion === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setDraft((prev) => ({ ...prev, companion: c.id }))}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '8px 10px',
                      minHeight: '60px',
                      borderRadius: 'min(var(--r-tile), 12px)',
                      border: active ? '1.5px solid var(--brand)' : '1px solid var(--line, var(--color-border))',
                      background: active
                        ? 'color-mix(in oklab, var(--brand) 10%, var(--surface, var(--color-surface)))'
                        : 'var(--surface, var(--color-surface))',
                      color: 'var(--ink, var(--color-text))',
                      textAlign: 'left',
                      cursor: 'pointer'
                    }}
                  >
                    <TagoCompanion companionId={c.id} mood={active ? 'happy' : 'idle'} size={42} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: '13px', fontWeight: 700, lineHeight: 1.2 }}>{c.name}</div>
                      <div style={{ fontSize: '10.5px', color: 'var(--ink-muted, var(--color-text-muted))', lineHeight: 1.25, marginTop: '2px' }}>{c.trait}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div style={{
              padding: '12px 14px',
              borderRadius: 'min(var(--r-tile), 12px)',
              background: 'var(--bg-subtle, var(--color-bg))',
              border: '1px solid var(--line, var(--color-border))',
              fontSize: '13px',
              color: 'var(--ink-muted, var(--color-text-muted))',
              lineHeight: 1.45,
              display: 'flex',
              gap: '10px',
              alignItems: 'flex-start'
            }}>
              <Sparkles size={16} style={{ color: 'var(--brand)', flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
              <span>
                Ya puedes probar una preparación al instante. Si luego quieres guardar tus bolsas o historial, podrás crear tu cuenta gratis en un toque.
              </span>
            </div>
          </div>
        )}

        </div>

        {/* Sticky Footer actions */}
        <div
          style={{
            display: 'flex',
            gap: '10px',
            marginTop: 0,
            padding: '12px 20px calc(14px + env(safe-area-inset-bottom, 0px))',
            borderTop: '1px solid var(--line, var(--color-border))',
            background: 'var(--surface, var(--color-surface))',
            flexShrink: 0
          }}
        >
          {step > 0 && (
            <button
              type="button"
              className="barista-btn-secondary"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              style={{ flex: '0 0 auto', minHeight: '46px', margin: 0, padding: '0 16px' }}
            >
              Atrás
            </button>
          )}
          {step < 2 ? (
            <button
              type="button"
              className="barista-btn-primary"
              onClick={() => setStep((s) => Math.min(2, s + 1))}
              style={{ flex: 1, minHeight: '46px', margin: 0 }}
            >
              <span>Continuar</span>
              <ArrowRight size={17} aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              className="barista-btn-primary"
              onClick={handleFinish}
              style={{ flex: 1, minHeight: '46px', margin: 0 }}
            >
              <span>Empezar con BeanTag</span>
              <ArrowRight size={17} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
