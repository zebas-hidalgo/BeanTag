import React, { useEffect, useState } from 'react';
import { X, RefreshCw, Trophy, AlertCircle } from 'lucide-react';
import TagoCompanion from './TagoCompanion';
import { getActiveCompanion } from '../utils/companions';

function getLoadingStageText(elapsedSec, methodLabel, companion) {
  if (elapsedSec < 3) {
    return companion?.getLoadingLine
      ? companion.getLoadingLine({ method: methodLabel || 'tu método' })
      : 'Analizando tueste, reposo y perfil de agua…';
  }
  if (elapsedSec < 7) return `Calibrando molienda y vertidos para ${methodLabel || 'tu método'}…`;
  if (elapsedSec < 12) return 'Consultando respaldo Barista para asegurar respuesta…';
  return 'Demora inusual de red — puedes cancelar o intentar de nuevo.';
}

/**
 * Progressive, theme-aware AI loading state & inline actionable error banner.
 * Shared across BatchDetail and QuickBrewView.
 */
export default function AiBrewLoader({
  loading = false,
  method = '',
  error = '',
  onCancel,
  onRetry,
  onUseChampion
}) {
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!loading) {
      setElapsedSec(0);
      return undefined;
    }
    const start = Date.now();
    const id = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - start) / 1000));
    }, 500);
    return () => clearInterval(id);
  }, [loading]);

  if (loading) {
    const progressPct = Math.min(92, Math.max(12, elapsedSec * 9));
    return (
      <div
        role="status"
        aria-live="polite"
        style={{
          marginTop: '10px',
          padding: '12px 14px',
          borderRadius: 'var(--r-tile)',
          border: '1px solid var(--accent-line)',
          background: 'var(--surface)',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <TagoCompanion mood="thinking" size={32} />
            <span style={{ fontSize: '13px', fontWeight: '600', color: 'var(--ink)' }}>
              {getLoadingStageText(elapsedSec, method, getActiveCompanion())}
            </span>
          </div>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Cancelar generación IA"
              style={{
                minHeight: '36px',
                padding: '0 10px',
                borderRadius: 'var(--r-pill)',
                border: '1px solid var(--line)',
                background: 'var(--fill)',
                color: 'var(--ink-2)',
                fontSize: '11.5px',
                fontWeight: '700',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                cursor: 'pointer',
                flexShrink: 0
              }}
            >
              <X size={13} aria-hidden="true" />
              <span>Cancelar</span>
            </button>
          )}
        </div>

        <div style={{ height: '3px', borderRadius: 'var(--r-pill)', background: 'var(--fill)', overflow: 'hidden' }}>
          <div
            style={{
              height: '100%',
              width: `${progressPct}%`,
              background: 'var(--accent)',
              transition: 'width 480ms cubic-bezier(0.22, 1, 0.36, 1)'
            }}
          />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        style={{
          marginTop: '10px',
          padding: '12px 14px',
          borderRadius: 'var(--r-tile)',
          border: '1px solid var(--bad)',
          background: 'var(--bad-bg)',
          color: 'var(--bad-text)',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '13px', fontWeight: '600', lineHeight: 1.4 }}>
          <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
          <span>{error}</span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {onRetry && (
            <button
              type="button"
              className="btn-candy"
              onClick={onRetry}
              style={{
                minHeight: '44px',
                padding: '0 14px',
                fontSize: '12.5px',
                fontWeight: '700',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <RefreshCw size={14} aria-hidden="true" />
              <span>Reintentar IA</span>
            </button>
          )}
          {onUseChampion && (
            <button
              type="button"
              className="btn-candy"
              onClick={onUseChampion}
              style={{
                minHeight: '44px',
                padding: '0 14px',
                fontSize: '12.5px',
                fontWeight: '700',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <Trophy size={14} aria-hidden="true" />
              <span>Usar receta de campeón</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return null;
}
