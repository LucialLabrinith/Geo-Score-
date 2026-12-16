import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronUp,
  Expand,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import type { GeoAuditResult } from '../types/geo';
import type { SubScoreKey, WelcomeFeatureId } from './DeepExplanationModal';

interface Geo3DShowcaseProps {
  theme: 'light' | 'dark';
  auditResult: GeoAuditResult | null;
  onSelectWelcomeCard?: (featureId: WelcomeFeatureId) => void;
  onSelectSubScore?: (scoreKey: SubScoreKey) => void;
}

interface PillarMeta {
  key: SubScoreKey;
  welcomeId: WelcomeFeatureId;
  shortLabel: string;
  fullLabel: string;
  colorHex: number;
  dotClass: string;
  orbitRadius: number;
  orbitSpeed: number;
  tiltX: number;
  tiltZ: number;
  phaseOffset: number;
}

const PILLARS: PillarMeta[] = [
  {
    key: 'entityClarity',
    welcomeId: 'matrix',
    shortLabel: 'Entity',
    fullLabel: 'Entity Clarity',
    colorHex: 0x10b981,
    dotClass: 'bg-emerald-400',
    orbitRadius: 2.35,
    orbitSpeed: 0.42,
    tiltX: 0.24,
    tiltZ: 0.12,
    phaseOffset: 0,
  },
  {
    key: 'schemaReadiness',
    welcomeId: 'schema',
    shortLabel: 'Schema',
    fullLabel: 'Schema Readiness',
    colorHex: 0x06b6d4,
    dotClass: 'bg-cyan-400',
    orbitRadius: 2.75,
    orbitSpeed: -0.34,
    tiltX: -0.22,
    tiltZ: 0.28,
    phaseOffset: Math.PI * 0.5,
  },
  {
    key: 'quotableAuthority',
    welcomeId: 'rewrites',
    shortLabel: 'Authority',
    fullLabel: 'Quotable Authority',
    colorHex: 0xf59e0b,
    dotClass: 'bg-amber-400',
    orbitRadius: 2.55,
    orbitSpeed: 0.29,
    tiltX: 0.18,
    tiltZ: -0.32,
    phaseOffset: Math.PI,
  },
  {
    key: 'competitorEdge',
    welcomeId: 'sprint',
    shortLabel: 'Edge',
    fullLabel: 'Competitor Edge',
    colorHex: 0x14b8a6,
    dotClass: 'bg-teal-400',
    orbitRadius: 3.0,
    orbitSpeed: -0.26,
    tiltX: -0.15,
    tiltZ: -0.2,
    phaseOffset: Math.PI * 1.5,
  },
];

// Reusable math scratchpad outside render loop (zero per-frame GC)
const _vec3 = new THREE.Vector3();
const _targetBg = new THREE.Color();
const _targetPlinth = new THREE.Color();

function createDialTexture(isDark: boolean): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = isDark
    ? 'rgba(148, 163, 184, 0.35)'
    : 'rgba(15, 23, 42, 0.25)';

  for (let i = 0; i < 72; i++) {
    const angle = (i / 72) * Math.PI * 2;
    const isMajor = i % 6 === 0;
    const rInner = isMajor ? 185 : 198;
    const rOuter = 224;
    ctx.lineWidth = isMajor ? 2.5 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * rInner, cy + Math.sin(angle) * rInner);
    ctx.lineTo(cx + Math.cos(angle) * rOuter, cy + Math.sin(angle) * rOuter);
    ctx.stroke();
  }

  ctx.strokeStyle = isDark
    ? 'rgba(16, 185, 129, 0.32)'
    : 'rgba(16, 185, 129, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 165, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    12,
    size / 2,
    size / 2,
    size / 2
  );
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.45)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.14)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const Geo3DShowcase: React.FC<Geo3DShowcaseProps> = ({
  theme,
  auditResult,
  onSelectWelcomeCard,
  onSelectSubScore,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [autoOrbit, setAutoOrbit] = useState(true);
  const [exploded, setExploded] = useState(false);
  const [controlsCollapsed, setControlsCollapsed] = useState(false);
  const [hoveredPillar, setHoveredPillar] = useState<string | null>(null);
  const [activePillarKey, setActivePillarKey] = useState<SubScoreKey | null>(null);

  // Mutable refs read by the 3D render loop so React state changes never tear down WebGL
  const themeRef = useRef(theme);
  const autoOrbitRef = useRef(autoOrbit);
  const explodedRef = useRef(exploded);
  const auditRef = useRef(auditResult);
  const callbacksRef = useRef({ onSelectWelcomeCard, onSelectSubScore });
  const resetCameraFnRef = useRef<(() => void) | null>(null);
  const focusPillarFnRef = useRef<((key: SubScoreKey) => void) | null>(null);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    autoOrbitRef.current = autoOrbit;
  }, [autoOrbit]);

  useEffect(() => {
    explodedRef.current = exploded;
  }, [exploded]);

  useEffect(() => {
    auditRef.current = auditResult;
  }, [auditResult]);

  useEffect(() => {
    callbacksRef.current = { onSelectWelcomeCard, onSelectSubScore };
  }, [onSelectWelcomeCard, onSelectSubScore]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 340;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const initialBg = themeRef.current === 'dark' ? 0x070c18 : 0xeef3f9;
    scene.background = new THREE.Color(initialBg);
    scene.fog = new THREE.FogExp2(initialBg, 0.042);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    const defaultCamPos = new THREE.Vector3(0, 2.6, 7.2);
    camera.position.copy(defaultCamPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 4.2;
    controls.maxDistance = 11.5;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.minPolarAngle = 0.25;
    controls.target.set(0, 0.65, 0);

    // 3-Point Warm/Cool Studio Lighting Rig (<= 3 shadow casters)
    const hemiLight = new THREE.HemisphereLight(0xbbe8ff, 0x1e293b, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.0);
    keyLight.position.set(5, 8, 5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.left = -4.5;
    keyLight.shadow.camera.right = 4.5;
    keyLight.shadow.camera.top = 4.5;
    keyLight.shadow.camera.bottom = -4.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x06b6d4, 1.35);
    rimLight.position.set(-5, 4, -5);
    scene.add(rimLight);

    // Track disposable resources
    const disposables: Array<{ dispose: () => void }> = [envTex];
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // 1. Calibrated Observatory Plinth (4-part composite group at y=0)
    const plinthGroup = new THREE.Group();
    const shadowTex = createContactShadowTexture();
    disposables.push(shadowTex);
    const shadowPlaneGeo = new THREE.PlaneGeometry(7.2, 7.2);
    const shadowPlaneMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.5,
    });
    const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -1.25;
    plinthGroup.add(shadowPlane);

    const basePlinthGeo = new THREE.CylinderGeometry(2.1, 2.35, 0.16, 48);
    const basePlinthMat = new THREE.MeshStandardMaterial({
      color: themeRef.current === 'dark' ? 0x111a2e : 0xdbe4ef,
      metalness: 0.72,
      roughness: 0.34,
    });
    const basePlinth = new THREE.Mesh(basePlinthGeo, basePlinthMat);
    basePlinth.position.y = -1.16;
    basePlinth.receiveShadow = true;
    plinthGroup.add(basePlinth);

    const innerPlinthGeo = new THREE.CylinderGeometry(1.55, 1.7, 0.1, 48);
    const innerPlinthMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      metalness: 0.85,
      roughness: 0.22,
    });
    const innerPlinth = new THREE.Mesh(innerPlinthGeo, innerPlinthMat);
    innerPlinth.position.y = -1.04;
    plinthGroup.add(innerPlinth);

    const dialTex = createDialTexture(themeRef.current === 'dark');
    dialTex.anisotropy = maxAniso;
    disposables.push(dialTex);
    const dialGeo = new THREE.RingGeometry(1.45, 2.08, 64);
    const dialMat = new THREE.MeshBasicMaterial({
      map: dialTex,
      transparent: true,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const dialMesh = new THREE.Mesh(dialGeo, dialMat);
    dialMesh.rotation.x = -Math.PI / 2;
    dialMesh.position.y = -1.075;
    plinthGroup.add(dialMesh);

    scene.add(plinthGroup);
    disposables.push(
      shadowPlaneGeo,
      shadowPlaneMat,
      basePlinthGeo,
      basePlinthMat,
      innerPlinthGeo,
      innerPlinthMat,
      dialGeo,
      dialMat
    );

    // 2. Central Brand Prism Core (7-part composite THREE.Group)
    const coreGroup = new THREE.Group();
    coreGroup.position.set(0, 0.72, 0);

    const crystalGeo = new THREE.OctahedronGeometry(0.66, 0);
    const crystalMat = new THREE.MeshPhysicalMaterial({
      color: 0x10b981,
      metalness: 0.1,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      ior: 1.65,
      transmission: isSoftwareGl ? 0 : 0.65,
      transparent: true,
      opacity: isSoftwareGl ? 0.55 : 1,
      thickness: 1.4,
      attenuationColor: new THREE.Color(0x06b6d4),
      attenuationDistance: 1.5,
    });
    const crystalMesh = new THREE.Mesh(crystalGeo, crystalMat);
    crystalMesh.castShadow = !isSoftwareGl;
    coreGroup.add(crystalMesh);

    const kernelGeo = new THREE.IcosahedronGeometry(0.26, 1);
    const kernelMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 1.4,
      roughness: 0.2,
      metalness: 0.3,
    });
    const kernelMesh = new THREE.Mesh(kernelGeo, kernelMat);
    coreGroup.add(kernelMesh);

    const eqRingGeo = new THREE.TorusGeometry(1.04, 0.042, 16, 72);
    const eqRingMat = new THREE.MeshPhysicalMaterial({
      color: 0x94a3b8,
      metalness: 0.92,
      roughness: 0.18,
      anisotropy: 0.8,
    });
    const eqRing = new THREE.Mesh(eqRingGeo, eqRingMat);
    eqRing.rotation.x = Math.PI * 0.38;
    coreGroup.add(eqRing);

    const goldRingGeo = new THREE.TorusGeometry(1.24, 0.03, 16, 72);
    const goldRingMat = new THREE.MeshPhysicalMaterial({
      color: 0xf59e0b,
      metalness: 0.94,
      roughness: 0.2,
      anisotropy: 0.8,
    });
    const goldRing = new THREE.Mesh(goldRingGeo, goldRingMat);
    goldRing.rotation.y = Math.PI * 0.3;
    goldRing.rotation.x = -Math.PI * 0.22;
    coreGroup.add(goldRing);

    // Polar finial spires via LatheGeometry
    const spirePoints = [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(0.14, 0.04),
      new THREE.Vector2(0.08, 0.14),
      new THREE.Vector2(0.04, 0.32),
      new THREE.Vector2(0.005, 0.44),
    ];
    const spireGeo = new THREE.LatheGeometry(spirePoints, 24);
    const spireMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      metalness: 0.88,
      roughness: 0.22,
    });
    const topSpire = new THREE.Mesh(spireGeo, spireMat);
    topSpire.position.y = 0.7;
    const bottomSpire = new THREE.Mesh(spireGeo, spireMat);
    bottomSpire.rotation.x = Math.PI;
    bottomSpire.position.y = -0.7;
    coreGroup.add(topSpire, bottomSpire);

    // 4 Equatorial bezel lug accents
    const lugGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.12, 12);
    const lugMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      metalness: 0.9,
      roughness: 0.25,
    });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const lug = new THREE.Mesh(lugGeo, lugMat);
      lug.position.set(Math.cos(a) * 1.04, 0, Math.sin(a) * 1.04);
      lug.rotation.z = Math.PI / 2;
      lug.rotation.y = -a;
      eqRing.add(lug);
    }

    scene.add(coreGroup);
    disposables.push(
      crystalGeo,
      crystalMat,
      kernelGeo,
      kernelMat,
      eqRingGeo,
      eqRingMat,
      goldRingGeo,
      goldRingMat,
      spireGeo,
      spireMat,
      lugGeo,
      lugMat
    );

    // 3. Four Orbiting AI Pillar Satellite Assemblies (each 4-part composite THREE.Group)
    const clickableMeshes: THREE.Object3D[] = [];
    const satelliteState: Array<{
      meta: PillarMeta;
      pivot: THREE.Group;
      podGroup: THREE.Group;
      trackMesh: THREE.Mesh;
      beaconMat: THREE.MeshStandardMaterial;
      currentScale: number;
      currentRadius: number;
    }> = [];

    const satBodyGeo = new THREE.OctahedronGeometry(0.24, 0);
    const satCollarGeo = new THREE.TorusGeometry(0.32, 0.025, 12, 32);
    const satConeGeo = new THREE.ConeGeometry(0.11, 0.26, 16);
    const satProxyGeo = new THREE.SphereGeometry(0.46, 10, 10);
    const satProxyMat = new THREE.MeshBasicMaterial({ visible: false });
    const collarMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.9,
      roughness: 0.2,
    });
    disposables.push(satBodyGeo, satCollarGeo, satConeGeo, satProxyGeo, satProxyMat, collarMat);

    PILLARS.forEach((meta) => {
      const pivot = new THREE.Group();
      pivot.position.set(0, 0.72, 0);
      pivot.rotation.x = meta.tiltX;
      pivot.rotation.z = meta.tiltZ;

      // Orbit path ring
      const trackGeo = new THREE.TorusGeometry(meta.orbitRadius, 0.011, 8, 96);
      const trackMat = new THREE.MeshBasicMaterial({
        color: meta.colorHex,
        transparent: true,
        opacity: 0.24,
      });
      const trackMesh = new THREE.Mesh(trackGeo, trackMat);
      trackMesh.rotation.x = Math.PI / 2;
      pivot.add(trackMesh);
      disposables.push(trackGeo, trackMat);

      // Composite 4-part Satellite Pod
      const podGroup = new THREE.Group();
      const bodyMat = new THREE.MeshPhysicalMaterial({
        color: meta.colorHex,
        emissive: meta.colorHex,
        emissiveIntensity: 0.28,
        metalness: 0.35,
        roughness: 0.18,
        clearcoat: 0.9,
      });
      const bodyMesh = new THREE.Mesh(satBodyGeo, bodyMat);
      bodyMesh.castShadow = !isSoftwareGl;

      const collarMesh = new THREE.Mesh(satCollarGeo, collarMat);
      collarMesh.rotation.x = Math.PI / 2.6;

      const emitterMesh = new THREE.Mesh(satConeGeo, bodyMat);
      emitterMesh.position.y = -0.26;
      emitterMesh.rotation.x = Math.PI;

      // Invisible proxy collider on layer 1 for fast raycasting
      const proxyMesh = new THREE.Mesh(satProxyGeo, satProxyMat);
      proxyMesh.layers.set(1);
      proxyMesh.userData = { pillarKey: meta.key, fullLabel: meta.fullLabel, welcomeId: meta.welcomeId };
      clickableMeshes.push(proxyMesh);

      podGroup.add(bodyMesh, collarMesh, emitterMesh, proxyMesh);
      pivot.add(podGroup);
      scene.add(pivot);
      disposables.push(bodyMat);

      satelliteState.push({
        meta,
        pivot,
        podGroup,
        trackMesh,
        beaconMat: bodyMat,
        currentScale: 1,
        currentRadius: meta.orbitRadius,
      });
    });

    // 4. Instanced Citation Constellation Nodes (48 orbital starlight particles)
    const nodeCount = 48;
    const nodeGeo = new THREE.OctahedronGeometry(0.045, 0);
    const nodeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.7,
      roughness: 0.25,
      metalness: 0.5,
    });
    const instancedNodes = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeCount);
    const dummy = new THREE.Object3D();
    const cEmerald = new THREE.Color(0x10b981);
    const cCyan = new THREE.Color(0x06b6d4);
    const cGold = new THREE.Color(0xf59e0b);
    const palette = [cEmerald, cCyan, cGold];

    for (let i = 0; i < nodeCount; i++) {
      const theta = (i / nodeCount) * Math.PI * 2 * 3;
      const r = 3.2 + (i % 5) * 0.42;
      const y = ((i % 7) - 3) * 0.45;
      dummy.position.set(Math.cos(theta) * r, 0.72 + y, Math.sin(theta) * r);
      const s = 0.75 + ((i * 17) % 30) / 100;
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      instancedNodes.setMatrixAt(i, dummy.matrix);
      instancedNodes.setColorAt(i, palette[i % palette.length]);
    }
    instancedNodes.instanceMatrix.needsUpdate = true;
    if (instancedNodes.instanceColor) instancedNodes.instanceColor.needsUpdate = true;
    instancedNodes.computeBoundingSphere();
    scene.add(instancedNodes);
    disposables.push(nodeGeo, nodeMat);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Smooth scripted camera preset state
    let camTargetPos: THREE.Vector3 | null = null;
    const onControlStart = () => {
      camTargetPos = null;
    };
    controls.addEventListener('start', onControlStart);

    resetCameraFnRef.current = () => {
      setActivePillarKey(null);
      camTargetPos = defaultCamPos.clone();
    };

    focusPillarFnRef.current = (key: SubScoreKey) => {
      setActivePillarKey(key);
      const sat = satelliteState.find((s) => s.meta.key === key);
      if (sat) {
        sat.podGroup.getWorldPosition(_vec3);
        camTargetPos = _vec3
          .clone()
          .normalize()
          .multiplyScalar(5.8)
          .add(new THREE.Vector3(0, 1.55, 0));
      }
    };

    // Raycasting (restricted to layer 1 proxy colliders, throttled pointermove)
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();
    let lastMove = 0;

    const updatePointer = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastMove < 50) return;
      lastMove = now;
      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const label = hits[0].object.userData.fullLabel as string;
        setHoveredPillar(label);
        renderer.domElement.style.cursor = 'pointer';
      } else {
        setHoveredPillar(null);
        renderer.domElement.style.cursor = 'grab';
      }
    };

    let downPos = { x: 0, y: 0 };
    const onPointerDown = (ev: PointerEvent) => {
      downPos = { x: ev.clientX, y: ev.clientY };
    };

    const onPointerUp = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - downPos.x, ev.clientY - downPos.y);
      if (dist > 6) return; // Ignore orbit drags
      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const { pillarKey, welcomeId } = hits[0].object.userData as {
          pillarKey: SubScoreKey;
          welcomeId: WelcomeFeatureId;
        };
        if (auditRef.current && callbacksRef.current.onSelectSubScore) {
          callbacksRef.current.onSelectSubScore(pillarKey);
        } else if (callbacksRef.current.onSelectWelcomeCard) {
          callbacksRef.current.onSelectWelcomeCard(welcomeId);
        }
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Responsive ResizeObserver
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(200, Math.floor(entry.contentRect.width));
      const h = Math.max(200, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Continuous Animation Loop with Software-WebGL afterDraw pacing
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();

      // Smoothly adapt 3D horizon & plinth to Bright vs Dark theme
      const isDark = themeRef.current === 'dark';
      _targetBg.setHex(isDark ? 0x070c18 : 0xeef3f9);
      (scene.background as THREE.Color).lerp(_targetBg, 1 - Math.exp(-6 * delta));
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(scene.background as THREE.Color);
      }
      _targetPlinth.setHex(isDark ? 0x111a2e : 0xdbe4ef);
      basePlinthMat.color.lerp(_targetPlinth, 1 - Math.exp(-6 * delta));
      shadowPlaneMat.opacity = isDark ? 0.55 : 0.28;

      // Animate central composite prism assembly
      const speedMult = reducedMotion ? 0.15 : 1;
      const explodeOffset = explodedRef.current ? 1 : 0;

      coreGroup.position.y =
        0.72 + Math.sin(elapsed * 1.4 * speedMult) * 0.07;
      crystalMesh.rotation.y += delta * 0.45 * speedMult;
      crystalMesh.rotation.x = Math.sin(elapsed * 0.7 * speedMult) * 0.14;
      kernelMesh.rotation.y -= delta * 0.9 * speedMult;
      eqRing.rotation.z += delta * 0.35 * speedMult;
      goldRing.rotation.z -= delta * 0.28 * speedMult;
      goldRing.rotation.y += delta * 0.2 * speedMult;

      const targetSpireY = 0.7 + explodeOffset * 0.42;
      topSpire.position.y = THREE.MathUtils.damp(
        topSpire.position.y,
        targetSpireY,
        6,
        delta
      );
      bottomSpire.position.y = -topSpire.position.y;

      const targetEqScale = 1 + explodeOffset * 0.22;
      eqRing.scale.setScalar(
        THREE.MathUtils.damp(eqRing.scale.x, targetEqScale, 6, delta)
      );
      goldRing.scale.setScalar(
        THREE.MathUtils.damp(goldRing.scale.x, 1 + explodeOffset * 0.3, 6, delta)
      );

      // Animate 4 orbiting pillar satellites with live audit sub-score scaling
      const currentAudit = auditRef.current;
      satelliteState.forEach((sat) => {
        const score = currentAudit
          ? currentAudit.subScores[sat.meta.key]?.score ?? 50
          : 60;
        const targetRadius =
          sat.meta.orbitRadius + explodeOffset * 0.75;
        sat.currentRadius = THREE.MathUtils.damp(
          sat.currentRadius,
          targetRadius,
          5,
          delta
        );

        const targetScale = currentAudit ? 0.78 + (score / 100) * 0.55 : 1.0;
        sat.currentScale = THREE.MathUtils.damp(
          sat.currentScale,
          targetScale,
          5,
          delta
        );

        const orbitAngle =
          sat.meta.phaseOffset +
          elapsed * sat.meta.orbitSpeed * (autoOrbitRef.current ? 1 : 0.12) * speedMult;

        sat.podGroup.position.set(
          Math.cos(orbitAngle) * sat.currentRadius,
          Math.sin(elapsed * 2 + sat.meta.phaseOffset) * 0.08,
          Math.sin(orbitAngle) * sat.currentRadius
        );
        sat.podGroup.scale.setScalar(sat.currentScale);
        sat.podGroup.rotation.y += delta * 0.8 * speedMult;
        sat.trackMesh.scale.setScalar(
          sat.currentRadius / sat.meta.orbitRadius
        );
        sat.beaconMat.emissiveIntensity =
          0.22 + (score / 100) * 0.45 + Math.sin(elapsed * 2.5) * 0.08;
      });

      // Gentle constellation drift
      instancedNodes.rotation.y += delta * 0.06 * speedMult;

      // Smooth damped camera preset transition
      if (camTargetPos) {
        camera.position.x = THREE.MathUtils.damp(
          camera.position.x,
          camTargetPos.x,
          5,
          delta
        );
        camera.position.y = THREE.MathUtils.damp(
          camera.position.y,
          camTargetPos.y,
          5,
          delta
        );
        camera.position.z = THREE.MathUtils.damp(
          camera.position.z,
          camTargetPos.z,
          5,
          delta
        );
        if (camera.position.distanceTo(camTargetPos) < 0.05) {
          camTargetPos = null;
        }
      }

      controls.autoRotate = autoOrbitRef.current && !isSoftwareGl && !reducedMotion;
      controls.autoRotateSpeed = 0.6;
      controls.update();

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    if (isSoftwareGl) {
      renderer.render(scene, camera);
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative rounded-3xl overflow-hidden border border-slate-200/80 dark:border-white/12 shadow-xl bg-[#eef3f9] dark:bg-[#070c18] h-[340px] sm:h-[380px] select-none">
      {/* Isolated WebGL Mount Container (Zero backdrop-filter overlays above it) */}
      <div
        ref={mountRef}
        className="w-full h-full"
        aria-label="Interactive 3D AI Citation Constellation Model"
      />

      {/* Minimal Top-Left Spec Label (solid/rgba without backdrop-blur) */}
      <div
        className="pointer-events-none absolute top-4 left-4 rounded-xl px-3.5 py-2 border"
        style={{
          backgroundColor:
            theme === 'dark'
              ? 'rgba(6, 9, 19, 0.82)'
              : 'rgba(255, 255, 255, 0.88)',
          borderColor:
            theme === 'dark'
              ? 'rgba(255, 255, 255, 0.14)'
              : 'rgba(15, 23, 42, 0.1)',
        }}
      >
        <p className="font-display text-xs font-semibold text-slate-900 dark:text-white">
          3D Citation Topology
        </p>
        <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
          {hoveredPillar
            ? `Click to inspect: ${hoveredPillar}`
            : 'Drag to orbit · Scroll to zoom · Click any orbiting node'}
        </p>
      </div>

      {/* Unified Collapsible Bottom Control Dock (solid/rgba, zero side clutter) */}
      <div
        className="absolute left-1/2 -translate-x-1/2 flex flex-col items-center transition-transform duration-300 ease-out"
        style={{
          bottom: controlsCollapsed ? '-48px' : '14px',
          maxWidth: 'min(94%, 680px)',
        }}
      >
        <button
          type="button"
          onClick={() => setControlsCollapsed((c) => !c)}
          className="mb-1.5 inline-flex items-center gap-1 px-3 py-1 rounded-t-lg text-[11px] font-medium border cursor-pointer whitespace-nowrap"
          style={{
            backgroundColor:
              theme === 'dark'
                ? 'rgba(9, 14, 28, 0.92)'
                : 'rgba(255, 255, 255, 0.95)',
            borderColor:
              theme === 'dark'
                ? 'rgba(255, 255, 255, 0.14)'
                : 'rgba(15, 23, 42, 0.12)',
            color: theme === 'dark' ? '#cbd5e1' : '#334155',
          }}
        >
          {controlsCollapsed ? (
            <>
              <ChevronUp className="w-3 h-3" />
              <span>Show 3D Controls</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3 h-3" />
              <span>Hide Controls</span>
            </>
          )}
        </button>

        <div
          className="flex flex-wrap items-center justify-center gap-1.5 px-2.5 py-2 rounded-2xl border shadow-lg"
          style={{
            backgroundColor:
              theme === 'dark'
                ? 'rgba(9, 14, 28, 0.92)'
                : 'rgba(255, 255, 255, 0.94)',
            borderColor:
              theme === 'dark'
                ? 'rgba(255, 255, 255, 0.15)'
                : 'rgba(15, 23, 42, 0.12)',
          }}
        >
          {PILLARS.map((p) => {
            const isSelected = activePillarKey === p.key;
            return (
              <button
                key={p.key}
                type="button"
                onClick={() => {
                  focusPillarFnRef.current?.(p.key);
                  if (auditResult && onSelectSubScore) {
                    onSelectSubScore(p.key);
                  } else if (onSelectWelcomeCard) {
                    onSelectWelcomeCard(p.welcomeId);
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-200 border border-emerald-500/40'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10 border border-transparent'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${p.dotClass}`} />
                <span>{p.shortLabel}</span>
              </button>
            );
          })}

          <span
            aria-hidden="true"
            className="h-4 w-px bg-slate-300 dark:bg-white/15 mx-0.5"
          />

          <button
            type="button"
            onClick={() => setExploded((e) => !e)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
              exploded
                ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/40'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10 border border-transparent'
            }`}
          >
            <Expand className="w-3 h-3" />
            <span>{exploded ? 'Assemble' : 'Explode'}</span>
          </button>

          <button
            type="button"
            onClick={() => setAutoOrbit((a) => !a)}
            aria-label={autoOrbit ? 'Pause Orbit' : 'Resume Orbit'}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10 whitespace-nowrap cursor-pointer"
          >
            {autoOrbit ? (
              <Pause className="w-3 h-3" />
            ) : (
              <Play className="w-3 h-3" />
            )}
            <span>{autoOrbit ? 'Pause' : 'Orbit'}</span>
          </button>

          <button
            type="button"
            onClick={() => resetCameraFnRef.current?.()}
            aria-label="Reset 3D Camera"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10 whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        </div>
      </div>
    </div>
  );
};
