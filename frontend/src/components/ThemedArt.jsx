import React, { useState } from 'react';

/**
 * Editorial Nanobanana image frame integrated with BeanTag's Crema, Tueste & Barra OLED themes.
 * Uses lazy decoding, explicit aspect ratio (CLS = 0), soft scrims, and hides cleanly
 * in `.mode-barra` OLED brew mode via `.bt-art-decor`.
 */
export default function ThemedArt({
  src,
  alt = '',
  width,
  height,
  aspectRatio = '16 / 9',
  scrim = 'none',
  className = '',
  style = {},
  imgStyle = {},
  fallback = null
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) return fallback;

  const cleanSrc = src.startsWith('http') || src.startsWith('data:')
    ? src
    : `${import.meta.env.BASE_URL}${src.replace(/^\/+/, '')}`;

  return (
    <div
      className={`bt-art-frame bt-art-decor ${className}`.trim()}
      style={{
        position: 'relative',
        overflow: 'hidden',
        aspectRatio,
        borderRadius: 'var(--r-tile)',
        border: '1px solid var(--line)',
        background: 'var(--fill)',
        ...style
      }}
    >
      <img
        src={cleanSrc}
        alt={alt}
        width={width}
        height={height}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className="bt-art-img"
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          display: 'block',
          ...imgStyle
        }}
      />
      {scrim !== 'none' && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            background: scrim === 'bottom'
              ? 'linear-gradient(180deg, transparent 22%, color-mix(in srgb, var(--surface) 88%, transparent) 100%)'
              : scrim === 'left'
                ? 'linear-gradient(90deg, color-mix(in srgb, var(--surface) 88%, transparent) 0%, transparent 66%)'
                : scrim === 'dark'
                  ? 'linear-gradient(180deg, rgba(18,15,13,0.12) 0%, rgba(18,15,13,0.72) 100%)'
                  : scrim
          }}
        />
      )}
    </div>
  );
}
