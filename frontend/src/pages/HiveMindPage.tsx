import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { select } from 'd3-selection';
import { zoom, zoomIdentity, type ZoomBehavior } from 'd3-zoom';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Maximize2,
  Plus,
  RotateCcw,
  Search,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import type {
  HiveMindEdgeDto,
  HiveMindNodeDto,
  HiveMindPayloadDto,
  LearningPathDto,
  TopicRelationshipType,
} from '../types/api';
import { formatMinutes } from '../utils/formatters';
import { Modal, StatusBadge } from '../components/ui/Primitives';

interface LayoutPreset {
  nx: number;
  ny: number;
  shortLabel: string;
  labelPos?: 'above' | 'below' | 'right' | 'left';
}

interface PositionedNode extends HiveMindNodeDto {
  x: number;
  y: number;
  shortLabel: string;
  labelPos: 'above' | 'below' | 'right' | 'left';
}

interface TrackDefinition {
  id: string;
  pillLabel: string;
  eyebrow: string;
  funcTitle: string;
  subtitle: string;
  goalLabel: string;
  color: string;
  secondaryEdgeColor: string;
  spineSlugs: string[];
  spineTopicIds?: number[];
  estimatedHours: number;
}

const RELATIONSHIP_TYPES: TopicRelationshipType[] = [
  'Prerequisite',
  'DependsOn',
  'RelatedTo',
  'Implements',
  'Uses',
  'PartOf',
  'AppliedIn',
  'AlternativeTo',
];

/**
 * Hand-tuned normalized topological coordinates (nx in 0..1, ny in 0..1)
 * matching the left-to-right `shortest_path()` constellation aesthetic:
 * - Top-left (nx < 0.36, ny < 0.38) kept clear for `shortest_path()` editorial header
 * - Top-right (nx > 0.64, ny < 0.19) kept clear for Track Switcher Pills
 * - Bottom-left (nx < 0.34, ny > 0.67) kept clear for Active Track Summary Card
 */
const TOPIC_LAYOUT_PRESETS: Record<string, LayoutPreset> = {
  // Track 1: ASP.NET Core, Architecture & DevOps Upper Arch
  'variables-data-types': { nx: 0.20, ny: 0.48, shortLabel: 'C# Basics', labelPos: 'above' },
  'git-branching-workflows': { nx: 0.25, ny: 0.52, shortLabel: 'Git', labelPos: 'below' },
  'csharp-classes-oop': { nx: 0.28, ny: 0.42, shortLabel: 'OOP (C#)', labelPos: 'above' },
  'csharp-interfaces': { nx: 0.35, ny: 0.37, shortLabel: 'Interfaces', labelPos: 'above' },
  'csharp-generics-linq': { nx: 0.43, ny: 0.32, shortLabel: 'Generics · LINQ', labelPos: 'above' },
  'solid-principles': { nx: 0.49, ny: 0.17, shortLabel: 'SOLID', labelPos: 'above' },
  'csharp-async-await': { nx: 0.50, ny: 0.27, shortLabel: 'Async / Await', labelPos: 'above' },
  'systematic-debugging': { nx: 0.55, ny: 0.35, shortLabel: 'Debugging', labelPos: 'below' },
  'dependency-injection': { nx: 0.57, ny: 0.23, shortLabel: '.NET DI', labelPos: 'above' },
  'http-methods-rest-api': { nx: 0.64, ny: 0.20, shortLabel: 'REST API', labelPos: 'above' },
  'dtos-model-validation': { nx: 0.65, ny: 0.34, shortLabel: 'DTOs · Validation', labelPos: 'below' },
  'aspnet-core-middleware': { nx: 0.71, ny: 0.25, shortLabel: 'Middleware', labelPos: 'above' },
  'automated-testing-xunit': { nx: 0.71, ny: 0.45, shortLabel: 'xUnit Testing', labelPos: 'below' },
  'jwt-authentication': { nx: 0.75, ny: 0.38, shortLabel: 'JWT Auth', labelPos: 'below' },
  'clean-architecture': { nx: 0.77, ny: 0.30, shortLabel: 'Clean Architecture', labelPos: 'above' },
  'role-based-authorization': { nx: 0.81, ny: 0.47, shortLabel: 'RBAC', labelPos: 'below' },
  'docker-containers': { nx: 0.83, ny: 0.37, shortLabel: 'Docker', labelPos: 'above' },
  'cicd-production-deployment': { nx: 0.87, ny: 0.47, shortLabel: 'CI/CD', labelPos: 'right' },

  // Track 2: Core Logic, DSA, SQL Server & EF Core Middle Constellation Web
  'control-flow-loops': { nx: 0.21, ny: 0.58, shortLabel: 'Control Flow', labelPos: 'below' },
  'functions-pure-logic': { nx: 0.29, ny: 0.57, shortLabel: 'Pure Functions', labelPos: 'below' },
  'data-structures-hashing': { nx: 0.37, ny: 0.48, shortLabel: 'DSA · Hashing', labelPos: 'above' },
  'algorithmic-complexity': { nx: 0.44, ny: 0.43, shortLabel: 'Big-O', labelPos: 'above' },
  'sql-joins': { nx: 0.38, ny: 0.59, shortLabel: 'SQL Joins', labelPos: 'below' },
  'sql-relationships': { nx: 0.46, ny: 0.54, shortLabel: 'SQL Schema · FK', labelPos: 'above' },
  'sql-views': { nx: 0.53, ny: 0.49, shortLabel: 'SQL Views', labelPos: 'above' },
  'stored-procedures': { nx: 0.53, ny: 0.61, shortLabel: 'Stored Procs', labelPos: 'below' },
  'ef-core-migrations': { nx: 0.60, ny: 0.43, shortLabel: 'EF Core', labelPos: 'above' },
  'sql-indexes-query-plans': { nx: 0.61, ny: 0.53, shortLabel: 'Indexes · Plans', labelPos: 'above' },
  'sql-triggers': { nx: 0.61, ny: 0.64, shortLabel: 'SQL Triggers', labelPos: 'below' },
  'ef-core-navigation-properties': { nx: 0.69, ny: 0.55, shortLabel: 'EF Nav Props', labelPos: 'below' },
  'ef-core-query-performance': { nx: 0.78, ny: 0.56, shortLabel: 'EF Query Perf', labelPos: 'above' },

  // Track 3: Modern React & TypeScript UI Lower Sweep
  'semantic-html5': { nx: 0.37, ny: 0.69, shortLabel: 'HTML5 · A11y', labelPos: 'below' },
  'css-flexbox-grid': { nx: 0.44, ny: 0.76, shortLabel: 'CSS Grid · Flex', labelPos: 'below' },
  'responsive-design': { nx: 0.51, ny: 0.84, shortLabel: 'Responsive UI', labelPos: 'below' },
  'javascript-promises': { nx: 0.58, ny: 0.74, shortLabel: 'JS Promises', labelPos: 'above' },
  'javascript-fetch-api': { nx: 0.64, ny: 0.81, shortLabel: 'Fetch API', labelPos: 'below' },
  'typescript-interfaces-generics': { nx: 0.70, ny: 0.70, shortLabel: 'TypeScript', labelPos: 'above' },
  'react-components': { nx: 0.76, ny: 0.78, shortLabel: 'React UI', labelPos: 'below' },
  'react-hooks-state': { nx: 0.82, ny: 0.72, shortLabel: 'React Hooks', labelPos: 'below' },
  'react-router-navigation': { nx: 0.86, ny: 0.65, shortLabel: 'React Router', labelPos: 'right' },
};

const CORE_TRACKS: TrackDefinition[] = [
  {
    id: 'aspnet-arch',
    pillLabel: 'ASP.NET & Architecture',
    eyebrow: 'Production Backend Journey',
    funcTitle: 'shortest_path()',
    subtitle:
      'From C# & OOP through .NET DI, EF Core, REST APIs, Clean Architecture, and Docker — interconnected milestones to production engineering.',
    goalLabel: 'FULL-STACK ARCHITECT',
    color: '#5df0a8',
    secondaryEdgeColor: 'rgba(93, 240, 168, 0.24)',
    spineSlugs: [
      'variables-data-types',
      'csharp-classes-oop',
      'csharp-interfaces',
      'csharp-generics-linq',
      'csharp-async-await',
      'dependency-injection',
      'ef-core-migrations',
      'http-methods-rest-api',
      'aspnet-core-middleware',
      'clean-architecture',
      'docker-containers',
      'cicd-production-deployment',
    ],
    estimatedHours: 24,
  },
  {
    id: 'sql-data',
    pillLabel: 'SQL & EF Core Data',
    eyebrow: 'Database & ORM Mastery',
    funcTitle: 'data_pipeline()',
    subtitle:
      'Master relational joins, normalized foreign keys, views, triggers, B-tree execution plans, and high-performance Entity Framework Core.',
    goalLabel: 'DATA & ORM MASTERY',
    color: '#f59e0b',
    secondaryEdgeColor: 'rgba(245, 158, 11, 0.26)',
    spineSlugs: [
      'control-flow-loops',
      'functions-pure-logic',
      'sql-joins',
      'sql-relationships',
      'sql-views',
      'ef-core-migrations',
      'sql-indexes-query-plans',
      'ef-core-navigation-properties',
      'ef-core-query-performance',
    ],
    estimatedHours: 18,
  },
  {
    id: 'react-ui',
    pillLabel: 'React & TypeScript UI',
    eyebrow: 'Frontend Systems Track',
    funcTitle: 'ui_architecture()',
    subtitle:
      'Semantic HTML5, CSS Grid systems, async event loop, Fetch REST integration, strict TypeScript generics, and stateful React SPA architecture.',
    goalLabel: 'FRONTEND ENGINEER',
    color: '#38bdf8',
    secondaryEdgeColor: 'rgba(56, 189, 248, 0.28)',
    spineSlugs: [
      'control-flow-loops',
      'functions-pure-logic',
      'semantic-html5',
      'css-flexbox-grid',
      'responsive-design',
      'javascript-promises',
      'javascript-fetch-api',
      'typescript-interfaces-generics',
      'react-components',
      'react-hooks-state',
      'react-router-navigation',
    ],
    estimatedHours: 16,
  },
];

const START_ANCHOR = { nx: 0.125, ny: 0.56, label: 'YOU' };
const GOAL_ANCHOR = { nx: 0.895, ny: 0.58 };

export const HiveMindPage: React.FC<{
  embedded?: boolean;
  onSwitchToDirectory?: () => void;
}> = ({ embedded = false, onSwitchToDirectory }) => {
  const { topics, dataVersion, setInspectedTopicId, refreshCoreData, notify } = useApp();
  const [searchParams] = useSearchParams();

  const [payload, setPayload] = useState<HiveMindPayloadDto | null>(null);
  const [customPaths, setCustomPaths] = useState<LearningPathDto[]>([]);
  const [activeTrackId, setActiveTrackId] = useState<string>('aspnet-arch');
  const [selectedNodeId, setSelectedNodeId] = useState<number | null>(null);
  const [hoveredNode, setHoveredNode] = useState<{
    node: PositionedNode;
    screenX: number;
    screenY: number;
  } | null>(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [gapsModalOpen, setGapsModalOpen] = useState(false);

  // Connect Topics Modal
  const [relModalOpen, setRelModalOpen] = useState(false);
  const [relSourceId, setRelSourceId] = useState<number | ''>('');
  const [relTargetId, setRelTargetId] = useState<number | ''>('');
  const [relType, setRelType] = useState<TopicRelationshipType>('Prerequisite');
  const [relLabel, setRelLabel] = useState('');
  const [relStrength, setRelStrength] = useState(4);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const positionedNodesRef = useRef<PositionedNode[]>([]);
  const transformRef = useRef<{ x: number; y: number; k: number }>({ x: 0, y: 0, k: 1 });
  const zoomBehaviorRef = useRef<ZoomBehavior<HTMLCanvasElement, unknown> | null>(null);

  const loadUniverse = useCallback(async () => {
    try {
      const [hm, paths] = await Promise.all([api.getHiveMind(), api.getRoadmapPaths()]);
      setPayload(hm);
      setCustomPaths(paths);
    } catch (err: any) {
      notify(err.message || 'Failed to load Hive Mind', 'error');
    }
  }, [notify]);

  useEffect(() => {
    loadUniverse();
  }, [loadUniverse, dataVersion]);

  useEffect(() => {
    const paramTopic = Number(searchParams.get('topicId'));
    if (paramTopic && !Number.isNaN(paramTopic)) {
      setSelectedNodeId(paramTopic);
    }
  }, [searchParams]);

  // Combine matching curated .NET tracks (when present) + user/template Roadmap paths
  const allTracks: TrackDefinition[] = useMemo(() => {
    const existingSlugs = new Set(payload?.nodes.map((n) => n.slug) || []);
    const matchingCore = CORE_TRACKS.filter(
      (ct) => ct.spineSlugs.filter((sl) => existingSlugs.has(sl)).length >= 4
    );

    const palette = ['#5df0a8', '#f59e0b', '#38bdf8', '#c084fc'];
    const customDefs: TrackDefinition[] = customPaths
      .filter((cp) => !(matchingCore.length > 0 && cp.isPredefined))
      .map((cp, idx) => {
        const clr = palette[idx % palette.length];
        return {
          id: `path-${cp.id}`,
          pillLabel: cp.name.length > 26 ? `${cp.name.slice(0, 24)}…` : cp.name,
          eyebrow: cp.targetRole || 'Learning Journey',
          funcTitle: idx === 0 && matchingCore.length === 0 ? 'shortest_path()' : 'track_path()',
          subtitle: cp.description || 'Your milestone sequence across interconnected topics.',
          goalLabel: (cp.targetRole || 'MASTERY').toUpperCase(),
          color: clr,
          secondaryEdgeColor: `${clr}40`,
          spineSlugs: [],
          spineTopicIds: cp.steps.map((s) => s.topic.id),
          estimatedHours: cp.estimatedHours || 12,
        };
      });

    const combined = [...matchingCore, ...customDefs];
    if (combined.length > 0) return combined;

    // Fallback single dynamic track when a blank user has topics but no Learning Path yet
    return [
      {
        id: 'all-topics',
        pillLabel: 'My Knowledge Graph',
        eyebrow: 'Personal Learning Journey',
        funcTitle: 'shortest_path()',
        subtitle: 'All your topics and prerequisite connections mapped from start to mastery.',
        goalLabel: 'MASTERY',
        color: '#5df0a8',
        secondaryEdgeColor: 'rgba(93, 240, 168, 0.24)',
        spineSlugs: [],
        spineTopicIds: (payload?.nodes || []).map((n) => n.id),
        estimatedHours: Math.max(
          1,
          Math.round(((payload?.nodes || []).reduce((a, n) => a + n.estimatedMinutes, 0)) / 60)
        ),
      },
    ];
  }, [customPaths, payload]);

  const activeTrack = useMemo(
    () => allTracks.find((t) => t.id === activeTrackId) || allTracks[0],
    [allTracks, activeTrackId]
  );

  useEffect(() => {
    if (allTracks.length > 0 && !allTracks.some((t) => t.id === activeTrackId)) {
      setActiveTrackId(allTracks[0].id);
    }
  }, [allTracks, activeTrackId]);

  // Map active spine ordered nodes & track membership
  const { activeSpineNodes, secondaryTracksNodes } = useMemo(() => {
    if (!payload) {
      return {
        activeSpineNodes: [] as HiveMindNodeDto[],
        secondaryTracksNodes: [] as Array<{ track: TrackDefinition; nodes: HiveMindNodeDto[] }>,
      };
    }

    const bySlug = new Map(payload.nodes.map((n) => [n.slug, n]));
    const byId = new Map(payload.nodes.map((n) => [n.id, n]));

    const resolveTrackNodes = (tr: TrackDefinition): HiveMindNodeDto[] => {
      if (tr.spineTopicIds && tr.spineTopicIds.length > 0) {
        return tr.spineTopicIds.map((id) => byId.get(id)).filter(Boolean) as HiveMindNodeDto[];
      }
      return tr.spineSlugs.map((sl) => bySlug.get(sl)).filter(Boolean) as HiveMindNodeDto[];
    };

    const primary = resolveTrackNodes(activeTrack);
    const secondaries = allTracks
      .filter((t) => t.id !== activeTrack.id)
      .map((tr) => ({ track: tr, nodes: resolveTrackNodes(tr) }));

    return { activeSpineNodes: primary, secondaryTracksNodes: secondaries };
  }, [payload, activeTrack, allTracks]);

  // Compute active track summary stats for the bottom-left card
  const trackSummary = useMemo(() => {
    const total = activeSpineNodes.length;
    const mastered = activeSpineNodes.filter((n) => n.status === 'Mastered').length;
    const explored = activeSpineNodes.filter((n) => n.status !== 'NotStarted').length;
    const loggedMinutes = activeSpineNodes.reduce((acc, n) => acc + n.actualStudyMinutes, 0);
    const nextTopic =
      activeSpineNodes.find(
        (n) =>
          n.status === 'HaveProblems' ||
          n.status === 'Learning' ||
          n.status === 'RevisionDue' ||
          n.status === 'NeedsPractice'
      ) ||
      activeSpineNodes.find((n) => n.status === 'NotStarted') ||
      activeSpineNodes[0] ||
      null;
    const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;

    return { total, mastered, explored, loggedMinutes, nextTopic, pct };
  }, [activeSpineNodes]);

  // Compute deterministic pixel positions for every node (hand-tuned for full .NET map,
  // automatic topological left-to-right constellation for any custom/other curriculum!)
  const computePositionedNodes = useCallback(
    (width: number, height: number): PositionedNode[] => {
      if (!payload) return [];
      const presetHits = payload.nodes.filter((n) => Boolean(TOPIC_LAYOUT_PRESETS[n.slug])).length;
      const useRichPresets = presetHits >= 20;

      // Topological depth calculation for dynamic curriculums
      const depthById = new Map<number, number>();
      if (!useRichPresets) {
        const spineIds = activeSpineNodes.map((n) => n.id);
        spineIds.forEach((id, idx) => depthById.set(id, idx));

        const inEdges = new Map<number, number[]>();
        payload.edges.forEach((e) => {
          const arr = inEdges.get(e.target) || [];
          arr.push(e.source);
          inEdges.set(e.target, arr);
        });

        for (let pass = 0; pass < payload.nodes.length; pass++) {
          payload.nodes.forEach((n) => {
            if (depthById.has(n.id)) return;
            const parents = inEdges.get(n.id) || [];
            const maxParent = parents.reduce((mx, pid) => Math.max(mx, depthById.get(pid) ?? -1), -1);
            if (maxParent >= 0) depthById.set(n.id, maxParent + 1);
          });
        }
      }

      const maxDepth = Math.max(1, ...Array.from(depthById.values()), activeSpineNodes.length - 1);
      const layerCounts = new Map<number, number>();
      let customIdx = 0;

      return payload.nodes.map((node) => {
        const preset = useRichPresets ? TOPIC_LAYOUT_PRESETS[node.slug] : undefined;
        if (preset) {
          return {
            ...node,
            x: preset.nx * width,
            y: preset.ny * height,
            shortLabel: preset.shortLabel,
            labelPos: preset.labelPos || 'above',
          };
        }

        if (!useRichPresets) {
          const d = depthById.get(node.id) ?? (customIdx++ % Math.max(2, maxDepth + 1));
          const slotInLayer = layerCounts.get(d) || 0;
          layerCounts.set(d, slotInLayer + 1);

          const progress = maxDepth > 0 ? d / maxDepth : 0.5;
          const nx = 0.21 + progress * 0.62;
          // Graceful upward arc for spine nodes, staggered below for satellite nodes
          const isSpine = activeSpineNodes.some((s) => s.id === node.id);
          const ny = isSpine
            ? 0.54 - Math.sin(progress * Math.PI) * 0.24 + (slotInLayer % 2) * 0.04
            : Math.min(0.84, 0.48 + slotInLayer * 0.12);
          const compact = node.name.length > 20 ? `${node.name.slice(0, 18)}…` : node.name;
          return {
            ...node,
            x: nx * width,
            y: ny * height,
            shortLabel: compact,
            labelPos: isSpine ? 'above' : 'below',
          };
        }

        // Dynamic fallback slot for user-added topics on top of the .NET preset map
        const col = customIdx % 5;
        const row = Math.floor(customIdx / 5);
        customIdx += 1;
        const nx = 0.4 + col * 0.095;
        const ny = Math.min(0.86, 0.34 + row * 0.14 + (col % 2) * 0.05);
        const compact = node.name.length > 18 ? `${node.name.slice(0, 16)}…` : node.name;
        return {
          ...node,
          x: nx * width,
          y: ny * height,
          shortLabel: compact,
          labelPos: col % 2 === 0 ? 'above' : 'below',
        };
      });
    },
    [payload, activeSpineNodes]
  );

  // Render the `shortest_path()` Constellation Canvas
  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !payload) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    }

    const virtualWidth = Math.max(width, 860);
    const posNodes = computePositionedNodes(virtualWidth, height);
    positionedNodesRef.current = posNodes;
    const nodeById = new Map(posNodes.map((n) => [n.id, n]));

    const startPt = { x: START_ANCHOR.nx * virtualWidth, y: START_ANCHOR.ny * height };
    const goalPt = { x: GOAL_ANCHOR.nx * virtualWidth, y: GOAL_ANCHOR.ny * height };

    const isLight = document.documentElement.getAttribute('data-theme') === 'light';

    ctx.save();
    ctx.scale(dpr, dpr);

    // 1. Deep Obsidian / Blueprint Surface
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = isLight ? '#f4f7fc' : '#060913';
    ctx.fillRect(0, 0, width, height);

    // Warm/accent subtle atmospheric glow along the active spine center
    const aura = ctx.createRadialGradient(
      width * 0.54,
      height * 0.44,
      20,
      width * 0.54,
      height * 0.46,
      width * 0.52
    );
    aura.addColorStop(0, `${activeTrack.color}${isLight ? '10' : '14'}`);
    aura.addColorStop(0.55, isLight ? 'rgba(56, 189, 248, 0.03)' : 'rgba(15, 23, 42, 0.25)');
    aura.addColorStop(1, 'transparent');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, width, height);

    // 2. Crisp Architectural Dot-Matrix Grid (matching reference background)
    const gridSpacing = 22;
    ctx.fillStyle = isLight ? 'rgba(100, 116, 139, 0.16)' : 'rgba(148, 163, 184, 0.13)';
    for (let gx = 14; gx < width; gx += gridSpacing) {
      for (let gy = 14; gy < height; gy += gridSpacing) {
        ctx.fillRect(gx, gy, 1.15, 1.15);
      }
    }

    // Apply pan & zoom transform
    const { x: tx, y: ty, k } = transformRef.current;
    ctx.translate(tx, ty);
    ctx.scale(k, k);

    const activeSpineIds = new Set(activeSpineNodes.map((n) => n.id));
    const searchLower = searchQuery.trim().toLowerCase();
    const focusId = hoveredNode?.node.id ?? selectedNodeId;

    // Identify direct neighbors of hovered/selected node for interactive constellation highlight
    const focusNeighborIds = new Set<number>();
    const focusEdgePairs = new Set<string>();
    if (focusId != null) {
      focusNeighborIds.add(focusId);
      payload.edges.forEach((e) => {
        if (e.source === focusId || e.target === focusId) {
          focusNeighborIds.add(e.source);
          focusNeighborIds.add(e.target);
          focusEdgePairs.add(`${e.source}-${e.target}`);
          focusEdgePairs.add(`${e.target}-${e.source}`);
        }
      });
    }

    // Build set of spine segment pairs so we don't double-draw background relationship lines over them
    const spinePairs = new Set<string>();
    const registerChainPairs = (chainIds: number[]) => {
      for (let i = 0; i < chainIds.length - 1; i++) {
        spinePairs.add(`${chainIds[i]}-${chainIds[i + 1]}`);
        spinePairs.add(`${chainIds[i + 1]}-${chainIds[i]}`);
      }
    };
    registerChainPairs(activeSpineNodes.map((n) => n.id));

    // 3. Draw Background Database Relationships (Subtle Cross-Constellation Web)
    payload.edges.forEach((edge: HiveMindEdgeDto) => {
      const s = nodeById.get(edge.source);
      const t = nodeById.get(edge.target);
      if (!s || !t) return;
      const pairKey = `${s.id}-${t.id}`;
      if (spinePairs.has(pairKey)) return;

      const isFocusedEdge = focusEdgePairs.has(pairKey);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(t.x, t.y);
      ctx.strokeStyle = isFocusedEdge
        ? `${activeTrack.color}aa`
        : isLight
        ? 'rgba(100, 116, 139, 0.16)'
        : 'rgba(148, 163, 184, 0.13)';
      ctx.lineWidth = isFocusedEdge ? 1.55 : 0.85;
      ctx.stroke();
      ctx.restore();
    });

    // 4. Draw Secondary Track Spines (Delicate 1.1px Colored Lines from YOU -> Track -> GOAL)
    secondaryTracksNodes.forEach(({ track, nodes }) => {
      const pts = nodes.map((n) => nodeById.get(n.id)).filter(Boolean) as PositionedNode[];
      if (pts.length === 0) return;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(startPt.x, startPt.y);
      pts.forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.lineTo(goalPt.x, goalPt.y);
      ctx.strokeStyle = track.secondaryEdgeColor;
      ctx.lineWidth = 1.15;
      ctx.stroke();
      ctx.restore();
    });

    // 5. Draw Active Primary `shortest_path()` Spine (Bold Glowing Line from YOU -> Milestones -> GOAL!)
    const activePts = activeSpineNodes
      .map((n) => nodeById.get(n.id))
      .filter(Boolean) as PositionedNode[];

    if (activePts.length > 0) {
      // Soft outer glow pass
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(startPt.x, startPt.y);
      activePts.forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.lineTo(goalPt.x, goalPt.y);
      ctx.strokeStyle = `${activeTrack.color}36`;
      ctx.lineWidth = 6.5;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();

      // Crisp primary core line
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(startPt.x, startPt.y);
      activePts.forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.lineTo(goalPt.x, goalPt.y);
      ctx.strokeStyle = activeTrack.color;
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();
    }

    // Track color map for secondary hollow ring strokes
    const secondaryColorByNodeId = new Map<number, string>();
    secondaryTracksNodes.forEach(({ track, nodes }) => {
      nodes.forEach((n) => {
        if (!secondaryColorByNodeId.has(n.id)) {
          secondaryColorByNodeId.set(n.id, track.color);
        }
      });
    });

    // 6. Draw All Topic Nodes (Hollow Constellation Rings vs Solid Active Spine Milestones)
    posNodes.forEach((node) => {
      const onActiveSpine = activeSpineIds.has(node.id);
      const isHoveredOrSelected = node.id === focusId;
      const isFocusNeighbor = focusId != null && focusNeighborIds.has(node.id);
      const matchesSearch =
        searchLower.length > 0 &&
        (node.name.toLowerCase().includes(searchLower) ||
          node.shortLabel.toLowerCase().includes(searchLower) ||
          node.technologyName.toLowerCase().includes(searchLower));

      const dimBySearch = searchLower.length > 0 && !matchesSearch;

      ctx.save();
      ctx.globalAlpha = dimBySearch ? 0.2 : 1;

      if (onActiveSpine) {
        const r = isHoveredOrSelected ? 8.2 : 6.6;

        // Soft halo on active spine nodes
        ctx.beginPath();
        ctx.arc(node.x, node.y, r + (isHoveredOrSelected || matchesSearch ? 6 : 3.5), 0, Math.PI * 2);
        ctx.fillStyle = `${activeTrack.color}${isHoveredOrSelected || matchesSearch ? '42' : '20'}`;
        ctx.fill();

        // Main circle: solid filled if Mastered/Started, rose alert ring if HaveProblems, rich tinted ring if NotStarted
        ctx.beginPath();
        ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
        if (node.status === 'HaveProblems') {
          ctx.fillStyle = '#ff6b88';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#ffffff';
          ctx.stroke();
        } else if (node.status === 'NotStarted') {
          ctx.fillStyle = isLight ? '#ffffff' : '#091022';
          ctx.fill();
          ctx.lineWidth = 2.4;
          ctx.strokeStyle = activeTrack.color;
          ctx.stroke();
        } else {
          ctx.fillStyle = activeTrack.color;
          ctx.fill();
          if (node.status === 'Mastered' || isHoveredOrSelected) {
            ctx.lineWidth = 1.6;
            ctx.strokeStyle = '#ffffff';
            ctx.stroke();
          }
        }
      } else {
        // Secondary / Satellite Node: Crisp Hollow Ring `○` (rose ring if HaveProblems!)
        const ringColor =
          node.status === 'HaveProblems'
            ? '#ff6b88'
            : secondaryColorByNodeId.get(node.id) || activeTrack.color;
        const r = isHoveredOrSelected || matchesSearch ? 6.2 : 4.4;

        if (isHoveredOrSelected || matchesSearch || isFocusNeighbor) {
          ctx.beginPath();
          ctx.arc(node.x, node.y, r + 4.5, 0, Math.PI * 2);
          ctx.fillStyle = `${ringColor}28`;
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
        ctx.fillStyle = isLight ? '#f4f7fc' : '#060913';
        ctx.fill();
        ctx.lineWidth = isHoveredOrSelected || matchesSearch || isFocusNeighbor ? 2 : 1.3;
        ctx.strokeStyle =
          isHoveredOrSelected || matchesSearch || isFocusNeighbor
            ? ringColor
            : `${ringColor}88`;
        ctx.stroke();

        // Subtle inner dot if already Mastered in background track
        if (node.status === 'Mastered') {
          ctx.beginPath();
          ctx.arc(node.x, node.y, 1.7, 0, Math.PI * 2);
          ctx.fillStyle = `${ringColor}bb`;
          ctx.fill();
        }
      }

      // Monospace Milestone Label (exact reference typography)
      const emphasizeText = onActiveSpine || isHoveredOrSelected || matchesSearch || isFocusNeighbor;
      ctx.font = `${emphasizeText ? '600' : '500'} ${onActiveSpine ? '11.5px' : '10.2px'} "JetBrains Mono", monospace`;

      if (onActiveSpine || isHoveredOrSelected || matchesSearch) {
        ctx.fillStyle = isLight ? '#0f172a' : '#f3f6ff';
      } else if (isFocusNeighbor) {
        ctx.fillStyle = isLight ? '#334155' : '#cbd5e1';
      } else {
        ctx.fillStyle = isLight ? 'rgba(71, 85, 105, 0.62)' : 'rgba(154, 166, 196, 0.48)';
      }

      const offset = onActiveSpine ? 14 : 12;
      if (node.labelPos === 'above') {
        ctx.textAlign = 'center';
        ctx.fillText(node.shortLabel, node.x, node.y - offset);
      } else if (node.labelPos === 'below') {
        ctx.textAlign = 'center';
        ctx.fillText(node.shortLabel, node.x, node.y + offset + 8);
      } else if (node.labelPos === 'right') {
        ctx.textAlign = 'left';
        ctx.fillText(node.shortLabel, node.x + offset - 2, node.y + 4);
      } else {
        ctx.textAlign = 'right';
        ctx.fillText(node.shortLabel, node.x - offset + 2, node.y + 4);
      }

      ctx.restore();
    });

    // 7. Draw Terminal Nodes: Left `YOU` & Right `GOAL` (Glowing White Circles matching reference!)
    // Left `YOU` terminal
    ctx.save();
    ctx.beginPath();
    ctx.arc(startPt.x, startPt.y, 15, 0, Math.PI * 2);
    ctx.fillStyle = isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.14)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(startPt.x, startPt.y, 9, 0, Math.PI * 2);
    ctx.fillStyle = isLight ? '#0f172a' : '#ffffff';
    ctx.fill();

    ctx.font = '700 12.5px Inter, sans-serif';
    ctx.fillStyle = isLight ? '#0f172a' : '#f3f6ff';
    ctx.textAlign = 'center';
    ctx.fillText(START_ANCHOR.label, startPt.x, startPt.y + 28);
    ctx.restore();

    // Right `GOAL` terminal (with outer halo ring)
    ctx.save();
    ctx.beginPath();
    ctx.arc(goalPt.x, goalPt.y, 20, 0, Math.PI * 2);
    ctx.fillStyle = isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.14)';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.25)' : 'rgba(255, 255, 255, 0.28)';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(goalPt.x, goalPt.y, 12, 0, Math.PI * 2);
    ctx.fillStyle = isLight ? '#0f172a' : '#ffffff';
    ctx.fill();

    ctx.font = '800 11.5px Inter, sans-serif';
    ctx.fillStyle = isLight ? '#0f172a' : '#f3f6ff';
    ctx.textAlign = 'center';
    ctx.fillText(activeTrack.goalLabel, goalPt.x, goalPt.y + 34);
    ctx.restore();

    ctx.restore();
  }, [
    payload,
    computePositionedNodes,
    activeTrack,
    activeSpineNodes,
    secondaryTracksNodes,
    searchQuery,
    hoveredNode,
    selectedNodeId,
  ]);

  useEffect(() => {
    renderCanvas();
    const onResize = () => renderCanvas();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [renderCanvas]);

  // Interactive Zoom, Hover & Direct Click-Node-to-Open-Topic
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const findHitNode = (clientX: number, clientY: number, isTouch = false): PositionedNode | null => {
      const rect = canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      const { x: tx, y: ty, k } = transformRef.current;
      const wx = (sx - tx) / k;
      const wy = (sy - ty) / k;

      let closest: PositionedNode | null = null;
      let bestDist = isTouch ? 24 : 17;
      for (const n of positionedNodesRef.current) {
        const d = Math.hypot(wx - n.x, wy - n.y);
        if (d <= bestDist) {
          bestDist = d;
          closest = n;
        }
      }
      return closest;
    };

    const zoomBehavior = zoom<HTMLCanvasElement, unknown>()
      .scaleExtent([0.42, 2.8])
      .filter((event) => {
        // Don't hijack normal page wheel scroll unless Ctrl/Meta is held or user drags/buttons
        if (event.type === 'wheel') {
          return event.ctrlKey || event.metaKey;
        }
        return !event.button;
      })
      .on('zoom', (event) => {
        transformRef.current = {
          x: event.transform.x,
          y: event.transform.y,
          k: event.transform.k,
        };
        renderCanvas();
      });

    zoomBehaviorRef.current = zoomBehavior;
    const sel = select(canvas);
    sel.call(zoomBehavior);

    let downPos: { x: number; y: number } | null = null;

    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const hit = findHitNode(e.clientX, e.clientY);
      canvas.style.cursor = hit ? 'pointer' : 'grab';
      if (hit) {
        setHoveredNode({
          node: hit,
          screenX: e.clientX - rect.left,
          screenY: e.clientY - rect.top,
        });
      } else {
        setHoveredNode(null);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const isTouch = e.pointerType === 'touch';
      const moved = downPos ? Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) : 99;
      downPos = null;
      if (moved > (isTouch ? 14 : 5)) return;

      const hit = findHitNode(e.clientX, e.clientY, isTouch);
      if (hit) {
        setSelectedNodeId(hit.id);
        setInspectedTopicId(hit.id);
      } else if (e.target === canvas) {
        setSelectedNodeId(null);
      }
    };

    const onPointerLeave = () => setHoveredNode(null);

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointerleave', onPointerLeave);

    return () => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [renderCanvas, setInspectedTopicId]);

  const handleZoomStep = (factor: number) => {
    const canvas = canvasRef.current;
    const zb = zoomBehaviorRef.current;
    if (!canvas || !zb) return;
    select(canvas).call(zb.scaleBy, factor);
  };

  const handleResetView = () => {
    setSelectedNodeId(null);
    setSearchQuery('');
    const canvas = canvasRef.current;
    const zb = zoomBehaviorRef.current;
    if (canvas && zb) {
      select(canvas).call(zb.transform, zoomIdentity);
    }
  };

  const handleCreateRelationship = async (e: React.FormEvent) => {
    e.preventDefault();
    if (relSourceId === '' || relTargetId === '') return;
    try {
      await api.createRelationship({
        sourceTopicId: Number(relSourceId),
        targetTopicId: Number(relTargetId),
        relationshipType: relType,
        label: relLabel || null,
        strength: Number(relStrength),
      });
      setRelModalOpen(false);
      setRelLabel('');
      notify('Connected topics in Hive Mind!');
      await Promise.all([refreshCoreData(), loadUniverse()]);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  if (!payload) {
    return <div className="glass-card">Loading Hive Mind constellation...</div>;
  }

  return (
    <div className="stack-md">
      {!embedded && (
        <div className="page-header">
          <div>
            <h1 className="page-title">Hive Mind — Interconnected Tracks</h1>
            <p className="page-subtitle">
              Click any topic milestone along the constellation to open its full workspace.
            </p>
          </div>
        </div>
      )}

      {/* FULL-BLEED `shortest_path()` CONSTELLATION STAGE */}
      <div
        className="glass-card hivemind-stage"
        style={{
          padding: 0,
          position: 'relative',
          overflow: 'hidden',
          minHeight: 650,
          borderRadius: 24,
          border: '1px solid var(--line-strong)',
        }}
      >
        {/* TOP-LEFT EDITORIAL OVERLAY: Eyebrow + `shortest_path()` + Track Description */}
        <div
          className="hivemind-overlay-tl"
          style={{
            position: 'absolute',
            top: 26,
            left: 28,
            maxWidth: 350,
            pointerEvents: 'none',
            zIndex: 10,
          }}
        >
          <div
            style={{
              fontSize: 22,
              fontWeight: 800,
              letterSpacing: '-0.03em',
              lineHeight: 1.15,
              color: 'var(--ink)',
            }}
          >
            {activeTrack.eyebrow}
          </div>
          <div
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 26,
              fontWeight: 800,
              letterSpacing: '-0.03em',
              color: activeTrack.color,
              marginTop: 2,
              marginBottom: 10,
            }}
          >
            {activeTrack.funcTitle}
          </div>
          <p
            style={{
              fontSize: 12.8,
              lineHeight: 1.55,
              color: 'var(--muted)',
              margin: 0,
            }}
          >
            {activeTrack.subtitle}
          </p>
        </div>

        {/* TOP-RIGHT TRACK SWITCHER PILLS (Exact Reference Layout) */}
        <div
          className="hivemind-overlay-tr"
          style={{
            position: 'absolute',
            top: 22,
            right: 22,
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'flex-end',
            gap: 8,
            maxWidth: 460,
            zIndex: 12,
          }}
        >
          {allTracks.map((tr) => {
            const isActive = tr.id === activeTrack.id;
            return (
              <button
                key={tr.id}
                type="button"
                onClick={() => setActiveTrackId(tr.id)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 7,
                  padding: '7px 14px',
                  borderRadius: 999,
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.18s ease',
                  background: isActive ? `${tr.color}16` : 'rgba(7, 11, 24, 0.78)',
                  backdropFilter: 'blur(12px)',
                  color: isActive ? 'var(--ink)' : 'var(--muted)',
                  border: `1px solid ${isActive ? tr.color : 'var(--line-strong)'}`,
                  boxShadow: isActive ? `0 0 22px -6px ${tr.color}66` : 'none',
                }}
              >
                <span
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    background: tr.color,
                    boxShadow: `0 0 8px ${tr.color}`,
                  }}
                />
                <span>{tr.pillLabel}</span>
                <ArrowUpRight size={12} style={{ opacity: 0.7 }} />
              </button>
            );
          })}
        </div>

        <canvas
          ref={canvasRef}
          className="hivemind-canvas-el"
          data-testid="hivemind-canvas"
          aria-label="Interactive Hive Mind Shortest Path Knowledge Constellation"
          style={{ width: '100%', height: 650, display: 'block' }}
        />

        {/* BOTTOM-LEFT TRACK SUMMARY CARD (Exact Reference Placement & Structure) */}
        <div
          className="hivemind-overlay-bl"
          style={{
            position: 'absolute',
            bottom: 20,
            left: 22,
            width: 'min(365px, calc(100% - 44px))',
            background: 'rgba(10, 14, 28, 0.88)',
            backdropFilter: 'blur(16px)',
            border: `1px solid ${activeTrack.color}38`,
            borderRadius: 18,
            padding: '16px 18px',
            boxShadow: '0 24px 50px -20px rgba(0, 0, 0, 0.8)',
            zIndex: 12,
          }}
        >
          <div className="flex-between" style={{ gap: 8, marginBottom: 12 }}>
            <span style={{ fontWeight: 700, fontSize: 13.5, color: '#f3f6ff' }}>
              {activeTrack.pillLabel}
            </span>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '3px 9px',
                borderRadius: 999,
                fontSize: 11,
                fontWeight: 600,
                background: 'rgba(93, 240, 168, 0.13)',
                color: '#5df0a8',
                border: '1px solid rgba(93, 240, 168, 0.28)',
              }}
            >
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#5df0a8' }} />
              {trackSummary.pct}% Mastered
            </span>
          </div>

          <div className="flex-between" style={{ gap: 10 }}>
            <div style={{ display: 'flex', gap: 16 }}>
              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, fontSize: 14.5, color: '#f3f6ff' }}>
                  {trackSummary.mastered}/{trackSummary.total}
                </div>
                <div style={{ fontSize: 10.5, color: '#9aa6c4' }}>Milestones</div>
              </div>
              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, fontSize: 14.5, color: '#f3f6ff' }}>
                  {formatMinutes(trackSummary.loggedMinutes)}
                </div>
                <div style={{ fontSize: 10.5, color: '#9aa6c4' }}>Logged</div>
              </div>
              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, fontSize: 14.5, color: '#f3f6ff' }}>
                  {activeTrack.estimatedHours}h
                </div>
                <div style={{ fontSize: 10.5, color: '#9aa6c4' }}>Est. Track</div>
              </div>
            </div>

            {trackSummary.nextTopic && (
              <button
                type="button"
                onClick={() => setInspectedTopicId(trackSummary.nextTopic!.id)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '9px 14px',
                  borderRadius: 11,
                  border: 'none',
                  cursor: 'pointer',
                  fontWeight: 700,
                  fontSize: 12,
                  background: activeTrack.color,
                  color: '#04130e',
                  whiteSpace: 'nowrap',
                }}
                title={`Open next topic: ${trackSummary.nextTopic.name}`}
              >
                <span>Open Next</span>
                <ArrowRight size={13} />
              </button>
            )}
          </div>

          <div
            className="flex-between"
            style={{
              marginTop: 10,
              paddingTop: 9,
              borderTop: '1px solid rgba(150, 175, 230, 0.1)',
              fontSize: 11.5,
              color: '#9aa6c4',
            }}
          >
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 215 }}>
              Next: <strong style={{ color: '#e2e8f0' }}>{trackSummary.nextTopic?.name || 'Complete'}</strong>
            </span>
            {onSwitchToDirectory ? (
              <button
                type="button"
                onClick={onSwitchToDirectory}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#cbd5e1',
                  textDecoration: 'underline',
                  textUnderlineOffset: 3,
                  fontSize: 11.5,
                  cursor: 'pointer',
                }}
              >
                View all {payload.nodes.length} topics
              </button>
            ) : (
              <span>{payload.nodes.length} topics linked</span>
            )}
          </div>
        </div>

        {/* BOTTOM-RIGHT MINIMAL FLOATING UTILITY CAPSULE (Search, Connect, Gaps, Zoom) */}
        <div
          className="flex-row hivemind-overlay-br"
          style={{
            position: 'absolute',
            bottom: 20,
            right: 22,
            background: 'rgba(8, 12, 26, 0.84)',
            backdropFilter: 'blur(12px)',
            padding: '5px 8px',
            borderRadius: 999,
            border: '1px solid var(--line-strong)',
            gap: 4,
            zIndex: 12,
          }}
        >
          {searchOpen && (
            <input
              className="input"
              autoFocus
              placeholder="Filter node..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: 145,
                padding: '4px 10px',
                fontSize: 12,
                borderRadius: 999,
                height: 28,
              }}
            />
          )}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ padding: '5px 8px' }}
            onClick={() => {
              setSearchOpen((o) => !o);
              if (searchOpen) setSearchQuery('');
            }}
            title="Find topic in constellation"
          >
            <Search size={14} />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ padding: '5px 8px' }}
            onClick={() => setGapsModalOpen(true)}
            title={`Knowledge Gaps (${payload.knowledgeGaps.length})`}
          >
            <AlertTriangle size={14} style={{ color: 'var(--warning)' }} />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ padding: '5px 8px' }}
            onClick={() => {
              setRelSourceId(selectedNodeId || topics[0]?.id || '');
              setRelTargetId(topics[1]?.id || '');
              setRelModalOpen(true);
            }}
            title="Connect two topics"
          >
            <Plus size={14} />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ padding: '5px 8px' }}
            onClick={() => handleZoomStep(1.25)}
            title="Zoom in"
          >
            <ZoomIn size={14} />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ padding: '5px 8px' }}
            onClick={() => handleZoomStep(0.8)}
            title="Zoom out"
          >
            <ZoomOut size={14} />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ padding: '5px 8px' }}
            onClick={handleResetView}
            title="Reset view"
          >
            {transformRef.current.k !== 1 ? <Maximize2 size={14} /> : <RotateCcw size={14} />}
          </button>
        </div>

        {/* HOVER TOOLTIP PREVIEW */}
        {hoveredNode && (
          <div
            style={{
              position: 'absolute',
              left: Math.min(Math.max(16, hoveredNode.screenX + 16), 760),
              top: Math.max(16, hoveredNode.screenY - 18),
              pointerEvents: 'none',
              background: 'rgba(8, 13, 28, 0.96)',
              border: `1px solid ${activeTrack.color}66`,
              borderRadius: 13,
              padding: '10px 13px',
              maxWidth: 260,
              boxShadow: 'var(--shadow)',
              zIndex: 25,
            }}
          >
            <div style={{ fontWeight: 700, fontSize: 13, color: '#f3f6ff' }}>{hoveredNode.node.name}</div>
            <div style={{ fontSize: 11, color: '#9aa6c4', marginBottom: 6 }}>
              {hoveredNode.node.technologyName} • {hoveredNode.node.sectorName}
            </div>
            <div className="flex-row flex-wrap" style={{ gap: 5, fontSize: 11 }}>
              <StatusBadge status={hoveredNode.node.status} />
              <span className="badge">{formatMinutes(hoveredNode.node.actualStudyMinutes)}</span>
              <span className="badge">{hoveredNode.node.connectionCount} links</span>
            </div>
            <div style={{ fontSize: 10.8, color: activeTrack.color, marginTop: 6, fontWeight: 600 }}>
              Click node to open topic →
            </div>
          </div>
        )}
      </div>

      {/* KNOWLEDGE GAPS & COVERAGE MODAL */}
      <Modal
        open={gapsModalOpen}
        title={`Detected Knowledge Gaps (${payload.knowledgeGaps.length})`}
        onClose={() => setGapsModalOpen(false)}
      >
        <div className="stack-sm" style={{ maxHeight: '60vh', overflowY: 'auto' }}>
          {payload.knowledgeGaps.length === 0 ? (
            <div style={{ fontSize: 13.5, color: 'var(--muted)' }}>No active knowledge gaps detected.</div>
          ) : (
            payload.knowledgeGaps.map((g, idx) => (
              <div
                key={`${g.topicId}-${idx}`}
                className="glass-card interactive"
                style={{ padding: 13, cursor: 'pointer' }}
                onClick={() => {
                  setGapsModalOpen(false);
                  setInspectedTopicId(g.topicId);
                }}
              >
                <div className="flex-between" style={{ marginBottom: 4 }}>
                  <strong style={{ fontSize: 13.5 }}>{g.topicName}</strong>
                  <span
                    className="badge"
                    style={{ color: g.severity === 'High' ? 'var(--danger)' : 'var(--warning)' }}
                  >
                    {g.gapCategory}
                  </span>
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>{g.explanation}</div>
                <div style={{ fontSize: 12, color: 'var(--accent)', marginTop: 4 }}>→ {g.recommendedAction}</div>
              </div>
            ))
          )}
        </div>
      </Modal>

      {/* CONNECT TOPICS MODAL */}
      <Modal
        open={relModalOpen}
        title="Connect Topics in Hive Mind"
        onClose={() => setRelModalOpen(false)}
      >
        <form className="stack-md" onSubmit={handleCreateRelationship}>
          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Source Topic</label>
              <select
                className="select"
                required
                value={relSourceId}
                onChange={(e) => setRelSourceId(Number(e.target.value))}
              >
                {topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.technologyName})
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Target Topic</label>
              <select
                className="select"
                required
                value={relTargetId}
                onChange={(e) => setRelTargetId(Number(e.target.value))}
              >
                {topics
                  .filter((t) => t.id !== Number(relSourceId))
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.technologyName})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Relationship Type</label>
              <select
                className="select"
                value={relType}
                onChange={(e) => setRelType(e.target.value as TopicRelationshipType)}
              >
                {RELATIONSHIP_TYPES.map((rt) => (
                  <option key={rt} value={rt}>
                    {rt}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Strength ({relStrength}/5)</label>
              <input
                type="range"
                min={1}
                max={5}
                value={relStrength}
                onChange={(e) => setRelStrength(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Edge Label (Optional)</label>
            <input
              className="input"
              placeholder='e.g., "consumes REST endpoints", "maps to"'
              value={relLabel}
              onChange={(e) => setRelLabel(e.target.value)}
            />
          </div>

          <div className="flex-row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => setRelModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Create Relationship
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
