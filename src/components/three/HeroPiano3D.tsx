"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import * as Tone from "tone";

export interface PlayedKeyEvent {
  midi: number;
  noteName: string;
  freqHz: number;
}

interface HeroPiano3DProps {
  soundEnabled: boolean;
  onNotePlayed?: (event: PlayedKeyEvent) => void;
}

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const BLACK_OFFSETS = new Set([1, 3, 6, 8, 10]);

function midiToName(midi: number): string {
  const octave = Math.floor(midi / 12) - 1;
  return `${NOTE_NAMES[((midi % 12) + 12) % 12]}${octave}`;
}

function midiToFreq(midi: number): number {
  return Math.round(440 * Math.pow(2, (midi - 69) / 12));
}

// Keyboard mapping (A-K + sharps) for instant typing playability on the 3D piano
const KEYBOARD_MIDI_MAP: Record<string, number> = {
  a: 60, w: 61, s: 62, e: 63, d: 64, f: 65,
  t: 66, g: 67, y: 68, h: 69, u: 70, j: 71, k: 72,
  o: 73, l: 74, p: 75, ";": 76,
};

// Gentle Chopin-esque ambient arpeggio in C major9 / A minor9 when idle
const AMBIENT_SEQUENCE = [48, 55, 60, 64, 67, 71, 72, 67, 64, 57, 60, 64, 69, 71, 64, 60];

interface KeyMeshState {
  midi: number;
  isBlack: boolean;
  pivot: THREE.Group;
  mesh: THREE.Mesh;
  material: THREE.MeshPhysicalMaterial;
  baseEmissive: THREE.Color;
  glowLightX: number;
  targetPress: number; // 0..1
  currentPress: number; // 0..1
  glowIntensity: number;
  releaseAt: number;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export default function HeroPiano3D({ soundEnabled, onNotePlayed }: HeroPiano3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  const onNotePlayedRef = useRef(onNotePlayed);
  const synthRef = useRef<Tone.PolySynth | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    onNotePlayedRef.current = onNotePlayed;
  }, [onNotePlayed]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    let filterNode: Tone.Filter | null = null;
    let fallbackAudioCtx: AudioContext | null = null;

    const playWebAudioFallback = (midi: number, velocity: number) => {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return;
        if (!fallbackAudioCtx) {
          fallbackAudioCtx = new AudioCtx();
        }
        if (fallbackAudioCtx.state === "suspended") {
          void fallbackAudioCtx.resume();
        }
        const t = fallbackAudioCtx.currentTime;
        const osc = fallbackAudioCtx.createOscillator();
        const filter = fallbackAudioCtx.createBiquadFilter();
        const gain = fallbackAudioCtx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(440 * Math.pow(2, (midi - 69) / 12), t);
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(3200, t);
        const peak = Math.max(0.05, Math.min(0.45, velocity * 0.42));
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(peak, t + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(fallbackAudioCtx.destination);
        osc.start(t);
        osc.stop(t + 1.15);
      } catch {
        // Browser audio locked until first gesture
      }
    };

    // ── Warm WebAudio Grand-like PolySynth (lazy init on user gesture) ──
    const triggerPianoAudio = async (midi: number, velocity = 0.72) => {
      if (!soundEnabledRef.current || disposed) return;
      try {
        if (Tone.getContext().state !== "running") {
          await Tone.start();
        }
        if (disposed || !soundEnabledRef.current) return;
        if (!synthRef.current) {
          filterNode = new Tone.Filter(3200, "lowpass").toDestination();
          synthRef.current = new Tone.PolySynth(Tone.Synth, {
            oscillator: { type: "triangle8" },
            envelope: {
              attack: 0.008,
              decay: 0.65,
              sustain: 0.18,
              release: 1.6,
            },
          }).connect(filterNode);
          synthRef.current.maxPolyphony = 16;
          synthRef.current.volume.value = -7;
        }
        synthRef.current.triggerAttackRelease(
          midiToName(midi),
          "2n",
          Tone.now(),
          velocity
        );
      } catch {
        playWebAudioFallback(midi, velocity);
      }
    };

    // ── Renderer Setup ──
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
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    // ── Scene + Studio HDRI Reflections ──
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x050507, 0.045);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.22;
    roomEnv.dispose();
    pmrem.dispose();

    // ── Camera + Scroll Choreography Curve ──
    const camera = new THREE.PerspectiveCamera(
      36,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      80
    );
    const camCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.2, 4.15, 7.6), // Hero concerto vantage
      new THREE.Vector3(2.4, 3.25, 5.9), // Sweeping oblique angle
      new THREE.Vector3(0.0, 5.1, 4.2),  // Intimate overhead keybed macro
    ]);
    const lookCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.35, -0.35),
      new THREE.Vector3(0.4, 0.15, -0.1),
      new THREE.Vector3(0, -0.1, 0.45),
    ]);
    camera.position.copy(camCurve.getPoint(0));
    camera.lookAt(lookCurve.getPoint(0));

    // ── Studio 3-Point + Concert Gold Rim Lighting ──
    const ambient = new THREE.AmbientLight(0xfff4e0, 0.14);
    scene.add(ambient);

    const keySpot = new THREE.SpotLight(0xffe8be, 72, 26, Math.PI / 4.4, 0.62, 1.5);
    keySpot.position.set(2.6, 8.6, 5.4);
    keySpot.castShadow = true;
    keySpot.shadow.mapSize.width = 1024;
    keySpot.shadow.mapSize.height = 1024;
    keySpot.shadow.bias = -0.0005;
    scene.add(keySpot);

    const goldRim = new THREE.DirectionalLight(0xd9b24c, 3.2);
    goldRim.position.set(-6.0, 4.2, -5.0);
    scene.add(goldRim);

    // Warm golden grazing light sweeping across the bronze harp strings
    const harpGlow = new THREE.PointLight(0xe6be5c, 22, 10, 1.8);
    harpGlow.position.set(-0.6, 1.35, -2.1);
    scene.add(harpGlow);

    const coolFill = new THREE.DirectionalLight(0x6e82ab, 0.55);
    coolFill.position.set(-5.0, 2.8, 5.8);
    scene.add(coolFill);

    // Dynamic accent point light that glides to whichever key was last played
    const playGlowLight = new THREE.PointLight(0xe8c97a, 0, 5.5, 2);
    playGlowLight.position.set(0, 0.85, 0.7);
    scene.add(playGlowLight);

    // ── Piano Assembly Group ──
    const pianoGroup = new THREE.Group();
    pianoGroup.position.set(0, -0.82, 0.4);
    pianoGroup.rotation.x = 0.08;
    scene.add(pianoGroup);

    // Materials (Steinway-grade Mirror Ebony + Brushed 18k Gold + Warm Ivory)
    const ebonyLacquerMat = new THREE.MeshPhysicalMaterial({
      color: 0x030305,
      roughness: 0.07,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 1.0,
      envMapIntensity: 0.35,
    });

    const brushedGoldMat = new THREE.MeshPhysicalMaterial({
      color: 0xdcb64e,
      roughness: 0.2,
      metalness: 0.95,
      clearcoat: 0.4,
      envMapIntensity: 1.4,
    });

    const rubyFeltMat = new THREE.MeshStandardMaterial({
      color: 0x7c1322,
      roughness: 0.9,
      metalness: 0.0,
    });

    const harpBronzeMat = new THREE.MeshPhysicalMaterial({
      color: 0xc59a3e,
      roughness: 0.22,
      metalness: 0.92,
      envMapIntensity: 1.5,
    });

    // ── Build 25-Key Concert Keybed (C3=48 to C5=72 -> 15 white keys, 10 black keys) ──
    const START_MIDI = 48;
    const END_MIDI = 72;
    const WHITE_W = 0.44;
    const WHITE_GAP = 0.032;
    const WHITE_PITCH = WHITE_W + WHITE_GAP;
    const WHITE_H = 0.24;
    const WHITE_D = 2.55;

    const BLACK_W = 0.26;
    const BLACK_H = 0.22;
    const BLACK_D = 1.56;

    const whiteMidis: number[] = [];
    for (let m = START_MIDI; m <= END_MIDI; m++) {
      if (!BLACK_OFFSETS.has(m % 12)) whiteMidis.push(m);
    }
    const totalKeybedWidth = whiteMidis.length * WHITE_PITCH;
    const leftEdgeX = -totalKeybedWidth / 2 + WHITE_PITCH / 2;

    const keyStates: KeyMeshState[] = [];
    const interactiveMeshes: THREE.Mesh[] = [];
    const whiteGeo = new THREE.BoxGeometry(WHITE_W, WHITE_H, WHITE_D);
    const blackGeo = new THREE.BoxGeometry(BLACK_W, BLACK_H, BLACK_D);

    let whiteIdx = 0;
    for (let m = START_MIDI; m <= END_MIDI; m++) {
      const isBlack = BLACK_OFFSETS.has(m % 12);
      const pivot = new THREE.Group();

      if (!isBlack) {
        const x = leftEdgeX + whiteIdx * WHITE_PITCH;
        pivot.position.set(x, 0, -WHITE_D / 2);

        const mat = new THREE.MeshPhysicalMaterial({
          color: 0xf4efe4,
          roughness: 0.16,
          metalness: 0.02,
          clearcoat: 0.85,
          clearcoatRoughness: 0.1,
          emissive: new THREE.Color(0x000000),
          emissiveIntensity: 0,
        });

        const mesh = new THREE.Mesh(whiteGeo, mat);
        mesh.position.set(0, 0, WHITE_D / 2);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.midi = m;
        pivot.add(mesh);
        pianoGroup.add(pivot);

        keyStates.push({
          midi: m,
          isBlack: false,
          pivot,
          mesh,
          material: mat,
          baseEmissive: new THREE.Color(0xd4af37),
          glowLightX: x,
          targetPress: 0,
          currentPress: 0,
          glowIntensity: 0,
          releaseAt: 0,
        });
        interactiveMeshes.push(mesh);
        whiteIdx += 1;
      } else {
        // Place between previous white key and next white key
        const x = leftEdgeX + (whiteIdx - 0.5) * WHITE_PITCH;
        pivot.position.set(x, WHITE_H * 0.56, -WHITE_D / 2);

        const mat = new THREE.MeshPhysicalMaterial({
          color: 0x111115,
          roughness: 0.28,
          metalness: 0.08,
          clearcoat: 0.55,
          clearcoatRoughness: 0.18,
          emissive: new THREE.Color(0x000000),
          emissiveIntensity: 0,
        });

        const mesh = new THREE.Mesh(blackGeo, mat);
        mesh.position.set(0, BLACK_H * 0.42, BLACK_D / 2 + 0.04);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.midi = m;
        pivot.add(mesh);
        pianoGroup.add(pivot);

        keyStates.push({
          midi: m,
          isBlack: true,
          pivot,
          mesh,
          material: mat,
          baseEmissive: new THREE.Color(0xe8c97a),
          glowLightX: x,
          targetPress: 0,
          currentPress: 0,
          glowIntensity: 0,
          releaseAt: 0,
        });
        interactiveMeshes.push(mesh);
      }
    }

    // ── Grand Piano Lacquered Case, Cheek Blocks, Ruby Felt & Exposed Gold Harp Strings ──
    const caseW = totalKeybedWidth + 0.9;

    // Lower keybed plinth
    const keybedBase = new THREE.Mesh(
      new THREE.BoxGeometry(caseW, 0.34, WHITE_D + 1.4),
      ebonyLacquerMat
    );
    keybedBase.position.set(0, -0.31, -0.45);
    keybedBase.receiveShadow = true;
    pianoGroup.add(keybedBase);

    // Front brass lip
    const frontGoldTrim = new THREE.Mesh(
      new THREE.BoxGeometry(caseW + 0.02, 0.032, 0.04),
      brushedGoldMat
    );
    frontGoldTrim.position.set(0, -0.15, WHITE_D / 2 + 0.25);
    pianoGroup.add(frontGoldTrim);

    // Left & right lacquered cheek blocks
    const cheekGeo = new THREE.BoxGeometry(0.42, 0.52, WHITE_D + 0.4);
    const leftCheek = new THREE.Mesh(cheekGeo, ebonyLacquerMat);
    leftCheek.position.set(-totalKeybedWidth / 2 - 0.23, 0.04, 0.04);
    leftCheek.castShadow = true;
    pianoGroup.add(leftCheek);

    const rightCheek = new THREE.Mesh(cheekGeo, ebonyLacquerMat);
    rightCheek.position.set(totalKeybedWidth / 2 + 0.23, 0.04, 0.04);
    rightCheek.castShadow = true;
    pianoGroup.add(rightCheek);

    // Ruby damper felt strip behind keys
    const feltStrip = new THREE.Mesh(
      new THREE.BoxGeometry(totalKeybedWidth + 0.08, 0.075, 0.14),
      rubyFeltMat
    );
    feltStrip.position.set(0, 0.13, -WHITE_D / 2 + 0.03);
    pianoGroup.add(feltStrip);

    // Fallboard / Nameboard rising behind the keys
    const fallboard = new THREE.Mesh(
      new THREE.BoxGeometry(caseW, 0.88, 0.26),
      ebonyLacquerMat
    );
    fallboard.position.set(0, 0.52, -WHITE_D / 2 - 0.14);
    fallboard.castShadow = true;
    fallboard.receiveShadow = true;
    pianoGroup.add(fallboard);

    // Signature gold inlay line across the fallboard
    const fallboardInlay = new THREE.Mesh(
      new THREE.BoxGeometry(totalKeybedWidth * 0.52, 0.02, 0.02),
      brushedGoldMat
    );
    fallboardInlay.position.set(0, 0.56, -WHITE_D / 2 - 0.005);
    pianoGroup.add(fallboardInlay);

    // Rear Concert Grand Body & Exposed Golden Harp Strings
    const rearBody = new THREE.Mesh(
      new THREE.BoxGeometry(caseW, 0.72, 3.6),
      ebonyLacquerMat
    );
    rearBody.position.set(0, 0.18, -WHITE_D / 2 - 2.0);
    rearBody.receiveShadow = true;
    pianoGroup.add(rearBody);

    // Cast bronze harp frame & taut strings gleaming under gold rim light
    const stringGeo = new THREE.CylinderGeometry(0.008, 0.008, 3.2, 6);
    for (let i = 0; i < 24; i++) {
      const t = i / 23;
      const sx = -totalKeybedWidth * 0.44 + t * totalKeybedWidth * 0.88;
      const stringMesh = new THREE.Mesh(stringGeo, harpBronzeMat);
      stringMesh.rotation.x = Math.PI / 2;
      stringMesh.rotation.z = -0.14 + t * 0.08;
      stringMesh.position.set(sx, 0.62, -WHITE_D / 2 - 1.85);
      pianoGroup.add(stringMesh);
    }

    // Diagonal cast-gold harp strut
    const harpStrut = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.09, 3.35),
      brushedGoldMat
    );
    harpStrut.position.set(-1.1, 0.68, -WHITE_D / 2 - 1.85);
    harpStrut.rotation.y = 0.24;
    pianoGroup.add(harpStrut);

    // Subtle reflective obsidian concert stage floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 40),
      new THREE.MeshPhysicalMaterial({
        color: 0x050507,
        roughness: 0.26,
        metalness: 0.18,
        clearcoat: 0.6,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.5;
    floor.receiveShadow = true;
    pianoGroup.add(floor);

    // ── Ambient Floating Golden Dust Particles ──
    const dustCount = 110;
    const dustPositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPositions[i * 3] = (Math.random() - 0.5) * 14;
      dustPositions[i * 3 + 1] = Math.random() * 5.2 - 0.2;
      dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 10 - 1;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0xe8c97a,
      size: 0.038,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    scene.add(dustPoints);

    // ── Rising Gold Sparks on Key Press ──
    const sparks: SparkParticle[] = [];
    const sparkGeo = new THREE.OctahedronGeometry(0.045, 0);

    const spawnSparks = (worldX: number, worldZ: number) => {
      for (let i = 0; i < 6; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0xf5dc8f : 0xd4af37,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
        });
        const mesh = new THREE.Mesh(sparkGeo, mat);
        mesh.position.set(
          worldX + (Math.random() - 0.5) * 0.28,
          -0.45,
          worldZ + (Math.random() - 0.5) * 0.35
        );
        scene.add(mesh);
        sparks.push({
          mesh,
          vx: (Math.random() - 0.5) * 0.45,
          vy: 1.2 + Math.random() * 1.4,
          vz: (Math.random() - 0.5) * 0.45 - 0.25,
          life: 0,
          maxLife: 0.85 + Math.random() * 0.45,
        });
      }
    };

    // ── Key Trigger Helper ──
    let lastUserInteraction = 0;
    const pressKey = (midi: number, isUserGesture: boolean) => {
      const ks = keyStates.find((k) => k.midi === midi);
      if (!ks) return;
      const now = performance.now();
      ks.targetPress = 1;
      ks.glowIntensity = isUserGesture ? 1.0 : 0.42;
      ks.releaseAt = now + (isUserGesture ? 340 : 480);

      playGlowLight.position.x = ks.glowLightX;
      playGlowLight.intensity = isUserGesture ? 8.5 : 3.2;

      if (isUserGesture) {
        lastUserInteraction = now;
        spawnSparks(ks.glowLightX, ks.isBlack ? 0.1 : 0.75);
        void triggerPianoAudio(midi, 0.76);
        onNotePlayedRef.current?.({
          midi,
          noteName: midiToName(midi),
          freqHz: midiToFreq(midi),
        });
      }
    };

    // ── Raycasting & Pointer Parallax ──
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2(0, 0);
    let targetParallaxX = 0;
    let targetParallaxY = 0;
    let smoothParallaxX = 0;
    let smoothParallaxY = 0;
    let hoveredMidi: number | null = null;

    const getHitMidi = (clientX: number, clientY: number): number | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointer.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactiveMeshes, false);
      if (hits.length > 0 && typeof hits[0].object.userData.midi === "number") {
        return hits[0].object.userData.midi as number;
      }
      return null;
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
      targetParallaxX = nx * 0.48;
      targetParallaxY = ny * 0.24;

      const hit = getHitMidi(e.clientX, e.clientY);
      renderer.domElement.style.cursor = hit !== null ? "pointer" : "default";
      if (hit !== null && hit !== hoveredMidi) {
        hoveredMidi = hit;
        const ks = keyStates.find((k) => k.midi === hit);
        if (ks && ks.targetPress === 0) {
          ks.glowIntensity = Math.max(ks.glowIntensity, 0.28);
        }
      } else if (hit === null) {
        hoveredMidi = null;
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      const hit = getHitMidi(e.clientX, e.clientY);
      if (hit !== null) {
        pressKey(hit, true);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      const midi = KEYBOARD_MIDI_MAP[e.key.toLowerCase()];
      if (midi !== undefined) {
        pressKey(midi, true);
      }
    };

    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);

    // ── Scroll Tracking ──
    let targetScrollT = 0;
    let smoothScrollT = 0;
    const onScroll = () => {
      const vh = Math.max(1, window.innerHeight || 1);
      const rawScrollT = window.scrollY / (vh * 1.15);
      targetScrollT = Number.isFinite(rawScrollT)
        ? Math.max(0, Math.min(1, rawScrollT))
        : 0;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    // ── Resize Observer ──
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

    // ── Offscreen Pause (Performance Budget) ──
    let isVisible = true;
    const observer = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.02 }
    );
    observer.observe(container);

    // ── Animation Loop ──
    let rafId = 0;
    let prevTime = performance.now();
    let ambientIdx = 0;
    let nextAmbientAt = performance.now() + 900;

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      if (!isVisible) {
        prevTime = now;
        return;
      }

      const rawDt = (now - prevTime) / 1000;
      const dt = Number.isFinite(rawDt) ? Math.max(0, Math.min(0.05, rawDt)) : 0.016;
      prevTime = now;

      // Ambient poetic ghost arpeggio when user hasn't played in >3.8s
      if (now - lastUserInteraction > 3800 && now >= nextAmbientAt) {
        pressKey(AMBIENT_SEQUENCE[ambientIdx % AMBIENT_SEQUENCE.length], false);
        ambientIdx += 1;
        nextAmbientAt = now + 540;
      }

      // Smooth damped camera along CatmullRomCurve3 + pointer parallax
      targetScrollT = Number.isFinite(targetScrollT)
        ? Math.max(0, Math.min(1, targetScrollT))
        : 0;
      smoothScrollT += (targetScrollT - smoothScrollT) * Math.min(1, dt * 4.5);
      smoothScrollT = Number.isFinite(smoothScrollT)
        ? Math.max(0, Math.min(1, smoothScrollT))
        : 0;
      smoothParallaxX += (targetParallaxX - smoothParallaxX) * Math.min(1, dt * 3.5);
      smoothParallaxY += (targetParallaxY - smoothParallaxY) * Math.min(1, dt * 3.5);

      const camPos = camCurve.getPoint(smoothScrollT);
      const lookPos = lookCurve.getPoint(smoothScrollT);
      camera.position.set(
        camPos.x + smoothParallaxX,
        camPos.y - smoothParallaxY * 0.65,
        camPos.z
      );
      camera.lookAt(lookPos);

      // Gentle luxury breathing float on piano group
      pianoGroup.position.y = -0.82 + Math.sin(now * 0.00075) * 0.035;

      // Spring physics for every 3D key
      for (const ks of keyStates) {
        if (ks.targetPress > 0 && now >= ks.releaseAt) {
          ks.targetPress = 0;
        }
        const stiffness = ks.targetPress > ks.currentPress ? 24 : 11;
        ks.currentPress += (ks.targetPress - ks.currentPress) * Math.min(1, dt * stiffness);

        // Rotate around rear pivot hinge (real piano key action!)
        ks.pivot.rotation.x = ks.currentPress * (ks.isBlack ? 0.09 : 0.078);
        ks.glowIntensity *= Math.pow(0.08, dt);

        if (ks.glowIntensity > 0.01) {
          ks.material.emissive.copy(ks.baseEmissive);
          ks.material.emissiveIntensity = ks.glowIntensity * (ks.isBlack ? 0.95 : 0.55);
        } else {
          ks.material.emissiveIntensity = 0;
        }
      }

      // Decay dynamic play point light
      playGlowLight.intensity *= Math.pow(0.15, dt);

      // Drift ambient gold dust
      dustPoints.rotation.y = now * 0.000045;
      const posAttr = dustGeo.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < dustCount; i++) {
        let y = posAttr.getY(i) + dt * 0.08;
        if (y > 5.0) y = -0.2;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;

      // Update key-press gold sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          scene.remove(sp.mesh);
          (sp.mesh.material as THREE.Material).dispose();
          sparks.splice(i, 1);
          continue;
        }
        sp.mesh.position.x += sp.vx * dt;
        sp.mesh.position.y += sp.vy * dt;
        sp.mesh.position.z += sp.vz * dt;
        sp.mesh.rotation.y += dt * 3;
        const fade = 1 - sp.life / sp.maxLife;
        (sp.mesh.material as THREE.MeshBasicMaterial).opacity = fade * 0.9;
        sp.mesh.scale.setScalar(0.6 + fade * 0.7);
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      observer.disconnect();
      resizeObserver?.disconnect();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("keydown", onKeyDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);

      try {
        synthRef.current?.releaseAll();
        synthRef.current?.dispose();
      } catch {
        /* ignore */
      }
      synthRef.current = null;
      try {
        filterNode?.dispose();
      } catch {
        /* ignore */
      }
      filterNode = null;
      if (fallbackAudioCtx && fallbackAudioCtx.state !== "closed") {
        void fallbackAudioCtx.close().catch(() => {});
        fallbackAudioCtx = null;
      }

      // Dispose all GPU resources cleanly by traversing the entire scene
      const disposedGeometries = new Set<THREE.BufferGeometry>();
      const disposedMaterials = new Set<THREE.Material>();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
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
      for (const sp of sparks) {
        scene.remove(sp.mesh);
        if (!disposedMaterials.has(sp.mesh.material as THREE.Material)) {
          disposedMaterials.add(sp.mesh.material as THREE.Material);
          (sp.mesh.material as THREE.Material).dispose();
        }
      }
      keySpot.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglFailed) {
    return (
      <div
        className="absolute inset-0 bg-[#050507]"
        style={{
          background:
            "radial-gradient(ellipse 70% 50% at 50% 65%, rgba(212,175,55,0.18) 0%, rgba(5,5,7,1) 75%)",
        }}
      />
    );
  }

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 z-[1] w-full h-full select-none"
      aria-label="Interactive 3D Keynata Grand Piano"
    />
  );
}
