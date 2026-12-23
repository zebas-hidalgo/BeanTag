import React from 'react';
import { ACCESSORY_ART } from './accessories';

const VIEW = { beret: '-70 -78 140 100', flower: '-46 -46 110 100', medal: '-36 -36 72 72' };

/** An accessory on its own, for lists. */
export default function AccessoryIcon({ name, size = 48 }) {
  return (
    <svg width={size} height={size} viewBox={VIEW[name]} aria-hidden="true" focusable="false" style={{ flexShrink: 0 }}>
      {ACCESSORY_ART[name].shapes.map(({ fill, d, turn, edge }, i) => (
        <path key={i} fill={fill} d={d} stroke={edge} strokeWidth={edge && 2} transform={turn ? `rotate(${turn})` : undefined} />
      ))}
    </svg>
  );
}
