import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronUp,
  Expand,
  Network,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import type { AuditInput, GeoAuditResult } from '../types/geo';

interface EntityKnowledgeGraph3DProps {
  theme: 'light' | 'dark';
  input: AuditInput;
  auditResult: GeoAuditResult | null;
  onJumpToTab?: (tab: 'blindspots' | 'rewrites' | 'schema' | 'simulator') => void;
}

export type GraphNodeKind = 'brand' | 'llm' | 'competitor' | 'grounding';

export interface KnowledgeNodeSpec {
  id: string;
  label: string;
  shortLabel: string;
  kind: GraphNodeKind;
  density: number; // 0-100 relationship density
  colorHex: number;
  dotClass: string;
  position: [number, number, number];
  summary: string;
  metricsLabel: string;
  targetTab?: 'blindspots' | 'rewrites' | 'schema' | 'simulator';
}

interface LinkSpec {
  fromId: string;
  toId: string;
  strength: number; // 0..1
  colorHex: number;
}

// Reusable scratchpads outside render loop (zero per-frame GC)
const _vec3A = new THREE.Vector3();
const _lerpPos = new THREE.Vector3();
const _targetBg = new THREE.Color();
const _targetLook = new THREE.Vector3();
const _dummy = new THREE.Object3D();

function clampScore(v: number): number {
  return Math.max(8, Math.min(100, Math.round(v)));
}

function createSoftParticleTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 2, half, half, half);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.28, 'rgba(255, 255, 255, 0.85)');
  grad.addColorStop(0.65, 'rgba(255, 255, 255, 0.22)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGridPlaneTexture(isDark: boolean): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = isDark
    ? 'rgba(148, 163, 184, 0.16)'
    : 'rgba(15, 23, 42, 0.12)';
  ctx.lineWidth = 1.25;

  // Concentric relationship density rings
  [78, 142, 206, 246].forEach((r, idx) => {
    ctx.beginPath();
    ctx.setLineDash(idx % 2 === 1 ? [5, 6] : []);
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  });
  ctx.setLineDash([]);

  // Radial sector axes
  ctx.strokeStyle = isDark
    ? 'rgba(6, 182, 212, 0.16)'
    : 'rgba(6, 182, 212, 0.24)';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 44, cy + Math.sin(a) * 44);
    ctx.lineTo(cx + Math.cos(a) * 246, cy + Math.sin(a) * 246);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildGraphModel(
  input: AuditInput,
  auditResult: GeoAuditResult | null
): { nodes: KnowledgeNodeSpec[]; links: LinkSpec[]; totalParticles: number } {
  const brandName = input.brandName.trim() || 'Target Brand';
  const entityScore = auditResult?.subScores.entityClarity.score ?? 58;
  const schemaScore = auditResult?.subScores.schemaReadiness.score ?? 52;
  const authorityScore = auditResult?.subScores.quotableAuthority.score ?? 64;
  const edgeScore = auditResult?.subScores.competitorEdge.score ?? 49;
  const overall = auditResult?.overallScore ?? 56;
  const groundingCount = auditResult?.groundingSources?.length ?? 2;
  const groundingBonus = Math.min(18, groundingCount * 3);

  const enginePenalty = (engineNeedle: string): number => {
    if (!auditResult) return 0;
    const criticalCount = auditResult.blindspots.filter(
      (b) =>
        b.severity === 'Critical' &&
        b.affectedEngines.some((e) =>
          e.toLowerCase().includes(engineNeedle.toLowerCase())
        )
    ).length;
    return criticalCount * 6;
  };

  const geminiDensity = clampScore(
    entityScore * 0.45 + schemaScore * 0.4 + groundingBonus - enginePenalty('gemini')
  );
  const chatgptDensity = clampScore(
    entityScore * 0.4 + authorityScore * 0.45 + groundingBonus * 0.6 - enginePenalty('chatgpt')
  );
  const perplexityDensity = clampScore(
    authorityScore * 0.45 + edgeScore * 0.35 + groundingBonus - enginePenalty('perplexity')
  );
  const claudeDensity = clampScore(
    schemaScore * 0.45 + authorityScore * 0.4 + edgeScore * 0.15
  );

  const nodes: KnowledgeNodeSpec[] = [
    {
      id: 'brand',
      label: brandName,
      shortLabel: 'Brand Core',
      kind: 'brand',
      density: overall,
      colorHex: 0x10b981,
      dotClass: 'bg-emerald-400',
      position: [0, 0.35, 0],
      summary: auditResult
        ? auditResult.executiveSummary
        : `Run an audit or populate a sample brand to measure ${brandName}'s live entity bonds across LLM knowledge graphs.`,
      metricsLabel: `${overall}/100 Citation Index`,
      targetTab: 'blindspots',
    },
    {
      id: 'chatgpt',
      label: 'ChatGPT / OpenAI Graph',
      shortLabel: 'ChatGPT',
      kind: 'llm',
      density: chatgptDensity,
      colorHex: 0x10b981,
      dotClass: 'bg-emerald-400',
      position: [-2.55, 0.85, -1.35],
      summary: `Conversational retrieval strength driven by quotable authority (${authorityScore}/100) and entity disambiguation (${entityScore}/100).`,
      metricsLabel: `${chatgptDensity}% Entity Density`,
      targetTab: 'rewrites',
    },
    {
      id: 'gemini',
      label: 'Google Gemini / KG',
      shortLabel: 'Gemini',
      kind: 'llm',
      density: geminiDensity,
      colorHex: 0x06b6d4,
      dotClass: 'bg-cyan-400',
      position: [2.5, 0.95, -1.25],
      summary: `Structured Knowledge Graph bond combining JSON-LD schema readiness (${schemaScore}/100) and ${groundingCount} grounded web citations.`,
      metricsLabel: `${geminiDensity}% Entity Density`,
      targetTab: 'schema',
    },
    {
      id: 'perplexity',
      label: 'Perplexity Sonar Index',
      shortLabel: 'Perplexity',
      kind: 'llm',
      density: perplexityDensity,
      colorHex: 0x14b8a6,
      dotClass: 'bg-teal-400',
      position: [2.4, 0.15, 1.95],
      summary: `Real-time RAG citation frequency influenced by comparative web authority (${edgeScore}/100) and verifiable source links.`,
      metricsLabel: `${perplexityDensity}% Entity Density`,
      targetTab: 'simulator',
    },
    {
      id: 'claude',
      label: 'Claude / Schema Commons',
      shortLabel: 'Claude',
      kind: 'llm',
      density: claudeDensity,
      colorHex: 0xf59e0b,
      dotClass: 'bg-amber-400',
      position: [-2.4, 0.25, 1.9],
      summary: `Semantic passage clarity and FAQ answer-extraction alignment (${schemaScore}/100 Schema · ${authorityScore}/100 Quotability).`,
      metricsLabel: `${claudeDensity}% Entity Density`,
      targetTab: 'rewrites',
    },
  ];

  const links: LinkSpec[] = [
    { fromId: 'brand', toId: 'chatgpt', strength: chatgptDensity / 100, colorHex: 0x10b981 },
    { fromId: 'brand', toId: 'gemini', strength: geminiDensity / 100, colorHex: 0x06b6d4 },
    { fromId: 'brand', toId: 'perplexity', strength: perplexityDensity / 100, colorHex: 0x14b8a6 },
    { fromId: 'brand', toId: 'claude', strength: claudeDensity / 100, colorHex: 0xf59e0b },
    // Inter-LLM cross-corroboration edges
    { fromId: 'chatgpt', toId: 'gemini', strength: 0.42, colorHex: 0x38bdf8 },
    { fromId: 'gemini', toId: 'perplexity', strength: 0.48, colorHex: 0x2dd4bf },
    { fromId: 'perplexity', toId: 'claude', strength: 0.36, colorHex: 0xfbbf24 },
    { fromId: 'claude', toId: 'chatgpt', strength: 0.38, colorHex: 0x34d399 },
  ];

  // Competitor rival nodes
  const comp1 = input.competitorOne.trim() || 'Category Rival A';
  const comp2 = input.competitorTwo.trim() || 'Category Rival B';
  const rivalStrength = clampScore(100 - edgeScore * 0.55);

  nodes.push(
    {
      id: 'comp1',
      label: `Rival: ${comp1}`,
      shortLabel: comp1,
      kind: 'competitor',
      density: rivalStrength,
      colorHex: 0xf59e0b,
      dotClass: 'bg-amber-400',
      position: [0.35, 1.85, -3.15],
      summary: `Competing entity capturing overlapping "${input.industry || 'category'}" recommendations inside ChatGPT and Gemini.`,
      metricsLabel: `${rivalStrength}% Rival Share`,
      targetTab: 'simulator',
    },
    {
      id: 'comp2',
      label: `Rival: ${comp2}`,
      shortLabel: comp2,
      kind: 'competitor',
      density: clampScore(rivalStrength - 8),
      colorHex: 0xf97316,
      dotClass: 'bg-orange-400',
      position: [-0.45, -0.55, 3.2],
      summary: `Secondary market benchmark competing for third-party listicles and Perplexity source links.`,
      metricsLabel: `${clampScore(rivalStrength - 8)}% Rival Share`,
      targetTab: 'simulator',
    }
  );

  links.push(
    { fromId: 'comp1', toId: 'gemini', strength: rivalStrength / 120, colorHex: 0xf59e0b },
    { fromId: 'comp1', toId: 'chatgpt', strength: rivalStrength / 125, colorHex: 0xf59e0b },
    { fromId: 'comp2', toId: 'perplexity', strength: rivalStrength / 130, colorHex: 0xf97316 },
    { fromId: 'comp2', toId: 'claude', strength: rivalStrength / 135, colorHex: 0xf97316 }
  );

  // Grounding & schema anchor satellite nodes
  const groundingLabels: string[] =
    auditResult?.groundingSources?.length
      ? auditResult.groundingSources
          .slice(0, 4)
          .map((s) => s.domain || s.title.slice(0, 26))
      : ['Organization @id', 'FAQPage Graph', 'Web Index', 'Review Corpus'];

  const anchorPositions: [number, number, number][] = [
    [-3.75, 1.35, 0.25],
    [3.75, 1.25, 0.35],
    [0.15, 2.25, 1.45],
    [-0.1, -0.75, -1.75],
  ];

  groundingLabels.forEach((gLabel, idx) => {
    const id = `ground_${idx}`;
    const pos = anchorPositions[idx % anchorPositions.length];
    const hasRealSources = Boolean(auditResult?.groundingSources?.length);
    nodes.push({
      id,
      label: hasRealSources ? `Source: ${gLabel}` : `Anchor: ${gLabel}`,
      shortLabel: gLabel,
      kind: 'grounding',
      density: hasRealSources ? clampScore(72 - idx * 8) : 34,
      colorHex: 0x38bdf8,
      dotClass: 'bg-sky-400',
      position: pos,
      summary: hasRealSources
        ? `Live web source corroborating ${brandName} in search grounding results.`
        : `Recommended structured schema anchor to strengthen AI entity verification.`,
      metricsLabel: hasRealSources ? 'Verified Citation Node' : 'Pending Anchor',
      targetTab: hasRealSources ? 'blindspots' : 'schema',
    });

    const targetLlm = ['chatgpt', 'gemini', 'perplexity', 'claude'][idx % 4];
    links.push(
      {
        fromId: 'brand',
        toId: id,
        strength: hasRealSources ? 0.72 : 0.28,
        colorHex: 0x38bdf8,
      },
      {
        fromId: id,
        toId: targetLlm,
        strength: hasRealSources ? 0.65 : 0.24,
        colorHex: 0x38bdf8,
      }
    );
  });

  const avgDensity = (chatgptDensity + geminiDensity + perplexityDensity + claudeDensity) / 4;
  const totalParticles = Math.round(280 + avgDensity * 2.2);

  return { nodes, links, totalParticles };
}

export const EntityKnowledgeGraph3D: React.FC<EntityKnowledgeGraph3DProps> = ({
  theme,
  input,
  auditResult,
  onJumpToTab,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [autoStream, setAutoStream] = useState(true);
  const [exploded, setExploded] = useState(false);
  const [controlsCollapsed, setControlsCollapsed] = useState(false);
  const [hoveredNode, setHoveredNode] = useState<KnowledgeNodeSpec | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string>('brand');
  const [contextLost, setContextLost] = useState(false);

  const graphData = useMemo(
    () => buildGraphModel(input, auditResult),
    [input, auditResult]
  );

  const selectedNode = useMemo(
    () =>
      graphData.nodes.find((n) => n.id === selectedNodeId) ||
      graphData.nodes[0],
    [graphData.nodes, selectedNodeId]
  );

  // Mutable refs for live state without rebuilding WebGL context
  const themeRef = useRef(theme);
  const autoStreamRef = useRef(autoStream);
  const explodedRef = useRef(exploded);
  const focusNodeFnRef = useRef<((nodeId: string) => void) | null>(null);
  const resetViewFnRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    autoStreamRef.current = autoStream;
  }, [autoStream]);

  useEffect(() => {
    explodedRef.current = exploded;
  }, [exploded]);

  // Rebuild graph scene whenever audited entity data changes; preserve theme/pause refs smoothly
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

    const width = container.clientWidth || 680;
    const height = container.clientHeight || 400;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    const initialBg = themeRef.current === 'dark' ? 0x070c18 : 0xeef3f9;
    scene.background = new THREE.Color(initialBg);
    scene.fog = new THREE.FogExp2(initialBg, 0.036);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 100);
    const defaultCamPos = new THREE.Vector3(0.4, 3.1, 8.1);
    const defaultTarget = new THREE.Vector3(0, 0.45, 0);
    camera.position.copy(defaultCamPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 3.8;
    controls.maxDistance = 13.5;
    controls.maxPolarAngle = Math.PI * 0.62;
    controls.minPolarAngle = 0.2;
    controls.target.copy(defaultTarget);

    // 3-Point Warm/Cool Studio Rig
    const hemiLight = new THREE.HemisphereLight(0xc2ebff, 0x1e293b, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff3de, 1.85);
    keyLight.position.set(5.5, 8.5, 5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.left = -5;
    keyLight.shadow.camera.right = 5;
    keyLight.shadow.camera.top = 5;
    keyLight.shadow.camera.bottom = -5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x06b6d4, 1.3);
    rimLight.position.set(-5.5, 4, -5);
    scene.add(rimLight);

    const disposables: Array<{ dispose: () => void }> = [envTex];
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Spatial Floor Grid Plane (offset cleanly on Y to avoid Z-fighting)
    const gridTex = createGridPlaneTexture(themeRef.current === 'dark');
    gridTex.anisotropy = maxAniso;
    disposables.push(gridTex);
    const gridGeo = new THREE.PlaneGeometry(10.5, 10.5);
    const gridMat = new THREE.MeshBasicMaterial({
      map: gridTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.7,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const gridMesh = new THREE.Mesh(gridGeo, gridMat);
    gridMesh.rotation.x = -Math.PI / 2;
    gridMesh.position.y = -1.35;
    scene.add(gridMesh);
    disposables.push(gridGeo, gridMat);

    // Build Composite 3D Node Groups
    const clickableProxies: THREE.Object3D[] = [];
    const nodeRuntimeMap = new Map<
      string,
      {
        spec: KnowledgeNodeSpec;
        group: THREE.Group;
        basePos: THREE.Vector3;
        ringA?: THREE.Mesh;
        ringB?: THREE.Mesh;
        coreMat: THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial;
        proxy: THREE.Mesh;
      }
    >();

    const brandGeo = new THREE.OctahedronGeometry(0.56, 0);
    const kernelGeo = new THREE.IcosahedronGeometry(0.22, 1);
    const brandRingGeo = new THREE.TorusGeometry(0.84, 0.032, 14, 64);
    const llmCoreGeo = new THREE.IcosahedronGeometry(0.32, 0);
    const llmCollarGeo = new THREE.TorusGeometry(0.47, 0.022, 12, 40);
    const llmSpireGeo = new THREE.ConeGeometry(0.11, 0.28, 12);
    const rivalGeo = new THREE.DodecahedronGeometry(0.26, 0);
    const rivalRingGeo = new THREE.TorusGeometry(0.38, 0.018, 10, 32);
    const anchorGeo = new THREE.OctahedronGeometry(0.16, 0);
    const proxyGeo = new THREE.SphereGeometry(0.62, 10, 10);
    const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
    const collarMetalMat = new THREE.MeshPhysicalMaterial({
      color: 0xcbd5e1,
      metalness: 0.9,
      roughness: 0.2,
      anisotropy: 0.75,
    });
    const goldMetalMat = new THREE.MeshPhysicalMaterial({
      color: 0xf59e0b,
      metalness: 0.92,
      roughness: 0.22,
      anisotropy: 0.75,
    });

    disposables.push(
      brandGeo,
      kernelGeo,
      brandRingGeo,
      llmCoreGeo,
      llmCollarGeo,
      llmSpireGeo,
      rivalGeo,
      rivalRingGeo,
      anchorGeo,
      proxyGeo,
      proxyMat,
      collarMetalMat,
      goldMetalMat
    );

    graphData.nodes.forEach((spec, idx) => {
      const group = new THREE.Group();
      const basePos = new THREE.Vector3(...spec.position);
      group.position.copy(basePos);

      let coreMat: THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial;
      let ringA: THREE.Mesh | undefined;
      let ringB: THREE.Mesh | undefined;

      if (spec.kind === 'brand') {
        coreMat = new THREE.MeshPhysicalMaterial({
          color: spec.colorHex,
          metalness: 0.15,
          roughness: 0.08,
          clearcoat: 1.0,
          ior: 1.62,
          transmission: isSoftwareGl ? 0 : 0.62,
          transparent: true,
          opacity: isSoftwareGl ? 0.65 : 1,
          thickness: 1.2,
          attenuationColor: new THREE.Color(0x06b6d4),
        });
        const core = new THREE.Mesh(brandGeo, coreMat);
        core.castShadow = !isSoftwareGl;

        const kernelMat = new THREE.MeshStandardMaterial({
          color: 0x34d399,
          emissive: 0x10b981,
          emissiveIntensity: 1.35,
          roughness: 0.2,
          metalness: 0.35,
        });
        const kernel = new THREE.Mesh(kernelGeo, kernelMat);

        ringA = new THREE.Mesh(brandRingGeo, collarMetalMat);
        ringA.rotation.x = Math.PI * 0.36;
        ringB = new THREE.Mesh(brandRingGeo, goldMetalMat);
        ringB.scale.setScalar(1.16);
        ringB.rotation.y = Math.PI * 0.4;
        ringB.rotation.x = -Math.PI * 0.24;

        group.add(core, kernel, ringA, ringB);
        disposables.push(coreMat, kernelMat);
      } else if (spec.kind === 'llm') {
        const scale = 0.85 + (spec.density / 100) * 0.45;
        group.scale.setScalar(scale);

        coreMat = new THREE.MeshPhysicalMaterial({
          color: spec.colorHex,
          emissive: spec.colorHex,
          emissiveIntensity: 0.25 + (spec.density / 100) * 0.45,
          metalness: 0.35,
          roughness: 0.18,
          clearcoat: 0.9,
        });
        const core = new THREE.Mesh(llmCoreGeo, coreMat);
        core.castShadow = !isSoftwareGl;

        ringA = new THREE.Mesh(llmCollarGeo, collarMetalMat);
        ringA.rotation.x = Math.PI * 0.42;

        const topSpire = new THREE.Mesh(llmSpireGeo, coreMat);
        topSpire.position.y = 0.46;
        const bottomSpire = new THREE.Mesh(llmSpireGeo, coreMat);
        bottomSpire.rotation.x = Math.PI;
        bottomSpire.position.y = -0.46;

        group.add(core, ringA, topSpire, bottomSpire);
        disposables.push(coreMat);
      } else if (spec.kind === 'competitor') {
        coreMat = new THREE.MeshStandardMaterial({
          color: spec.colorHex,
          emissive: spec.colorHex,
          emissiveIntensity: 0.22,
          metalness: 0.55,
          roughness: 0.32,
        });
        const body = new THREE.Mesh(rivalGeo, coreMat);
        ringA = new THREE.Mesh(rivalRingGeo, goldMetalMat);
        ringA.rotation.x = Math.PI * 0.3;
        const cap = new THREE.Mesh(llmSpireGeo, coreMat);
        cap.scale.setScalar(0.75);
        cap.position.y = 0.34;
        group.add(body, ringA, cap);
        disposables.push(coreMat);
      } else {
        coreMat = new THREE.MeshStandardMaterial({
          color: spec.colorHex,
          emissive: spec.colorHex,
          emissiveIntensity: 0.35,
          metalness: 0.4,
          roughness: 0.25,
        });
        const shard = new THREE.Mesh(anchorGeo, coreMat);
        ringA = new THREE.Mesh(rivalRingGeo, collarMetalMat);
        ringA.scale.setScalar(0.65);
        ringA.rotation.x = Math.PI / 2;
        group.add(shard, ringA);
        disposables.push(coreMat);
      }

      const proxy = new THREE.Mesh(proxyGeo, proxyMat);
      proxy.layers.set(1);
      proxy.userData = { nodeId: spec.id, index: idx };
      clickableProxies.push(proxy);
      group.add(proxy);

      scene.add(group);
      nodeRuntimeMap.set(spec.id, {
        spec,
        group,
        basePos,
        ringA,
        ringB,
        coreMat,
        proxy,
      });
    });

    // Entity Relationship Edges (dynamic BufferGeometry updated with node floats/explode)
    const linkCount = graphData.links.length;
    const edgePositions = new Float32Array(linkCount * 2 * 3);
    const edgeColors = new Float32Array(linkCount * 2 * 3);
    const tempCol = new THREE.Color();

    graphData.links.forEach((lnk, i) => {
      tempCol.setHex(lnk.colorHex);
      const brightness = 0.35 + lnk.strength * 0.65;
      edgeColors[i * 6 + 0] = tempCol.r * brightness;
      edgeColors[i * 6 + 1] = tempCol.g * brightness;
      edgeColors[i * 6 + 2] = tempCol.b * brightness;
      edgeColors[i * 6 + 3] = tempCol.r * brightness;
      edgeColors[i * 6 + 4] = tempCol.g * brightness;
      edgeColors[i * 6 + 5] = tempCol.b * brightness;
    });

    const edgeGeo = new THREE.BufferGeometry();
    edgeGeo.setAttribute('position', new THREE.BufferAttribute(edgePositions, 3));
    edgeGeo.setAttribute('color', new THREE.BufferAttribute(edgeColors, 3));
    const edgeMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.58,
    });
    const edgeLines = new THREE.LineSegments(edgeGeo, edgeMat);
    edgeLines.frustumCulled = false;
    scene.add(edgeLines);
    disposables.push(edgeGeo, edgeMat);

    // 3D Particle Cloud (Clustered around LLM Knowledge Graphs proportional to density)
    const pCount = graphData.totalParticles;
    const pPositions = new Float32Array(pCount * 3);
    const pColors = new Float32Array(pCount * 3);
    const particleMeta: Array<{
      anchorId: string;
      radius: number;
      angle: number;
      speed: number;
      yOffset: number;
      tilt: number;
    }> = [];

    const clusterPool = graphData.nodes.filter(
      (n) => n.kind === 'llm' || n.kind === 'brand'
    );

    for (let i = 0; i < pCount; i++) {
      const anchor = clusterPool[i % clusterPool.length];
      // Higher density = tighter cohesive particle halo around the knowledge graph
      const spreadFactor = 1.65 - (anchor.density / 100) * 0.75;
      const radius = (0.45 + ((i * 37) % 100) / 100) * spreadFactor;
      const angle = ((i * 137.5) % 360) * (Math.PI / 180);
      const speed = (0.25 + ((i * 19) % 45) / 100) * (i % 2 === 0 ? 1 : -1);
      const yOffset = ((((i * 53) % 100) / 100) - 0.5) * spreadFactor * 0.9;
      const tilt = ((((i * 29) % 100) / 100) - 0.5) * 0.6;

      particleMeta.push({
        anchorId: anchor.id,
        radius,
        angle,
        speed,
        yOffset,
        tilt,
      });

      tempCol.setHex(anchor.colorHex);
      pColors[i * 3 + 0] = tempCol.r;
      pColors[i * 3 + 1] = tempCol.g;
      pColors[i * 3 + 2] = tempCol.b;
    }

    const particleTex = createSoftParticleTexture();
    disposables.push(particleTex);

    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    particleGeo.setAttribute('color', new THREE.BufferAttribute(pColors, 3));
    const particleMat = new THREE.PointsMaterial({
      size: 0.14,
      map: particleTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const particleCloud = new THREE.Points(particleGeo, particleMat);
    particleCloud.frustumCulled = false;
    scene.add(particleCloud);
    disposables.push(particleGeo, particleMat);

    // Instanced Data-Stream Pulses traveling along Brand <-> LLM Relationship Links
    const packetsPerLink = 5;
    const packetCount = linkCount * packetsPerLink;
    const packetGeo = new THREE.OctahedronGeometry(0.052, 0);
    const packetMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.15,
      roughness: 0.2,
      metalness: 0.2,
    });
    const packetInstances = new THREE.InstancedMesh(packetGeo, packetMat, packetCount);
    packetInstances.frustumCulled = false;

    const packetMeta: Array<{
      linkIdx: number;
      offset: number;
      speed: number;
      scale: number;
    }> = [];

    for (let l = 0; l < linkCount; l++) {
      const lnk = graphData.links[l];
      tempCol.setHex(lnk.colorHex);
      for (let p = 0; p < packetsPerLink; p++) {
        const idx = l * packetsPerLink + p;
        packetMeta.push({
          linkIdx: l,
          offset: p / packetsPerLink,
          speed: 0.22 + lnk.strength * 0.42,
          scale: 0.65 + lnk.strength * 0.75,
        });
        packetInstances.setColorAt(idx, tempCol);
      }
    }
    if (packetInstances.instanceColor) {
      packetInstances.instanceColor.needsUpdate = true;
    }
    scene.add(packetInstances);
    disposables.push(packetGeo, packetMat);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Smooth camera preset choreography (cancelled on manual pointer drag)
    let camTargetPos: THREE.Vector3 | null = null;
    let camTargetLook: THREE.Vector3 | null = null;

    const onControlStart = () => {
      camTargetPos = null;
      camTargetLook = null;
    };
    controls.addEventListener('start', onControlStart);

    resetViewFnRef.current = () => {
      setSelectedNodeId('brand');
      camTargetPos = defaultCamPos.clone();
      camTargetLook = defaultTarget.clone();
    };

    focusNodeFnRef.current = (nodeId: string) => {
      setSelectedNodeId(nodeId);
      const rt = nodeRuntimeMap.get(nodeId);
      if (!rt) return;
      const worldPos = rt.group.position;
      if (nodeId === 'brand') {
        camTargetPos = defaultCamPos.clone();
        camTargetLook = defaultTarget.clone();
      } else {
        const dir = worldPos.clone().normalize();
        camTargetPos = worldPos
          .clone()
          .add(dir.multiplyScalar(3.3))
          .add(new THREE.Vector3(0, 1.35, 0));
        camTargetLook = worldPos.clone();
      }
    };

    // Layer-1 Raycasting (throttled pointermove + tap click vs drag distinction)
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();
    let lastRaycast = 0;

    const updatePointer = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastRaycast < 50) return;
      lastRaycast = now;
      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableProxies, false);
      if (hits.length > 0) {
        const nodeId = hits[0].object.userData.nodeId as string;
        const spec = graphData.nodes.find((n) => n.id === nodeId) || null;
        setHoveredNode(spec);
        renderer.domElement.style.cursor = 'pointer';
      } else {
        setHoveredNode(null);
        renderer.domElement.style.cursor = 'grab';
      }
    };

    let downPos = { x: 0, y: 0 };
    const onPointerDown = (ev: PointerEvent) => {
      downPos = { x: ev.clientX, y: ev.clientY };
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - downPos.x, ev.clientY - downPos.y) > 6) return;
      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableProxies, false);
      if (hits.length > 0) {
        const nodeId = hits[0].object.userData.nodeId as string;
        focusNodeFnRef.current?.(nodeId);
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(200, Math.floor(entry.contentRect.width));
      const h = Math.max(220, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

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
      const isDark = themeRef.current === 'dark';

      // Smooth horizon + fog theme transition
      _targetBg.setHex(isDark ? 0x070c18 : 0xeef3f9);
      (scene.background as THREE.Color).lerp(_targetBg, 1 - Math.exp(-6 * delta));
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(scene.background as THREE.Color);
      }
      gridMat.opacity = isDark ? 0.65 : 0.45;
      particleMat.opacity = isDark ? 0.88 : 0.72;
      edgeMat.opacity = isDark ? 0.6 : 0.72;

      const motionMult =
        reducedMotion ? 0.1 : autoStreamRef.current ? 1 : 0.18;
      const explodeMult = explodedRef.current ? 1.42 : 1.0;

      // 1. Update Composite Node Positions & Rotations
      let nIdx = 0;
      nodeRuntimeMap.forEach((rt) => {
        const floatY =
          Math.sin(elapsed * 1.25 * motionMult + nIdx * 0.9) * 0.11;
        _vec3A
          .copy(rt.basePos)
          .multiplyScalar(rt.spec.kind === 'brand' ? 1 : explodeMult);
        _vec3A.y += floatY;

        rt.group.position.x = THREE.MathUtils.damp(
          rt.group.position.x,
          _vec3A.x,
          6,
          delta
        );
        rt.group.position.y = THREE.MathUtils.damp(
          rt.group.position.y,
          _vec3A.y,
          6,
          delta
        );
        rt.group.position.z = THREE.MathUtils.damp(
          rt.group.position.z,
          _vec3A.z,
          6,
          delta
        );

        rt.group.rotation.y += delta * 0.35 * motionMult;
        if (rt.ringA) rt.ringA.rotation.z += delta * 0.45 * motionMult;
        if (rt.ringB) rt.ringB.rotation.z -= delta * 0.32 * motionMult;
        nIdx += 1;
      });

      // 2. Sync Relationship Line Segments with Live Node Coordinates
      const edgeAttr = edgeGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < linkCount; i++) {
        const lnk = graphData.links[i];
        const fromNode = nodeRuntimeMap.get(lnk.fromId);
        const toNode = nodeRuntimeMap.get(lnk.toId);
        if (fromNode && toNode) {
          edgeAttr.setXYZ(
            i * 2,
            fromNode.group.position.x,
            fromNode.group.position.y,
            fromNode.group.position.z
          );
          edgeAttr.setXYZ(
            i * 2 + 1,
            toNode.group.position.x,
            toNode.group.position.y,
            toNode.group.position.z
          );
        }
      }
      edgeAttr.needsUpdate = true;

      // 3. Orbiting Semantic Particles Clustered Around Each Knowledge Graph
      const pAttr = particleGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pCount; i++) {
        const pm = particleMeta[i];
        const anchor = nodeRuntimeMap.get(pm.anchorId);
        if (!anchor) continue;
        const a = pm.angle + elapsed * pm.speed * motionMult;
        const r = pm.radius * (explodedRef.current ? 1.25 : 1.0);
        const px = anchor.group.position.x + Math.cos(a) * r;
        const pz = anchor.group.position.z + Math.sin(a) * r;
        const py =
          anchor.group.position.y +
          pm.yOffset +
          Math.sin(a * 2 + pm.tilt * 4) * 0.14;
        pAttr.setXYZ(i, px, py, pz);
      }
      pAttr.needsUpdate = true;

      // 4. Instanced Data-Stream Packets Flowing Between Brand & LLM Knowledge Graphs
      for (let i = 0; i < packetCount; i++) {
        const meta = packetMeta[i];
        const lnk = graphData.links[meta.linkIdx];
        const fromNode = nodeRuntimeMap.get(lnk.fromId);
        const toNode = nodeRuntimeMap.get(lnk.toId);
        if (!fromNode || !toNode) continue;

        const t = (meta.offset + elapsed * meta.speed * motionMult) % 1;
        _lerpPos.lerpVectors(fromNode.group.position, toNode.group.position, t);
        // Subtle arc lift on mid-flight packets
        _lerpPos.y += Math.sin(t * Math.PI) * 0.18;

        _dummy.position.copy(_lerpPos);
        _dummy.rotation.set(elapsed * 2, elapsed * 1.4, 0);
        const pulse = meta.scale * (0.75 + Math.sin(t * Math.PI) * 0.45);
        _dummy.scale.setScalar(pulse);
        _dummy.updateMatrix();
        packetInstances.setMatrixAt(i, _dummy.matrix);
      }
      packetInstances.instanceMatrix.needsUpdate = true;

      // 5. Smooth Damped Camera Focus Transitions
      if (camTargetPos && camTargetLook) {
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
        _targetLook.copy(controls.target);
        controls.target.x = THREE.MathUtils.damp(
          _targetLook.x,
          camTargetLook.x,
          6,
          delta
        );
        controls.target.y = THREE.MathUtils.damp(
          _targetLook.y,
          camTargetLook.y,
          6,
          delta
        );
        controls.target.z = THREE.MathUtils.damp(
          _targetLook.z,
          camTargetLook.z,
          6,
          delta
        );
        if (camera.position.distanceTo(camTargetPos) < 0.06) {
          camTargetPos = null;
          camTargetLook = null;
        }
      }

      controls.autoRotate =
        autoStreamRef.current && !isSoftwareGl && !reducedMotion && !camTargetPos;
      controls.autoRotateSpeed = 0.45;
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
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener(
        'webglcontextrestored',
        onContextRestored
      );
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [graphData]);

  const dockNodes = graphData.nodes.filter(
    (n) => n.kind === 'brand' || n.kind === 'llm' || n.id === 'comp1'
  );

  const displayedNode = hoveredNode || selectedNode;

  return (
    <div className="relative rounded-3xl overflow-hidden border border-slate-200/80 dark:border-white/12 shadow-xl bg-[#eef3f9] dark:bg-[#070c18] h-[380px] sm:h-[430px] select-none">
      {/* Isolated WebGL Mount (Zero backdrop-filter overlays over canvas) */}
      <div
        ref={mountRef}
        className="w-full h-full"
        aria-label="Interactive 3D Entity Relationship Particle Node Graph"
      />

      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-950/85 text-white text-xs font-medium p-6 text-center">
          3D graphics context paused by browser. Switch tabs or reload to restore the particle graph.
        </div>
      )}

      {/* Compact Top-Left Node Relationship Readout (No backdrop-blur) */}
      <div
        className="absolute top-4 left-4 max-w-[300px] sm:max-w-xs rounded-xl px-3.5 py-2.5 border"
        style={{
          backgroundColor:
            theme === 'dark'
              ? 'rgba(6, 9, 19, 0.86)'
              : 'rgba(255, 255, 255, 0.92)',
          borderColor:
            theme === 'dark'
              ? 'rgba(255, 255, 255, 0.14)'
              : 'rgba(15, 23, 42, 0.12)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Network className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300 shrink-0" />
            <p className="font-display text-xs font-semibold text-slate-900 dark:text-white truncate">
              {displayedNode.label}
            </p>
          </div>
          <span className="font-mono text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 tabular-nums shrink-0">
            {displayedNode.metricsLabel}
          </span>
        </div>

        <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 leading-relaxed line-clamp-2">
          {displayedNode.summary}
        </p>

        <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
          <span className="tabular-nums">
            {graphData.nodes.length} nodes · {graphData.totalParticles} particles
          </span>
          {onJumpToTab && auditResult && displayedNode.targetTab && (
            <button
              type="button"
              onClick={() => onJumpToTab(displayedNode.targetTab!)}
              className="font-semibold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer whitespace-nowrap"
            >
              Inspect Fixes →
            </button>
          )}
        </div>
      </div>

      {/* Unified Collapsible Bottom Control Dock (Zero Mid-Side Occlusion) */}
      <div
        className="absolute left-1/2 -translate-x-1/2 flex flex-col items-center transition-transform duration-300 ease-out"
        style={{
          bottom: controlsCollapsed ? '-52px' : '14px',
          maxWidth: 'min(96%, 760px)',
        }}
      >
        <button
          type="button"
          onClick={() => setControlsCollapsed((c) => !c)}
          className="mb-1.5 inline-flex items-center gap-1 px-3 py-1 rounded-t-lg text-[11px] font-medium border cursor-pointer whitespace-nowrap"
          style={{
            backgroundColor:
              theme === 'dark'
                ? 'rgba(9, 14, 28, 0.94)'
                : 'rgba(255, 255, 255, 0.96)',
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
              <span>Show Graph Controls</span>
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
                ? 'rgba(9, 14, 28, 0.94)'
                : 'rgba(255, 255, 255, 0.95)',
            borderColor:
              theme === 'dark'
                ? 'rgba(255, 255, 255, 0.15)'
                : 'rgba(15, 23, 42, 0.12)',
          }}
        >
          {dockNodes.map((n) => {
            const active = selectedNodeId === n.id;
            return (
              <button
                key={n.id}
                type="button"
                onClick={() => focusNodeFnRef.current?.(n.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-200 border border-emerald-500/40'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10 border border-transparent'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${n.dotClass}`} />
                <span className="max-w-[96px] truncate">{n.shortLabel}</span>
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
            <span>{exploded ? 'Cluster' : 'Expand'}</span>
          </button>

          <button
            type="button"
            onClick={() => setAutoStream((s) => !s)}
            aria-label={autoStream ? 'Pause Particle Stream' : 'Resume Particle Stream'}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10 whitespace-nowrap cursor-pointer"
          >
            {autoStream ? (
              <Pause className="w-3 h-3" />
            ) : (
              <Play className="w-3 h-3" />
            )}
            <span>{autoStream ? 'Pause' : 'Stream'}</span>
          </button>

          <button
            type="button"
            onClick={() => resetViewFnRef.current?.()}
            aria-label="Reset 3D Graph View"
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
