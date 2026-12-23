// Drawings of what the companions can wear, in the same flat style and 512-unit canvas as the rigs.
// Each one is drawn around its own anchor (0,0); FIT says where that anchor sits on each companion.
const petal = 'M0 -5C-13 -12 -13 -31 0 -37C13 -31 13 -12 0 -5Z';

export const ACCESSORY_ART = {
  beret: {
    shapes: [
      { fill: '#0e5256', d: 'M-3 -50C-4 -58 0 -64 6 -66L11 -61C7 -58 6 -54 7 -49Z' },
      { fill: '#136a6f', d: 'M-42 -4C-66 -12 -62 -38 -34 -47C-6 -57 38 -55 58 -37C74 -22 62 -5 42 -3Z' },
      { fill: '#88cdce', d: 'M-43 -9C-16 -19 17 -19 43 -8L41 6C16 -4 -16 -5 -41 5Z' }
    ]
  },
  flower: {
    shapes: [
      { fill: '#136a6f', d: 'M4 6C22 -2 46 4 58 24C38 34 14 28 4 6Z' },
      { fill: '#0e5256', d: 'M-2 6C-20 10 -32 28 -30 48C-10 44 4 28 -2 6Z' },
      ...[0, 72, 144, 216, 288].map((turn) => ({ fill: '#faf8f4', d: petal, turn, edge: '#c9bda6' })),
      { fill: '#e0a83c', d: 'M-9 0A9 9 0 1 0 9 0A9 9 0 1 0 -9 0Z' }
    ]
  },
  medal: {
    shapes: [
      { fill: '#b67a1c', d: 'M-28 0A28 28 0 1 0 28 0A28 28 0 1 0 -28 0Z' },
      { fill: '#f0c04f', d: 'M-22 0A22 22 0 1 0 22 0A22 22 0 1 0 -22 0Z' },
      { fill: '#6b3a1e', d: 'M-9 11C-18 2 -10 -14 4 -15C16 -14 16 4 6 12C1 16 -5 15 -9 11Z' },
      { fill: '#f0c04f', d: 'M5 -15C-4 -8 6 2 -5 13L-8 11C0 2 -8 -7 1 -15Z' }
    ]
  }
};

// [x, y, degrees, scale]
export const ACCESSORY_FIT = {
  cat:   { beret: [199, 72, -5, 0.86], flower: [272, 84, 12, 0.88], medal: [181, 268, 0, 1] },
  fox:   { beret: [188, 80, -5, 0.86], flower: [262, 82, 12, 0.88], medal: [176, 268, 0, 1] },
  shiba: { beret: [188, 64, -5, 0.86], flower: [258, 74, 12, 0.88], medal: [176, 268, 0, 1] },
  owl:   { beret: [218, 62, -4, 1], flower: [296, 84, 12, 0.92], medal: [196, 262, 0, 1] },
  bear:  { beret: [208, 42, -5, 0.96], flower: [274, 70, 12, 0.92], medal: [186, 244, 0, 1] },
  crow:  { beret: [198, 43, 6, 0.92], flower: [252, 60, 12, 0.88], medal: [182, 232, 0, 1] }
};
