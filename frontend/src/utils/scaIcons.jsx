import React from 'react';
import ScaNoteIcon from '../components/icons/ScaNoteIcon';
import { getScaCategory, getScaColorForNote } from './scaNotes';

export { ScaNoteIcon, getScaCategory, getScaColorForNote };

export const stripEmojis = (text) => {
  if (!text) return '';
  return text.replace(/([\u2700-\u27BF]|[\uE000-\uF8FF]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|[\u2011-\u26FF]|\uD83E[\uDD10-\uDDFF])/g, '').trim();
};

export function cleanNotesString(notes) {
  if (!notes) return '';
  let str = stripEmojis(String(notes)).trim();
  // Strip [Notas: ...] or [Nota: ...] or [Notes: ...]
  str = str.replace(/\[\s*(?:notas?|notes?)\s*:\s*([^\]]+)\]/gi, '$1');
  // Strip leading [Notas: or Notas: or [Nota: or Nota: or [Notes: or Notes: or [
  str = str.replace(/^\s*\[?\s*(?:notas?|notes?)\s*:?\s*/gi, '');
  // Strip closing ] or dangling brackets
  str = str.replace(/[\[\]]/g, '');
  return str.trim();
}

export function RenderScaChips({ notesStr, maxChips = 4 }) {
  if (!notesStr) return null;
  const clean = cleanNotesString(notesStr);
  const notesPart = clean.includes(' | ') ? clean.split(' | ')[0] : clean;
  const notesList = notesPart.split(/[,|•]/).map(s => s.trim()).filter(Boolean).slice(0, maxChips);
  if (notesList.length === 0) return null;

  return (
    <div className="bt-notes">
      {notesList.map((note, idx) => {
        return (
          <span key={idx} className="bt-note bt-note-sca" style={{ '--note-icon': getScaColorForNote(note).border }}>
            <ScaNoteIcon note={note} size={16} />
            {note.charAt(0).toUpperCase() + note.slice(1).toLowerCase()}
          </span>
        );
      })}
    </div>
  );
}

const SCA_CANVAS_PALETTE = {
  floral:    { bg: '#F3E8FF', border: '#9333EA', icon: '#7E22CE', badgeBg: '#9333EA', badgeIcon: '#FFFFFF' },
  herbal:    { bg: '#DCFCE7', border: '#16A34A', icon: '#15803D', badgeBg: '#16A34A', badgeIcon: '#FFFFFF' },
  berries:   { bg: '#FFE4E6', border: '#E11D48', icon: '#BE123C', badgeBg: '#E11D48', badgeIcon: '#FFFFFF' },
  citrus:    { bg: '#FEF3C7', border: '#D97706', icon: '#B45309', badgeBg: '#EA580C', badgeIcon: '#FFFFFF' },
  fruit:     { bg: '#FFEDD5', border: '#EA580C', icon: '#C2410C', badgeBg: '#F97316', badgeIcon: '#FFFFFF' },
  sweet:     { bg: '#FEF9C3', border: '#CA8A04', icon: '#A16207', badgeBg: '#D97706', badgeIcon: '#FFFFFF' },
  nuts:      { bg: '#FDE68A', border: '#92400E', icon: '#78350F', badgeBg: '#92400E', badgeIcon: '#FFFFFF' },
  chocolate: { bg: '#F5EFE6', border: '#57534E', icon: '#44403C', badgeBg: '#57361C', badgeIcon: '#FFFFFF' },
  spices:    { bg: '#FEE2E2', border: '#DC2626', icon: '#B91C1C', badgeBg: '#DC2626', badgeIcon: '#FFFFFF' },
  cereals:   { bg: '#FEF3C7', border: '#B45309', icon: '#92400E', badgeBg: '#B45309', badgeIcon: '#FFFFFF' },
  roasted:   { bg: '#FFEDD5', border: '#C2410C', icon: '#9A3412', badgeBg: '#C2410C', badgeIcon: '#FFFFFF' },
  tobacco:   { bg: '#E7E5E4', border: '#57534E', icon: '#44403C', badgeBg: '#57534E', badgeIcon: '#FFFFFF' },
  vegetal:   { bg: '#D1FAE5', border: '#059669', icon: '#047857', badgeBg: '#059669', badgeIcon: '#FFFFFF' },
  fermented: { bg: '#FCE7F3', border: '#BE185D', icon: '#9D174D', badgeBg: '#BE185D', badgeIcon: '#FFFFFF' },
  acidity:   { bg: '#E0F2FE', border: '#0284C7', icon: '#0369A1', badgeBg: '#0284C7', badgeIcon: '#FFFFFF' },
  default:   { bg: '#F1F5F9', border: '#475569', icon: '#334155', badgeBg: '#334155', badgeIcon: '#FFFFFF' }
};

export function getScaCanvasPalette(tagLabel) {
  const cat = getScaCategory(tagLabel);
  return SCA_CANVAS_PALETTE[cat] || SCA_CANVAS_PALETTE.default;
}
