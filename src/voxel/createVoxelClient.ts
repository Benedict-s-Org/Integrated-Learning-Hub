import * as VOXELIZE from '@voxelize/core';
import * as THREE from 'three/webgpu';
import { fetchVoxelTicket, type VoxelTicketPayload } from '@/services/voxelTicketService';
import { DEFAULT_BLOCKS_REGISTRY, type BlocksRegistry } from './blocks';
import { deniedMessageForCode, type LcDeniedPayload } from './deniedToast';
import {
  applyDefaultBlockTextures,
  attachGpuLossListeners,
  getClampedPixelRatio,
} from './applyBlockTextures';

export type VoxelClientState =
  | 'idle'
  | 'fetchingTicket'
  | 'connecting'
  | 'loadingChunks'
  | 'ready'
  | 'disconnected'
  | 'reconnecting'
  | 'error';

export type VoxelClientEventMap = {
  state: VoxelClientState;
  chunkProgress: { loaded: number; total: number };
  error: { message: string };
  denied: LcDeniedPayload;
  close: { code: number; reason?: string };
};

type ListenerMap = {
  [K in keyof VoxelClientEventMap]: Set<(payload: VoxelClientEventMap[K]) => void>;
};

type DisposableTexture = { dispose?: () => void };
type DisposableMaterial = {
  dispose?: () => void;
  map?: DisposableTexture | null;
  [key: string]: unknown;
};
type DisposableMesh = {
  isMesh?: boolean;
  geometry?: { dispose?: () => void };
  material?: DisposableMaterial | DisposableMaterial[] | null;
};

export type VoxelTestEngine = {
  network: {
    disconnect: () => void;
    connect: (url: string, options?: Record<string, unknown>) => Promise<unknown>;
    join: (world: string) => Promise<unknown>;
    register: (...args: unknown[]) => void;
  };
  controls: {
    unlock: () => void;
    connect: (inputs: unknown) => () => void;
    update?: () => void;
    object: { position: { x: number; y: number; z: number } };
  };
  world: {
    isInitialized: boolean;
    renderRadius: number;
    traverse: (cb: (obj: unknown) => void) => void;
    dispose: () => void;
    update?: (...args: unknown[]) => void;
    renderFrame?: (...args: unknown[]) => void;
    initialize: () => Promise<void>;
    updateVoxel?: (
      vx: number,
      vy: number,
      vz: number,
      type: number,
      options?: { source?: 'client' | 'server' },
    ) => void;
  };
  events?: {
    on: (name: string, handler: (payload: unknown) => void) => void;
    off?: (name: string, handler: (payload: unknown) => void) => void;
  };
  renderer: {
    dispose: () => void;
    forceContextLoss: () => void;
    setSize?: (w: number, h: number) => void;
    setPixelRatio?: (ratio: number) => void;
    init?: () => Promise<void>;
    domElement?: HTMLElement;
  };
  mesherWorker?: { terminate: () => void } | null;
  camera: {
    aspect: number;
    updateProjectionMatrix: () => void;
    getWorldDirection: (target: unknown) => unknown;
  };
  inputs?: { reset?: () => void };
  requestAnimationFrame: (cb: FrameRequestCallback) => number;
  cancelAnimationFrame: (id: number) => void;
};

export type CreateVoxelClientOptions = {
  fetchTicket?: () => Promise<VoxelTicketPayload>;
  joinSecret?: string;
  blocks?: BlocksRegistry;
  /** Unit-test injection — skips real Three / Voxelize construction. */
  __testEngine?: VoxelTestEngine;
};

export type VoxelClientDebugApi = {
  updateVoxel: (vx: number, vy: number, vz: number, type: number) => void;
  peerCount: () => number;
  isDisposed: () => boolean;
  hasLiveSocket: () => boolean;
  getClientId: () => string | null;
};

export type VoxelClient = {
  start: (container: HTMLElement) => Promise<void>;
  dispose: () => void;
  on: <K extends keyof VoxelClientEventMap>(
    event: K,
    cb: (payload: VoxelClientEventMap[K]) => void,
  ) => () => void;
  setMovement?: (dir: {
    front?: boolean;
    back?: boolean;
    left?: boolean;
    right?: boolean;
    up?: boolean;
  }) => void;
  rotateCamera?: (dx: number, dy: number) => void;
  breakBlock?: () => boolean;
  placeBlock?: (blockId: number) => boolean;
  /** Test / E2E hooks — available after `start` succeeds. */
  debug: VoxelClientDebugApi;
};

function disposeObject3DResources(root: { traverse?: (cb: (obj: unknown) => void) => void } | null) {
  if (!root?.traverse) return;
  root.traverse((obj) => {
    const mesh = obj as DisposableMesh;
    if (!mesh?.isMesh) return;
    try {
      mesh.geometry?.dispose?.();
    } catch {
      /* ignore */
    }
    const materials = Array.isArray(mesh.material)
      ? mesh.material
      : mesh.material
        ? [mesh.material]
        : [];
    for (const mat of materials) {
      try {
        mat.dispose?.();
      } catch {
        /* ignore */
      }
      try {
        mat.map?.dispose?.();
      } catch {
        /* ignore */
      }
    }
  });
}

/**
 * Pure TypeScript Voxelize client wiring for Learning Community (PLAN 3.3 / D7).
 * `dispose()` is idempotent (React StrictMode) and ordered:
 * network.disconnect → controls.unlock → cancelAnimationFrame →
 * meshes/geo/mat/tex → world.dispose → renderer.dispose + forceContextLoss →
 * detach DOM/listeners → terminate mesher worker.
 */
export function createVoxelClient(options: CreateVoxelClientOptions = {}): VoxelClient {
  const fetchTicket = options.fetchTicket ?? fetchVoxelTicket;
  const joinSecret =
    options.joinSecret ??
    (import.meta.env.VITE_VOXEL_JOIN_SECRET as string | undefined) ??
    'dev';
  const blocks = options.blocks ?? DEFAULT_BLOCKS_REGISTRY;

  const listeners: ListenerMap = {
    state: new Set(),
    chunkProgress: new Set(),
    error: new Set(),
    denied: new Set(),
    close: new Set(),
  };

  let disposed = false;
  let started = false;
  let state: VoxelClientState = 'idle';
  let animationFrameId: number | null = null;
  let canvasEl: HTMLCanvasElement | null = null;
  let removeDomListeners: (() => void) | null = null;
  let disconnectControls: (() => void) | null = null;
  let removeDeniedListener: (() => void) | null = null;

  let network: VoxelTestEngine['network'] | VOXELIZE.Network | null = null;
  let controls: VoxelTestEngine['controls'] | VOXELIZE.RigidControls | null = null;
  let world: VoxelTestEngine['world'] | VOXELIZE.World | null = null;
  let renderer: VoxelTestEngine['renderer'] | THREE.WebGPURenderer | null = null;
  let camera: VoxelTestEngine['camera'] | THREE.PerspectiveCamera | null = null;
  let inputs: VoxelTestEngine['inputs'] | VOXELIZE.Inputs | null = null;
  let events: VoxelTestEngine['events'] | VOXELIZE.Events | null = null;
  let peers: VOXELIZE.Peers | null = null;
  let interact: VOXELIZE.VoxelInteract | null = null;
  let mesherWorker: { terminate: () => void } | null = null;
  let raf: (cb: FrameRequestCallback) => number = requestAnimationFrame;
  let caf: (id: number) => void = cancelAnimationFrame;
  let removeCloseListener: (() => void) | null = null;

  const debug: VoxelClientDebugApi = {
    updateVoxel: (vx, vy, vz, type) => {
      const w = world as VoxelTestEngine['world'] | null;
      if (!w?.updateVoxel) {
        throw new Error('Voxel world is not ready for updateVoxel');
      }
      w.updateVoxel(vx, vy, vz, type, { source: 'client' });
      // Nudge a frame so queued client updates flush to the network.
      try {
        const pos = controls?.object?.position ?? { x: 0, y: 0, z: 0 };
        const dir =
          camera?.getWorldDirection?.(new THREE.Vector3()) ??
          new THREE.Vector3(0, 0, -1);
        w.update?.(pos, dir);
      } catch {
        /* ignore */
      }
    },
    peerCount: () => peers?.map?.size ?? 0,
    isDisposed: () => disposed,
    hasLiveSocket: () => {
      const n = network as { connected?: boolean } | null;
      return n?.connected === true;
    },
    getClientId: () => peers?.ownID ?? null,
  };

  const handleLcDenied = (raw: unknown) => {
    if (disposed) return;
    const payload = (raw ?? {}) as LcDeniedPayload;
    const code = payload.code ?? 'protected';
    const normalized: LcDeniedPayload = {
      type: 'lc:denied',
      code,
      message: deniedMessageForCode(code, payload.message),
      pos: payload.pos,
      prev: payload.prev,
    };

    // Revert local optimistic prediction using the authoritative `prev` id.
    const pos = normalized.pos;
    if (pos && typeof normalized.prev === 'number' && world) {
      try {
        const w = world as VoxelTestEngine['world'];
        w.updateVoxel?.(pos[0], pos[1], pos[2], normalized.prev, { source: 'server' });
      } catch {
        /* revert must not break the session */
      }
    }

    emit('denied', normalized);
  };

  const bindDeniedEvents = (ev: VoxelTestEngine['events'] | VOXELIZE.Events | null) => {
    if (!ev?.on) return;
    ev.on('lc:denied', handleLcDenied);
    removeDeniedListener = () => {
      try {
        ev.off?.('lc:denied', handleLcDenied);
      } catch {
        /* ignore */
      }
    };
  };

  const bindSocketClose = (net: { ws?: WebSocket | null; onConnect?: () => void }) => {
    const attach = () => {
      const ws = net.ws;
      if (!ws || typeof ws.addEventListener !== 'function') return;
      const onClose = (ev: CloseEvent) => {
        if (disposed) return;
        emit('close', { code: ev.code, reason: ev.reason || undefined });
        if (ev.code === 4001 || ev.code === 4002) {
          setState('error');
        } else if (state === 'ready' || state === 'loadingChunks' || state === 'connecting') {
          setState('disconnected');
        }
      };
      ws.addEventListener('close', onClose);
      removeCloseListener = () => {
        try {
          ws.removeEventListener('close', onClose);
        } catch {
          /* ignore */
        }
      };
    };

    const prevOnConnect = net.onConnect?.bind(net);
    net.onConnect = () => {
      prevOnConnect?.();
      attach();
    };
    attach();
  };

  const emit = <K extends keyof VoxelClientEventMap>(event: K, payload: VoxelClientEventMap[K]) => {
    for (const cb of listeners[event]) {
      try {
        cb(payload);
      } catch {
        /* listener errors must not break the client */
      }
    }
  };

  const setState = (next: VoxelClientState) => {
    state = next;
    emit('state', next);
  };

  const on = <K extends keyof VoxelClientEventMap>(
    event: K,
    cb: (payload: VoxelClientEventMap[K]) => void,
  ) => {
    listeners[event].add(cb);
    return () => {
      listeners[event].delete(cb);
    };
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;

    try {
      network?.disconnect();
    } catch {
      /* ignore */
    }

    try {
      controls?.unlock();
    } catch {
      /* ignore */
    }

    if (animationFrameId != null) {
      try {
        caf(animationFrameId);
      } catch {
        /* ignore */
      }
      animationFrameId = null;
    }

    try {
      disposeObject3DResources(world as { traverse?: (cb: (obj: unknown) => void) => void });
    } catch {
      /* ignore */
    }
    try {
      world?.dispose?.();
    } catch {
      /* ignore */
    }

    try {
      renderer?.dispose();
    } catch {
      /* ignore */
    }
    try {
      (renderer as { forceContextLoss?: () => void } | null)?.forceContextLoss?.();
    } catch {
      /* ignore */
    }

    try {
      removeDomListeners?.();
    } catch {
      /* ignore */
    }
    removeDomListeners = null;

    try {
      removeDeniedListener?.();
    } catch {
      /* ignore */
    }
    removeDeniedListener = null;

    try {
      removeCloseListener?.();
    } catch {
      /* ignore */
    }
    removeCloseListener = null;

    try {
      disconnectControls?.();
    } catch {
      /* ignore */
    }
    disconnectControls = null;

    if (canvasEl?.parentElement) {
      try {
        canvasEl.parentElement.removeChild(canvasEl);
      } catch {
        /* ignore */
      }
    }
    canvasEl = null;

    try {
      mesherWorker?.terminate();
    } catch {
      /* ignore */
    }
    mesherWorker = null;

    try {
      inputs?.reset?.();
    } catch {
      /* ignore */
    }

    network = null;
    controls = null;
    world = null;
    renderer = null;
    camera = null;
    inputs = null;
    events = null;
    peers = null;
    interact = null;
    started = false;

    if (state !== 'idle') {
      setState('idle');
    }
  };

  const start = async (container: HTMLElement) => {
    if (disposed) {
      throw new Error('Voxel client has been disposed');
    }
    if (started) {
      return;
    }
    started = true;

    try {
      setState('fetchingTicket');
      const session = await fetchTicket();
      if (disposed) return;

      setState('connecting');

      const testEngine = options.__testEngine;
      if (testEngine) {
        network = testEngine.network;
        controls = testEngine.controls;
        world = testEngine.world;
        renderer = testEngine.renderer;
        camera = testEngine.camera;
        inputs = testEngine.inputs ?? null;
        events = testEngine.events ?? null;
        mesherWorker = testEngine.mesherWorker ?? null;
        raf = testEngine.requestAnimationFrame;
        caf = testEngine.cancelAnimationFrame;

        if (renderer.domElement && !renderer.domElement.parentElement) {
          container.appendChild(renderer.domElement);
          canvasEl = renderer.domElement as HTMLCanvasElement;
        }

        if (events) {
          network.register(events);
          bindDeniedEvents(events);
        }
        bindSocketClose(network as { ws?: WebSocket | null; onConnect?: () => void });

        let initialTicket: string | null = session.ticket;
        await network.connect(session.wsUrl, {
          secret: joinSecret,
          useWebRTC: false,
          // VoxelWorld owns reconnect (fresh ticket via startWorld). Engine
          // auto-reconnect can race without ?ticket= through the Vite proxy.
          reconnectTimeout: 0,
          getTicket: async () => {
            if (initialTicket) {
              const ticket = initialTicket;
              initialTicket = null;
              return ticket;
            }
            const next = await fetchTicket();
            return next.ticket;
          },
        });
        if (disposed) return;

        await network.join(session.world);
        if (disposed) return;

        setState('loadingChunks');
        emit('chunkProgress', { loaded: 0, total: 1 });
        await world.initialize();
        if (disposed) return;

        world.renderRadius = 6;
        emit('chunkProgress', { loaded: 1, total: 1 });

        const animate = (timestamp?: number) => {
          if (disposed || !world || !renderer || !camera) return;
          animationFrameId = raf(animate);
          if (world.isInitialized) {
            testEngine.world.update?.(
              testEngine.controls.object.position,
              testEngine.camera.getWorldDirection(new THREE.Vector3()),
            );
            testEngine.controls.update?.();
          }
          testEngine.world.renderFrame?.(testEngine.renderer, testEngine.camera, null);
          void timestamp;
        };
        animate();

        setState('ready');
        return;
      }

      // Production path: real @voxelize/core + three/webgpu (pinned 0.187.0).
      const canvas = document.createElement('canvas');
      canvas.style.display = 'block';
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      container.appendChild(canvas);
      canvasEl = canvas;

      const perspective = new THREE.PerspectiveCamera(
        75,
        (container.clientWidth || window.innerWidth) /
          Math.max(container.clientHeight || window.innerHeight, 1),
        0.1,
        3000,
      );
      camera = perspective;

      const voxelWorld = new VOXELIZE.World({ textureUnitDimension: 16 });
      world = voxelWorld as unknown as VoxelTestEngine['world'];

      const webgpu = new THREE.WebGPURenderer({
        antialias: true,
        forceWebGL: true,
        canvas,
      });
      webgpu.setPixelRatio(getClampedPixelRatio());
      await webgpu.init();
      if (disposed) {
        try {
          voxelWorld.dispose();
        } catch {
          /* ignore */
        }
        try {
          (webgpu as { forceContextLoss?: () => void }).forceContextLoss?.();
        } catch {
          /* ignore */
        }
        try {
          webgpu.dispose();
        } catch {
          /* ignore */
        }
        return;
      }
      renderer = webgpu as unknown as VoxelTestEngine['renderer'];

      let gpuLost = false;
      const stopProdLoop = () => {
        if (animationFrameId !== null) {
          caf(animationFrameId);
          animationFrameId = null;
        }
      };

      const removeGpuListeners = attachGpuLossListeners(
        canvas,
        webgpu as unknown as {
          backend?: { device?: { lost?: Promise<{ message?: string; reason?: string }> } };
        },
        (reason) => {
          if (disposed) return;
          gpuLost = true;
          stopProdLoop();
          setState('error');
          emit('error', { message: reason });
        },
      );

      const voxelInputs = new VOXELIZE.Inputs();
      inputs = voxelInputs;

      const rigid = new VOXELIZE.RigidControls(perspective, webgpu.domElement, voxelWorld, {
        initialPosition: [0, 20, 0],
      });
      controls = rigid as unknown as VoxelTestEngine['controls'];
      disconnectControls = rigid.connect(voxelInputs);

      const voxelInteract = new VOXELIZE.VoxelInteract(perspective, voxelWorld);
      voxelWorld.add(voxelInteract);
      interact = voxelInteract;

      const voxelNetwork = new VOXELIZE.Network();
      network = voxelNetwork as unknown as VoxelTestEngine['network'];
      const voxelEvents = new VOXELIZE.Events();
      events = voxelEvents as unknown as VoxelTestEngine['events'];
      const voxelPeers = new VOXELIZE.Peers(rigid.object);
      // Lightweight peer markers (full Character meshes are heavy in headless CI).
      voxelPeers.createPeer = () => new THREE.Object3D();
      voxelPeers.onPeerUpdate = (peer, data) => {
        if (!data?.position || !peer?.position) return;
        peer.position.set(data.position[0], data.position[1], data.position[2]);
      };
      peers = voxelPeers;
      voxelWorld.add(voxelPeers);
      voxelNetwork.register(voxelWorld, rigid, voxelEvents, voxelPeers);
      bindDeniedEvents(voxelEvents);
      bindSocketClose(voxelNetwork);

      const resize = () => {
        if (!renderer || !camera || disposed || gpuLost) return;
        const width = container.clientWidth || window.innerWidth;
        const height = container.clientHeight || window.innerHeight;
        camera.aspect = width / Math.max(height, 1);
        camera.updateProjectionMatrix();
        (renderer as THREE.WebGPURenderer).setPixelRatio(getClampedPixelRatio());
        (renderer as THREE.WebGPURenderer).setSize(width, height, false);
      };
      const startProdLoop = () => {
        if (disposed || gpuLost || animationFrameId !== null || document.hidden) return;
        const animate = (timestamp?: number) => {
          if (disposed || gpuLost || document.hidden || !voxelWorld || !webgpu) {
            animationFrameId = null;
            return;
          }
          animationFrameId = raf(animate);
          VOXELIZE.setFrameTime(timestamp ?? null);
          if (voxelWorld.isInitialized) {
            voxelWorld.update(
              rigid.object.position,
              perspective.getWorldDirection(new THREE.Vector3()),
            );
            rigid.update();
            voxelInteract.update();
            peers?.update?.();
          }
          voxelWorld.renderFrame(webgpu, perspective, null);
          VOXELIZE.setFrameTime(null);
        };
        animationFrameId = raf(animate);
      };
      const handleVisibilityChange = () => {
        if (document.hidden) {
          stopProdLoop();
        } else if (voxelWorld.isInitialized) {
          startProdLoop();
        }
      };
      resize();
      window.addEventListener('resize', resize);
      document.addEventListener('visibilitychange', handleVisibilityChange);
      removeDomListeners = () => {
        window.removeEventListener('resize', resize);
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        removeGpuListeners();
      };

      let initialTicket: string | null = session.ticket;
      await voxelNetwork.connect(session.wsUrl, {
        secret: joinSecret,
        useWebRTC: false,
        // VoxelWorld owns reconnect (fresh ticket via startWorld). Engine
        // auto-reconnect can race without ?ticket= through the Vite proxy.
        reconnectTimeout: 0,
        getTicket: async () => {
          if (initialTicket) {
            const ticket = initialTicket;
            initialTicket = null;
            return ticket;
          }
          const next = await fetchTicket();
          return next.ticket;
        },
      });
      if (disposed) return;

      await voxelNetwork.join(session.world);
      if (disposed) return;

      setState('loadingChunks');
      emit('chunkProgress', { loaded: 0, total: 1 });
      await voxelWorld.initialize();
      if (disposed) return;

      applyDefaultBlockTextures(
        voxelWorld as unknown as {
          applyBlockTexture: (
            idOrName: number | string,
            faceNames: string,
            source: unknown,
          ) => void;
        },
        blocks,
      );
      voxelWorld.renderRadius = 6;
      emit('chunkProgress', { loaded: 1, total: 1 });

      startProdLoop();

      setState('ready');
    } catch (err) {
      if (disposed) return;
      const message = err instanceof Error ? err.message : 'Failed to start voxel client.';
      setState('error');
      emit('error', { message });
      throw err;
    }
  };

  const setMovement: NonNullable<VoxelClient['setMovement']> = (dir) => {
    const rigid = controls as unknown as VOXELIZE.RigidControls | null;
    if (!rigid?.movements) return;
    if (dir.front !== undefined) rigid.movements.front = dir.front;
    if (dir.back !== undefined) rigid.movements.back = dir.back;
    if (dir.left !== undefined) rigid.movements.left = dir.left;
    if (dir.right !== undefined) rigid.movements.right = dir.right;
    if (dir.up !== undefined) rigid.movements.up = dir.up;
  };

  const rotateCamera: NonNullable<VoxelClient['rotateCamera']> = (dx, dy) => {
    const rigid = controls as unknown as VOXELIZE.RigidControls | null;
    const cam = camera as THREE.PerspectiveCamera | null;
    if (!rigid || !cam) return;
    const sensitivity = 0.004;
    const euler = new THREE.Euler(0, 0, 0, 'YXZ');
    euler.setFromQuaternion(cam.quaternion);
    euler.y -= dx * sensitivity;
    euler.x -= dy * sensitivity;
    euler.x = Math.max(-Math.PI / 2 + 0.01, Math.min(Math.PI / 2 - 0.01, euler.x));
    cam.quaternion.setFromEuler(euler);
  };

  const breakBlock: NonNullable<VoxelClient['breakBlock']> = () => {
    const w = world as unknown as VOXELIZE.World | null;
    const target = interact?.target;
    if (!w || !target) return false;
    w.updateVoxel(target[0], target[1], target[2], 0, { source: 'client' });
    return true;
  };

  const placeBlock: NonNullable<VoxelClient['placeBlock']> = (blockId) => {
    const w = world as unknown as VOXELIZE.World | null;
    const voxel = interact?.potential?.voxel;
    if (!w || !voxel || blockId <= 0) return false;
    w.updateVoxel(voxel[0], voxel[1], voxel[2], blockId, { source: 'client' });
    return true;
  };

  return { start, dispose, on, setMovement, rotateCamera, breakBlock, placeBlock, debug };
}
