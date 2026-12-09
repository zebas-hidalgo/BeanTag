import React, { useState, useEffect, useCallback } from 'react';
import { confirmDialog } from '../utils/confirmDialog';
import { Plus, MoreHorizontal, Trash2, Edit3, Layers, RefreshCw, AlertCircle, Snowflake, FlaskConical } from 'lucide-react';
import { apiUrl } from '../utils/api';
import { getRoast, roastStyle } from '../utils/roast';
import SlotAssignModal from './SlotAssignModal';
import { NewRackModal, RenameRackModal, TubeActionsModal } from './racks/RackModals';
import ThemedArt from './ThemedArt';

const BACK_ROW = [4, 5, 6];
const FRONT_ROW = [1, 2, 3];

export default function TubeRacksView({ batches, currentUser, onRequireAuth, onSelectBatch, onRefreshBatches, showToast }) {
  const [racks, setRacks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedRackId, setSelectedRackId] = useState('all');

  // Modals state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newRackName, setNewRackName] = useState('');
  const [editingRack, setEditingRack] = useState(null); // { id, name }

  // Slot assignment modal: { rack, position }
  const [assignTarget, setAssignTarget] = useState(null);

  // Filled tube action modal: { rack, slot, batch }
  const [actionTarget, setActionTarget] = useState(null);

  // Rack menu dropdown: rackId or null
  const [openRackMenuId, setOpenRackMenuId] = useState(null);

  // Close rack menu on Esc key
  useEffect(() => {
    if (!openRackMenuId) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setOpenRackMenuId(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [openRackMenuId]);

  const getAuthHeaders = () => {
    const token = localStorage.getItem('beantag-token');
    return token ? { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' };
  };

  const fetchRacks = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(apiUrl('api/racks'), { headers: getAuthHeaders() });
      if (!res.ok) throw new Error('Error al cargar portatubos (' + res.status + ')');
      const data = await res.json();
      const loadedRacks = Array.isArray(data) ? data : [];
      setRacks(loadedRacks);
      setSelectedRackId(prev => {
        if (prev === 'all') return 'all';
        if (!prev || !loadedRacks.some(r => r.id === prev)) {
          return 'all';
        }
        return prev;
      });
    } catch (err) {
      console.error('fetchRacks error:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRacks();
  }, [fetchRacks, currentUser?.id]);

  // Synchronize selectedRackId if null or no longer in racks
  useEffect(() => {
    if (racks.length > 0) {
      if (selectedRackId !== 'all' && (!selectedRackId || !racks.some(r => r.id === selectedRackId))) {
        setSelectedRackId('all');
      }
    } else if (selectedRackId !== null && selectedRackId !== 'all') {
      setSelectedRackId('all');
    }
  }, [racks, selectedRackId]);

  // Handle creating a new rack
  const handleCreateRack = async (e) => {
    e.preventDefault();
    if (!newRackName.trim()) return;
    try {
      const res = await fetch(apiUrl('api/racks'), {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ name: newRackName.trim() })
      });
      if (!res.ok) throw new Error('No se pudo crear el portatubos');
      const data = await res.json();
      setRacks(prev => [...prev, data.rack]);
      setSelectedRackId(data.rack.id);
      setNewRackName('');
      setShowCreateModal(false);
      if (showToast) showToast(`Portatubos "${data.rack.name}" creado con éxito.`, { type: 'success' });
    } catch (err) {
      if (showToast) showToast(err.message, { type: 'error' });
    }
  };

  // Handle renaming rack
  const handleRenameRack = async (e) => {
    e.preventDefault();
    if (!editingRack || !editingRack.name.trim()) return;
    try {
      const res = await fetch(apiUrl(`api/racks/${editingRack.id}`), {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ name: editingRack.name.trim() })
      });
      if (!res.ok) throw new Error('No se pudo renombrar el portatubos');
      setRacks(prev => prev.map(r => r.id === editingRack.id ? { ...r, name: editingRack.name.trim() } : r));
      setEditingRack(null);
    } catch (err) {
      if (showToast) showToast(err.message, { type: 'error' });
    }
  };

  // Handle deleting rack
  const handleDeleteRack = async (rackId) => {
    if (!(await confirmDialog('¿Estás seguro de eliminar este portatubos?', { okText: 'Eliminar' }))) return;
    try {
      const res = await fetch(apiUrl(`api/racks/${rackId}`), {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      if (!res.ok) throw new Error('Error al eliminar');
      setRacks(prev => {
        const remaining = prev.filter(r => r.id !== rackId);
        setSelectedRackId(curr => {
          if (curr === rackId) {
            return remaining.length > 1 ? 'all' : (remaining[0]?.id || 'all');
          }
          return curr;
        });
        return remaining;
      });
      setOpenRackMenuId(null);
      if (showToast) showToast('Portatubos eliminado', { type: 'info' });
    } catch (err) {
      if (showToast) showToast(err.message, { type: 'error' });
    }
  };

  // Handle empty rack
  const handleEmptyRack = async (rackId) => {
    if (!(await confirmDialog('¿Vaciar todas las ranuras de este portatubos?', { okText: 'Vaciar' }))) return;
    try {
      const res = await fetch(apiUrl(`api/racks/${rackId}/empty`), {
        method: 'POST',
        headers: getAuthHeaders()
      });
      if (!res.ok) throw new Error('Error al vaciar');
      setRacks(prev => prev.map(r => {
        if (r.id !== rackId) return r;
        return {
          ...r,
          slots: r.slots.map(s => ({ ...s, batch_id: null, batch_name: null }))
        };
      }));
      setOpenRackMenuId(null);
      if (onRefreshBatches) onRefreshBatches();
      if (showToast) showToast('Portatubos vaciado', { type: 'info' });
    } catch (err) {
      if (showToast) showToast(err.message, { type: 'error' });
    }
  };

  // Handle slot assignment
  const handleAssignSlot = async (batchId) => {
    if (!assignTarget) return;
    const { rack, position } = assignTarget;
    const res = await fetch(apiUrl(`api/racks/${rack.id}/slots/${position}`), {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify({ batch_id: batchId })
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Error al asignar ranura');
    }
    const data = await res.json();
    setRacks(prev => prev.map(r => {
      if (r.id !== rack.id) return r;
      return {
        ...r,
        slots: r.slots.map(s => s.position === position ? data.slot : s)
      };
    }));
    if (onRefreshBatches) onRefreshBatches();
  };

  // Handle filling exact number of empty slots in rack (starting at startPosition if provided)
  const handleFillRack = async (batchId, count = null, startPosition = null) => {
    if (!assignTarget) return;
    const { rack } = assignTarget;
    const res = await fetch(apiUrl(`api/racks/${rack.id}/fill`), {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({
        batch_id: batchId,
        only_empty: true,
        ...(count ? { count } : {}),
        ...(startPosition ? { start_position: startPosition } : {})
      })
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Error al llenar rack');
    }
    const data = await res.json();
    setRacks(prev => prev.map(r => r.id === rack.id ? { ...r, slots: data.slots } : r));
    if (onRefreshBatches) onRefreshBatches();
  };

  // Handle clearing single slot
  const handleClearSlot = async (rackId, position) => {
    const res = await fetch(apiUrl(`api/racks/${rackId}/slots/${position}`), {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify({ batch_id: null })
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Error al vaciar ranura');
    }
    const data = await res.json();
    setRacks(prev => prev.map(r => {
      if (r.id !== rackId) return r;
      return {
        ...r,
        slots: r.slots.map(s => s.position === position ? data.slot : s)
      };
    }));
    if (onRefreshBatches) onRefreshBatches();
    if (showToast) showToast(`Tubo #${position} vaciado`, { type: 'info' });
  };

  // Handle consuming a tube (atomic decrement + empty slot)
  const handleConsumeTube = async (rack, slot, opts = {}) => {
    try {
      const res = await fetch(apiUrl(`api/racks/${rack.id}/slots/${slot.position}/consume`), {
        method: 'POST',
        headers: getAuthHeaders()
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'No se pudo consumir el tubo');
      }
      const data = await res.json();

      // Update slot locally
      setRacks(prev => prev.map(r => {
        if (r.id !== rack.id) return r;
        return {
          ...r,
          slots: r.slots.map(s => s.position === slot.position ? { ...s, batch_id: null, batch_name: null } : s)
        };
      }));

      // Refresh batches in inventory to sync dose subtraction
      if (onRefreshBatches) onRefreshBatches();

      setActionTarget(null);

      if (showToast) {
        const consumedBatchId = slot.batch_id;
        const rackId = rack.id;
        const slotPos = slot.position;
        showToast(
          `Dosis consumida de "${data.consumed_batch.name}". Quedan ${data.consumed_batch.remaining_doses} tubos.`,
          {
            type: 'success',
            duration: 5500,
            showUndo: true,
            onUndo: async () => {
              try {
                await fetch(apiUrl(`api/batches/${consumedBatchId}/doses`), {
                  method: 'PATCH',
                  headers: getAuthHeaders(),
                  body: JSON.stringify({ change: 1 })
                });
                const slotRes = await fetch(apiUrl(`api/racks/${rackId}/slots/${slotPos}`), {
                  method: 'PUT',
                  headers: getAuthHeaders(),
                  body: JSON.stringify({ batch_id: consumedBatchId })
                });
                if (slotRes.ok) {
                  const slotData = await slotRes.json();
                  setRacks(prev => prev.map(r => (
                    r.id === rackId
                      ? { ...r, slots: r.slots.map(s => (s.position === slotPos ? slotData.slot : s)) }
                      : r
                  )));
                }
                if (onRefreshBatches) onRefreshBatches();
                showToast(`Tubo #${slotPos} y dosis restaurados.`, { type: 'info', duration: 2500 });
              } catch (_) {
                showToast('No se pudo deshacer el consumo del tubo.', { type: 'error', duration: 3000 });
              }
            }
          }
        );
      }

      // Find full batch object to open recipe dial-in or direct timer (marking dose as already consumed from rack)
      const fullBatch = (batches || []).find(b => b.id === slot.batch_id) || data.consumed_batch;
      const lastRecipe = fullBatch && Array.isArray(fullBatch.recipes) && fullBatch.recipes.length > 0
        ? fullBatch.recipes[0]
        : null;
      if (onSelectBatch && fullBatch) {
        onSelectBatch(fullBatch, {
          autoStart: Boolean(opts && opts.autoStart),
          prefillRecipe: lastRecipe,
          doseAlreadyConsumed: true,
          consumedSlotInfo: {
            rackId: rack.id,
            rackName: rack.name,
            position: slot.position
          }
        });
      }
    } catch (err) {
      if (showToast) showToast(err.message, { type: 'error' });
    }
  };

  // Total stats
  const totalSlots = racks.length * 6;
  const occupiedSlots = racks.reduce((acc, r) => acc + (r.slots ? r.slots.filter(s => s.batch_id).length : 0), 0);
  const activeRack = racks.find(r => r.id === selectedRackId) || racks[0] || null;
  const visibleRacks = selectedRackId === 'all' ? racks : (activeRack ? [activeRack] : []);

  const openCreateModal = () => {
    if (!currentUser && onRequireAuth) {
      onRequireAuth();
      return;
    }
    setShowCreateModal(true);
  };

  const renderTubeSlot = (rack, position, isRackFrozen) => {
    const slot = rack.slots ? rack.slots.find(s => s.position === position) : null;
    const isFilled = Boolean(slot && slot.batch_id);
    const posLabel = String(position).padStart(2, '0');

    if (!isFilled) {
      return (
        <div
          key={position}
          className="bt-tube is-empty"
          role="button"
          tabIndex={0}
          aria-label={`Tubo ${posLabel} libre en ${rack.name}. Toca para asignar café`}
          onClick={() => setAssignTarget({ rack, position })}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setAssignTarget({ rack, position });
            }
          }}
        >
          <span className="bt-tube-well" aria-hidden="true">
            <Plus size={15} strokeWidth={2.2} />
          </span>
          <span className="bt-tube-empty-label">{posLabel} · Libre</span>
        </div>
      );
    }

    const matchedBatch = (batches || []).find(b => b.id === slot.batch_id) || null;
    const batchName = slot.batch_name || matchedBatch?.name || 'Café Especialidad';
    const origin = slot.origin || matchedBatch?.origin || '';
    const process = slot.process || slot.proceso || matchedBatch?.process || matchedBatch?.proceso || '';
    const subtitle = origin || process || matchedBatch?.roaster || 'Monodosis';
    const rawDose = slot.dose_weight || matchedBatch?.dose_weight || '18.5';
    const doseWeight = typeof rawDose === 'number'
      ? `${rawDose}g`
      : (String(rawDose).toLowerCase().endsWith('g') ? rawDose : `${rawDose}g`);
    const roastLevel = slot.roast_level || slot.roast || matchedBatch?.roast_level || matchedBatch?.roast || '';
    const roast = getRoast(roastLevel);
    const freezeDate = slot.freeze_date || slot.frozen_date || matchedBatch?.freeze_date || matchedBatch?.frozen_date || null;
    const isFrozen = Boolean((freezeDate && String(freezeDate).trim()) || isRackFrozen);

    return (
      <div
        key={position}
        className={`bt-tube is-filled${isFrozen ? ' is-frozen' : ''}`}
        style={roastStyle(roastLevel)}
        role="button"
        tabIndex={0}
        aria-label={`Tubo ${posLabel}: ${batchName}, ${doseWeight}, tueste ${roast.label.toLowerCase()}${isFrozen ? ', congelado' : ''}`}
        onClick={() => setActionTarget({ rack, slot, batch: matchedBatch || slot })}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setActionTarget({ rack, slot, batch: matchedBatch || slot });
          }
        }}
      >
        <div className="bt-tube-cap" aria-hidden="true" />

        <div className="bt-tube-top">
          <span className="bt-tube-pos">{posLabel}</span>
          {isFrozen ? (
            <Snowflake size={11} color="var(--cryo)" strokeWidth={2.4} aria-hidden="true" />
          ) : (
            <span className="bt-roast-dot" style={{ width: '7px', height: '7px' }} aria-hidden="true" />
          )}
        </div>

        <div className="bt-tube-vial">{doseWeight}</div>

        <div className="bt-tube-info">
          <span className="bt-tube-name" title={batchName}>{batchName}</span>
          <span className="bt-tube-origin" title={subtitle}>{subtitle}</span>
        </div>
      </div>
    );
  };

  return (
    <div className="bt-racks-wrap soft-fade-in">
      {/* Compact Editorial Toolbar Strip (matches Inventory TU CAVA strip) */}
      <div className="bt-racks-toolbar">
        <span className="bt-racks-eyebrow">
          {racks.length > 0
            ? `Portatubos · ${occupiedSlots}/${totalSlots} ocupados`
            : 'Portatubos (0)'}
        </span>

        <div className="bt-racks-actions">
          <button
            type="button"
            className="bt-racks-refresh"
            onClick={fetchRacks}
            aria-label="Actualizar portatubos"
            title="Refrescar portatubos"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>

          <button
            type="button"
            className="bt-racks-add"
            onClick={openCreateModal}
          >
            <Plus size={15} strokeWidth={2.6} />
            <span>Nuevo</span>
          </button>
        </div>
      </div>

      {/* Loading Skeletons */}
      {loading && racks.length === 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {[1, 2].map((i) => (
            <div key={i} className="bt-rack-card skeleton-card">
              <div className="skeleton-line" style={{ width: '48%', height: '16px' }} />
              <div className="bt-rack-row">
                {[1, 2, 3].map((j) => (
                  <div key={j} className="skeleton-line" style={{ height: '104px', borderRadius: '14px' }} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Error State */}
      {error && (
        <div
          style={{
            padding: '12px 14px',
            borderRadius: 'var(--r-control)',
            background: 'var(--bad-bg, rgba(220, 38, 38, 0.1))',
            color: 'var(--bad)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '13px',
            fontWeight: 600
          }}
        >
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* Empty State */}
      {!loading && racks.length === 0 && !error && (
        <div className="bt-racks-empty">
          <ThemedArt
            src="art/empty-racks.webp"
            alt="Gradilla modular vacía para tubos criogénicos"
            aspectRatio="16 / 9"
            style={{ maxWidth: '280px', margin: '0 auto 14px', borderRadius: 'var(--r-tile)' }}
            fallback={
              <div className="bt-racks-empty-icon">
                <FlaskConical size={24} strokeWidth={2} />
              </div>
            }
          />
          <h3 style={{ margin: 0, font: '700 17px/1.2 var(--font-display)', letterSpacing: '-0.02em', color: 'var(--ink)' }}>
            Sin portatubos registrados
          </h3>
          <p style={{ margin: 0, fontSize: '13px', lineHeight: 1.45, color: 'var(--ink-muted)', maxWidth: '300px' }}>
            Mapea tus monodosis en soportes de 6 tubos (2×3) para elegir y preparar tu café en un toque.
          </p>
          <button
            type="button"
            className="barista-btn-primary"
            onClick={openCreateModal}
            style={{ minHeight: '44px', padding: '0 20px', marginTop: '6px', display: 'inline-flex', alignItems: 'center', gap: '7px' }}
          >
            <Plus size={16} strokeWidth={2.5} />
            <span>{!currentUser ? 'Iniciar sesión' : 'Crear portatubos'}</span>
          </button>
        </div>
      )}

      {/* Horizontal Pill Filter Tabs (only when multiple racks exist) */}
      {racks.length > 1 && (
        <div className="bt-racks-tabs" role="tablist" aria-label="Filtrar portatubos">
          <button
            type="button"
            role="tab"
            aria-selected={selectedRackId === 'all'}
            className={`bt-rack-tab${selectedRackId === 'all' ? ' is-active' : ''}`}
            onClick={() => {
              setSelectedRackId('all');
              setOpenRackMenuId(null);
            }}
          >
            <span>Todos</span>
            <span className="bt-rack-tab-count">{occupiedSlots}/{totalSlots}</span>
          </button>

          {racks.map((rack) => {
            const isSelected = selectedRackId === rack.id;
            const occupiedInThisRack = rack.slots ? rack.slots.filter(s => s.batch_id).length : 0;
            return (
              <button
                key={rack.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={`bt-rack-tab${isSelected ? ' is-active' : ''}`}
                onClick={() => {
                  setSelectedRackId(rack.id);
                  setOpenRackMenuId(null);
                }}
              >
                <span>{rack.name}</span>
                <span className="bt-rack-tab-count">{occupiedInThisRack}/6</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Rack Cards */}
      {visibleRacks.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {visibleRacks.map((rack) => {
            const occupiedInRack = rack.slots ? rack.slots.filter(s => s.batch_id).length : 0;
            const isMenuOpen = openRackMenuId === rack.id;
            const rackNameLower = (rack.name || '').toLowerCase();
            const isRackFrozen = rackNameLower.includes('cava') || rackNameLower.includes('congelador') || rackNameLower.includes('freezer');

            return (
              <section key={rack.id} className="bt-rack-card" aria-label={`Portatubos ${rack.name}`}>
                {/* Rack Header */}
                <div className="bt-rack-head">
                  <div className="bt-rack-title-wrap">
                    <div className="bt-rack-name-row">
                      <h3 className="bt-rack-name" title={rack.name}>{rack.name}</h3>
                      {isRackFrozen && (
                        <span className="bt-rack-cryo-chip">
                          <Snowflake size={10} aria-hidden="true" />
                          Frío
                        </span>
                      )}
                    </div>
                    <div className="bt-rack-meta">
                      <div className="bt-rack-pips" aria-hidden="true">
                        {[1, 2, 3, 4, 5, 6].map((pos) => {
                          const s = rack.slots ? rack.slots.find(item => item.position === pos) : null;
                          const filled = Boolean(s && s.batch_id);
                          return (
                            <span
                              key={pos}
                              className={`bt-rack-pip${filled ? (isRackFrozen ? ' is-frozen' : ' is-filled') : ''}`}
                            />
                          );
                        })}
                      </div>
                      <span className="bt-rack-count">{occupiedInRack}/6 tubos</span>
                    </div>
                  </div>

                  <div style={{ position: 'relative', flexShrink: 0 }}>
                    <button
                      type="button"
                      className="bt-rack-menu-btn"
                      onClick={() => setOpenRackMenuId(isMenuOpen ? null : rack.id)}
                      aria-label={`Opciones del portatubos ${rack.name}`}
                      aria-expanded={isMenuOpen}
                    >
                      <MoreHorizontal size={17} />
                    </button>

                    {isMenuOpen && (
                      <>
                        <div
                          style={{ position: 'fixed', inset: 0, zIndex: 40 }}
                          onClick={() => setOpenRackMenuId(null)}
                          aria-hidden="true"
                        />
                        <div className="bt-rack-popover soft-fade-in">
                          <button
                            type="button"
                            className="bt-rack-popover-item"
                            onClick={() => {
                              setEditingRack({ id: rack.id, name: rack.name });
                              setOpenRackMenuId(null);
                            }}
                          >
                            <Edit3 size={15} />
                            <span>Renombrar</span>
                          </button>

                          {occupiedInRack > 0 && (
                            <button
                              type="button"
                              className="bt-rack-popover-item is-danger"
                              onClick={() => handleEmptyRack(rack.id)}
                            >
                              <Layers size={15} />
                              <span>Vaciar todo el rack</span>
                            </button>
                          )}

                          <button
                            type="button"
                            className="bt-rack-popover-item is-danger"
                            onClick={() => handleDeleteRack(rack.id)}
                          >
                            <Trash2 size={15} />
                            <span>Eliminar portatubos</span>
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Recessed 2×3 Bean Cellar Tray */}
                <div className="bt-rack-tray">
                  <div className="bt-rack-row-block">
                    <div className="bt-rack-row-label">
                      <span>Fila atrás</span>
                      <span>04 – 06</span>
                    </div>
                    <div className="bt-rack-row">
                      {BACK_ROW.map(pos => renderTubeSlot(rack, pos, isRackFrozen))}
                    </div>
                  </div>

                  <div className="bt-rack-row-block">
                    <div className="bt-rack-row-label">
                      <span>Fila frente</span>
                      <span>01 – 03</span>
                    </div>
                    <div className="bt-rack-row">
                      {FRONT_ROW.map(pos => renderTubeSlot(rack, pos, isRackFrozen))}
                    </div>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}

      <NewRackModal
        handleCreateRack={handleCreateRack}
        newRackName={newRackName}
        setNewRackName={setNewRackName}
        setShowCreateModal={setShowCreateModal}
        showCreateModal={showCreateModal}
      />

      <RenameRackModal
        editingRack={editingRack}
        handleRenameRack={handleRenameRack}
        setEditingRack={setEditingRack}
      />

      {assignTarget && (
        <SlotAssignModal
          isOpen={Boolean(assignTarget)}
          onClose={() => setAssignTarget(null)}
          rack={assignTarget.rack}
          position={assignTarget.position}
          batches={batches}
          racks={racks}
          onAssignSlot={handleAssignSlot}
          onFillRack={handleFillRack}
          onClearSlot={() => handleClearSlot(assignTarget.rack.id, assignTarget.position)}
          showToast={showToast}
        />
      )}

      <TubeActionsModal
        actionTarget={actionTarget}
        batches={batches}
        handleClearSlot={handleClearSlot}
        handleConsumeTube={handleConsumeTube}
        onSelectBatch={onSelectBatch}
        setActionTarget={setActionTarget}
      />
    </div>
  );
}
