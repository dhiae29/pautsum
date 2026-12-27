import { looksAlong, pointsOf, sectionOf, type Group, type Point, type Project } from '@ultrasim/core';
import { skewOf, steerOf, type GroupPlan } from '@ultrasim/physics';
import { useEffect, useRef, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AmbientLight,
  Box3,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Group as Axis,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshLambertMaterial,
  PerspectiveCamera,
  Scene,
  Sphere,
  ShapeUtils,
  Spherical,
  Sprite,
  SpriteMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import i18n from '../i18n/index.ts';
import { plansOf } from '../workers/plan.ts';
import { useProject } from '../store.ts';
import { say, usePrefs } from '../ui.ts';
import { colorsOf } from '../words.ts';

/** Moves a point of the section to its place at a step t of the body, 0 to 1. */
type Sweep = (p: Point, t: number) => [number, number, number];

/** The body behind the section: turned when it is round, else a straight piece. x right, -z up, away from the eye. */
function sweepOf(project: Project): { sweep: Sweep; steps: number; keep: (p: Point) => number } {
  const { part } = project;
  const turned = (radius: number) => ({
    // Around an axis along x, at the depth of the radius. Half of it, so that the section stays visible.
    sweep: ([x, z]: Point, t: number): [number, number, number] => {
      const r = radius - z;
      return [x, r * Math.cos(Math.PI * t) - radius, -r * Math.sin(Math.PI * t)];
    },
    steps: 48,
    keep: ([, z]: Point) => radius - z,
  });
  if (part.kind === 'elbow') {
    // The pipe goes straight on the left, and round the axis of the bend on the right of the weld.
    const [r0, bend] = [part.od / 2, part.bendRadius];
    const way = part.bendSide === 'outside' ? 1 : -1;
    const middle = way * (bend + way * r0);
    return {
      ...turned(r0),
      sweep: ([x, z], t) => {
        const [c, s] = [Math.cos(Math.PI * t), Math.sin(Math.PI * t)];
        if (x <= 0) return [x, (r0 - z) * c - r0, -(r0 - z) * s];
        const from = Math.hypot(x, z - middle);
        const turn = Math.atan2(x, way * (middle - z));
        const r = way * (from - bend);
        const out = bend + way * r * c;
        return [out * Math.sin(turn), way * out * Math.cos(turn) - middle, -r * s];
      },
      keep: () => 1,
    };
  }
  if (
    [
      'pipe-girth',
      'counterbore',
      'reducer',
      'head',
      'flange-slip-on',
      'flange-socket',
      'plain-pipe',
    ].includes(part.kind)
  )
    return turned((part as { od: number }).od / 2);
  if (part.kind === 'shaft' || part.kind === 'bolt' || part.kind === 'stud') {
    const zs = sectionOf(project).solids.flatMap((loop) => loop.map((e) => e.a[1]));
    return turned((Math.min(...zs) + Math.max(...zs)) / 2);
  }
  if (part.kind === 'flange' || part.kind === 'forging')
    return {
      sweep: ([x, z], t) => [x * Math.cos(Math.PI * t), -z, -x * Math.sin(Math.PI * t)],
      steps: 48,
      keep: ([x]) => x,
    };
  const xs = sectionOf(project).solids.flatMap((loop) => loop.map((e) => e.a[0]));
  const long = Math.min(0.3, (Math.max(...xs) - Math.min(...xs)) / 2);
  return { sweep: ([x, z], t) => [x, -z, -long * t], steps: 1, keep: () => 1 };
}

/** The part of an outline where `keep` is not below zero. */
function cut(points: readonly Point[], keep: (p: Point) => number): Point[] {
  return points.flatMap((b, i) => {
    const a = points.at(i - 1) as Point;
    const [ka, kb] = [keep(a), keep(b)];
    const t = ka / (ka - kb);
    const at: Point = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    return [...(ka * kb < 0 ? [at] : []), ...(kb >= 0 ? [b] : [])];
  });
}

/** Walls and both end faces of outlines swept through space. An outline inside another one is a hole. */
function bodyOf(outlines: Point[][], sweep: Sweep, steps: number): BufferGeometry {
  const at: number[] = [];
  const put = (...corners: [number, number, number][]) => corners.forEach((c) => at.push(...c));
  for (const loop of outlines)
    loop.forEach((b, i) => {
      const a = loop.at(i - 1) as Point;
      for (let k = 0; k < steps; k++) {
        const [t, u] = [k / steps, (k + 1) / steps];
        put(sweep(a, t), sweep(b, t), sweep(b, u), sweep(a, t), sweep(b, u), sweep(a, u));
      }
    });
  const area = (loop: Point[]) => Math.abs(ShapeUtils.area(loop.map(([x, z]) => new Vector2(x, z))));
  const inside = ([x, z]: Point, loop: Point[]) =>
    loop.reduce((odd, [bx, bz], i) => {
      const [ax, az] = loop.at(i - 1) as Point;
      return az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax) ? !odd : odd;
    }, false);
  const sorted = [...outlines].sort((a, b) => area(b) - area(a));
  const holeOf = sorted.map((loop, i) => {
    const around = sorted.slice(0, i).filter((big) => inside(loop[0] as Point, big));
    return around.length % 2 ? (around.at(-1) as Point[]) : null;
  });
  sorted.forEach((loop, i) => {
    if (holeOf[i]) return;
    const holes = sorted.filter((_, k) => holeOf[k] === loop);
    const flat = [loop, ...holes].map((l) => l.map(([x, z]) => new Vector2(x, z)));
    const all = [loop, ...holes].flat();
    for (const corners of ShapeUtils.triangulateShape(flat[0] as Vector2[], flat.slice(1)))
      for (const t of [0, 1]) put(...corners.map((c) => sweep(all[c] as Point, t)));
  });
  const body = new BufferGeometry();
  body.setAttribute('position', new Float32BufferAttribute(at, 3));
  body.computeVertexNormals();
  return body;
}

/** A place in the section of a group, in space. Along the weld the place across is a way along the part. */
function placeIn(project: Project, group: Group, sweep: Sweep) {
  if (!looksAlong(project, group)) return null;
  const from = new Vector3(...sweep([0, 0], 0));
  const pace = from.distanceTo(new Vector3(...sweep([0, 0], 1e-3))) / 1e-3 || 1;
  return ([x, z]: Point): [number, number, number] => sweep([0, z], x / pace);
}

function linesOf(project: Project, plans: GroupPlan[], sweep: Sweep, leg: number): BufferGeometry {
  const at: number[] = [];
  plans.forEach((plan, i) => {
    const group = project.groups[i] as Group;
    const along = placeIn(project, group, sweep);
    const tan = Math.tan(((skewOf(group) + steerOf(group)) * Math.PI) / 180);
    for (const { legs, aside = 0 } of plan.beams) {
      // Off the section a skewed beam goes as far as it goes forwards, times tan(skew).
      const first = legs[0]?.a[0] ?? 0;
      const l = legs[leg];
      if (!l) continue;
      for (const p of [l.a, l.b])
        at.push(...(along ? along(p) : ([p[0], -p[1], aside + Math.abs(p[0] - first) * tan] as const)));
    }
  });
  const lines = new BufferGeometry();
  lines.setAttribute('position', new Float32BufferAttribute(at, 3));
  return lines;
}

function sceneOf(project: Project, color: (name: string) => Color): Scene {
  const scene = new Scene();
  scene.background = color('field');
  scene.add(new AmbientLight(0xffffff, 1.6));
  const sun = new DirectionalLight(0xffffff, 2);
  sun.position.set(-0.4, 1, 1.2);
  scene.add(sun);
  const { solids, welds } = sectionOf(project);
  const { sweep, steps, keep } = sweepOf(project);
  const add = (loops: typeof solids, name: string) => {
    const outlines = loops.map((l) => cut(pointsOf(l), keep)).filter((l) => l.length > 2);
    const paint = new MeshLambertMaterial({
      color: color(name),
      side: DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: 1,
    });
    if (outlines.length) scene.add(new Mesh(bodyOf(outlines, sweep, steps), paint));
  };
  add(solids, 'mute');
  add(welds, 'ok');
  const box = new Box3().setFromObject(scene);
  const words = [i18n.t('axis.index'), i18n.t('axis.depth'), i18n.t('axis.scan')] as const;
  const plans = plansOf(project);
  plans.forEach((plan, i) => {
    const group = project.groups[i] as Group;
    const { probe, wedge } = group;
    const along = placeIn(project, group, sweep);
    const wide = wedge?.width ?? probe?.elevation ?? probe?.diameter ?? probe?.width ?? 0.01;
    const paint = new MeshLambertMaterial({
      color: color('accent'),
      side: DoubleSide,
      transparent: true,
      opacity: 0.75,
    });
    for (const { body } of plan.shapes)
      scene.add(
        new Mesh(
          bodyOf(
            [body],
            (p, t) => {
              const off = (0.5 - t) * wide;
              if (!along) return [p[0], -p[1], off];
              const [x, y, z] = along(p);
              return [x + off, y, z];
            },
            1,
          ),
          paint,
        ),
      );
  });
  ['leg1', 'leg2', 'leg3', 'leg1', 'leg2', 'leg3', 'leg1', 'leg2'].forEach((name, leg) => {
    const paint = new LineBasicMaterial({ color: color(name), transparent: true, opacity: 0.8 });
    const lines = new LineSegments(linesOf(project, plans, sweep, leg), paint);
    lines.renderOrder = 1;
    scene.add(lines);
  });
  // Kept indications, as boxes of their measured size. The section and the probes stand in the middle of the scan.
  for (const { name, x, z, depths, along, length } of project.indications) {
    const [high, low] = depths ?? [z, z];
    const at = (t: number) => new Vector3(...sweep([x ?? 0, (high + low) / 2], t));
    const pace = at(1e-3).distanceTo(at(0)) / 1e-3 || 1;
    const size = [3e-3, Math.max(1e-3, low - high), Math.max(1e-3, length ?? project.signal.length)] as const;
    const paint = new MeshLambertMaterial({
      color: color('flaw'),
      depthTest: false,
      transparent: true,
      opacity: 0.8,
    });
    const mark = new Mesh(new BoxGeometry(...size), paint);
    mark.position.copy(at(along / pace));
    mark.lookAt(at(along / pace + 1e-3));
    const label = labelOf(name.slice(0, 12), color('flaw'));
    label.position.copy(mark.position);
    label.center.set(0.5, -0.4);
    mark.renderOrder = label.renderOrder = 3;
    scene.add(mark, label);
  }
  // Measured without the axes: a label keeps its size on the screen, so its size in space means nothing.
  scene.userData.ball = new Box3().setFromObject(scene).getBoundingSphere(new Sphere());
  if (!box.isEmpty()) scene.add(...axesOf(box, words, color('ink')));
  return scene;
}

/** A word that keeps its size on the screen. */
function labelOf(word: string, color: Color): Sprite {
  const picture = document.createElement('canvas');
  [picture.width, picture.height] = [192, 48];
  const g = picture.getContext('2d') as CanvasRenderingContext2D;
  g.font = '600 32px "Inter Variable", system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = `#${color.getHexString()}`;
  g.fillText(word, 96, 24);
  const text = new Sprite(
    new SpriteMaterial({ map: new CanvasTexture(picture), sizeAttenuation: false, depthTest: false }),
  );
  text.scale.set(0.24, 0.06, 1);
  return text;
}

/** Index, depth and scan from the corner of the part. Along a pipe or a ring, scan starts in that direction. */
function axesOf(box: Box3, words: readonly [string, string, string], color: Color): Axis[] {
  const long = 0.3 * box.getSize(new Vector3()).length();
  const from = new Vector3(box.min.x, box.max.y, box.max.z);
  const ways = [new Vector3(1, 0, 0), new Vector3(0, -1, 0), new Vector3(0, 0, -1)];
  return ways.map((way, i) => {
    const to = from.clone().addScaledVector(way, long);
    const axis = new Axis();
    const line = new BufferGeometry().setFromPoints([from, to]);
    axis.add(new LineSegments(line, new LineBasicMaterial({ color, depthTest: false })));
    const text = labelOf(words[i] as string, color);
    text.position.copy(to);
    axis.add(text);
    axis.renderOrder = 2;
    return axis;
  });
}

interface Stage {
  /** Takes a new picture. It is built when it can be seen: not while the panel is behind another one. */
  show: (build: () => Scene, look: boolean) => void;
  turn: (across: number, up: number, near: number) => void;
  close: () => void;
}
function open(holder: HTMLElement, canvas: HTMLCanvasElement): Stage {
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  const camera = new PerspectiveCamera(35, 1, 0.001, 100);
  const controls = new OrbitControls(camera, canvas);
  let scene = new Scene();
  let waiting: (() => void) | null = null;
  let lookLater = false;
  const draw = () => renderer.render(scene, camera);
  controls.addEventListener('change', draw);
  const watch = new ResizeObserver(() => {
    const [w, h] = [holder.clientWidth, holder.clientHeight];
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    waiting?.();
    draw();
  });
  watch.observe(holder);
  const clear = (old: Scene) =>
    old.traverse((o) => {
      if (o instanceof Sprite) {
        o.material.map?.dispose();
        o.material.dispose();
      }
      if (!(o instanceof Mesh || o instanceof LineSegments)) return;
      (o.geometry as BufferGeometry).dispose();
      (o.material as LineBasicMaterial).dispose();
    });
  return {
    show: (build, look) => {
      const again = waiting !== null;
      const lookNow = look || (again && lookLater);
      lookLater = lookNow;
      waiting = () => {
        waiting = null;
        const old = scene;
        scene = build();
        if (lookNow) {
          const ball = scene.userData.ball as Sphere;
          controls.target.copy(ball.center);
          camera.position.copy(ball.center).add(new Vector3(-0.9, 0.9, 2.6).multiplyScalar(ball.radius));
          controls.update();
        }
        draw();
        // After the new picture: what both use, such as shaders, is then kept.
        clear(old);
      };
      if (holder.clientWidth) waiting();
    },
    turn: (across, up, near) => {
      const from = new Spherical().setFromVector3(camera.position.clone().sub(controls.target));
      from.theta += across;
      from.phi += up;
      from.radius *= near;
      camera.position.copy(controls.target).add(new Vector3().setFromSpherical(from.makeSafe()));
      controls.update();
      draw();
    },
    close: () => {
      watch.disconnect();
      controls.dispose();
      clear(scene);
      renderer.dispose();
    },
  };
}

/** The part in space, with the probes and the middle lines of the beams. */
export default function SpaceView() {
  const { t } = useTranslation();
  const holder = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  /** The shape that is in view. Another shape is looked at anew; a moved probe leaves the eye where it is. */
  const seen = useRef('');
  const project = useProject((s) => s.project);
  const theme = usePrefs((s) => s.theme);

  useEffect(() => {
    if (!holder.current || !canvas.current) return;
    try {
      stage.current = open(holder.current, canvas.current);
    } catch {
      say(i18n.t('space.none'), true);
    }
    return () => {
      stage.current?.close();
      stage.current = null;
    };
  }, []);
  // Rebuilt once per frame, not once per change: a drag moves the probe many times a frame, and the
  // rebuild would slow each move. The last change in a frame is the one drawn.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const read = colorsOf(document.documentElement);
      const color = (name: string) => new Color(read(name));
      const key = JSON.stringify(project.part);
      stage.current?.show(() => sceneOf(project, color), seen.current !== key);
      seen.current = key;
    });
    return () => cancelAnimationFrame(frame);
  }, [project, theme]);

  const keys = (e: KeyboardEvent) => {
    const turns: Record<string, [number, number, number]> = {
      ArrowLeft: [0.1, 0, 1],
      ArrowRight: [-0.1, 0, 1],
      ArrowUp: [0, -0.1, 1],
      ArrowDown: [0, 0.1, 1],
      '+': [0, 0, 0.85],
      '-': [0, 0, 1.18],
    };
    const by = turns[e.key];
    if (!by || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    stage.current?.turn(...by);
  };
  return (
    <div ref={holder} dir="ltr" className="relative h-full overflow-hidden bg-field">
      <canvas
        ref={canvas}
        role="img"
        tabIndex={0}
        aria-label={t('space.label')}
        className="absolute inset-0 h-full w-full touch-none"
        onKeyDown={keys}
      />
    </div>
  );
}
