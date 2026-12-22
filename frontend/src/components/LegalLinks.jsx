import React from 'react';

const base = import.meta.env.BASE_URL || '/beantag/';
const linkStyle = { color: 'inherit', display: 'inline-block', padding: '12px 4px' };

export const AI_PHOTO_NOTICE = 'La foto se envía a un servicio de IA (Google Gemini o Groq) para leerla. No la guardamos.';

export default function LegalLinks() {
  return (
    <nav aria-label="Información legal" style={{ display: 'flex', justifyContent: 'center', gap: '16px', fontSize: '13px', color: 'var(--ink-muted)' }}>
      <a href={`${base}privacidad.html`} target="_blank" rel="noopener" style={linkStyle}>Privacidad</a>
      <a href={`${base}terminos.html`} target="_blank" rel="noopener" style={linkStyle}>Condiciones de uso</a>
    </nav>
  );
}
