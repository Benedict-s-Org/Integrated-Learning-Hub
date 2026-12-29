/**
 * DEV-only Voxelize smoke page (PLAN 1.6 / C1.6).
 * Reachable at /voxel-sandbox while `vite` is running. Never wired into the
 * production router — `import.meta.env.DEV` keeps it out of `dist`.
 *
 * Requires lc-voxel-server with VOXEL_DEV_ALLOW_ANON=1 (join secret default "dev").
 */
import { useEffect, useRef, useState } from 'react';
import * as VOXELIZE from '@voxelize/core';
import * as THREE from 'three/webgpu';
import '@voxelize/core/styles.css';
import {
  applyDefaultBlockTextures,
  attachGpuLossListeners,
  getClampedPixelRatio,
} from '../applyBlockTextures';
import { DEFAULT_BLOCKS_REGISTRY, getHotbarBlocks } from '../blocks';
import { Crosshair } from '../hud/Crosshair';
import { Hotbar } from '../hud/Hotbar';
import { TouchControls, isTouchDevice } from '../hud/TouchControls';

const WORLD_NAME = 'lc-mvp';
const JOIN_SECRET = import.meta.env.VITE_VOXEL_JOIN_SECRET || 'dev';
const SERVER_URL =
  import.meta.env.VITE_VOXEL_SERVER_URL ||
  `${typeof window !== 'undefined' ? window.location.origin : ''}/vx`;

type Status = 'boot' | 'connecting' | 'ready' | 'error';

export function VoxelSandbox() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controlsRef = useRef<VOXELIZE.RigidControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const worldRef = useRef<VOXELIZE.World | null>(null);
  const interactRef = useRef<VOXELIZE.VoxelInteract | null>(null);
  const [status, setStatus] = useState<Status>('boot');
  const [message, setMessage] = useState('Starting…');
  const [selectedSlot, setSelectedSlot] = useState(1);
  const [touchMode] = useState(() => isTouchDevice());

  useEffect(() => {
    if (!import.meta.env.DEV) {
      setStatus('error');
      setMessage('VoxelSandbox is only available in Vite DEV mode.');
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;

    let disposed = false;
    let gpuLost = false;
    let frameId = 0;
    let network: VOXELIZE.Network | null = null;
    let world: VOXELIZE.World | null = null;
    let controls: VOXELIZE.RigidControls | null = null;
    let interact: VOXELIZE.VoxelInteract | null = null;
    let inputs: VOXELIZE.Inputs | null = null;
    let renderer: THREE.WebGPURenderer | null = null;
    let disconnectControls: (() => void) | null = null;
    let removeGpuListeners: (() => void) | null = null;

    const camera = new THREE.PerspectiveCamera(
      75,
      (canvas.clientWidth || window.innerWidth) /
        Math.max(canvas.clientHeight || window.innerHeight, 1),
      0.1,
      3000,
    );
    cameraRef.current = camera;

    const resize = () => {
      if (!renderer || disposed || gpuLost) return;
      const width = canvas.clientWidth || window.innerWidth;
      const height = canvas.clientHeight || window.innerHeight;
      camera.aspect = width / Math.max(height, 1);
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(getClampedPixelRatio());
      renderer.setSize(width, height, false);
    };

    const stopLoop = () => {
      if (frameId) {
        cancelAnimationFrame(frameId);
        frameId = 0;
      }
    };

    const disposeRenderer = (target: THREE.WebGPURenderer | null) => {
      if (!target) return;
      try {
        (target as { forceContextLoss?: () => void }).forceContextLoss?.();
      } catch {
        /* ignore */
      }
      try {
        target.dispose();
      } catch {
        /* ignore */
      }
    };

    const disposeWorld = (target: VOXELIZE.World | null) => {
      if (!target) return;
      try {
        target.dispose();
      } catch {
        /* ignore */
      }
    };

    const startLoop = () => {
      if (disposed || gpuLost || frameId || document.hidden) return;
      const animate = (timestamp?: number) => {
        if (disposed || gpuLost || document.hidden || !world || !renderer) {
          frameId = 0;
          return;
        }
        frameId = requestAnimationFrame(animate);
        VOXELIZE.setFrameTime(timestamp ?? null);
        if (world.isInitialized) {
          world.update(
            controls!.object.position,
            camera.getWorldDirection(new THREE.Vector3()),
          );
          controls!.update();
          interact?.update();
        }
        world.renderFrame(renderer, camera, null);
        VOXELIZE.setFrameTime(null);
      };
      frameId = requestAnimationFrame(animate);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else if (world?.isInitialized) {
        startLoop();
      }
    };

    const start = async () => {
      try {
        setStatus('connecting');
        setMessage(`Connecting to ${SERVER_URL} (anon / world ${WORLD_NAME})…`);

        const nextWorld = new VOXELIZE.World({ textureUnitDimension: 16 });
        world = nextWorld;
        worldRef.current = nextWorld;
        const nextRenderer = new THREE.WebGPURenderer({
          antialias: true,
          forceWebGL: true,
          canvas,
        });
        nextRenderer.setPixelRatio(getClampedPixelRatio());
        await nextRenderer.init();
        if (disposed) {
          disposeWorld(nextWorld);
          disposeRenderer(nextRenderer);
          world = null;
          return;
        }
        renderer = nextRenderer;
        resize();

        removeGpuListeners = attachGpuLossListeners(
          canvas,
          nextRenderer as unknown as {
            backend?: { device?: { lost?: Promise<{ message?: string; reason?: string }> } };
          },
          (reason) => {
            if (disposed) return;
            gpuLost = true;
            stopLoop();
            setStatus('error');
            setMessage(reason);
          },
        );

        inputs = new VOXELIZE.Inputs();
        controls = new VOXELIZE.RigidControls(
          camera,
          nextRenderer.domElement,
          nextWorld,
          { initialPosition: [0, 20, 0] },
        );
        controlsRef.current = controls;
        disconnectControls = controls.connect(inputs);

        interact = new VOXELIZE.VoxelInteract(camera, nextWorld);
        nextWorld.add(interact);
        interactRef.current = interact;

        network = new VOXELIZE.Network();
        network.register(nextWorld, controls);

        await network.connect(SERVER_URL, {
          secret: JOIN_SECRET,
          useWebRTC: false,
          reconnectTimeout: 3000,
        });
        if (disposed) return;

        await network.join(WORLD_NAME);
        if (disposed) return;

        await nextWorld.initialize();
        if (disposed) return;

        applyDefaultBlockTextures(
          nextWorld as unknown as {
            applyBlockTexture: (
              idOrName: number | string,
              faceNames: string,
              source: unknown,
            ) => void;
          },
        );
        nextWorld.renderRadius = 6;
        startLoop();
        setStatus('ready');
        setMessage(
          `Connected to ${WORLD_NAME}. Click canvas, then WASD + mouse. Esc releases pointer.`,
        );
      } catch (err) {
        if (disposed) return;
        console.error('[VoxelSandbox]', err);
        stopLoop();
        setStatus('error');
        setMessage(
          err instanceof Error
            ? err.message
            : 'Failed to connect to the voxel server.',
        );
      }
    };

    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    void start();

    return () => {
      disposed = true;
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      stopLoop();
      removeGpuListeners?.();
      removeGpuListeners = null;
      try {
        network?.disconnect();
      } catch {
        /* ignore */
      }
      try {
        disconnectControls?.();
      } catch {
        /* ignore */
      }
      try {
        controls?.reset();
      } catch {
        /* ignore */
      }
      try {
        inputs?.reset();
      } catch {
        /* ignore */
      }
      disposeWorld(world);
      disposeRenderer(renderer);
      network = null;
      world = null;
      controls = null;
      interact = null;
      inputs = null;
      renderer = null;
      disconnectControls = null;
      worldRef.current = null;
      controlsRef.current = null;
      interactRef.current = null;
      cameraRef.current = null;
    };
  }, []);

  if (!import.meta.env.DEV) {
    return (
      <div style={{ padding: 24, fontFamily: 'system-ui, sans-serif' }}>
        VoxelSandbox is only available in Vite DEV mode.
      </div>
    );
  }

  return (
    <div
      style={{
        position: 'relative',
        width: '100vw',
        height: '100vh',
        overflow: 'hidden',
        background: '#0b1220',
        color: '#e8eefc',
        fontFamily: 'system-ui, sans-serif',
      }}
    >
      <canvas
        ref={canvasRef}
        style={{ display: 'block', width: '100%', height: '100%' }}
      />
      {status === 'ready' && (
        <>
          <Crosshair />
          {touchMode && (
            <TouchControls
              onMove={(movement) => {
                const c = controlsRef.current;
                if (!c?.movements) return;
                c.movements.front = movement.front;
                c.movements.back = movement.back;
                c.movements.left = movement.left;
                c.movements.right = movement.right;
              }}
              onLook={(dx, dy) => {
                const cam = cameraRef.current;
                if (!cam) return;
                const euler = new THREE.Euler(0, 0, 0, 'YXZ');
                euler.setFromQuaternion(cam.quaternion);
                euler.y -= dx * 0.004;
                euler.x -= dy * 0.004;
                euler.x = Math.max(-Math.PI / 2 + 0.01, Math.min(Math.PI / 2 - 0.01, euler.x));
                cam.quaternion.setFromEuler(euler);
              }}
              onJump={(pressed) => {
                const c = controlsRef.current;
                if (c?.movements) c.movements.up = pressed;
              }}
              onBreak={() => {
                const w = worldRef.current;
                const target = interactRef.current?.target;
                if (w && target) {
                  w.updateVoxel(target[0], target[1], target[2], 0, { source: 'client' });
                }
              }}
              onPlace={() => {
                const w = worldRef.current;
                const voxel = interactRef.current?.potential?.voxel;
                const block = getHotbarBlocks(DEFAULT_BLOCKS_REGISTRY).find(
                  (b) => b.hotbar === selectedSlot,
                );
                if (w && voxel && block) {
                  w.updateVoxel(voxel[0], voxel[1], voxel[2], block.id, { source: 'client' });
                }
              }}
            />
          )}
          <Hotbar
            registry={DEFAULT_BLOCKS_REGISTRY}
            selectedSlot={selectedSlot}
            onSelectSlot={setSelectedSlot}
          />
        </>
      )}
      <div
        style={{
          position: 'absolute',
          left: 12,
          top: 12,
          padding: '8px 12px',
          borderRadius: 8,
          background: 'rgba(0,0,0,0.55)',
          maxWidth: 'min(480px, 90vw)',
          fontSize: 13,
          lineHeight: 1.4,
          pointerEvents: 'none',
        }}
      >
        <div style={{ fontWeight: 600, marginBottom: 4 }}>
          Voxel Sandbox (DEV) — {status}
        </div>
        <div>{message}</div>
      </div>
    </div>
  );
}

export default VoxelSandbox;
