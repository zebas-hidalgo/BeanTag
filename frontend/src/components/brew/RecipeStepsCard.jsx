import React, { useMemo } from 'react';
import { ListOrdered, Lock, Zap, Unlock, RefreshCw, Play } from 'lucide-react';
import { parseStages, formatTime } from '../../utils/brewStages';

function getStepTimeLabel(step, runningSec) {
  if (step?.time) return String(step.time);
  if (typeof step?.startSec === 'number' && typeof step?.endSec === 'number') {
    return `${formatTime(step.startSec)} – ${formatTime(step.endSec)}`;
  }
  if (typeof step?.start_sec === 'number' && typeof step?.end_sec === 'number') {
    return `${formatTime(step.start_sec)} – ${formatTime(step.end_sec)}`;
  }
  const dur = Number(step?.duration_sec ?? step?.duration);
  if (Number.isFinite(dur) && dur > 0) {
    return `${formatTime(runningSec)} – ${formatTime(runningSec + dur)}`;
  }
  return '';
}

/**
 * Shared editorial step-by-step recipe card ("Paso a paso") used across
 * BatchDetail and QuickBrewView for AI & Champion recipes.
 */
export default function RecipeStepsCard({
  recipe,
  pours,
  title = 'Paso a paso',
  summaryMeta = null,
  notes = '',
  prepNote = '',
  onRecalculate = null,
  recalcDisabled = false,
  onStartGuide = null
}) {
  const normalizedSteps = useMemo(() => {
    const rawList = Array.isArray(pours) && pours.length > 0
      ? pours
      : (Array.isArray(recipe?.pours) && recipe.pours.length > 0
          ? recipe.pours
          : (recipe ? parseStages(recipe) : []));

    let runningWater = 0;
    let runningSec = 0;

    return rawList.map((p, idx) => {
      const parsedStepW = parseFloat(p?.water_g ?? p?.water);
      const stepWater = Number.isFinite(parsedStepW) ? parsedStepW : 0;
      const totalWater = p?.total_water_g !== undefined && p?.total_water_g !== null
        ? parseFloat(p.total_water_g)
        : runningWater + stepWater;
      const safeTotal = Number.isFinite(totalWater) ? totalWater : runningWater;
      runningWater = safeTotal;

      const timeLabel = getStepTimeLabel(p, runningSec);
      if (typeof p?.endSec === 'number') {
        runningSec = p.endSec;
      } else if (typeof p?.end_sec === 'number') {
        runningSec = p.end_sec;
      } else {
        const dur = Number(p?.duration_sec ?? p?.duration);
        if (Number.isFinite(dur) && dur > 0) runningSec += dur;
      }

      const valve = p?.valve && p.valve !== 'none' ? p.valve : null;

      return {
        key: `${idx}-${p?.label || p?.title || 'step'}`,
        number: idx + 1,
        label: p?.label || p?.title || `Paso ${idx + 1}`,
        description: p?.description || '',
        waterG: stepWater,
        totalWaterG: safeTotal,
        timeLabel,
        valve
      };
    });
  }, [recipe, pours]);

  if (!normalizedSteps.length && !prepNote && !notes) return null;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        padding: '12px',
        borderRadius: 'var(--r-card, 16px)',
        background: 'var(--surface)',
        border: '1px solid var(--line)'
      }}
    >
      {/* Header row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
          <ListOrdered size={15} style={{ color: 'var(--accent-text)', flexShrink: 0 }} aria-hidden="true" />
          <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--ink)' }}>{title}</span>
          {normalizedSteps.length > 0 && (
            <span
              style={{
                fontSize: '11px',
                fontFamily: 'var(--font-mono)',
                fontVariantNumeric: 'tabular-nums',
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: 'var(--r-pill)',
                background: 'var(--fill)',
                color: 'var(--ink-muted)'
              }}
            >
              {normalizedSteps.length} {normalizedSteps.length === 1 ? 'paso' : 'pasos'}
            </span>
          )}
        </div>

        {typeof onRecalculate === 'function' && (
          <button
            type="button"
            disabled={recalcDisabled}
            onClick={onRecalculate}
            style={{
              minHeight: '44px',
              padding: '0 12px',
              borderRadius: 'var(--r-pill)',
              border: '1px solid var(--line)',
              background: 'var(--fill)',
              color: 'var(--accent-text)',
              fontSize: '12px',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              cursor: recalcDisabled ? 'default' : 'pointer',
              opacity: recalcDisabled ? 0.6 : 1,
              flexShrink: 0
            }}
          >
            <RefreshCw size={13} aria-hidden="true" />
            <span>Recalcular</span>
          </button>
        )}
      </div>

      {/* Optional summary pill */}
      {summaryMeta && (
        <div
          style={{
            padding: '7px 10px',
            borderRadius: 'var(--r-control)',
            background: 'var(--accent-bg)',
            color: 'var(--accent-text)',
            fontSize: '12px',
            fontWeight: 600,
            fontFamily: 'var(--font-mono)',
            fontVariantNumeric: 'tabular-nums'
          }}
        >
          {summaryMeta}
        </div>
      )}

      {/* Optional concise AI strategy line */}
      {notes && (
        <div style={{ fontSize: '12px', color: 'var(--ink-2)', lineHeight: 1.45, padding: '0 2px' }}>
          {notes}
        </div>
      )}

      {/* Optional pre-0:00 preparation cue */}
      {prepNote && (
        <div style={{ padding: '9px 11px', borderRadius: 'var(--r-tile)', background: 'var(--fill)' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ink-muted)', marginBottom: '2px' }}>
            Antes de 0:00 · Preparación
          </div>
          <div style={{ fontSize: '12px', color: 'var(--ink-2)', lineHeight: 1.4 }}>
            {prepNote}
          </div>
        </div>
      )}

      {/* Numbered step list */}
      {normalizedSteps.length > 0 && (
        <ol
          style={{
            listStyle: 'none',
            margin: 0,
            padding: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}
        >
          {normalizedSteps.map((step) => {
            const isDry = !step.waterG || step.waterG <= 0;
            const showWater = step.totalWaterG > 0 || step.waterG > 0;
            return (
              <li
                key={step.key}
                style={{
                  padding: '10px 12px',
                  borderRadius: 'var(--r-tile)',
                  background: 'var(--fill)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: '1 1 150px' }}>
                    <span
                      aria-hidden="true"
                      style={{
                        width: '22px',
                        height: '22px',
                        borderRadius: '50%',
                        background: 'var(--accent-bg)',
                        color: 'var(--accent-text)',
                        fontFamily: 'var(--font-mono)',
                        fontVariantNumeric: 'tabular-nums',
                        fontSize: '11px',
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0
                      }}
                    >
                      {step.number}
                    </span>
                    <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--ink)' }}>
                      {step.label}
                    </span>
                    {step.valve && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '3px',
                          padding: '2px 7px',
                          borderRadius: 'var(--r-pill)',
                          fontSize: '11px',
                          fontWeight: 700,
                          background: step.valve === 'closed'
                            ? 'var(--valve-closed-bg)'
                            : (step.valve === 'half' ? 'var(--valve-half-bg)' : 'var(--valve-open-bg)'),
                          color: step.valve === 'closed'
                            ? 'var(--valve-closed-text)'
                            : (step.valve === 'half' ? 'var(--valve-half-text)' : 'var(--valve-open-text)')
                        }}
                      >
                        {step.valve === 'closed' ? <Lock size={10} /> : (step.valve === 'half' ? <Zap size={10} /> : <Unlock size={10} />)}
                        <span>{step.valve === 'closed' ? 'Cerrada' : (step.valve === 'half' ? 'Válvula 50%' : 'Abierta')}</span>
                      </span>
                    )}
                  </div>

                  {step.timeLabel && (
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontVariantNumeric: 'tabular-nums',
                        fontSize: '12px',
                        fontWeight: 700,
                        color: 'var(--accent-text)',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {step.timeLabel}
                    </span>
                  )}
                </div>

                {showWater && (
                  <div
                    style={{
                      paddingLeft: '30px',
                      fontSize: '12px',
                      fontFamily: 'var(--font-mono)',
                      fontVariantNumeric: 'tabular-nums',
                      color: 'var(--ink-muted)'
                    }}
                  >
                    {isDry ? (
                      <span>Sin vertido · Acum: {Math.round(step.totalWaterG)}g</span>
                    ) : (
                      <span>
                        <strong style={{ color: 'var(--ink)' }}>+{Math.round(step.waterG)}g</strong> → Acum: {Math.round(step.totalWaterG)}g
                      </span>
                    )}
                  </div>
                )}

                {step.description && (
                  <div
                    style={{
                      paddingLeft: '30px',
                      fontSize: '12px',
                      color: 'var(--ink-2)',
                      lineHeight: 1.4,
                      marginTop: '1px'
                    }}
                  >
                    {step.description}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {typeof onStartGuide === 'function' && (
        <button
          type="button"
          onClick={onStartGuide}
          className="barista-btn-secondary"
          style={{
            width: '100%',
            minHeight: '44px',
            margin: 0,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '7px',
            fontSize: '13px',
            fontWeight: 700
          }}
        >
          <Play size={14} fill="currentColor" aria-hidden="true" />
          <span>Empezar con cronómetro</span>
        </button>
      )}
    </div>
  );
}
