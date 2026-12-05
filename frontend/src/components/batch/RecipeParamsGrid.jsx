import React from 'react';
import { SlidersHorizontal, Coffee, Scale, Gauge, Thermometer, Clock, Sparkles, AlertTriangle } from 'lucide-react';
import { MethodIcon } from '../icons/CoffeeIcons';
import { FAMOUS_RECIPES } from '../../utils/famousRecipes';

const CHAMBER_MAX_ML = {
  'AeroPress Go': 210,
  'AeroPress': 250,
  'NextLevel Pulsar Mini': 400,
  'Hario Switch': 350
};

const METHODS = [
  { id: 'NextLevel Pulsar Mini', label: 'Pulsar Mini' },
  { id: 'V60 (Filtrado)', label: 'V60' },
  { id: 'Hario Switch', label: 'Switch' },
  { id: 'Kalita Wave', label: 'Kalita' },
  { id: 'Origami', label: 'Origami' },
  { id: 'AeroPress Go', label: 'AeroPress Go' },
  { id: 'AeroPress', label: 'AeroPress' },
  { id: 'Chemex', label: 'Chemex' },
  { id: 'Espresso', label: 'Espresso' },
  { id: 'Prensa Francesa', label: 'Prensa' }
];

export default function RecipeParamsGrid({
  method,
  setMethod,
  doseInG,
  setDoseInG,
  doseOutG,
  setDoseOutG,
  ratioVal,
  setRatioVal,
  waterTemp,
  setWaterTemp,
  brewTime,
  setBrewTime,
  onApplyFamousRecipe,
  selectedFamousRecipe,
  doseAdjustmentFeedback
}) {
  const isEspresso = method === 'Espresso';
  const isPulsar = method === 'NextLevel Pulsar Mini';

  // Filter famous recipes for this method
  const relevantFamous = FAMOUS_RECIPES.filter(
    r => r.method === method || (isPulsar && r.id.includes('pulsar'))
  );

  return (
    <div style={{ marginBottom: '16px' }}>
      {/* 1. Selector Segmentado de Métodos */}
      <div style={{
        display: 'flex',
        overflowX: 'auto',
        gap: '6px',
        padding: '4px',
        backgroundColor: 'var(--bg-elevated)',
        borderRadius: 'var(--radius-pill)',
        border: '1px solid var(--border-subtle)',
        marginBottom: '14px',
        scrollbarWidth: 'none',
        WebkitOverflowScrolling: 'touch'
      }}>
        {METHODS.map((m) => {
          const isActive = method === m.id;
          return (
            <button
              type="button"
              key={m.id}
              onClick={() => {
                setMethod(m.id);
                if (m.id === 'NextLevel Pulsar Mini') {
                  if (!doseInG || doseInG === 20.0 || doseInG === 15.0) setDoseInG(18.0);
                  if (!ratioVal || ratioVal === 15.0 || ratioVal === 16.6) setRatioVal(16.67);
                } else if (m.id === 'AeroPress Go') {
                  if (!doseInG || doseInG === 20.0 || doseInG > 15.0) setDoseInG(14.0);
                  if (!ratioVal || ratioVal === 15.0) setRatioVal(14.3);
                }
              }}
              style={{
                flex: '0 0 auto',
                minHeight: '44px',
                padding: '8px 14px',
                borderRadius: 'var(--radius-pill)',
                border: isActive ? '1px solid var(--border-subtle)' : '1px solid transparent',
                backgroundColor: isActive ? 'var(--bg-surface)' : 'transparent',
                color: isActive ? 'var(--accent-terracotta)' : 'var(--text-secondary)',
                fontWeight: isActive ? '800' : '600',
                fontSize: 'var(--text-xs)',
                fontFamily: 'var(--font-display)',
                cursor: 'pointer',
                boxShadow: isActive ? 'var(--shadow-sm)' : 'none',
                transition: 'var(--transition-ui)',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                whiteSpace: 'nowrap'
              }}
            >
              <MethodIcon method={m.id} size={15} />
              <span>{m.label}</span>
            </button>
          );
        })}
      </div>

      {/* 2. Recetas Legendarias del Método (Quick Pick) */}
      {relevantFamous.length > 0 && (
        <div style={{ marginBottom: '14px' }}>
          <div style={{
            fontSize: 'var(--text-xs)',
            fontWeight: '700',
            textTransform: 'uppercase',
            letterSpacing: '0.04em',
            color: 'var(--text-secondary)',
            marginBottom: '6px',
            fontFamily: 'var(--font-display)',
            display: 'flex',
            alignItems: 'center',
            gap: '6px'
          }}>
            <Sparkles size={13} color="var(--accent-honey)" />
            <span>Recetas Maestras ({method})</span>
          </div>

          <div style={{ display: 'flex', overflowX: 'auto', gap: '8px', paddingBottom: '4px', scrollbarWidth: 'none' }}>
            {relevantFamous.map((fam) => {
              const isSelected = selectedFamousRecipe === fam.id || selectedFamousRecipe?.id === fam.id;
              return (
                <button
                  type="button"
                  key={fam.id}
                  onClick={() => {
                    onApplyFamousRecipe(fam);
                  }}
                  className="barista-btn barista-btn-secondary"
                  style={{
                    flex: '0 0 auto',
                    minHeight: '44px',
                    padding: '8px 14px',
                    backgroundColor: isSelected ? 'var(--accent-honey)' : 'var(--bg-surface)',
                    color: isSelected ? 'var(--on-accent)' : 'var(--text-primary)',
                    borderColor: isSelected ? 'transparent' : 'var(--border-subtle)',
                    fontSize: 'var(--text-xs)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    gap: '2px',
                    textAlign: 'left'
                  }}
                >
                  <div style={{ fontWeight: '600' }}>{fam.name}</div>
                  <div style={{ fontSize: '12px', opacity: 0.85, fontFamily: 'var(--font-metric)' }}>
                    {fam.defaultDose}g • {fam.ratio} • {fam.brewTime}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 2.5 Quick Volume by Cups (200 ml ref) + Chamber Bypass Warning */}
      {!isEspresso && (() => {
        const safeRatio = parseFloat(ratioVal) || 16;
        const totalWaterEst = Math.round((parseFloat(doseInG) || 15) * safeRatio);
        const chamberMax = CHAMBER_MAX_ML[method] || null;
        const bypassMl = chamberMax && totalWaterEst > chamberMax ? totalWaterEst - chamberMax : 0;
        return (
          <div style={{ marginBottom: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', fontFamily: 'var(--font-data)' }}>
                Por tazas (200 ml)
              </span>
              <div style={{ display: 'inline-flex', gap: '6px' }}>
                {[1, 2, 3].map((cups) => {
                  const targetMl = cups * 200;
                  const isMatch = Math.abs(totalWaterEst - targetMl) <= 18;
                  return (
                    <button
                      key={cups}
                      type="button"
                      onClick={() => {
                        const nextDose = Math.max(5, Math.min(50, Math.round((targetMl / safeRatio) * 2) / 2));
                        setDoseInG(nextDose);
                      }}
                      style={{
                        minHeight: '30px',
                        padding: '0 10px',
                        borderRadius: 'var(--r-pill)',
                        border: `1px solid ${isMatch ? 'var(--accent)' : 'var(--line)'}`,
                        background: isMatch ? 'var(--accent-bg)' : 'var(--surface)',
                        color: isMatch ? 'var(--accent-text)' : 'var(--ink-2)',
                        fontSize: '11.5px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        fontFamily: 'var(--font-data)'
                      }}
                    >
                      {cups} {cups === 1 ? 'taza' : 'tazas'}
                    </button>
                  );
                })}
              </div>
            </div>

            {bypassMl > 0 && (
              <div style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '7px',
                padding: '8px 11px',
                borderRadius: 'var(--r-tile)',
                background: 'var(--warn-bg)',
                color: 'var(--warn-text)',
                fontSize: '11.5px',
                lineHeight: 1.35
              }}>
                <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: '1px' }} aria-hidden="true" />
                <span>
                  <strong>{method}</strong> admite ~{chamberMax} ml en cámara. Prepara concentrado y agrega <strong>+{bypassMl} ml de bypass</strong> al final.
                </span>
              </div>
            )}
          </div>
        );
      })()}

      {/* 3. Bento Grid: Parámetros Clave (Dosis, Ratio/Out, Temp, Tiempo) */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
        gap: '8px'
      }}>
        {/* Widget 1: Dosis Café */}
        <div className="barista-card-subtle" style={{ padding: '10px 10px 8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', fontWeight: '700' }}>
            <span>Dosis Café</span>
            <Scale size={14} />
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'center', minHeight: '32px' }}>
            <input aria-label="Dosis de café (g)"
              type="number"
              inputMode="decimal"
              step="0.5"
              value={doseInG}
              onChange={(e) => setDoseInG(parseFloat(e.target.value) || 0)}
              className="barista-metric-val"
              style={{ width: '64px', height: '32px', textAlign: 'center', fontSize: '21px', border: 'none', background: 'transparent', padding: 0 }}
            />
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: '600', marginLeft: '2px' }}>g</span>
          </div>
          <div className="bt-stepper-pill">
            <button
              type="button"
              onClick={() => {
                const cur = parseFloat(doseInG) || 20;
                setDoseInG(Math.max(5, parseFloat((cur - 0.5).toFixed(1))));
              }}
              aria-label="Menos dosis"
            >
              −
            </button>
            <button
              type="button"
              onClick={() => {
                const cur = parseFloat(doseInG) || 20;
                setDoseInG(Math.min(50, parseFloat((cur + 0.5).toFixed(1))));
              }}
              aria-label="Más dosis"
            >
              +
            </button>
          </div>
          {doseAdjustmentFeedback && (
            <div style={{ fontSize: '11px', color: 'var(--accent-honey)', fontWeight: '600', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textAlign: 'center' }}>
              {doseAdjustmentFeedback}
            </div>
          )}
        </div>

        {/* Widget 2: Ratio o Dosis Salida (Espresso) */}
        {isEspresso ? (
          <div className="barista-card-subtle" style={{ padding: '10px 10px 8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', fontWeight: '700' }}>
              <span>Output Taza</span>
              <Gauge size={14} />
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'center', minHeight: '32px' }}>
              <input aria-label="Bebida en taza (g)"
                type="number"
                inputMode="decimal"
                value={doseOutG}
                onChange={(e) => setDoseOutG(parseFloat(e.target.value) || 0)}
                className="barista-metric-val"
                style={{ width: '64px', height: '32px', textAlign: 'center', fontSize: '21px', border: 'none', background: 'transparent', padding: 0 }}
              />
              <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: '600', marginLeft: '2px' }}>g</span>
            </div>
            <div className="bt-stepper-pill">
              <button
                type="button"
                onClick={() => {
                  const cur = parseFloat(doseOutG) || 36;
                  setDoseOutG(Math.max(10, parseFloat((cur - 1).toFixed(1))));
                }}
                aria-label="Menos output"
              >
                −
              </button>
              <button
                type="button"
                onClick={() => {
                  const cur = parseFloat(doseOutG) || 36;
                  setDoseOutG(Math.min(100, parseFloat((cur + 1).toFixed(1))));
                }}
                aria-label="Más output"
              >
                +
              </button>
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-secondary)', textAlign: 'center', fontFamily: 'var(--font-metric)', whiteSpace: 'nowrap' }}>
              {(() => {
                const safeIn = parseFloat(doseInG);
                const safeOut = parseFloat(doseOutG);
                const ratio = Number.isFinite(safeIn) && safeIn > 0 && Number.isFinite(safeOut) ? (safeOut / safeIn) : 2;
                return `Ratio ~1:${ratio.toFixed(1)}`;
              })()}
            </div>
          </div>
        ) : (
          <div className="barista-card-subtle" style={{ padding: '10px 10px 8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', fontWeight: '700' }}>
              <span>Ratio 1:</span>
              <Gauge size={14} />
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'center', minHeight: '32px' }}>
              <span style={{ fontSize: '13px', color: 'var(--text-secondary)', fontWeight: '600', marginRight: '1px' }}>1:</span>
              <input aria-label="Ratio"
                type="number"
                inputMode="decimal"
                step="0.5"
                value={ratioVal}
                onChange={(e) => setRatioVal(parseFloat(e.target.value) || 0)}
                className="barista-metric-val"
                style={{ width: '60px', height: '32px', textAlign: 'center', fontSize: '21px', border: 'none', background: 'transparent', padding: 0 }}
              />
            </div>
            <div className="bt-stepper-pill">
              <button
                type="button"
                onClick={() => {
                  const cur = parseFloat(ratioVal) || 15;
                  setRatioVal(Math.max(8, parseFloat((cur - 0.5).toFixed(1))));
                }}
                aria-label="Menos ratio"
              >
                −
              </button>
              <button
                type="button"
                onClick={() => {
                  const cur = parseFloat(ratioVal) || 15;
                  setRatioVal(Math.min(25, parseFloat((cur + 0.5).toFixed(1))));
                }}
                aria-label="Más ratio"
              >
                +
              </button>
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-secondary)', textAlign: 'center', fontFamily: 'var(--font-metric)', whiteSpace: 'nowrap' }}>
              ~{(() => {
                const safeIn = parseFloat(doseInG);
                const safeRatio = parseFloat(ratioVal);
                return Number.isFinite(safeIn) && Number.isFinite(safeRatio) ? Math.round(safeIn * safeRatio) : 0;
              })()}g agua
            </div>
          </div>
        )}

        {/* Widget 3: Temperatura de Agua */}
        <div className="barista-card-subtle" style={{ padding: '10px 10px 8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', fontWeight: '700' }}>
            <span>Temp Agua</span>
            <Thermometer size={14} />
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'center', minHeight: '32px' }}>
            <input aria-label="Temperatura del agua (°C)"
              type="number"
              inputMode="decimal"
              value={waterTemp}
              onChange={(e) => setWaterTemp(parseInt(e.target.value) || 93)}
              className="barista-metric-val"
              style={{ width: '56px', height: '32px', textAlign: 'center', fontSize: '21px', border: 'none', background: 'transparent', padding: 0 }}
            />
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: '600', marginLeft: '1px' }}>°C</span>
          </div>
          <div className="bt-stepper-pill">
            <button
              type="button"
              onClick={() => {
                const cur = parseInt(waterTemp) || 93;
                setWaterTemp(Math.max(70, cur - 1));
              }}
              aria-label="Menos temperatura"
            >
              −
            </button>
            <button
              type="button"
              onClick={() => {
                const cur = parseInt(waterTemp) || 93;
                setWaterTemp(Math.min(100, cur + 1));
              }}
              aria-label="Más temperatura"
            >
              +
            </button>
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-secondary)', textAlign: 'center', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {waterTemp >= 95 ? 'Alta Extracción' : waterTemp <= 90 ? 'Baja Turbulencia' : 'Balance'}
          </div>
        </div>

        {/* Widget 4: Tiempo Estimado */}
        <div className="barista-card-subtle" style={{ padding: '10px 10px 8px', display: 'flex', flexDirection: 'column', gap: '6px', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', fontWeight: '700' }}>
            <span>Tiempo</span>
            <Clock size={14} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1 }}>
            <input aria-label="Tiempo de extracción"
              type="text"
              value={brewTime}
              onChange={(e) => setBrewTime(e.target.value)}
              placeholder="3:30 min"
              className="barista-metric-val"
              style={{ width: '100%', textAlign: 'center', fontSize: '19px', border: 'none', background: 'transparent', padding: 0 }}
            />
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-secondary)', textAlign: 'center', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {isPulsar ? '3:30 - 3:45 min' : 'Objetivo'}
          </div>
        </div>
      </div>
    </div>
  );
}
