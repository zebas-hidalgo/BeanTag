import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Play, Trash2, Edit3, X, ArrowRight, Snowflake } from 'lucide-react';
import { getRoast, roastStyle } from '../../utils/roast';

function useEscapeClose(isOpen, onClose) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);
}

function ModalPortal({ children }) {
  if (typeof document === 'undefined') return null;
  return createPortal(children, document.body);
}

export function NewRackModal({ handleCreateRack, newRackName, setNewRackName, setShowCreateModal, showCreateModal }) {
  useEscapeClose(showCreateModal, () => setShowCreateModal(false));
  if (!showCreateModal) return null;

  return (
    <ModalPortal>
      <div
        className="bt-modal-backdrop"
        onClick={(e) => { if (e.target === e.currentTarget) setShowCreateModal(false); }}
      >
        <div role="dialog" aria-modal="true" aria-labelledby="bt-new-rack-title" className="bt-modal-sheet soft-fade-in">
          <div className="bt-modal-head">
            <div>
              <h3 id="bt-new-rack-title" className="bt-modal-title">Nuevo portatubos</h3>
              <p className="bt-modal-sub">Soporte de 6 ranuras monodosis (2×3)</p>
            </div>
            <button
              aria-label="Cerrar"
              type="button"
              className="bt-modal-close"
              onClick={() => setShowCreateModal(false)}
            >
              <X size={16} />
            </button>
          </div>

          <form onSubmit={handleCreateRack} className="bt-modal-body">
            <div>
              <label
                htmlFor="bt-tuberacksview-1"
                style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--ink-muted)', marginBottom: '6px' }}
              >
                Nombre o ubicación
              </label>
              <input
                id="bt-tuberacksview-1"
                aria-label="Nombre o ubicación"
                type="text"
                autoFocus
                className="candy-input"
                placeholder="Ej. Barra Filtrados, Congelador A..."
                value={newRackName}
                onChange={(e) => setNewRackName(e.target.value)}
                style={{ width: '100%', minHeight: '44px', fontSize: '16px', margin: 0, boxSizing: 'border-box' }}
              />
              <p style={{ margin: '7px 0 0', fontSize: '12px', color: 'var(--ink-muted)', lineHeight: 1.4 }}>
                Tip: incluye “Congelador” o “Cava” en el nombre para marcar sus tubos como congelados.
              </p>
            </div>

            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="barista-btn-secondary"
                onClick={() => setShowCreateModal(false)}
                style={{ minHeight: '44px', padding: '0 16px', margin: 0 }}
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!newRackName.trim()}
                className="barista-btn-primary"
                style={{ minHeight: '44px', padding: '0 18px', margin: 0, opacity: newRackName.trim() ? 1 : 0.5 }}
              >
                Crear portatubos
              </button>
            </div>
          </form>
        </div>
      </div>
    </ModalPortal>
  );
}

export function RenameRackModal({ editingRack, handleRenameRack, setEditingRack }) {
  useEscapeClose(Boolean(editingRack), () => setEditingRack(null));
  if (!editingRack) return null;

  return (
    <ModalPortal>
      <div
        className="bt-modal-backdrop"
        onClick={(e) => { if (e.target === e.currentTarget) setEditingRack(null); }}
      >
        <div role="dialog" aria-modal="true" aria-labelledby="bt-rename-rack-title" className="bt-modal-sheet soft-fade-in">
          <div className="bt-modal-head">
            <h3 id="bt-rename-rack-title" className="bt-modal-title">Renombrar portatubos</h3>
            <button
              aria-label="Cerrar"
              type="button"
              className="bt-modal-close"
              onClick={() => setEditingRack(null)}
            >
              <X size={16} />
            </button>
          </div>

          <form onSubmit={handleRenameRack} className="bt-modal-body">
            <input
              type="text"
              autoFocus
              aria-label="Nuevo nombre del portatubos"
              className="candy-input"
              value={editingRack.name}
              onChange={(e) => setEditingRack({ ...editingRack, name: e.target.value })}
              style={{ width: '100%', minHeight: '44px', fontSize: '16px', margin: 0, boxSizing: 'border-box' }}
            />
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="barista-btn-secondary"
                onClick={() => setEditingRack(null)}
                style={{ minHeight: '44px', padding: '0 16px', margin: 0 }}
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!editingRack.name.trim()}
                className="barista-btn-primary"
                style={{ minHeight: '44px', padding: '0 18px', margin: 0, opacity: editingRack.name.trim() ? 1 : 0.5 }}
              >
                Guardar
              </button>
            </div>
          </form>
        </div>
      </div>
    </ModalPortal>
  );
}

export function TubeActionsModal({ actionTarget, batches, handleClearSlot, handleConsumeTube, onSelectBatch, setActionTarget }) {
  useEscapeClose(Boolean(actionTarget), () => setActionTarget(null));
  if (!actionTarget) return null;

  const { rack, slot, batch } = actionTarget;
  const fullBatch = (batches || []).find(b => b.id === slot.batch_id) || batch;
  const roastLevel = slot.roast_level || slot.roast || fullBatch?.roast_level || fullBatch?.roast || '';
  const roast = getRoast(roastLevel);
  const rackNameLower = (rack.name || '').toLowerCase();
  const isRackFrozen = rackNameLower.includes('cava') || rackNameLower.includes('congelador') || rackNameLower.includes('freezer');
  const freezeDate = slot.freeze_date || slot.frozen_date || fullBatch?.freeze_date || fullBatch?.frozen_date || null;
  const isFrozen = Boolean((freezeDate && String(freezeDate).trim()) || isRackFrozen);

  const rawDose = slot.dose_weight || fullBatch?.dose_weight || '18.5';
  const doseText = typeof rawDose === 'number'
    ? `${rawDose} g`
    : (String(rawDose).toLowerCase().endsWith('g') ? rawDose : `${rawDose} g`);
  const remainingStock = slot.remaining_doses !== undefined
    ? slot.remaining_doses
    : (fullBatch?.remaining_doses ?? '—');

  return (
    <ModalPortal>
      <div
        className="bt-modal-backdrop"
        onClick={(e) => { if (e.target === e.currentTarget) setActionTarget(null); }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="bt-tube-action-title"
          className="bt-modal-sheet soft-fade-in"
          style={roastStyle(roastLevel)}
        >
          {/* Roast / Cryo accent bar matching BatchHeaderCard */}
          <div style={{ height: '4px', width: '100%', background: isFrozen ? 'var(--cryo)' : 'var(--roast)' }} aria-hidden="true" />

          {/* Header */}
          <div className="bt-modal-head">
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '4px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, fontFamily: 'var(--font-data)', color: 'var(--accent-text)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Tubo #{String(slot.position).padStart(2, '0')} · {rack.name}
                </span>
                {isFrozen && (
                  <span className="bt-rack-cryo-chip">
                    <Snowflake size={10} aria-hidden="true" />
                    Congelado
                  </span>
                )}
              </div>
              <h3 id="bt-tube-action-title" className="bt-modal-title">
                {slot.batch_name || fullBatch?.name || 'Café Especialidad'}
              </h3>
            </div>
            <button
              aria-label="Cerrar"
              type="button"
              className="bt-modal-close"
              onClick={() => setActionTarget(null)}
            >
              <X size={16} />
            </button>
          </div>

          {/* Body: V6 Spec Grid + Action Hierarchy */}
          <div className="bt-modal-body">
            <dl className="bt-spec-grid">
              <div className="bt-spec-cell">
                <dt className="bt-spec-k">Tostador</dt>
                <dd className="bt-spec-v">{slot.roaster || fullBatch?.roaster || 'Especialidad'}</dd>
              </div>
              <div className="bt-spec-cell">
                <dt className="bt-spec-k">Origen · Tueste</dt>
                <dd className="bt-spec-v">
                  {[slot.origin || fullBatch?.origin, roast.label].filter(Boolean).join(' · ')}
                </dd>
              </div>
              <div className="bt-spec-cell">
                <dt className="bt-spec-k">Dosis tubo</dt>
                <dd className="bt-spec-v" style={{ fontFamily: 'var(--font-data)', fontVariantNumeric: 'tabular-nums' }}>
                  {doseText}
                </dd>
              </div>
              <div className="bt-spec-cell">
                <dt className="bt-spec-k">Stock en lote</dt>
                <dd className="bt-spec-v" style={{ fontFamily: 'var(--font-data)', fontVariantNumeric: 'tabular-nums', color: 'var(--accent-text)' }}>
                  {remainingStock} {remainingStock === 1 ? 'tubo' : 'tubos'}
                </dd>
              </div>
            </dl>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <button
                type="button"
                className="barista-btn-primary"
                onClick={() => handleConsumeTube(rack, slot, { autoStart: true })}
                style={{ width: '100%', minHeight: '48px', fontSize: '14.5px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', margin: 0 }}
              >
                <Play size={16} fill="currentColor" />
                <span>Preparar con cronómetro</span>
              </button>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <button
                  type="button"
                  className="barista-btn-secondary"
                  onClick={() => handleConsumeTube(rack, slot, { autoStart: false })}
                  style={{ minHeight: '44px', fontSize: '12.5px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', margin: 0 }}
                >
                  <Edit3 size={14} />
                  <span>Ajustar (-1)</span>
                </button>

                <button
                  type="button"
                  className="barista-btn-secondary"
                  onClick={() => {
                    if (onSelectBatch && fullBatch) onSelectBatch(fullBatch);
                    setActionTarget(null);
                  }}
                  style={{ minHeight: '44px', fontSize: '12.5px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', margin: 0 }}
                >
                  <ArrowRight size={14} />
                  <span>Ver ficha</span>
                </button>
              </div>

              <button
                type="button"
                className="barista-btn-ghost"
                onClick={async () => {
                  await handleClearSlot(rack.id, slot.position);
                  setActionTarget(null);
                }}
                style={{
                  width: '100%',
                  minHeight: '40px',
                  fontSize: '12px',
                  color: 'var(--bad)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  marginTop: '2px'
                }}
              >
                <Trash2 size={14} />
                <span>Vaciar ranura (sin descontar stock)</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
