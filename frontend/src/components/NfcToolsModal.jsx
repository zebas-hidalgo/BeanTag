import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Nfc, RefreshCw, Trash2, Copy, X, CheckCircle, Smartphone, Share2, ExternalLink, Search, Eraser, HelpCircle } from 'lucide-react';
import { copyToClipboard } from '../utils/clipboard';
import { apiUrl } from '../utils/api';

export default function NfcToolsModal({ onClose, batches: propBatches, showToast }) {
  const [batches, setBatches] = useState(() => Array.isArray(propBatches) ? propBatches : []);
  const hasNfc = typeof window !== 'undefined' && 'NDEFReader' in window;
  const isIos = typeof navigator !== 'undefined' && /iPhone|iPad|iPod/i.test(navigator.userAgent);
  
  const [activeTab, setActiveTab] = useState(hasNfc ? 'scan' : 'ios'); // 'ios' | 'scan' | 'format' | 'clone'
  const [selectedBatchId, setSelectedBatchId] = useState(() => (Array.isArray(propBatches) && propBatches.length > 0) ? propBatches[0].id : '');
  const [scannedData, setScannedData] = useState(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    if (Array.isArray(propBatches) && propBatches.length > 0) {
      setBatches(propBatches);
      if (!selectedBatchId) {
        setSelectedBatchId(propBatches[0].id);
      }
      return;
    }

    const token = localStorage.getItem('beantag-token');
    const headers = token ? { 'Authorization': `Bearer ${token}` } : {};

    fetch(apiUrl('api/batches'), { headers })
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) {
          setBatches(data);
          if (data.length > 0 && !selectedBatchId) {
            setSelectedBatchId(data[0].id);
          }
        }
      })
      .catch((err) => {
        console.error('Error fetching batches in NFC modal:', err);
      });
  }, [propBatches]);

  const getTargetUrl = (batchId) => {
    const id = batchId || selectedBatchId || (batches.length > 0 ? batches[0].id : '');
    const origin = window.location.origin;
    return id ? `${origin}/beantag/?batch=${encodeURIComponent(id)}&action=new_brew` : `${origin}/beantag/`;
  };

  const getAppDeepLinkUrl = (batchId) => {
    const id = batchId || selectedBatchId || (batches.length > 0 ? batches[0].id : '');
    return id ? `beantag://batch/${encodeURIComponent(id)}` : 'beantag://';
  };

  const handleCopyAppDeepLink = async (batchId) => {
    const url = getAppDeepLinkUrl(batchId);
    const targetId = batchId || selectedBatchId || (batches.length > 0 ? batches[0].id : '');
    if (!targetId) {
      if (showToast) showToast('Selecciona un lote para generar su enlace directo.', { type: 'error' });
      return;
    }
    const success = await copyToClipboard(url);
    setStatusMessage(success ? `Enlace directo iOS copiado: ${url}` : `Enlace directo iOS: ${url}`);
    if (showToast) {
      showToast(
        success
          ? 'Enlace beantag:// copiado para Apple Atajos (abre la App sin pasar por Safari).'
          : `Enlace: ${url}`,
        { type: success ? 'success' : 'info', duration: 4000 }
      );
    }
  };

  const handleCopyUrl = async (batchId) => {
    const url = getTargetUrl(batchId);
    const targetId = batchId || selectedBatchId || (batches.length > 0 ? batches[0].id : '');
    if (!targetId) {
      if (showToast) showToast('Selecciona un lote para generar su link NFC.', { type: 'error' });
      return;
    }
    const success = await copyToClipboard(url);
    if (success) {
      setStatusMessage(`Link NFC copiado: ${url}`);
      if (showToast) {
        showToast(`Link WebNFC copiado al portapapeles.`, { type: 'success', duration: 3500 });
      }
    } else {
      setStatusMessage(`URL del Lote: ${url}`);
      if (showToast) {
        showToast(`URL generada: ${url}`, { type: 'info', duration: 4000 });
      }
    }
  };

  const handleStartScan = async () => {
    if (!hasNfc) {
      if (showToast) showToast('WebNFC directo no disponible en este navegador. Usa la URL del lote.', { type: 'info' });
      return;
    }
    try {
      setIsProcessing(true);
      setStatusMessage('Acerca la etiqueta NFC para diagnosticar...');
      const ndef = new window.NDEFReader();
      await ndef.scan();
      ndef.onreading = (event) => {
        let rawUrl = '';
        for (const record of event.message.records) {
          if (record.recordType === 'url') {
            const decoder = new TextDecoder();
            rawUrl = decoder.decode(record.data);
          }
        }
        setScannedData({
          serialNumber: event.serialNumber || 'N/A',
          rawUrl: rawUrl || 'Registro sin URL legible',
          timestamp: new Date().toLocaleTimeString()
        });
        setStatusMessage('Etiqueta leída con éxito');
        setIsProcessing(false);
      };
    } catch (error) {
      setStatusMessage('Error: ' + error.message);
      setIsProcessing(false);
    }
  };

  const handleFormatTag = async () => {
    if (!hasNfc) {
      if (showToast) showToast('Escribe /empty usando NFC Tools en iOS.', { type: 'info' });
      return;
    }
    try {
      setIsProcessing(true);
      setStatusMessage('Acerca la etiqueta para limpiar/formatear...');
      const ndef = new window.NDEFReader();
      await ndef.write({
        records: [{ recordType: 'url', data: `${window.location.origin}/empty` }]
      });
      setStatusMessage('Etiqueta formateada y limpiada con éxito.');
      if (showToast) showToast('Etiqueta formateada.', { type: 'success' });
      setIsProcessing(false);
    } catch (error) {
      setStatusMessage('Error al formatear: ' + error.message);
      setIsProcessing(false);
    }
  };

  const handleCloneBatchTag = async () => {
    const targetId = selectedBatchId || (batches.length > 0 ? batches[0].id : '');
    if (!targetId) {
      if (showToast) showToast('Selecciona un lote para vincular.', { type: 'error' });
      return;
    }
    const targetUrl = getTargetUrl(targetId);

    if (!hasNfc) {
      await handleCopyUrl(targetId);
      return;
    }
    try {
      setIsProcessing(true);
      setStatusMessage(`Acerca la etiqueta para vincular lote ${targetId}...`);
      const ndef = new window.NDEFReader();
      await ndef.write({
        records: [{ recordType: 'url', data: targetUrl }]
      });
      setStatusMessage(`Tag vinculado con éxito al lote: ${targetId}`);
      if (showToast) showToast(`Tag grabado con lote ${targetId}`, { type: 'success' });
      setIsProcessing(false);
    } catch (error) {
      setIsProcessing(false);
      await handleCopyUrl(targetId);
      setStatusMessage(`WebNFC directo no permitido en HTTP. URL copiada al portapapeles: ${targetUrl}`);
    }
  };

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Herramientas NFC"
      onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
      tabIndex={-1}
      style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
        backgroundColor: 'rgba(18, 10, 8, 0.72)',
        zIndex: 'var(--z-modal)', display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 'calc(16px + env(safe-area-inset-top, 0px)) 16px calc(16px + env(safe-area-inset-bottom, 0px)) 16px',
        boxSizing: 'border-box',
        overflowY: 'auto',
        WebkitOverflowScrolling: 'touch'
      }}
      onClick={onClose}
    >
      <div className="candy-card static" style={{
        maxWidth: '440px', width: '100%', padding: '20px', boxSizing: 'border-box',
        maxHeight: 'calc(100dvh - 32px)',
        overflowY: 'auto',
        WebkitOverflowScrolling: 'touch',
        margin: 'auto',
        display: 'flex', flexDirection: 'column', gap: '14px',
        animation: 'softFadeIn 200ms ease-out',
        cursor: 'default'
      }} onClick={e => e.stopPropagation()}>
        
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ fontFamily: 'var(--font-heading)', fontSize: '15px', textTransform: 'uppercase', margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Nfc size={18} color="var(--color-crimson)" />
            Herramientas NFC {isIos ? '(iPhone / iOS)' : ''}
          </h3>
          <button type="button" className="bt-icon-btn" onClick={onClose} aria-label="Cerrar modal de herramientas NFC">
            <X size={18} />
          </button>
        </div>

        {/* Hardware Status Banner */}
        <div style={{
          padding: '8px 12px', borderRadius: 'var(--r-control)', border: '1px solid var(--border-color)',
          fontSize: '12px', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '8px',
          backgroundColor: hasNfc ? 'var(--ok-bg)' : 'var(--cryo-bg)',
          color: hasNfc ? 'var(--ok-text)' : 'var(--cryo-text)'
        }}>
          {hasNfc ? <CheckCircle size={14} /> : <Smartphone size={14} />}
          <span>
            {hasNfc 
              ? 'WebNFC Disponible Directamente (Chrome Android)' 
              : 'Lectura Nativa iOS Activada (iPhone XS / 11 / 12 / 13 / 14 / 15 / 16)'}
          </span>
        </div>

        {/* Action Tabs */}
        <div className="filter-scroll-container" style={{ gap: '6px' }}>
          <button
            type="button"
            className={`filter-chip ${activeTab === 'ios' ? 'active' : ''}`}
            style={{ minWidth: '44px', minHeight: '44px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
            onClick={() => setActiveTab('ios')}
          >
            <Smartphone size={14} aria-hidden="true" /> Modo iPhone
          </button>
          {hasNfc && (
            <>
              <button
                type="button"
                className={`filter-chip ${activeTab === 'scan' ? 'active' : ''}`}
                style={{ minWidth: '44px', minHeight: '44px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                onClick={() => { setActiveTab('scan'); setStatusMessage(''); }}
              >
                <Search size={14} aria-hidden="true" /> Diagnosticar
              </button>
              <button
                type="button"
                className={`filter-chip ${activeTab === 'format' ? 'active' : ''}`}
                style={{ minWidth: '44px', minHeight: '44px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                onClick={() => { setActiveTab('format'); setStatusMessage(''); }}
              >
                <Eraser size={14} aria-hidden="true" /> Formatear
              </button>
              <button
                type="button"
                className={`filter-chip ${activeTab === 'clone' ? 'active' : ''}`}
                style={{ minWidth: '44px', minHeight: '44px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                onClick={() => { setActiveTab('clone'); setStatusMessage(''); }}
              >
                <Copy size={14} aria-hidden="true" /> Clonar Lote
              </button>
            </>
          )}
        </div>

        {/* Tab 1: iOS iPhone Native Mode */}
        {activeTab === 'ios' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ background: 'var(--bg-canvas)', padding: '12px', borderRadius: 'var(--r-control)', border: '1px solid var(--line)', fontSize: '12px', lineHeight: '1.45' }}>
              <strong style={{ color: 'var(--accent-text)', display: 'block', marginBottom: '4px' }}>
                <HelpCircle size={14} style={{marginRight:'4px',verticalAlign:'middle'}} /> Abrir directo en la App BeanTag (sin pasar por Safari)
              </strong>
              Con Sideloadly gratuito, iOS abre las etiquetas <code>https://</code> en Safari por política de Apple. Para saltar directo a la App en &lt;1 s:<br/>
              1. Copia el enlace <strong><code>beantag://</code></strong> de abajo.<br/>
              2. Abre <strong>Atajos</strong> (iPhone) → <strong>Automatización</strong> → <strong>+</strong> → <strong>NFC</strong> → escanea tu etiqueta → elige <strong>Ejecutar de inmediato</strong>.<br/>
              3. Agrega la acción <strong>Abrir URL</strong> y pega el enlace <code>beantag://</code>.
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <label htmlFor="bt-nfctoolsmodal-1" style={{ fontSize: '12px', fontWeight: 'bold', fontFamily: 'var(--font-heading)', textTransform: 'uppercase' }}>
                Seleccionar Lote de Café:
              </label>
              <select id="bt-nfctoolsmodal-1" aria-label="Seleccionar Lote de Café:"
                className="candy-input"
                value={selectedBatchId}
                onChange={e => setSelectedBatchId(e.target.value)}
                style={{ width: '100%', boxSizing: 'border-box' }}
              >
                {(Array.isArray(batches) ? batches : []).map(b => (
                  <option key={b.id} value={b.id}>
                    {b.name || b.coffee_name} ({b.roaster}) - ID: {b.id}
                  </option>
                ))}
              </select>

              <label htmlFor="bt-nfctoolsmodal-app" style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--accent-text)', marginTop: '4px' }}>
                1. Enlace directo App iOS (para Apple Atajos · sin Safari):
              </label>
              <div style={{ display: 'flex', gap: '6px' }}>
                <input id="bt-nfctoolsmodal-app" aria-label="Enlace directo App iOS para Apple Atajos"
                  type="text"
                  readOnly
                  className="candy-input"
                  value={getAppDeepLinkUrl(selectedBatchId)}
                  onClick={e => e.target.select()}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    margin: 0,
                    fontFamily: 'var(--font-mono)',
                    fontSize: '12px',
                    backgroundColor: 'var(--bg-canvas)',
                    cursor: 'pointer'
                  }}
                />
                <button
                  type="button"
                  className="btn-candy primary"
                  onClick={() => handleCopyAppDeepLink(selectedBatchId)}
                  style={{ padding: '8px 12px', margin: 0, whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px' }}
                >
                  <Copy size={13} />
                  <span>Copiar</span>
                </button>
              </div>

              <label htmlFor="bt-nfctoolsmodal-2" style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-text-muted)', marginTop: '4px' }}>
                2. URL Web universal (para NFC Tools / QR / Android / invitados):
              </label>
              <input id="bt-nfctoolsmodal-2" aria-label="URL Directa para NFC / QR (Haz clic para seleccionar todo):"
                type="text"
                readOnly
                className="candy-input"
                value={getTargetUrl(selectedBatchId)}
                onClick={e => e.target.select()}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '12px',
                  backgroundColor: 'var(--bg-canvas)',
                  cursor: 'pointer'
                }}
              />

              <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                <button
                  type="button"
                  className="barista-btn-secondary"
                  onClick={() => handleCopyUrl(selectedBatchId)}
                  style={{ padding: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', flex: 1, margin: 0 }}
                >
                  <Copy size={14} />
                  Copiar URL Web
                </button>

                {typeof navigator !== 'undefined' && navigator.share && (
                  <button
                    type="button"
                    className="btn-candy"
                    onClick={() => {
                      const url = getTargetUrl(selectedBatchId);
                      navigator.share({
                        title: 'BeanTag Specialty Coffee',
                        text: `Ficha de café ${selectedBatchId}`,
                        url: url
                      }).catch(() => {});
                    }}
                    style={{ padding: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', flex: 1, margin: 0 }}
                  >
                    <Share2 size={14} />
                    Compartir
                  </button>
                )}
              </div>
            </div>

            <p style={{ fontSize: '12px', color: 'var(--color-text-muted)', margin: 0, textAlign: 'center', lineHeight: '1.3' }}>
              Pega la URL copiada en la app gratuita <strong>NFC Tools para iPhone</strong> (App Store) o en la app <strong>Atajos</strong> de Apple para grabar frascos o tubos en 2 segundos.
            </p>
          </div>
        )}

        {/* Chrome Android / Direct WebNFC Tabs */}
        {activeTab === 'scan' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <p style={{ fontSize: '12px', margin: 0, lineHeight: '1.4' }}>
              Lee el contenido RAW de cualquier etiqueta NFC cercana.
            </p>
            <button type="button" className="btn-candy primary" onClick={handleStartScan} disabled={isProcessing} style={{ padding: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
              <RefreshCw size={14} className={isProcessing ? 'spin' : ''} />
              Iniciar Escaneo Diagnóstico
            </button>
            {scannedData && (
              <div style={{ background: 'var(--bg-canvas)', padding: '10px', border: '2px solid var(--border-color)', borderRadius: 'var(--r-xs)', fontSize: '12px', fontFamily: 'monospace' }}>
                <div><strong>Nº Serie:</strong> {scannedData.serialNumber}</div>
                <div><strong>URL RAW:</strong> {scannedData.rawUrl}</div>
                <div><strong>Hora:</strong> {scannedData.timestamp}</div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'format' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <p style={{ fontSize: '12px', margin: 0, lineHeight: '1.4' }}>
              Formatea la etiqueta escribiendo un registro URL neutro (`/empty`).
            </p>
            <button type="button" className="btn-candy" onClick={handleFormatTag} disabled={isProcessing} style={{ padding: '10px', color: 'var(--bad)', borderColor: 'var(--bad)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
              <Trash2 size={14} />
              Formatear & Limpiar Tag
            </button>
          </div>
        )}

        {activeTab === 'clone' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <p style={{ fontSize: '12px', margin: 0, lineHeight: '1.4' }}>
              Selecciona un lote y grábalo rápidamente a cualquier tag NFC cercano.
            </p>
            <select
              className="candy-input"
              value={selectedBatchId}
              onChange={e => setSelectedBatchId(e.target.value)}
              style={{ width: '100%', boxSizing: 'border-box' }}
            >
              {(Array.isArray(batches) ? batches : []).map(b => (
                <option key={b.id} value={b.id}>
                  {b.name || b.coffee_name} ({b.roaster}) - ID: {b.id}
                </option>
              ))}
            </select>
            <button type="button" className="btn-candy primary" onClick={handleCloneBatchTag} disabled={isProcessing} style={{ padding: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
              <Copy size={14} />
              Grabar Lote Seleccionado
            </button>
          </div>
        )}

        {statusMessage && (
          <div style={{
            padding: '8px', fontSize: '12px', fontWeight: 'bold', textAlign: 'center',
            border: '2px solid var(--border-color)', borderRadius: 'var(--r-xs)',
            backgroundColor: 'var(--bg-card)'
          }}>
            {statusMessage}
          </div>
        )}

      </div>
    </div>,
    document.body
  );
}
