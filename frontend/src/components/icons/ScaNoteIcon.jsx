import React from 'react';
import { NOTE_ART } from './noteArt';
import { noteInfo } from '../../utils/scaNotes';

/** The drawing of a flavour note, inked like a stamp: line work over a tint printed off register. */
export default function ScaNoteIcon({ note, size = 16 }) {
  const { art, color } = noteInfo(note);
  const [body, lines, solid] = NOTE_ART[art];
  return (
    <svg className="bt-sca-icon" style={{ '--note-icon': color }} width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {body && <path className="bt-sca-tint" d={body} transform="translate(1.3 1.1)" fill="currentColor" />}
      <path d={body + lines} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      {solid && <path d={solid} fill="currentColor" />}
    </svg>
  );
}
