import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Search, Check, Coffee, Trash2 } from 'lucide-react';
import { getRoast, roastStyle } from '../utils/roast';

export default function SlotAssignModal({
  isOpen,
  onClose,
  rack,
  position,
  batches,
  racks = [],
  onAssignSlot,
  onFillRack,
  onClearSlot,
  showToast
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedBatchId, setSelectedBatchId] = useState(null);
  const [assignCount, setAssignCount] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && !isSubmitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen || !rack || typeof document === 'undefined') return null;

  const currentSlot = rack.slots ? rack.slots.find(s => s.position === position) : null;
  const isCurrentlyOccupied = Boolean(currentSlot && currentSlot.batch_id);

  // Calculate how many tubes of a batch are assigned across all racks
  const getAssignedCountInAllRacks = (batchId) => {
    if (!racks || !Array.isArray(racks)) return 0;
    return racks.reduce((acc, r) => {
      if (!r.slots || !Array.isArray(r.slots)) return acc;
      return acc + r.slots.filter(s => s.batch_id === batchId).length;
    }, 0);
  };

  const getAvailableForAssignment = (batch) => {
    if (!batch) return 0;
    const assignedCount = getAssignedCountInAllRacks(batch.id);
    const isCurrentSlotThisBatch = currentSlot && currentSlot.batch_id === batch.id;
    return Math.max(0, (batch.remaining_doses || 0) - assignedCount + (isCurrentSlotThisBatch ? 1 : 0));
  };

  // Filter batches: only coffees in tube mode with unassigned stock available
  const availableBatches = (batches || []).filter(batch => {
    if (!batch || batch.storage_type === 'bag' || (batch.remaining_doses || 0) <= 0) return false;
    return getAvailableForAssignment(batch) > 0;
  });

  const filteredBatches = availableBatches
    .filter(batch => {
      if (!searchTerm.trim()) return true;
      const term = searchTerm.toLowerCase();
      return (
        (batch.name && batch.name.toLowerCase().includes(term)) ||
        (batch.roaster && batch.roaster.toLowerCase().includes(term)) ||
        (batch.origin && batch.origin.toLowerCase().includes(term)) ||
        (batch.variety && batch.variety.toLowerCase().includes(term))
      );
    })
    .sort((a, b) => {
      const availA = getAvailableForAssignment(a);
      const availB = getAvailableForAssignment(b);
      if (availA > 0 && availB <= 0) return -1;
      if (availA <= 0 && availB > 0) return 1;
      return (a.name || '').localeCompare(b.name || '');
    });

  const emptySlotsCount = rack.slots ? rack.slots.filter(s => !s.batch_id).length : 0;
  const selectedBatch = (batches || []).find(b => b.id === selectedBatchId) || null;
  const selectedAvailable = selectedBatch ? getAvailableForAssignment(selectedBatch) : 0;
  const fillableCount = Math.min(emptySlotsCount, selectedAvailable);
  const effectiveCount = Math.max(1, Math.min(assignCount, Math.max(1, fillableCount)));

  const handleConfirmAssign = async () => {
    if (!selectedBatchId) return;
    setIsSubmitting(true);
    try {
      if (effectiveCount > 1 && onFillRack) {
        await onFillRack(selectedBatchId, effectiveCount, position);
      } else {
        await onAssignSlot(selectedBatchId);
      }
      onClose();
    } catch (err) {
      if (showToast) showToast('Error al asignar el tubo: ' + err.message, { type: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClear = async () => {
    if (!onClearSlot) return;
    setIsSubmitting(true);
    try {
      await onClearSlot();
      onClose();
    } catch (err) {
      if (showToast) showToast('Error al vaciar el tubo: ' + err.message, { type: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="bt-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="slot-assign-title"
        className="bt-modal-sheet soft-fade-in"
      >
        {/* Header */}
        <div className="bt-modal-head">
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h2 id="slot-assign-title" className="bt-modal-title">
                Tubo #{String(position).padStart(2, '0')}
              </h2>
              <span className="bt-rack-tab-count">{rack.name}</span>
            </div>
            <p className="bt-modal-sub">
              {isCurrentlyOccupied
                ? `Contiene: ${currentSlot.batch_name || 'Lote de café'}`
                : 'Elige un lote y cuántos tubos quieres ubicar en este soporte.'}
            </p>
          </div>

          <button
            type="button"
            className="bt-modal-close"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Cerrar modal"
          >
            <X size={16} />
          </button>
        </div>

        {/* Search Input (Full-Pill matching Inventory) */}
        <div style={{ padding: '12px 18px 0' }}>
          <div style={{ position: 'relative' }}>
            <Search
              size={15}
              style={{
                position: 'absolute',
                left: '14px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--ink-muted)',
                pointerEvents: 'none'
              }}
            />
            <input
              aria-label="Buscar por café, tostador u origen"
              type="text"
              className="candy-input"
              placeholder="Buscar café, tostador u origen..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                margin: 0,
                minHeight: '42px',
                padding: searchTerm ? '0 38px 0 38px' : '0 14px 0 38px',
                borderRadius: 'var(--r-pill)',
                background: 'var(--fill)',
                fontSize: '16px'
              }}
            />
            {searchTerm && (
              <button
                aria-label="Limpiar búsqueda"
                type="button"
                onClick={() => setSearchTerm('')}
                style={{
                  position: 'absolute',
                  right: '6px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  width: '30px',
                  height: '30px',
                  borderRadius: '50%',
                  border: 0,
                  background: 'var(--surface)',
                  color: 'var(--ink-muted)',
                  display: 'inline-grid',
                  placeItems: 'center',
                  cursor: 'pointer'
                }}
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        {/* Coffee List */}
        <div className="bt-modal-body" style={{ maxHeight: '340px', gap: '8px', paddingTop: '12px' }}>
          {filteredBatches.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '28px 12px', color: 'var(--ink-muted)' }}>
              <Coffee size={28} style={{ margin: '0 auto 8px', opacity: 0.45 }} />
              <p style={{ margin: 0, fontSize: '14px', fontWeight: 600, color: 'var(--ink)' }}>
                Sin lotes disponibles en tubos
              </p>
              <p style={{ margin: '4px 0 0', fontSize: '12px', lineHeight: 1.4 }}>
                Registra un lote en formato tubos o libera tubos de otro portatubos.
              </p>
            </div>
          ) : (
            filteredBatches.map((batch) => {
              const isSelected = selectedBatchId === batch.id;
              const assignedInRacks = getAssignedCountInAllRacks(batch.id);
              const isCurrentSlotThisBatch = currentSlot && currentSlot.batch_id === batch.id;
              const availableToAssign = Math.max(
                0,
                (batch.remaining_doses || 0) - assignedInRacks + (isCurrentSlotThisBatch ? 1 : 0)
              );
              const isOutOfStock = availableToAssign <= 0;
              const roast = getRoast(batch.roast_level);

              const selectThisBatch = () => {
                if (isSubmitting) return;
                if (isOutOfStock) {
                  if (showToast) {
                    showToast(`Todas las dosis de "${batch.name}" (${assignedInRacks}) ya están en tus portatubos.`, { type: 'info' });
                  }
                  return;
                }
                setSelectedBatchId(batch.id);
                setAssignCount(1);
              };

              return (
                <div
                  key={batch.id}
                  role="button"
                  tabIndex={0}
                  className={`bt-assign-row${isSelected ? ' is-selected' : ''}${isOutOfStock ? ' is-disabled' : ''}`}
                  style={roastStyle(batch.roast_level)}
                  onClick={selectThisBatch}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      selectThisBatch();
                    }
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span className="bt-roast-dot" aria-hidden="true" />
                      <span style={{
                        font: '600 14px/1.2 var(--font-display)',
                        color: 'var(--ink)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}>
                        {batch.name}
                      </span>
                    </div>
                    <div style={{
                      marginTop: '3px',
                      fontSize: '12px',
                      color: 'var(--ink-muted)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }}>
                      {[roast.label, batch.origin || batch.roaster, batch.process].filter(Boolean).join(' · ')}
                    </div>
                  </div>

                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <span style={{
                      display: 'block',
                      font: '700 12px/1.2 var(--font-data)',
                      fontVariantNumeric: 'tabular-nums',
                      color: isOutOfStock ? 'var(--bad)' : 'var(--accent-text)'
                    }}>
                      {availableToAssign} {availableToAssign === 1 ? 'libre' : 'libres'}
                    </span>
                    <span style={{
                      display: 'block',
                      font: '500 11px/1.2 var(--font-data)',
                      fontVariantNumeric: 'tabular-nums',
                      color: 'var(--ink-muted)'
                    }}>
                      {batch.dose_weight || '18g'} · {batch.remaining_doses || 0} stock
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Actions with Exact Quantity Picker */}
        <div className="bt-modal-foot">
          {selectedBatchId ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {fillableCount > 1 && (
                <div className="bt-qty-row">
                  <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--ink-muted)' }}>
                    Cantidad de tubos
                  </span>
                  <div className="bt-qty-pills" role="radiogroup" aria-label="Cantidad de tubos a asignar">
                    {Array.from({ length: fillableCount }, (_, i) => i + 1).map((n) => (
                      <button
                        key={n}
                        type="button"
                        role="radio"
                        aria-checked={effectiveCount === n}
                        className={`bt-qty-pill${effectiveCount === n ? ' is-active' : ''}`}
                        onClick={() => setAssignCount(n)}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                className="barista-btn-primary"
                disabled={isSubmitting || selectedAvailable <= 0}
                onClick={handleConfirmAssign}
                style={{ width: '100%', minHeight: '46px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', margin: 0 }}
              >
                <Check size={16} />
                <span>
                  {effectiveCount > 1
                    ? `Asignar ${effectiveCount} tubos (desde #${String(position).padStart(2, '0')})`
                    : `Asignar al Tubo #${String(position).padStart(2, '0')}`}
                </span>
              </button>
            </div>
          ) : (
            <p style={{ margin: 0, fontSize: '12px', textAlign: 'center', color: 'var(--ink-muted)' }}>
              Selecciona un café para colocarlo en este tubo.
            </p>
          )}

          {isCurrentlyOccupied && (
            <button
              type="button"
              className="barista-btn-ghost"
              disabled={isSubmitting}
              onClick={handleClear}
              style={{ width: '100%', minHeight: '44px', fontSize: '12px', color: 'var(--bad)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', margin: 0 }}
            >
              <Trash2 size={14} />
              <span>Vaciar ranura (sin descontar dosis)</span>
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
