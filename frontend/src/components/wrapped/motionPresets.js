import React from 'react';
import { m } from 'framer-motion';

export const SPRING_SNAPPY = { type: 'spring', stiffness: 460, damping: 32, mass: 0.85 };
export const SPRING_EDITORIAL = { type: 'spring', stiffness: 310, damping: 28, mass: 0.95 };
export const SPRING_CARD_TILT = { stiffness: 240, damping: 24, mass: 0.7 };
export const EASE_APPLE = [0.22, 1, 0.36, 1];

// Pure GPU translateY mask reveal (no clip-path repaints on iOS WebKit)
export function MaskReveal({ children, delay = 0, y = 26, className = '', style = {} }) {
  return React.createElement(
    'div',
    { style: { overflow: 'hidden', ...style }, className },
    React.createElement(
      m.div,
      {
        initial: { opacity: 0, y },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.52, delay, ease: EASE_APPLE }
      },
      children
    )
  );
}
