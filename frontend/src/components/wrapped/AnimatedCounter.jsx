import React, { useEffect, useRef } from 'react';
import { animate, useReducedMotion } from 'framer-motion';
import { EASE_APPLE } from './motionPresets';

/**
 * Direct-DOM numeric counter driven by Framer Motion's `animate()`.
 * Produces zero React re-renders per frame while respecting `prefers-reduced-motion`.
 */
const AnimatedCounter = React.memo(function AnimatedCounter({
  value = 0,
  decimals = 0,
  duration = 0.88,
  suffix = '',
  prefix = '',
  className = '',
  style = {}
}) {
  const spanRef = useRef(null);
  const reduced = useReducedMotion();
  const target = Number(value) || 0;

  useEffect(() => {
    const node = spanRef.current;
    if (!node) return undefined;

    const formatNum = (v) =>
      decimals > 0
        ? Number(v).toFixed(decimals)
        : Math.round(v).toLocaleString('es-CL');

    if (reduced || duration <= 0) {
      node.textContent = `${prefix}${formatNum(target)}${suffix}`;
      return undefined;
    }

    node.textContent = `${prefix}${formatNum(0)}${suffix}`;
    const controls = animate(0, target, {
      duration,
      ease: EASE_APPLE,
      onUpdate: (latest) => {
        if (spanRef.current) {
          spanRef.current.textContent = `${prefix}${formatNum(latest)}${suffix}`;
        }
      }
    });

    return () => controls.stop();
  }, [target, decimals, duration, suffix, prefix, reduced]);

  const initialFormatted = decimals > 0
    ? target.toFixed(decimals)
    : Math.round(target).toLocaleString('es-CL');

  return (
    <span ref={spanRef} className={className} style={style}>
      {`${prefix}${initialFormatted}${suffix}`}
    </span>
  );
});

export default AnimatedCounter;
