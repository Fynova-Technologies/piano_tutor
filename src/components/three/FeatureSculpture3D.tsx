"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

interface FeatureSculpture3DProps {
  /** 0 = Method/Technique Staircase, 1 = Wait Mode Sync Wave, 2 = SASR Orbital Radar, 3 = AI Acoustic Core */
  activeIndex: number;
}

export default function FeatureSculpture3D({ activeIndex }: FeatureSculpture3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeIndexRef = useRef(activeIndex);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    activeIndexRef.current = activeIndex;
  }, [activeIndex]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      38,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      50
    );
    camera.position.set(0, 0.45, 5.8);
    camera.lookAt(0, 0, 0);

    // ── Studio Lights ──
    const keyLight = new THREE.DirectionalLight(0xfff0d4, 2.4);
    keyLight.position.set(4, 6, 5);
    scene.add(keyLight);

    const goldRim = new THREE.PointLight(0xd4af37, 26, 16, 1.8);
    goldRim.position.set(-3.5, 2.2, 2.5);
    scene.add(goldRim);

    const coolBack = new THREE.PointLight(0x6b82b8, 12, 14, 1.8);
    coolBack.position.set(3.2, -2.0, -3.0);
    scene.add(coolBack);

    // Shared Luxury PBR Materials
    const goldMetal = new THREE.MeshPhysicalMaterial({
      color: 0xd9b54a,
      metalness: 0.94,
      roughness: 0.18,
      clearcoat: 0.6,
    });
    const obsidianGlass = new THREE.MeshPhysicalMaterial({
      color: 0x0d0d12,
      metalness: 0.2,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });
    const ivoryAccent = new THREE.MeshPhysicalMaterial({
      color: 0xf4efe6,
      metalness: 0.05,
      roughness: 0.16,
      clearcoat: 0.9,
    });
    const wireGold = new THREE.MeshBasicMaterial({
      color: 0xe8c97a,
      wireframe: true,
      transparent: true,
      opacity: 0.28,
    });

    const stageRoot = new THREE.Group();
    scene.add(stageRoot);

    // ── Artifact 0: 6-Level Conservatory Spiral Staircase & Rings (Method & Technique) ──
    const group0 = new THREE.Group();
    const stepGeo = new THREE.BoxGeometry(1.05, 0.1, 0.36);
    for (let i = 0; i < 18; i++) {
      const angle = (i / 18) * Math.PI * 2.2;
      const radius = 1.25;
      const step = new THREE.Mesh(stepGeo, i % 3 === 0 ? goldMetal : i % 2 === 0 ? ivoryAccent : obsidianGlass);
      step.position.set(Math.cos(angle) * radius, -1.35 + i * 0.16, Math.sin(angle) * radius);
      step.rotation.y = -angle;
      group0.add(step);
    }
    const corePillar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 3.1, 24), obsidianGlass);
    group0.add(corePillar);
    const crownRing = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.025, 16, 80), goldMetal);
    crownRing.rotation.x = Math.PI / 2.2;
    group0.add(crownRing);
    stageRoot.add(group0);

    // ── Artifact 1: Synchronized Harmonic Wave & Golden Pendulum (Wait Mode & Sync) ──
    const group1 = new THREE.Group();
    const waveBars: THREE.Mesh[] = [];
    const barGeo = new THREE.BoxGeometry(0.11, 1.0, 0.11);
    for (let i = 0; i < 21; i++) {
      const x = (i - 10) * 0.2;
      const bar = new THREE.Mesh(barGeo, i % 4 === 0 ? goldMetal : ivoryAccent);
      bar.position.set(x, 0, 0);
      group1.add(bar);
      waveBars.push(bar);
    }
    const pendulumPivot = new THREE.Group();
    pendulumPivot.position.set(0, 1.55, 0.45);
    const pendulumArm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 2.3, 12), goldMetal);
    pendulumArm.position.y = -1.15;
    const pendulumWeight = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), goldMetal);
    pendulumWeight.position.y = -1.7;
    pendulumPivot.add(pendulumArm, pendulumWeight);
    group1.add(pendulumPivot);
    const syncHalo = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.018, 12, 90), goldMetal);
    group1.add(syncHalo);
    stageRoot.add(group1);

    // ── Artifact 2: Orbital Sight-Reading Radar & Golden Constellation (SASR) ──
    const group2 = new THREE.Group();
    const rings: THREE.Mesh[] = [];
    [1.65, 1.22, 0.78].forEach((r, idx) => {
      const torus = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.024 - idx * 0.004, 16, 96),
        idx === 0 ? goldMetal : ivoryAccent
      );
      torus.rotation.x = Math.PI / 3 + idx * 0.55;
      torus.rotation.y = idx * 0.8;
      group2.add(torus);
      rings.push(torus);
    });
    const centerSphere = new THREE.Mesh(new THREE.SphereGeometry(0.36, 32, 32), obsidianGlass);
    group2.add(centerSphere);
    const nodeGeo = new THREE.SphereGeometry(0.075, 16, 16);
    for (let i = 0; i < 12; i++) {
      const phi = Math.acos(-1 + (2 * i) / 12);
      const theta = Math.sqrt(12 * Math.PI) * phi;
      const orb = new THREE.Mesh(nodeGeo, i % 2 === 0 ? goldMetal : ivoryAccent);
      orb.position.setFromSphericalCoords(1.42, phi, theta);
      group2.add(orb);
    }
    stageRoot.add(group2);

    // ── Artifact 3: Crystalline Neural Acoustic Core (AI Recovery) ──
    const group3 = new THREE.Group();
    const icosa = new THREE.Mesh(new THREE.IcosahedronGeometry(1.15, 0), obsidianGlass);
    const icosaWire = new THREE.Mesh(new THREE.IcosahedronGeometry(1.32, 1), wireGold);
    const innerGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), goldMetal);
    const outerArc = new THREE.Mesh(new THREE.TorusGeometry(1.72, 0.022, 16, 80), goldMetal);
    outerArc.rotation.x = Math.PI / 2.6;
    group3.add(icosa, icosaWire, innerGem, outerArc);
    stageRoot.add(group3);

    const groups = [group0, group1, group2, group3];
    const groupScales = [1, 0.001, 0.001, 0.001];
    groups.forEach((g, idx) => {
      g.scale.setScalar(groupScales[idx]);
      g.visible = idx === 0;
    });

    // Subtle pointer tilt
    let pointerX = 0;
    let pointerY = 0;
    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      pointerX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointerY = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
    };
    container.addEventListener("pointermove", onPointerMove);

    const onResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);
    const resizeObserver =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(onResize) : null;
    resizeObserver?.observe(container);

    let isVisible = true;
    const observer = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.02 }
    );
    observer.observe(container);

    let rafId = 0;
    let prev = performance.now();

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      if (!isVisible) {
        prev = now;
        return;
      }

      const rawDt = (now - prev) / 1000;
      const dt = Number.isFinite(rawDt) ? Math.max(0, Math.min(0.05, rawDt)) : 0.016;
      prev = now;
      const t = Number.isFinite(now) ? now * 0.001 : 0;
      const active = activeIndexRef.current;

      // Smooth morph transition between the 4 artifacts
      for (let i = 0; i < groups.length; i++) {
        const target = i === active ? 1 : 0.001;
        groupScales[i] += (target - groupScales[i]) * Math.min(1, dt * 6.5);
        groupScales[i] = Number.isFinite(groupScales[i])
          ? Math.max(0.001, Math.min(1, groupScales[i]))
          : 0.001;
        const g = groups[i];
        g.visible = groupScales[i] > 0.015;
        if (g.visible) {
          g.scale.setScalar(groupScales[i]);
        }
      }

      // Global subtle mouse tilt
      stageRoot.rotation.y += (pointerX * 0.35 - stageRoot.rotation.y) * Math.min(1, dt * 3.5);
      stageRoot.rotation.x += (pointerY * 0.22 - stageRoot.rotation.x) * Math.min(1, dt * 3.5);

      // Artifact-specific organic motion
      group0.rotation.y = t * 0.28;
      crownRing.rotation.z = t * 0.4;

      for (let i = 0; i < waveBars.length; i++) {
        const h = 0.45 + Math.abs(Math.sin(t * 2.4 + i * 0.38)) * 1.45;
        waveBars[i].scale.y = h;
      }
      pendulumPivot.rotation.z = Math.sin(t * 2.1) * 0.52;
      syncHalo.rotation.y = t * 0.25;

      rings.forEach((r, idx) => {
        r.rotation.z = t * (0.35 + idx * 0.2) * (idx % 2 === 0 ? 1 : -1);
        r.rotation.y += dt * 0.22;
      });
      group2.rotation.y = t * 0.16;

      icosa.rotation.y = t * 0.32;
      icosa.rotation.x = t * 0.18;
      icosaWire.rotation.y = -t * 0.24;
      innerGem.rotation.y = -t * 0.7;
      outerArc.rotation.z = t * 0.45;

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      resizeObserver?.disconnect();
      window.removeEventListener("resize", onResize);
      container.removeEventListener("pointermove", onPointerMove);

      const disposedGeometries = new Set<THREE.BufferGeometry>();
      const disposedMaterials = new Set<THREE.Material>();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          if (obj.geometry && !disposedGeometries.has(obj.geometry)) {
            disposedGeometries.add(obj.geometry);
            obj.geometry.dispose();
          }
          if (Array.isArray(obj.material)) {
            for (const mat of obj.material) {
              if (mat && !disposedMaterials.has(mat)) {
                disposedMaterials.add(mat);
                mat.dispose();
              }
            }
          } else if (obj.material && !disposedMaterials.has(obj.material)) {
            disposedMaterials.add(obj.material);
            obj.material.dispose();
          }
        }
      });
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglFailed) {
    return (
      <div className="w-full h-full flex items-center justify-center">
        <div className="w-48 h-48 rounded-full border border-[#D4AF37]/30 bg-[radial-gradient(circle,rgba(212,175,55,0.22),transparent_70%)] animate-pulse" />
      </div>
    );
  }

  return <div ref={containerRef} className="w-full h-full" aria-hidden="true" />;
}
