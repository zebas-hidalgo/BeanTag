import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

const SLIDE_THREE_PALETTES = [
  { particle: 0x85ced1, key: 0x85ced1, rim: 0xc23b22 }, // 0: Intro Aqua Splash
  { particle: 0x85ced1, key: 0xb97a57, rim: 0x85ced1 }, // 1: Ritual Beans
  { particle: 0xf4a261, key: 0xf4a261, rim: 0x85ced1 }, // 2: Ritmo & Racha
  { particle: 0x85ced1, key: 0x85ced1, rim: 0xecf6f6 }, // 3: Método Rey
  { particle: 0x5eead4, key: 0x85ced1, rim: 0xf4a261 }, // 4: Mapa de Orígenes
  { particle: 0xf06449, key: 0xf4a261, rim: 0x85ced1 }, // 5: ADN Sensorial
  { particle: 0xe8b86d, key: 0xe8b86d, rim: 0x85ced1 }, // 6: Mejor Taza
  { particle: 0x85ced1, key: 0x85ced1, rim: 0xe8b86d }  // 7: Clímax 2027
];

function createSoftParticleTexture() {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function latLonToVector3(lat, lon, radius) {
  const phi = (90 - Number(lat || 0)) * (Math.PI / 180);
  const theta = (Number(lon || 0) + 180) * (Math.PI / 180);
  return new THREE.Vector3(
    -(radius * Math.sin(phi) * Math.cos(theta)),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
}

export default function WrappedStage3D({
  slide = 0,
  originsList = [],
  getEnergy,
  tiltRef
}) {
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

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance'
      });
    } catch (_) {
      setWebglFailed(true);
      return undefined;
    }

    const disposables = {
      geometries: [],
      materials: [],
      textures: []
    };
    const trackGeo = (g) => { disposables.geometries.push(g); return g; };
    const trackMat = (m) => { disposables.materials.push(m); return m; };

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 60);
    camera.position.set(0, 0.15, 6.2);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.55);
    scene.add(ambientLight);
    const keyLight = new THREE.PointLight(0x85ced1, 3.2, 20);
    keyLight.position.set(3.2, 3.6, 4.5);
    scene.add(keyLight);
    const rimLight = new THREE.PointLight(0xc23b22, 2.2, 18);
    rimLight.position.set(-3.4, -2.2, 2.8);
    scene.add(rimLight);

    // 1. Shared ambient coffee mist particles (~200 points)
    const particleTex = createSoftParticleTexture();
    disposables.textures.push(particleTex);
    const PARTICLE_COUNT = 200;
    const pPos = new Float32Array(PARTICLE_COUNT * 3);
    const pBase = new Float32Array(PARTICLE_COUNT * 3);
    for (let i = 0; i < PARTICLE_COUNT; i += 1) {
      const r = 2.0 + Math.random() * 4.5;
      const angle = Math.random() * Math.PI * 2;
      const y = (Math.random() - 0.5) * 6.0;
      pBase[i * 3] = Math.cos(angle) * r;
      pBase[i * 3 + 1] = y;
      pBase[i * 3 + 2] = (Math.sin(angle) * r) - 1.5;
      pPos[i * 3] = pBase[i * 3];
      pPos[i * 3 + 1] = pBase[i * 3 + 1];
      pPos[i * 3 + 2] = pBase[i * 3 + 2];
    }
    const particleGeo = trackGeo(new THREE.BufferGeometry());
    particleGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const particleMat = trackMat(new THREE.PointsMaterial({
      size: 0.16,
      map: particleTex,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: 0x85ced1
    }));
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    // 2. Coffee Beans Group (Slides 0 & 1)
    const beansGroup = new THREE.Group();
    const beanGeo = trackGeo(new THREE.SphereGeometry(0.22, 16, 12));
    const beanCreaseGeo = trackGeo(new THREE.TorusGeometry(0.18, 0.025, 8, 20));
    const beanMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0x5c3422,
      roughness: 0.36,
      metalness: 0.18
    }));
    const creaseMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0x26120b,
      roughness: 0.75
    }));
    const beanNodes = [];
    for (let i = 0; i < 15; i += 1) {
      const beanPivot = new THREE.Group();
      const shell = new THREE.Mesh(beanGeo, beanMat);
      shell.scale.set(0.76, 1.08, 0.56);
      const crease = new THREE.Mesh(beanCreaseGeo, creaseMat);
      crease.rotation.y = Math.PI / 2;
      crease.scale.set(0.52, 1.04, 1);
      beanPivot.add(shell);
      beanPivot.add(crease);
      const rad = 1.65 + (i % 3) * 0.65;
      const theta = (i / 15) * Math.PI * 2;
      const basePos = new THREE.Vector3(
        Math.cos(theta) * rad,
        Math.sin(theta * 2) * 1.1,
        Math.sin(theta) * rad * 0.7 - 0.6
      );
      beanPivot.position.copy(basePos);
      beanPivot.rotation.set(i * 0.6, i * 0.9, i * 0.3);
      beansGroup.add(beanPivot);
      beanNodes.push({ mesh: beanPivot, basePos, phase: i * 0.7 });
    }
    scene.add(beansGroup);

    // 3. Chrono Harmonic Rings Group (Slide 2)
    const chronoGroup = new THREE.Group();
    const chronoRings = [];
    [1.25, 1.68, 2.1].forEach((r, idx) => {
      const ringGeo = trackGeo(new THREE.TorusGeometry(r, 0.022 + idx * 0.005, 10, 72));
      const ringMat = trackMat(new THREE.MeshBasicMaterial({
        color: idx === 1 ? 0x85ced1 : 0xf4a261,
        transparent: true,
        opacity: 0.55 - idx * 0.1
      }));
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.set(0.45 * (idx + 1), 0.35 * idx, 0);
      chronoGroup.add(ring);
      chronoRings.push(ring);
    });
    scene.add(chronoGroup);

    // 4. Pour-Over Dripper Cone + Ripples Group (Slide 3)
    const dripperGroup = new THREE.Group();
    const coneGeo = trackGeo(new THREE.ConeGeometry(1.35, 1.6, 20, 4, true));
    const coneMat = trackMat(new THREE.MeshBasicMaterial({
      color: 0x85ced1,
      wireframe: true,
      transparent: true,
      opacity: 0.42
    }));
    const coneMesh = new THREE.Mesh(coneGeo, coneMat);
    coneMesh.rotation.x = Math.PI;
    coneMesh.position.y = 0.25;
    dripperGroup.add(coneMesh);
    const rippleRings = [];
    for (let i = 0; i < 3; i += 1) {
      const rg = trackGeo(new THREE.TorusGeometry(0.45 + i * 0.36, 0.016, 8, 48));
      const rm = trackMat(new THREE.MeshBasicMaterial({
        color: 0xecf6f6,
        transparent: true,
        opacity: 0.45
      }));
      const rmMesh = new THREE.Mesh(rg, rm);
      rmMesh.rotation.x = Math.PI / 2;
      rmMesh.position.y = -0.85 - i * 0.18;
      dripperGroup.add(rmMesh);
      rippleRings.push({ mesh: rmMesh, mat: rm, offset: i * 0.33 });
    }
    scene.add(dripperGroup);

    // 5. Coffee-Belt 3D Globe Group (Slide 4)
    const globeGroup = new THREE.Group();
    const globeRadius = 1.48;
    const wireGeo = trackGeo(new THREE.IcosahedronGeometry(globeRadius, 2));
    const wireMat = trackMat(new THREE.MeshBasicMaterial({
      color: 0x85ced1,
      wireframe: true,
      transparent: true,
      opacity: 0.28
    }));
    globeGroup.add(new THREE.Mesh(wireGeo, wireMat));

    const coreGeo = trackGeo(new THREE.SphereGeometry(globeRadius * 0.96, 24, 18));
    const coreMat = trackMat(new THREE.MeshBasicMaterial({
      color: 0x091719,
      transparent: true,
      opacity: 0.72
    }));
    globeGroup.add(new THREE.Mesh(coreGeo, coreMat));

    const beltGeo = trackGeo(new THREE.TorusGeometry(globeRadius * 1.03, 0.018, 8, 64));
    const beltMat = trackMat(new THREE.MeshBasicMaterial({
      color: 0xf4a261,
      transparent: true,
      opacity: 0.5
    }));
    const beltMesh = new THREE.Mesh(beltGeo, beltMat);
    beltMesh.rotation.x = Math.PI / 2;
    globeGroup.add(beltMesh);

    const safeOrigins = originsList.length > 0
      ? originsList
      : [{ name: 'Colombia', lat: 2.5, lon: -75.5 }, { name: 'Etiopía', lat: 7.0, lon: 38.5 }];
    const pinGeo = trackGeo(new THREE.SphereGeometry(0.065, 10, 10));
    const pinGlowGeo = trackGeo(new THREE.RingGeometry(0.085, 0.13, 18));
    const pinMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf4a261 }));
    const pinGlowMat = trackMat(new THREE.MeshBasicMaterial({
      color: 0x85ced1,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78
    }));
    safeOrigins.forEach((orig) => {
      const pos = latLonToVector3(orig.lat, orig.lon, globeRadius * 1.02);
      const pin = new THREE.Mesh(pinGeo, pinMat);
      pin.position.copy(pos);
      const halo = new THREE.Mesh(pinGlowGeo, pinGlowMat);
      halo.position.copy(pos);
      halo.lookAt(pos.clone().multiplyScalar(2));
      globeGroup.add(pin);
      globeGroup.add(halo);
    });
    scene.add(globeGroup);

    // 6. Flavor Crystals Group (Slide 5)
    const crystalsGroup = new THREE.Group();
    const crystalGeo = trackGeo(new THREE.OctahedronGeometry(0.28, 0));
    const crystalColors = [0xf06449, 0x85ced1, 0xe8b86d, 0x5eead4, 0xf4a261, 0xc23b22];
    const crystalNodes = [];
    for (let i = 0; i < 9; i += 1) {
      const cm = trackMat(new THREE.MeshStandardMaterial({
        color: crystalColors[i % crystalColors.length],
        roughness: 0.18,
        metalness: 0.35,
        transparent: true,
        opacity: 0.88
      }));
      const mesh = new THREE.Mesh(crystalGeo, cm);
      const a = (i / 9) * Math.PI * 2;
      mesh.position.set(Math.cos(a) * 1.65, Math.sin(a * 1.5) * 0.9, Math.sin(a) * 1.1 - 0.5);
      mesh.scale.setScalar(0.65 + (i % 3) * 0.25);
      crystalsGroup.add(mesh);
      crystalNodes.push({ mesh, angle: a, idx: i });
    }
    scene.add(crystalsGroup);

    // 7. Spotlight Halos Group (Slides 6 & 7)
    const haloGroup = new THREE.Group();
    const haloGeo1 = trackGeo(new THREE.TorusGeometry(1.72, 0.032, 12, 72));
    const haloMat1 = trackMat(new THREE.MeshBasicMaterial({
      color: 0xe8b86d,
      transparent: true,
      opacity: 0.55
    }));
    const haloMesh1 = new THREE.Mesh(haloGeo1, haloMat1);
    const haloGeo2 = trackGeo(new THREE.TorusGeometry(2.15, 0.018, 10, 72));
    const haloMat2 = trackMat(new THREE.MeshBasicMaterial({
      color: 0x85ced1,
      transparent: true,
      opacity: 0.42
    }));
    const haloMesh2 = new THREE.Mesh(haloGeo2, haloMat2);
    haloGroup.add(haloMesh1);
    haloGroup.add(haloMesh2);
    scene.add(haloGroup);

    const groups = [
      { g: beansGroup, match: (s) => s === 0 || s === 1, scale: 0 },
      { g: chronoGroup, match: (s) => s === 2, scale: 0 },
      { g: dripperGroup, match: (s) => s === 3, scale: 0 },
      { g: globeGroup, match: (s) => s === 4, scale: 0 },
      { g: crystalsGroup, match: (s) => s === 5, scale: 0 },
      { g: haloGroup, match: (s) => s === 6 || s === 7, scale: 0 }
    ];
    groups.forEach((item) => item.g.scale.setScalar(0.001));

    const handleResize = () => {
      if (!host) return;
      const w = Math.max(1, host.clientWidth);
      const h = Math.max(1, host.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    handleResize();
    window.addEventListener('resize', handleResize);

    const targetParticleColor = new THREE.Color(SLIDE_THREE_PALETTES[0].particle);
    const targetKeyColor = new THREE.Color(SLIDE_THREE_PALETTES[0].key);
    const targetRimColor = new THREE.Color(SLIDE_THREE_PALETTES[0].rim);

    let rafId = 0;
    const startTime = performance.now();

    const animate = (now) => {
      rafId = window.requestAnimationFrame(animate);
      const t = reducedMotion ? 0 : (now - startTime) * 0.001;
      const sIdx = Math.max(0, Math.min(7, Number(slideRef.current) || 0));
      const pal = SLIDE_THREE_PALETTES[sIdx] || SLIDE_THREE_PALETTES[0];
      const energy = typeof energyFnRef.current === 'function' ? energyFnRef.current() : 0.15;

      // Smooth palette & light interpolation
      targetParticleColor.setHex(pal.particle);
      targetKeyColor.setHex(pal.key);
      targetRimColor.setHex(pal.rim);
      particleMat.color.lerp(targetParticleColor, 0.06);
      keyLight.color.lerp(targetKeyColor, 0.06);
      rimLight.color.lerp(targetRimColor, 0.06);
      keyLight.intensity = 2.8 + energy * 1.4;

      // Pointer / device tilt camera parallax
      const tx = tiltRef?.current?.x || 0;
      const ty = tiltRef?.current?.y || 0;
      camera.position.x += (tx * 0.45 - camera.position.x) * 0.06;
      camera.position.y += (0.15 - ty * 0.35 - camera.position.y) * 0.06;
      camera.lookAt(0, 0, 0);

      // Animate particle cloud synced with music energy
      particles.rotation.y = t * 0.045;
      particles.rotation.x = Math.sin(t * 0.12) * 0.08;
      particleMat.size = 0.14 + energy * 0.09;
      const posAttr = particleGeo.attributes.position;
      for (let i = 0; i < PARTICLE_COUNT; i += 1) {
        const bx = pBase[i * 3];
        const by = pBase[i * 3 + 1];
        const bz = pBase[i * 3 + 2];
        posAttr.array[i * 3 + 1] = by + Math.sin(t * 0.8 + i) * 0.18;
        posAttr.array[i * 3] = bx * (1 + energy * 0.04);
        posAttr.array[i * 3 + 2] = bz;
      }
      posAttr.needsUpdate = true;

      // Smooth group enter/exit transitions
      for (const item of groups) {
        const target = item.match(sIdx) ? 1 : 0.001;
        item.scale += (target - item.scale) * 0.09;
        item.g.scale.setScalar(item.scale * (1 + energy * 0.045));
        item.g.visible = item.scale > 0.015;
      }

      // Per-group motion
      if (beansGroup.visible) {
        beansGroup.rotation.y = t * 0.16;
        beanNodes.forEach((b) => {
          b.mesh.position.y = b.basePos.y + Math.sin(t * 1.2 + b.phase) * 0.16;
          b.mesh.rotation.x += reducedMotion ? 0 : 0.004;
          b.mesh.rotation.z += reducedMotion ? 0 : 0.003;
        });
      }

      if (chronoGroup.visible) {
        chronoRings.forEach((r, idx) => {
          r.rotation.x += (0.006 + idx * 0.003) * (1 + energy * 0.4);
          r.rotation.y += 0.008 - idx * 0.002;
        });
      }

      if (dripperGroup.visible) {
        dripperGroup.rotation.y = t * 0.28;
        rippleRings.forEach((rr) => {
          const cycle = (t * 0.55 + rr.offset) % 1;
          rr.mesh.scale.setScalar(0.6 + cycle * 1.15);
          rr.mat.opacity = Math.max(0, (1 - cycle) * 0.55);
        });
      }

      if (globeGroup.visible) {
        globeGroup.rotation.y = t * 0.25;
        globeGroup.rotation.x = 0.22 + Math.sin(t * 0.35) * 0.08;
      }

      if (crystalsGroup.visible) {
        crystalsGroup.rotation.y = t * 0.22;
        crystalNodes.forEach((c) => {
          c.mesh.rotation.x = t * 0.7 + c.idx;
          c.mesh.rotation.y = t * 0.9 + c.idx;
          c.mesh.position.y = Math.sin(t * 1.1 + c.angle * 2) * 0.85;
        });
      }

      if (haloGroup.visible) {
        haloMesh1.rotation.x = 0.45 + Math.sin(t * 0.6) * 0.2;
        haloMesh1.rotation.y = t * 0.32;
        haloMesh2.rotation.x = -0.5 + Math.cos(t * 0.5) * 0.2;
        haloMesh2.rotation.z = -t * 0.25;
      }

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      disposables.geometries.forEach((g) => g.dispose());
      disposables.materials.forEach((m) => m.dispose());
      disposables.textures.forEach((tx) => tx.dispose());
      renderer.dispose();
      if (renderer.domElement && renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [originsList, tiltRef]);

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
