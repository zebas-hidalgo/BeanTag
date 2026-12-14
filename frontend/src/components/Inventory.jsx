import React, { useState, useEffect, lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Zap, Play, Snowflake, CheckCircle2, Mountain, X, MoreHorizontal, MapPin, Flag, ClipboardList, Coffee, Flame, Search as SearchIcon, Package, Share2, AlertTriangle, FlaskConical, Sparkles } from 'lucide-react';
import { getRoast, roastStyle } from '../utils/roast';
import { getScaIcon, getScaColorForNote, stripEmojis, cleanNotesString } from '../utils/scaIcons';
import { groupRackSlots, formatRackPositions } from '../utils/rackLocation';
import { MethodIcon } from './icons/CoffeeIcons';
import TagoCompanion from './TagoCompanion';
import { readCachedStreakStats } from '../utils/brewStreak';

const TubeRacksView = lazy(() => import('./TubeRacksView'));
const BatchRackAssignModal = lazy(() => import('./BatchRackAssignModal'));

function extractCardNotes(rawNotes, max = 3) {
  if (!rawNotes || typeof rawNotes !== 'string') return [];
  let source = rawNotes;
  const bracketMatch = rawNotes.match(/\[\s*(?:notas?|notes?)\s*:\s*([^\]]+)\]/i);
  if (bracketMatch) {
    source = bracketMatch[1];
  } else {
    source = cleanNotesString(rawNotes);
    if (source.includes(' | ')) source = source.split(' | ')[0];
  }
  return source
    .split(/[,•·|/\n]+/)
    .map((t) => stripEmojis(t).replace(/[\[\]]/g, '').trim())
    .filter((t) => t.length > 1 && t.length <= 28 && !/^(?:notas?|notes?):?$/i.test(t))
    .slice(0, max);
}

function pickCupOfToday(batches) {
  if (!Array.isArray(batches) || batches.length === 0) return null;
  const hour = new Date().getHours();
  const isMorning = hour >= 5 && hour < 13;
  const scored = batches.map((b) => {
    let score = 0;
    const roast = String(b.roast_level || '').toLowerCase();
    const proc = String(b.process || '').toLowerCase();
    const notes = String(b.roaster_notes || '').toLowerCase();
    const doses = Number(b.remaining_doses) || 0;
    const remG = parseFloat(b.remaining_weight_g || 0) || 0;
    if (isMorning) {
      if (roast.includes('claro') || roast.includes('medio')) score += 3;
      if (proc.includes('lavado') || /floral|cítric|frut|jazm/i.test(notes)) score += 2;
    } else {
      if (roast.includes('medio') || roast.includes('oscuro')) score += 3;
      if (/chocolat|caramel|nuez|dulce|miel/i.test(notes)) score += 2;
    }
    if (b.storage_type === 'bag' ? (remG > 0 && remG <= 60) : (doses > 0 && doses <= 2)) score += 2;
    if (b.official_recipe) score += 1;
    return { batch: b, score };
  });
  scored.sort((a, b) => b.score - a.score);
  const chosen = scored[0]?.batch;
  if (!chosen) return null;
  return {
    batch: chosen,
    reason: isMorning
      ? 'Recomendado para hoy por su perfil fresco y aromático.'
      : 'Recomendado para esta tarde por su dulzor y balance en taza.'
  };
}

export default function Inventory({ batches, currentUser, expertMode = false, onRequireAuth, onSelectBatch, onCreateTrigger, onSubtractDose, onRefreshBatches, showToast }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [rackAssignBatch, setRackAssignBatch] = useState(null);
  const [inventorySubView, setInventorySubView] = useState(() => {
    try {
      const hash = window.location.hash;
      if (hash === '#racks' || hash === '#portatubos') return 'racks';
      return localStorage.getItem('beantag-inventory-subview') || 'batches';
    } catch (e) {
      return 'batches';
    }
  });

  const handleSubViewChange = (view) => {
    setInventorySubView(view);
    try {
      localStorage.setItem('beantag-inventory-subview', view);
    } catch (e) {}
  };

  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'bags' | 'tubes' | 'finished'
  const [showFilters, setShowFilters] = useState(false);
  const showFinished = filterMode === 'finished';

  // Quick Action Context Menu State
  const [contextBatch, setContextBatch] = useState(null);

  const safeBatches = Array.isArray(batches) ? batches : [];

  const isBatchAvailable = (b) => b && (b.storage_type === 'bag'
    ? (parseFloat(b.remaining_weight_g) > 0 || (b.remaining_doses || 0) > 0)
    : (b.remaining_doses || 0) > 0);

  // Filter available vs finished batches
  const availableBatches = safeBatches.filter(isBatchAvailable);
  const bagBatches = availableBatches.filter(b => b.storage_type === 'bag');
  const tubeBatches = availableBatches.filter(b => b.storage_type !== 'bag');
  const finishedBatches = safeBatches.filter(b => b && !isBatchAvailable(b));

  const currentList = filterMode === 'finished'
    ? finishedBatches
    : filterMode === 'bags'
      ? bagBatches
      : filterMode === 'tubes'
        ? tubeBatches
        : availableBatches;

  // Search filter (nombre, tostador, origen, productor, proceso, variedad y notas de cata)
  const filteredBatches = (Array.isArray(currentList) ? currentList : []).filter(batch => {
    if (!batch) return false;
    const q = (searchQuery || '').toLowerCase().trim();
    if (!q) return true;
    const fields = [
      batch.name,
      batch.producer,
      batch.origin,
      batch.roaster,
      batch.process,
      batch.variety,
      batch.roaster_notes
    ];
    return fields.some(f => f && String(f).toLowerCase().includes(q));
  });

  const showRacksTab = expertMode || tubeBatches.length > 0;
  const activeSubView = showRacksTab ? inventorySubView : 'batches';
  const showSearchControl = safeBatches.length >= 6 || showFilters || Boolean(searchQuery) || filterMode !== 'all';
  const cupOfToday = (!showFinished && !searchQuery && currentUser) ? pickCupOfToday(availableBatches) : null;
  const [cachedStreak, setCachedStreak] = useState(() => readCachedStreakStats());

  useEffect(() => {
    const refreshStreak = () => setCachedStreak(readCachedStreakStats());
    window.addEventListener('beantag-streak-updated', refreshStreak);
    return () => window.removeEventListener('beantag-streak-updated', refreshStreak);
  }, []);

  return (
    <div style={{ width: '100%', maxWidth: '100%', boxSizing: 'border-box', overflowX: 'hidden', paddingBottom: currentUser ? '72px' : '16px' }}>
      
      {/* Selector segmentado: Lotes vs Portatubos (solo Pro o si hay lotes en tubos) */}
      {showRacksTab && (
        <div className="bt-seg" role="tablist" aria-label="Vista de inventario" style={{ marginBottom: '14px' }}>
          <button
            type="button"
            role="tab"
            aria-selected={activeSubView === 'batches'}
            className={`bt-seg-btn${activeSubView === 'batches' ? ' is-active' : ''}`}
            onClick={() => handleSubViewChange('batches')}
          >
            <Package size={16} aria-hidden="true" />
            <span>Mis cafés ({availableBatches.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSubView === 'racks'}
            className={`bt-seg-btn${activeSubView === 'racks' ? ' is-active' : ''}`}
            onClick={() => handleSubViewChange('racks')}
          >
            <Coffee size={16} aria-hidden="true" />
            <span>Portatubos</span>
          </button>
        </div>
      )}

      {activeSubView === 'racks' ? (
        <Suspense fallback={<div style={{ minHeight: '260px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><div className="barista-spinner" /></div>}>
          <TubeRacksView
            batches={safeBatches}
            currentUser={currentUser}
            onRequireAuth={onRequireAuth}
            onSelectBatch={onSelectBatch}
            onRefreshBatches={onRefreshBatches}
            showToast={showToast}
          />
        </Suspense>
      ) : (
        <>
          {/* Tarjeta Sommelier "Tu taza de hoy" */}
          {cupOfToday && (
            <section
              aria-label="Recomendación del día"
              style={{
                padding: '14px 16px',
                borderRadius: 'var(--r-tile)',
                background: 'var(--accent-bg)',
                border: '1px solid var(--accent-line)',
                marginBottom: '14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                flexWrap: 'wrap'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: '180px', flex: '1 1 200px' }}>
                <TagoCompanion mood="idle" size={74} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '2px' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px', fontWeight: 700, color: 'var(--accent-text)' }}>
                      <Sparkles size={13} aria-hidden="true" />
                      <span>Tu taza de hoy</span>
                    </span>
                    {cachedStreak?.totalBrews > 0 && (
                      <span style={{
                        fontSize: '11px',
                        fontFamily: 'var(--font-mono)',
                        fontVariantNumeric: 'tabular-nums',
                        padding: '2px 7px',
                        borderRadius: 'var(--r-pill)',
                        background: 'var(--surface)',
                        color: 'var(--ink-2)',
                        fontWeight: 700
                      }}>
                        {cachedStreak.currentStreakDays > 0
                          ? `${cachedStreak.currentStreakDays}d ritmo`
                          : `${cachedStreak.weekActiveCount}/7 sem`}
                      </span>
                    )}
                  </div>
                  <div style={{ fontFamily: 'var(--font-heading)', fontSize: '16px', fontWeight: 700, color: 'var(--ink)', lineHeight: 1.25 }}>
                    {cupOfToday.batch.name}
                  </div>
                  <div style={{ fontSize: '12.5px', color: 'var(--ink-2)', marginTop: '2px', lineHeight: 1.35 }}>
                    {cupOfToday.reason}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="barista-btn-primary"
                onClick={() => onSelectBatch(cupOfToday.batch.id)}
                style={{ minHeight: '44px', padding: '0 16px', fontSize: '12.5px', margin: 0, flexShrink: 0 }}
              >
                <Play size={14} fill="currentColor" aria-hidden="true" />
                <span>Preparar este café</span>
              </button>
            </section>
          )}

          {/* Header / Search Toggle */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: (showSearchControl && (showFilters || searchQuery || filterMode !== 'all')) ? '10px' : '12px' }}>
            <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--ink-muted)' }}>
              {filterMode === 'finished' ? `Agotados (${finishedBatches.length})` : `Mis cafés (${filteredBatches.length})`}
            </span>
            {showSearchControl && (
              <button
                type="button"
                onClick={() => setShowFilters(v => !v)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  minHeight: '44px',
                  padding: '0 14px',
                  borderRadius: 'var(--r-pill)',
                  border: '1px solid var(--line)',
                  background: (showFilters || searchQuery || filterMode !== 'all') ? 'var(--fill-strong)' : 'var(--surface)',
                  color: 'var(--ink)',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                <SearchIcon size={13} aria-hidden="true" />
                <span>{showFilters ? 'Ocultar filtros' : 'Buscar y filtrar'}</span>
              </button>
            )}
          </div>

          {(showFilters || searchQuery || filterMode !== 'all') && (
          <>
          {/* 1. Search Bar with Leading Icon & Clear Button */}
          <div style={{ position: 'relative', marginBottom: '10px' }}>
            <SearchIcon
              size={16}
              style={{
                position: 'absolute',
                left: '14px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--color-text-muted)',
                pointerEvents: 'none'
              }}
            />
            <input 
              className="candy-input" 
              placeholder="Buscar café, notas, origen o proceso..." 
              aria-label="Buscar café por nombre, notas de cata, origen o proceso"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                margin: 0,
                padding: searchQuery ? '0 48px 0 40px' : '0 16px 0 40px',
                minHeight: '44px',
                fontSize: '15px',
                borderRadius: 'var(--r-pill)',
                background: 'var(--surface)'
              }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpiar búsqueda"
                style={{
                  position: 'absolute',
                  right: '2px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  width: '40px',
                  height: '40px',
                  borderRadius: '50%',
                  border: 'none',
                  background: 'var(--segmented-bg)',
                  color: 'var(--color-text-muted)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  padding: 0
                }}
              >
                <X size={13} />
              </button>
            )}
          </div>

          {/* 2. Compact Status Filter Bar */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px',
            marginBottom: '12px',
            flexWrap: 'wrap'
          }}>
            <div className="inventory-view-selector" role="tablist" aria-label="Estado de lotes" style={{ flexWrap: 'wrap' }}>
              <button
                type="button"
                role="tab"
                aria-selected={filterMode === 'all'}
                className={`inventory-view-btn ${filterMode === 'all' ? 'active' : ''}`}
                onClick={() => setFilterMode('all')}
              >
                <Coffee size={12} strokeWidth={2.3} />
                <span>Disponibles ({availableBatches.length})</span>
              </button>
              {bagBatches.length > 0 && tubeBatches.length > 0 && (
                <>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={filterMode === 'bags'}
                    className={`inventory-view-btn ${filterMode === 'bags' ? 'active' : ''}`}
                    onClick={() => setFilterMode('bags')}
                  >
                    <Package size={12} strokeWidth={2.3} />
                    <span>Bolsas ({bagBatches.length})</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={filterMode === 'tubes'}
                    className={`inventory-view-btn ${filterMode === 'tubes' ? 'active' : ''}`}
                    onClick={() => setFilterMode('tubes')}
                  >
                    <FlaskConical size={12} strokeWidth={2.3} />
                    <span>Tubos ({tubeBatches.length})</span>
                  </button>
                </>
              )}
              <button
                type="button"
                role="tab"
                aria-selected={filterMode === 'finished'}
                className={`inventory-view-btn ${filterMode === 'finished' ? 'active' : ''}`}
                onClick={() => setFilterMode('finished')}
              >
                <CheckCircle2 size={12} strokeWidth={2.3} />
                <span>Agotados ({finishedBatches.length})</span>
              </button>
            </div>
          </div>
          </>
          )}

          {/* 3. Loading / Empty / Search Empty State */}
          {batches === null ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {[1, 2, 3].map((i) => (
                <div key={i} className="candy-card static skeleton-card" style={{ padding: '16px', backgroundColor: 'var(--bg-card)', borderRadius: 'var(--r-tile)' }}>
                  <div className="skeleton-line" style={{ width: '55%', height: '16px', marginBottom: '10px' }} />
                  <div className="skeleton-line" style={{ width: '35%', height: '12px' }} />
                </div>
              ))}
            </div>
          ) : filteredBatches.length === 0 && searchQuery.trim() ? (
            <div className="candy-card static" style={{ textAlign: 'center', padding: '32px 20px', borderStyle: 'dashed', backgroundColor: 'var(--bg-card)', borderRadius: 'var(--r-tile)' }}>
              <div style={{ marginBottom: '10px', color: 'var(--color-text-muted)' }}>
                <SearchIcon size={28} />
              </div>
              <h3 style={{ fontFamily: 'var(--font-heading)', fontSize: '15px', margin: '0 0 6px 0', color: 'var(--color-text)' }}>
                Sin resultados para “{searchQuery}”
              </h3>
              <p style={{ fontSize: '12px', color: 'var(--color-text-muted)', margin: '0 0 16px 0' }}>
                Prueba con otro nombre, origen o tostador.
              </p>
              <button
                type="button"
                className="btn-candy secondary"
                onClick={() => setSearchQuery('')}
                style={{ minHeight: '44px', padding: '8px 18px', fontSize: '12px' }}
              >
                Limpiar búsqueda
              </button>
            </div>
          ) : filteredBatches.length === 0 ? (
            <div className="candy-card static" style={{ textAlign: 'center', padding: '40px 20px', borderStyle: 'dashed', backgroundColor: 'var(--bg-card)', borderRadius: 'var(--r-tile)' }}>
              <div style={{ marginBottom: '12px', color: 'var(--color-text-muted)', display: 'flex', justifyContent: 'center' }}>
                {showFinished ? <Flag size={32} /> : <TagoCompanion mood="sleepy" size={100} />}
              </div>
              <h3 style={{ fontFamily: 'var(--font-heading)', fontSize: '17px', fontWeight: 700, margin: '0 0 6px 0', color: 'var(--color-text)' }}>
                {!currentUser
                  ? 'Guarda tus cafés favoritos'
                  : (showFinished ? 'Sin cafés agotados' : 'Aún no agregas ningún café')}
              </h3>
              <p style={{ fontSize: '13px', color: 'var(--color-text-muted)', margin: '0 0 18px 0', lineHeight: 1.45 }}>
                {!currentUser
                  ? 'Crea tu cuenta gratis para llevar el control de tus bolsas, recetas preferidas e historial.'
                  : (!showFinished ? 'Escanea tu primera bolsa o escríbela en segundos para obtener recetas a tu gusto.' : 'Los cafés que termines aparecerán aquí para repetir cuando compres otra bolsa.')}
              </p>
              {!showFinished && (
                <button
                  type="button"
                  className="btn-candy primary"
                  onClick={!currentUser && onRequireAuth ? onRequireAuth : onCreateTrigger}
                  style={{ margin: '0 auto', display: 'inline-flex', alignItems: 'center', gap: '8px', minHeight: '44px', padding: '10px 20px', fontSize: '13px' }}
                >
                  <Plus size={16} strokeWidth={2.5} />
                  {!currentUser ? 'Iniciar sesión o crear cuenta' : 'Agregar primer café'}
                </button>
              )}
            </div>
          ) : (
            /* 🏷️ ESTILO EDITORIAL (Nordic Atelier & Precision Lab) */
            filteredBatches.map(batch => {
              const isBag = batch.storage_type === 'bag';
              const isLowStock = batch.remaining_doses <= 2 && batch.remaining_doses > 0;
              const grams = Math.round(parseFloat(batch.remaining_weight_g || 0));
              const firstRecipe = batch.official_recipe || (batch.recipes && batch.recipes.length > 0 ? batch.recipes[0] : null);
              const roast = getRoast(batch.roast_level);
              const place = batch.origin || batch.producer || batch.roaster || '';
              const methodOrVar = batch.process || batch.variety || '';
              const metaLine = [roast.label, place, methodOrVar].filter(Boolean).join(' · ');
              const flavorNotes = extractCardNotes(batch.roaster_notes, 3);
              const stockLabel = isBag
                ? `bolsa con ${grams} g`
                : `${batch.remaining_doses} ${batch.remaining_doses === 1 ? 'tubo' : 'tubos'}`;

              return (
                <article
                  key={batch.id}
                  className={`bt-batch${isLowStock ? ' is-low' : ''}`}
                  style={roastStyle(batch.roast_level)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setContextBatch(batch);
                  }}
                >
                  <button
                    type="button"
                    className="bt-batch-main"
                    onClick={() => onSelectBatch(batch.id)}
                    aria-label={`${batch.name}, ${metaLine}, ${stockLabel}`}
                  >
                    <span className="bt-batch-top">
                      <span className="bt-batch-text">
                        <span className="bt-batch-name">{batch.name}</span>
                        <span className="bt-batch-meta">
                          <span className="bt-roast-dot" aria-hidden="true" />
                          <span>{metaLine}</span>
                        </span>
                      </span>
                      <span className="bt-doses" aria-hidden="true">
                        {isBag ? <b>{grams}<small> g</small></b> : <b>{batch.remaining_doses}</b>}
                        <small>{isBag ? 'en bolsa' : (batch.remaining_doses === 1 ? 'tubo' : 'tubos')}</small>
                      </span>
                    </span>

                    {flavorNotes.length > 0 && (
                      <span className="bt-notes bt-notes-card" aria-label="Notas de cata">
                        {flavorNotes.map((label, i) => {
                          const colors = getScaColorForNote(label);
                          return (
                            <span
                              key={i}
                              className="bt-note bt-note-sca"
                              style={{ '--note-icon': colors.border }}
                            >
                              {getScaIcon(label, 11, 2.2)}
                              <span>{label}</span>
                            </span>
                          );
                        })}
                      </span>
                    )}
                  </button>

                  <div className="bt-batch-foot">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', minWidth: 0 }}>
                      {isLowStock && (
                        <span className="bt-status is-warn">{isBag ? 'Queda poco' : 'Quedan pocos'}</span>
                      )}

                      {!isBag && batch.remaining_doses > 0 && currentUser && (() => {
                        const groups = groupRackSlots(batch.rack_slots);
                        const firstGroup = groups[0];
                        const extraRacks = groups.length - 1;
                        return (
                          <button
                            type="button"
                            className={`bt-loc-chip${firstGroup ? (firstGroup.frozen ? ' is-frozen' : ' is-assigned') : ''}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setRackAssignBatch(batch);
                            }}
                            title="Ubicar o editar tubos en portatubos"
                          >
                            {firstGroup?.frozen ? <Snowflake size={11} aria-hidden="true" /> : <FlaskConical size={11} aria-hidden="true" />}
                            {firstGroup ? (
                              <>
                                <span>{firstGroup.rack_name}</span>
                                <span className="bt-loc-chip-pos">
                                  {formatRackPositions(firstGroup.positions, 2)}
                                  {extraRacks > 0 ? ` +${extraRacks}` : ''}
                                </span>
                              </>
                            ) : (
                              <span>Sin ubicar</span>
                            )}
                          </button>
                        );
                      })()}
                    </div>
                    <div style={{ display: 'flex', gap: '6px', marginLeft: 'auto' }}>
                      {firstRecipe && (
                        <button
                          type="button"
                          className="bt-link-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectBatch(batch, { prefillRecipe: firstRecipe, autoStart: true });
                          }}
                        >
                          <MethodIcon method={firstRecipe.method} size={14} />
                          <span>Preparar {(firstRecipe.method || 'V60').replace(/\s*\(.*\)\s*$/, '').replace(/^NextLevel\s+/i, '')}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="bt-icon-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          setContextBatch(batch);
                        }}
                        title="Opciones rápidas"
                        aria-label={`Opciones rápidas de ${batch.name}`}
                      >
                        <MoreHorizontal size={18} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
          {filteredBatches.length > 0 && <div className="bt-batch-list-end" aria-hidden="true" />}
        </>
      )}

      {/* Quick Rack Assignment Modal straight from Inventory */}
      {rackAssignBatch && (
        <Suspense fallback={null}>
          <BatchRackAssignModal
            isOpen={Boolean(rackAssignBatch)}
            onClose={() => setRackAssignBatch(null)}
            batch={rackAssignBatch}
            onSaved={() => {
              if (onRefreshBatches) onRefreshBatches();
            }}
            showToast={showToast}
          />
        </Suspense>
      )}

      {/* 🍎 CUPERTINO HAPTIC TOUCH CONTEXT MENU */}
      {contextBatch && typeof document !== 'undefined' && createPortal(
        <div
          className="cupertino-context-overlay"
          style={{ zIndex: 'var(--z-modal)' }}
          onClick={() => setContextBatch(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`Acciones rápidas para ${contextBatch.name}`}
          onKeyDown={(e) => { if (e.key === 'Escape') setContextBatch(null); }}
          tabIndex={-1}
        >
          <div className="cupertino-context-menu" onClick={e => e.stopPropagation()}>
            <div style={{ padding: '14px 16px 10px 16px', borderBottom: '1px solid var(--border-color)', backgroundColor: 'var(--bg-canvas)' }}>
              <div style={{ fontSize: '12px', fontWeight: '600', color: 'var(--color-crimson)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '2px' }}>
                Acciones Rápidas • {contextBatch.origin || 'Origen'}
              </div>
              <div style={{ fontSize: '14px', fontWeight: '600', color: 'var(--color-text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {contextBatch.name}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--color-text-muted)', marginTop: '2px' }}>
                {contextBatch.storage_type === 'bag'
                  ? `Bolsa: ${Math.round(contextBatch.remaining_weight_g || 0)}g restantes (~${contextBatch.remaining_doses} tazas)`
                  : `${contextBatch.remaining_doses} tubos restantes (${Math.round(contextBatch.remaining_weight_g || 0)}g)`}
              </div>
            </div>

            <button
              type="button"
              className="cupertino-context-item"
              onClick={() => {
                const b = contextBatch;
                setContextBatch(null);
                if (b.recipes && b.recipes.length > 0) {
                  onSelectBatch(b, { prefillRecipe: b.recipes[0] });
                } else {
                  onSelectBatch(b.id);
                }
              }}
            >
              <span><Coffee size={14} style={{marginRight:'6px',verticalAlign:'middle'}} /> Preparar / Dial-In</span>
              <Zap size={15} color="var(--color-crimson)" />
            </button>

            {contextBatch.storage_type !== 'bag' && isBatchAvailable(contextBatch) && currentUser && (
              <button
                type="button"
                className="cupertino-context-item"
                onClick={() => {
                  const b = contextBatch;
                  setContextBatch(null);
                  setRackAssignBatch(b);
                }}
              >
                <span><FlaskConical size={14} style={{marginRight:'6px',verticalAlign:'middle'}} /> Ubicar en portatubos</span>
                <FlaskConical size={15} color="var(--color-crimson)" />
              </button>
            )}

            {isBatchAvailable(contextBatch) && onSubtractDose && (
              <button
                type="button"
                className="cupertino-context-item"
                onClick={() => {
                  const b = contextBatch;
                  setContextBatch(null);
                  onSubtractDose(b.id, () => {
                    if (onRefreshBatches) onRefreshBatches();
                  });
                }}
              >
                <span>
                  {contextBatch.storage_type === 'bag'
                    ? <><Coffee size={14} style={{marginRight:'6px',verticalAlign:'middle'}} /> Restar 1 Dosis (~{Math.round(parseFloat(contextBatch.dose_weight) || 18)}g)</>
                    : <><Snowflake size={14} style={{marginRight:'6px',verticalAlign:'middle'}} /> Restar 1 Tubo (-1)</>}
                </span>
                {contextBatch.storage_type === 'bag'
                  ? <Coffee size={15} color="var(--color-crimson)" />
                  : <Snowflake size={15} color="var(--color-crimson)" />}
              </button>
            )}

            <button
              type="button"
              className="cupertino-context-item"
              onClick={() => {
                const b = contextBatch;
                setContextBatch(null);
                onSelectBatch(b.id);
              }}
            >
              <span><ClipboardList size={14} style={{marginRight:'6px',verticalAlign:'middle'}} /> Ver Ficha & Compartir</span>
              <Share2 size={15} />
            </button>

            <button
              type="button"
              className="cupertino-context-item danger"
              onClick={() => setContextBatch(null)}
              aria-label="Cerrar menú de acciones"
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}><X size={14} /> Cancelar</span>
              <X size={15} />
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
