import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { X, Check, Plus, Sparkles, Snowflake, Trash2, FlaskConical, Loader2 } from 'lucide-react';
import { apiUrl } from '../utils/api';
import { roastStyle } from '../utils/roast';
import { isFrozenRackName } from '../utils/rackLocation';

const BACK_ROW = [4, 5, 6];
const FRONT_ROW = [1, 2, 3];
const FILL_ORDER = [1, 2, 3, 4, 5, 6]; // Front row first, then back row

function slotKey(rackId, pos) {
  return `${rackId}::${pos}`;
}

export default function BatchRackAssignModal({
  isOpen,
  onClose,
  batch,
  onSaved,
  showToast
}) {
  const [racks, setRacks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeRackId, setActiveRackId] = useState(null);
  const [selectedKeys, setSelectedKeys] = useState(() => new Set());
  const [quickRackName, setQuickRackName] = useState('');
  const [creatingRack, setCreatingRack] = useState(false);

  const getAuthHeaders = () => {
    const token = localStorage.getItem('beantag-token');
    return token
      ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
      : { 'Content-Type': 'application/json' };
  };

  const loadRacks = useCallback(async () => {
    if (!batch?.id) return;
    try {
      setLoading(true);
      const res = await fetch(apiUrl('api/racks'), { headers: getAuthHeaders() });
      const data = await res.json();
      const list = Array.isArray(data) ? data : [];
      setRacks(list);

      // Initialize selected keys with slots currently holding this batch
      const initial = new Set();
      let firstRackWithBatch = null;
      for (const r of list) {
        for (const s of (r.slots || [])) {
          if (s.batch_id === batch.id) {
            initial.add(slotKey(r.id, s.position));
            if (!firstRackWithBatch) firstRackWithBatch = r.id;
          }
        }
      }
      setSelectedKeys(initial);
      setActiveRackId((prev) => {
        if (prev && list.some(r => r.id === prev)) return prev;
        if (firstRackWithBatch) return firstRackWithBatch;
        // Prefer first non-frozen rack with free slots
        const barWithFree = list.find(r => !isFrozenRackName(r.name) && (r.slots || []).some(s => !s.batch_id));
        return barWithFree?.id || list[0]?.id || null;
      });
    } catch (err) {
      if (showToast) showToast('No se pudieron cargar los portatubos.', { type: 'error' });
    } finally {
      setLoading(false);
    }
  }, [batch?.id]);

  useEffect(() => {
    if (isOpen && batch?.id) {
      loadRacks();
    }
  }, [isOpen, batch?.id, loadRacks]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, saving, onClose]);

  const maxDoses = Math.max(0, parseInt(batch?.remaining_doses, 10) || 0);
  const selectedCount = selectedKeys.size;
  const remainingUnplaced = Math.max(0, maxDoses - selectedCount);

  const activeRack = useMemo(
    () => racks.find(r => r.id === activeRackId) || racks[0] || null,
    [racks, activeRackId]
  );

  // Count how many free slots exist in activeRack that can be auto-filled right now
  const activeRackFillablePositions = useMemo(() => {
    if (!activeRack) return [];
    const slotByPos = new Map((activeRack.slots || []).map(s => [s.position, s]));
    const free = [];
    for (const pos of FILL_ORDER) {
      const s = slotByPos.get(pos);
      const key = slotKey(activeRack.id, pos);
      const takenByOther = Boolean(s && s.batch_id && s.batch_id !== batch?.id);
      if (!takenByOther && !selectedKeys.has(key)) {
        free.push(pos);
      }
    }
    return free;
  }, [activeRack, batch?.id, selectedKeys]);

  const autoFillCount = Math.min(remainingUnplaced, activeRackFillablePositions.length);

  if (!isOpen || !batch || typeof document === 'undefined') return null;

  const toggleSlot = (rackId, pos, takenByOther) => {
    if (takenByOther || saving) return;
    const key = slotKey(rackId, pos);
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
        return next;
      }
      if (next.size >= maxDoses) {
        if (showToast) {
          showToast(`Solo tienes ${maxDoses} ${maxDoses === 1 ? 'tubo' : 'tubos'} en stock para este café.`, { type: 'info', duration: 2500 });
        }
        return prev;
      }
      next.add(key);
      return next;
    });
  };

  const handleAutoFillRack = () => {
    if (!activeRack || autoFillCount <= 0) return;
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      for (const pos of activeRackFillablePositions.slice(0, autoFillCount)) {
        if (next.size >= maxDoses) break;
        next.add(slotKey(activeRack.id, pos));
      }
      return next;
    });
  };

  const handleClearAll = () => {
    setSelectedKeys(new Set());
  };

  const handleCreateQuickRack = async (e) => {
    e.preventDefault();
    const name = quickRackName.trim() || 'Barra Principal';
    setCreatingRack(true);
    try {
      const res = await fetch(apiUrl('api/racks'), {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ name })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo crear el portatubos');
      setRacks(prev => [...prev, data.rack]);
      setActiveRackId(data.rack.id);
      setQuickRackName('');
      if (showToast) showToast(`Portatubos "${data.rack.name}" creado.`, { type: 'success' });
    } catch (err) {
      if (showToast) showToast(err.message, { type: 'error' });
    } finally {
      setCreatingRack(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const slots = Array.from(selectedKeys).map((k) => {
        const [rack_id, posStr] = k.split('::');
        return { rack_id, position: parseInt(posStr, 10) };
      });
      const res = await fetch(apiUrl(`api/batches/${encodeURIComponent(batch.id)}/rack-slots`), {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ slots })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo guardar la ubicación.');
      if (onSaved) onSaved(data.rack_slots || []);
      if (showToast) {
        showToast(
          slots.length > 0
            ? `${slots.length} ${slots.length === 1 ? 'tubo ubicado' : 'tubos ubicados'} en portatubos.`
            : 'Tubos liberados de los portatubos.',
          { type: 'success', duration: 2800 }
        );
      }
      onClose();
    } catch (err) {
      if (showToast) showToast(err.message, { type: 'error', duration: 3500 });
    } finally {
      setSaving(false);
    }
  };

  const renderSlotCell = (rack, pos) => {
    const slot = (rack.slots || []).find(s => s.position === pos);
    const key = slotKey(rack.id, pos);
    const isPicked = selectedKeys.has(key);
    const takenByOther = Boolean(slot && slot.batch_id && slot.batch_id !== batch.id);
    const posLabel = String(pos).padStart(2, '0');
    const isFrozen = isFrozenRackName(rack.name);

    return (
      <button
        key={pos}
        type="button"
        disabled={takenByOther || saving}
        onClick={() => toggleSlot(rack.id, pos, takenByOther)}
        className={`bt-map-slot${isPicked ? ' is-picked' : ''}${takenByOther ? ' is-other' : ''}${isFrozen && isPicked ? ' is-frozen' : ''}`}
        aria-pressed={isPicked}
        aria-label={
          takenByOther
            ? `Tubo ${posLabel} ocupado por ${slot.batch_name || 'otro café'}`
            : isPicked
              ? `Tubo ${posLabel} seleccionado para ${batch.name}`
              : `Tubo ${posLabel} libre`
        }
      >
        <span className="bt-map-slot-pos">{posLabel}</span>
        {isPicked ? (
          <span className="bt-map-slot-badge is-picked">
            <Check size={14} strokeWidth={3} />
          </span>
        ) : takenByOther ? (
          <span className="bt-map-slot-other" title={slot.batch_name || 'Ocupado'}>
            {slot.batch_name || 'Otro café'}
          </span>
        ) : (
          <span className="bt-map-slot-badge is-free">
            <Plus size={14} strokeWidth={2.2} />
          </span>
        )}
      </button>
    );
  };

  return createPortal(
    <div
      className="bt-modal-backdrop"
      onClick={(e) => { if (e.target === e.currentTarget && !saving) onClose(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bt-batch-rack-assign-title"
        className="bt-modal-sheet soft-fade-in"
        style={roastStyle(batch.roast_level)}
      >
        {/* Top roast bar */}
        <div style={{ height: '4px', width: '100%', background: 'var(--roast)' }} aria-hidden="true" />

        {/* Header */}
        <div className="bt-modal-head">
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '3px' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, fontFamily: 'var(--font-data)', color: 'var(--accent-text)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Ubicar en portatubos
              </span>
              <span className="bt-rack-tab-count">
                {selectedCount} / {maxDoses} tubos
              </span>
            </div>
            <h3 id="bt-batch-rack-assign-title" className="bt-modal-title">
              {batch.name}
            </h3>
            <p className="bt-modal-sub">
              Toca las ranuras libres para ubicar varios tubos a la vez.
            </p>
          </div>

          <button
            type="button"
            className="bt-modal-close"
            onClick={onClose}
            disabled={saving}
            aria-label="Cerrar"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="bt-modal-body">
          {loading ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '28px 0', color: 'var(--ink-muted)', fontSize: '13px' }}>
              <Loader2 size={16} className="spin" />
              <span>Cargando portatubos…</span>
            </div>
          ) : racks.length === 0 ? (
            <form onSubmit={handleCreateQuickRack} style={{ display: 'flex', flexDirection: 'column', gap: '10px', textAlign: 'center', padding: '8px 0' }}>
              <div className="bt-racks-empty-icon" style={{ margin: '0 auto' }}>
                <FlaskConical size={22} />
              </div>
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--ink-muted)' }}>
                Aún no tienes ningún portatubos. Crea tu primer soporte (2×3) aquí mismo:
              </p>
              <input
                type="text"
                className="candy-input"
                placeholder="Ej. Barra Principal o Congelador"
                value={quickRackName}
                onChange={(e) => setQuickRackName(e.target.value)}
                style={{ width: '100%', minHeight: '44px', fontSize: '16px', margin: 0, boxSizing: 'border-box' }}
              />
              <button
                type="submit"
                disabled={creatingRack}
                className="barista-btn-primary"
                style={{ width: '100%', minHeight: '44px', margin: 0 }}
              >
                {creatingRack ? 'Creando…' : 'Crear portatubos'}
              </button>
            </form>
          ) : (
            <>
              {/* Rack tabs if multiple racks */}
              {racks.length > 1 && (
                <div className="bt-racks-tabs" role="tablist" aria-label="Elegir portatubos">
                  {racks.map((r) => {
                    const isActive = activeRack?.id === r.id;
                    const countInThisRack = FILL_ORDER.filter(p => selectedKeys.has(slotKey(r.id, p))).length;
                    const frozen = isFrozenRackName(r.name);
                    return (
                      <button
                        key={r.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        className={`bt-rack-tab${isActive ? ' is-active' : ''}`}
                        onClick={() => setActiveRackId(r.id)}
                      >
                        {frozen && <Snowflake size={12} aria-hidden="true" />}
                        <span>{r.name}</span>
                        {countInThisRack > 0 && (
                          <span className="bt-rack-tab-count">{countInThisRack}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Active 2x3 Interactive Tray */}
              {activeRack && (
                <div className="bt-rack-tray">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', padding: '0 2px' }}>
                    <span style={{ font: '700 13px/1.2 var(--font-display)', color: 'var(--ink)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                      {isFrozenRackName(activeRack.name) && <Snowflake size={12} color="var(--cryo)" aria-hidden="true" />}
                      {activeRack.name}
                    </span>
                    <span style={{ font: '600 11px/1 var(--font-data)', color: 'var(--ink-muted)' }}>
                      {activeRackFillablePositions.length} {activeRackFillablePositions.length === 1 ? 'libre' : 'libres'}
                    </span>
                  </div>

                  <div className="bt-rack-row-block">
                    <div className="bt-rack-row-label">
                      <span>Fila atrás</span>
                      <span>04 – 06</span>
                    </div>
                    <div className="bt-rack-row">
                      {BACK_ROW.map(pos => renderSlotCell(activeRack, pos))}
                    </div>
                  </div>

                  <div className="bt-rack-row-block">
                    <div className="bt-rack-row-label">
                      <span>Fila frente</span>
                      <span>01 – 03</span>
                    </div>
                    <div className="bt-rack-row">
                      {FRONT_ROW.map(pos => renderSlotCell(activeRack, pos))}
                    </div>
                  </div>
                </div>
              )}

              {/* Quick Smart Actions */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                {autoFillCount > 0 ? (
                  <button
                    type="button"
                    className="barista-btn-secondary"
                    onClick={handleAutoFillRack}
                    style={{ minHeight: '38px', padding: '0 14px', fontSize: '12.5px', display: 'inline-flex', alignItems: 'center', gap: '6px', margin: 0 }}
                  >
                    <Sparkles size={14} />
                    <span>Autocompletar ({autoFillCount})</span>
                  </button>
                ) : (
                  <span style={{ fontSize: '12px', color: 'var(--ink-muted)' }}>
                    {remainingUnplaced === 0 ? 'Todos tus tubos están ubicados.' : 'Sin ranuras libres en este soporte.'}
                  </span>
                )}

                {selectedCount > 0 && (
                  <button
                    type="button"
                    className="barista-btn-ghost"
                    onClick={handleClearAll}
                    style={{ minHeight: '36px', padding: '0 10px', fontSize: '12px', color: 'var(--bad)', display: 'inline-flex', alignItems: 'center', gap: '5px', margin: 0 }}
                  >
                    <Trash2 size={13} />
                    <span>Quitar todos</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        {racks.length > 0 && (
          <div className="bt-modal-foot">
            <button
              type="button"
              className="barista-btn-primary"
              disabled={saving}
              onClick={handleSave}
              style={{ width: '100%', minHeight: '46px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '7px', margin: 0 }}
            >
              {saving ? <Loader2 size={16} className="spin" /> : <Check size={16} />}
              <span>
                {saving
                  ? 'Guardando ubicación…'
                  : `Guardar ubicación (${selectedCount} ${selectedCount === 1 ? 'tubo' : 'tubos'})`}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
