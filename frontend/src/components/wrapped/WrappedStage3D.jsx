import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

// Luxury 4-color BeanTag 2027 editorial palette per slide:
// Obsidian (#090D0E), Aqua Splash (#85CED1), Alabaster Cream (#F4EFE6), Cereza Roast (#B33020)
const SHADER_PALETTES = [
  { bg: 0x090d0e, a: 0x164146, b: 0x85ced1, crest: 0x85ced1 }, // 0: Portada Obsidian Velvet + Aqua Silk
  { bg: 0x7bc6ca, a: 0xa6e0e3, b: 0x5aaeb3, crest: 0xe6f8f9 }, // 1: Aqua Splash Pantone 2027 Luminous
  { bg: 0xf4efe6, a: 0xe9dcc9, b: 0xd9e8e9, crest: 0xffffff }, // 2: Alabaster Sunlit Paper
  { bg: 0xb33020, a: 0xd4523e, b: 0x6f1910, crest: 0xf4a261 }, // 3: Cereza Roast Editorial
  { bg: 0x071215, a: 0x103c42, b: 0x20686f, crest: 0x85ced1 }, // 4: Deep Ocean Coffee Belt
  { bg: 0xf4efe6, a: 0xeed5ca, b: 0xd3ebed, crest: 0xffffff }, // 5: Alabaster Botanical Cream
  { bg: 0x090d0e, a: 0x382a18, b: 0x194247, crest: 0xe8b86d }, // 6: Gallery Obsidian Gold
  { bg: 0x090d0e, a: 0x1b474c, b: 0x451712, crest: 0x85ced1 }  // 7: Final Collector Obsidian
];

const VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision mediump float;
  varying vec2 vUv;

  uniform float uTime;
  uniform float uEnergy;
  uniform float uSwipe;
  uniform float uPulse;
  uniform vec2 uTilt;
  uniform vec2 uResolution;
  uniform vec3 uColorBg;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uColorCrest;

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += amp * noise(p);
      p = rot * p * 1.92 + vec2(1.7, 9.2);
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 aspect = vec2(uResolution.x / max(1.0, uResolution.y), 1.0);
    vec2 uv = (vUv - 0.5) * aspect + uTilt * 0.055 + vec2(uSwipe * 0.16, 0.0);
    float t = uTime * 0.14;

    vec2 q = vec2(
      fbm(uv * 1.25 + vec2(0.0, t)),
      fbm(uv * 1.25 + vec2(5.2, -t * 0.78))
    );
    float f = fbm(uv * 1.5 + q * (1.3 + uEnergy * 0.35 + uPulse * 0.25) + vec2(t * 0.32, -t * 0.22));

    float silkA = smoothstep(0.16, 0.85, f);
    float silkB = smoothstep(0.30, 0.92, dot(q, vec2(0.65, 0.55)));
    float ribbon = pow(max(0.0, 1.0 - abs(f * 2.05 - 1.0)), 4.5);

    vec3 col = mix(uColorBg, uColorA, silkA * (0.52 + uEnergy * 0.18));
    col = mix(col, uColorB, silkB * (0.38 + uEnergy * 0.16));
    col = mix(col, uColorCrest, ribbon * (0.14 + uEnergy * 0.12 + uPulse * 0.18));

    float spot = 1.0 - smoothstep(0.0, 0.85, length((vUv - vec2(0.5, 0.34)) * vec2(1.1, 1.3)));
    col *= mix(0.86, 1.06, spot);

    float grain = (hash(gl_FragCoord.xy + fract(uTime * 19.0)) - 0.5) * 0.020;
    col = clamp(col + grain, 0.0, 1.0);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export default function WrappedStage3D({ slide = 0, getEnergy, tiltRef, swipeRef }) {
  const containerRef = useRef(null);
  const slideRef = useRef(slide);
  const energyFnRef = useRef(getEnergy);
  const targetColorsRef = useRef(null);
  const pulseTriggerRef = useRef(0);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const safeIdx = Math.max(0, Math.min(7, Number(slide) || 0));
    slideRef.current = safeIdx;
    const pal = SHADER_PALETTES[safeIdx] || SHADER_PALETTES[0];
    if (targetColorsRef.current) {
      targetColorsRef.current.bg.setHex(pal.bg);
      targetColorsRef.current.a.setHex(pal.a);
      targetColorsRef.current.b.setHex(pal.b);
      targetColorsRef.current.crest.setHex(pal.crest);
    }
    pulseTriggerRef.current = 1.0;
  }, [slide]);

  useEffect(() => {
    energyFnRef.current = getEnergy;
  }, [getEnergy]);

  useEffect(() => {
    const host = containerRef.current;
    if (!host || typeof window === 'undefined') return undefined;

    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: false,
        powerPreference: 'high-performance'
      });
    } catch (_) {
      setWebglFailed(true);
      return undefined;
    }

    const isCoarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isCoarse ? 1.25 : 1.5));
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    host.appendChild(renderer.domElement);

    const onContextLost = (ev) => {
      ev.preventDefault();
      setWebglFailed(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const initialPal = SHADER_PALETTES[Math.max(0, Math.min(7, Number(slideRef.current) || 0))];
    const curBg = new THREE.Color(initialPal.bg);
    const curA = new THREE.Color(initialPal.a);
    const curB = new THREE.Color(initialPal.b);
    const curCrest = new THREE.Color(initialPal.crest);
    targetColorsRef.current = {
      bg: new THREE.Color(initialPal.bg),
      a: new THREE.Color(initialPal.a),
      b: new THREE.Color(initialPal.b),
      crest: new THREE.Color(initialPal.crest)
    };

    const uniforms = {
      uTime: { value: 0 },
      uEnergy: { value: 0.15 },
      uSwipe: { value: 0 },
      uPulse: { value: 0 },
      uTilt: { value: new THREE.Vector2(0, 0) },
      uResolution: { value: new THREE.Vector2(host.clientWidth || 390, host.clientHeight || 844) },
      uColorBg: { value: curBg },
      uColorA: { value: curA },
      uColorB: { value: curB },
      uColorCrest: { value: curCrest }
    };

    const geometry = new THREE.PlaneGeometry(2, 2);
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms,
      depthWrite: false,
      depthTest: false
    });
    const quad = new THREE.Mesh(geometry, material);
    scene.add(quad);

    const handleResize = () => {
      if (!host) return;
      const w = Math.max(1, host.clientWidth);
      const h = Math.max(1, host.clientHeight);
      uniforms.uResolution.value.set(w, h);
      renderer.setSize(w, h, false);
    };
    handleResize();
    window.addEventListener('resize', handleResize);

    let rafId = 0;
    const t0 = performance.now();
    let prevTime = t0;

    const animate = (now) => {
      if (document.hidden) {
        rafId = 0;
        prevTime = now;
        return;
      }
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) * 0.001));
      prevTime = now;

      const dampColor = 1 - Math.exp(-3.4 * dt);
      const dampTilt = 1 - Math.exp(-6.0 * dt);
      const dampSwipe = 1 - Math.exp(-10.0 * dt);
      const dampEnergy = 1 - Math.exp(-7.5 * dt);

      const targets = targetColorsRef.current;
      if (targets) {
        curBg.lerp(targets.bg, dampColor);
        curA.lerp(targets.a, dampColor);
        curB.lerp(targets.b, dampColor);
        curCrest.lerp(targets.crest, dampColor);
      }

      if (pulseTriggerRef.current > 0.001) {
        uniforms.uPulse.value = Math.max(uniforms.uPulse.value, pulseTriggerRef.current);
        pulseTriggerRef.current = 0;
      }
      uniforms.uPulse.value *= Math.exp(-3.8 * dt);

      uniforms.uTime.value = (now - t0) * 0.001;
      const rawE = typeof energyFnRef.current === 'function' ? energyFnRef.current() : 0.14;
      uniforms.uEnergy.value += (rawE - uniforms.uEnergy.value) * dampEnergy;

      const tx = tiltRef?.current?.x || 0;
      const ty = tiltRef?.current?.y || 0;
      uniforms.uTilt.value.x += (tx - uniforms.uTilt.value.x) * dampTilt;
      uniforms.uTilt.value.y += (ty - uniforms.uTilt.value.y) * dampTilt;

      const sw = swipeRef?.current || 0;
      uniforms.uSwipe.value += (sw - uniforms.uSwipe.value) * dampSwipe;

      renderer.render(scene, camera);
    };

    const handleVis = () => {
      if (!document.hidden && !rafId) {
        prevTime = performance.now();
        rafId = window.requestAnimationFrame(animate);
      }
    };
    document.addEventListener('visibilitychange', handleVis);

    rafId = window.requestAnimationFrame(animate);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVis);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      try { renderer.forceContextLoss(); } catch (_) {}
      if (renderer.domElement && renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [tiltRef, swipeRef]);

  if (webglFailed) return null;

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: 1
      }}
    />
  );
}
