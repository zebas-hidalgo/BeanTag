import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

// Luxury 4-color BeanTag 2027 editorial palette per slide:
// Obsidian (#0B0F10), Aqua Splash (#85CED1), Alabaster Cream (#F4EFE6), Cereza Roast (#B93524)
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
  precision highp float;
  varying vec2 vUv;

  uniform float uTime;
  uniform float uEnergy;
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
    vec2 uv = (vUv - 0.5) * aspect + uTilt * 0.055;
    float t = uTime * 0.14;

    vec2 q = vec2(
      fbm(uv * 1.25 + vec2(0.0, t)),
      fbm(uv * 1.25 + vec2(5.2, -t * 0.78))
    );
    float f = fbm(uv * 1.5 + q * (1.3 + uEnergy * 0.35) + vec2(t * 0.32, -t * 0.22));

    float silkA = smoothstep(0.16, 0.85, f);
    float silkB = smoothstep(0.30, 0.92, dot(q, vec2(0.65, 0.55)));
    // Luminous caustic silk ribbon crest
    float ribbon = pow(max(0.0, 1.0 - abs(f * 2.05 - 1.0)), 4.5);

    vec3 col = mix(uColorBg, uColorA, silkA * (0.52 + uEnergy * 0.18));
    col = mix(col, uColorB, silkB * (0.38 + uEnergy * 0.16));
    col = mix(col, uColorCrest, ribbon * (0.14 + uEnergy * 0.12));

    // Upper-center gallery spotlight & subtle framing vignette
    float spot = 1.0 - smoothstep(0.0, 0.85, length((vUv - vec2(0.5, 0.34)) * vec2(1.1, 1.3)));
    col *= mix(0.86, 1.06, spot);

    // Fine film-grain dithering prevents OLED color banding
    float grain = (hash(gl_FragCoord.xy + fract(uTime * 19.0)) - 0.5) * 0.022;
    col = clamp(col + grain, 0.0, 1.0);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export default function WrappedStage3D({ slide = 0, getEnergy, tiltRef }) {
  const containerRef = useRef(null);
  const slideRef = useRef(slide);
  const energyFnRef = useRef(getEnergy);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    slideRef.current = slide;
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
        powerPreference: 'high-performance'
      });
    } catch (_) {
      setWebglFailed(true);
      return undefined;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const initialPal = SHADER_PALETTES[Math.max(0, Math.min(7, Number(slideRef.current) || 0))];
    const curBg = new THREE.Color(initialPal.bg);
    const curA = new THREE.Color(initialPal.a);
    const curB = new THREE.Color(initialPal.b);
    const curCrest = new THREE.Color(initialPal.crest);
    const targetBg = new THREE.Color(initialPal.bg);
    const targetA = new THREE.Color(initialPal.a);
    const targetB = new THREE.Color(initialPal.b);
    const targetCrest = new THREE.Color(initialPal.crest);

    const uniforms = {
      uTime: { value: 0 },
      uEnergy: { value: 0.15 },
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

    const animate = (now) => {
      rafId = window.requestAnimationFrame(animate);
      const sIdx = Math.max(0, Math.min(7, Number(slideRef.current) || 0));
      const pal = SHADER_PALETTES[sIdx] || SHADER_PALETTES[0];

      targetBg.setHex(pal.bg);
      targetA.setHex(pal.a);
      targetB.setHex(pal.b);
      targetCrest.setHex(pal.crest);
      curBg.lerp(targetBg, 0.055);
      curA.lerp(targetA, 0.055);
      curB.lerp(targetB, 0.055);
      curCrest.lerp(targetCrest, 0.055);

      uniforms.uTime.value = (now - t0) * 0.001;
      const rawE = typeof energyFnRef.current === 'function' ? energyFnRef.current() : 0.14;
      uniforms.uEnergy.value += (rawE - uniforms.uEnergy.value) * 0.12;

      const tx = tiltRef?.current?.x || 0;
      const ty = tiltRef?.current?.y || 0;
      uniforms.uTilt.value.x += (tx - uniforms.uTilt.value.x) * 0.08;
      uniforms.uTilt.value.y += (ty - uniforms.uTilt.value.y) * 0.08;

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      if (renderer.domElement && renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [tiltRef]);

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
