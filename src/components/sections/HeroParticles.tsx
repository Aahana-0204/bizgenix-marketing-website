"use client";

import { useEffect, useRef } from "react";

type Point = readonly [number, number];

const nodes: readonly Point[] = [
  [0.06, 0.73],
  [0.21, 0.67],
  [0.35, 0.54],
  [0.53, 0.48],
  [0.69, 0.38],
  [0.81, 0.24],
  [0.97, 0.17],
  [0.3, 0.24],
  [0.48, 0.17],
  [0.65, 0.12],
  [0.76, 0.55],
  [0.91, 0.47],
  [0.63, 0.74],
  [0.47, 0.84],
  [0.29, 0.81],
  [0.84, 0.73],
  [0.43, 0.35],
  [0.59, 0.56],
  [0.52, 0.64],
  [0.17, 0.43],
];
const route = [0, 1, 2, 3, 4, 5, 6];
const branches = [
  [0, 19],
  [19, 7],
  [19, 2],
  [7, 8],
  [7, 16],
  [8, 9],
  [8, 16],
  [9, 5],
  [9, 4],
  [16, 2],
  [16, 3],
  [16, 4],
  [2, 14],
  [1, 14],
  [14, 13],
  [13, 18],
  [14, 18],
  [18, 2],
  [18, 3],
  [18, 17],
  [17, 3],
  [17, 4],
  [17, 10],
  [17, 12],
  [10, 4],
  [10, 11],
  [11, 5],
  [11, 6],
  [10, 15],
  [12, 15],
  [12, 18],
  [12, 13],
  [12, 10],
  [15, 11],
] as const;

const stillTime = 1840;
const cycle = 4700;
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const interpolate = (a: Point, b: Point, t: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];

function dot(
  context: CanvasRenderingContext2D,
  [x, y]: Point,
  radius: number,
  color: string,
) {
  context.fillStyle = color;
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();
}

function glow(
  context: CanvasRenderingContext2D,
  [x, y]: Point,
  radius: number,
  color: string,
) {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, "transparent");
  context.fillStyle = gradient;
  context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function line(
  context: CanvasRenderingContext2D,
  a: Point,
  b: Point,
  width: number,
  color: string,
) {
  context.lineWidth = width;
  context.strokeStyle = color;
  context.beginPath();
  context.moveTo(...a);
  context.lineTo(...b);
  context.stroke();
}

function makeScene(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  ratio: number,
) {
  const mobile = width <= 740;
  const artWidth = mobile
    ? Math.min(width * 0.94, 520)
    : Math.min(width * 0.53, 880);
  const artHeight = mobile ? 235 : Math.min(height * 0.95, 540);
  const left = mobile ? (width - artWidth) / 2 : width * 0.97 - artWidth;
  const top = mobile ? height - artHeight - 5 : (height - artHeight) / 2 + 6;
  const place = ([x, y]: Point): Point => [
    left + x * artWidth,
    top + y * artHeight,
  ];
  const points = nodes.map(place);
  const segments = route.slice(1).map((node, index) => {
    const a = points[route[index]];
    const b = points[node];
    return { a, b, length: Math.hypot(b[0] - a[0], b[1] - a[1]) };
  });
  const length = segments.reduce((sum, segment) => sum + segment.length, 0);
  const hub = points[3];
  const finish = points[6];

  const layer = document.createElement("canvas");
  layer.width = context.canvas.width;
  layer.height = context.canvas.height;
  const background = layer.getContext("2d");
  if (!background) return () => {};
  background.scale(ratio, ratio);
  glow(background, hub, artWidth * 0.48, "rgba(53, 180, 120, .24)");
  glow(background, points[4], artWidth * 0.25, "rgba(99, 231, 165, .13)");
  glow(background, points[12], artWidth * 0.36, "rgba(34, 128, 102, .16)");

  let seed = 279;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let index = 0; index < (mobile ? 110 : 265); index++) {
    const clustered = index % 3 !== 0;
    const position: Point = clustered
      ? place([(random() + random()) / 2, (random() + random()) / 2])
      : [random() * width, random() * height];
    const inNetwork =
      clustered || (mobile ? position[1] > top : position[0] > left);
    const opacity = (0.12 + random() * 0.64) * (inNetwork ? 1 : 0.24);
    const depth = random();
    const color = index % 4 === 0 ? "237, 255, 245" : "113, 231, 174";
    if (depth > 0.95 && inNetwork) {
      glow(
        background,
        position,
        4 + random() * artWidth * 0.018,
        `rgba(${color}, ${opacity * 0.42})`,
      );
    }
    dot(
      background,
      position,
      0.35 + depth ** 3 * (mobile ? 1.0 : 1.45),
      `rgba(${color}, ${opacity})`,
    );
  }

  background.strokeStyle = "rgba(114, 218, 161, .15)";
  background.lineWidth = 0.75;
  for (const scale of [1, 0.76]) {
    background.beginPath();
    background.setLineDash([1, 6]);
    background.ellipse(
      ...hub,
      artWidth * 0.43 * scale,
      artHeight * 0.29 * scale,
      -0.34,
      -2.9,
      2.35,
    );
    background.stroke();
  }
  background.setLineDash([]);
  for (const [a, b] of branches) {
    line(background, points[a], points[b], 0.75, "rgba(117, 231, 172, .25)");
  }
  for (const { a, b } of segments) {
    line(background, a, b, 1, "rgba(144, 248, 191, .48)");
  }
  for (const [index, point] of points.entries()) {
    const primary = route.includes(index);
    glow(
      background,
      point,
      primary ? 10 : 6,
      primary ? "#6efbc384" : "#6efbc33d",
    );
    dot(background, point, primary ? 2 : 1.35, primary ? "#c6ffe4" : "#78c9a1");
  }
  dot(background, hub, mobile ? 4 : 5, "#d8ffec");

  const motes = Array.from({ length: mobile ? 9 : 18 }, () => ({
    point: place([random(), random()]),
    phase: random() * Math.PI * 2,
    radius: 0.6 + random(),
  }));

  return (time: number) => {
    context.clearRect(0, 0, width, height);
    context.drawImage(layer, 0, 0, width, height);
    for (const {
      point: [x, y],
      phase,
      radius,
    } of motes) {
      const drift = time / 1500 + phase;
      dot(
        context,
        [x + Math.sin(drift) * 5, y + Math.cos(drift) * 6],
        radius,
        `rgba(201, 255, 228, ${0.24 + Math.sin(drift) * 0.15})`,
      );
    }

    const elapsed = time % cycle;
    const progress = clamp((elapsed - 140) / 2890);
    const distance = length * progress;
    const afterglow = 1 - clamp((elapsed - 3050) / 1050);
    const tail = artWidth * 0.21;
    let start = 0;
    let head = points[0];
    for (const { a, b, length: segmentLength } of segments) {
      const travelled = distance - start;
      if (travelled >= 0) {
        head = interpolate(a, b, clamp(travelled / segmentLength));
        const end = start + segmentLength;
        const brightness =
          (0.4 + 0.6 * (1 - clamp((distance - end) / tail))) * afterglow;
        line(context, a, head, 5, `rgba(79, 255, 169, ${brightness * 0.19})`);
        line(context, a, head, 1.6, `rgba(186, 255, 214, ${brightness})`);
      }
      start += segmentLength;
    }
    const impact = clamp(
      1 - Math.hypot(head[0] - hub[0], head[1] - hub[1]) / (artWidth * 0.16),
    );
    glow(
      context,
      hub,
      artWidth * 0.14,
      `rgba(92, 255, 177, ${0.17 + 0.52 * impact})`,
    );
    context.strokeStyle = `rgba(156, 255, 201, ${0.23 + 0.47 * impact})`;
    context.lineWidth = 1;
    for (const radius of [10, 17]) {
      context.beginPath();
      context.arc(...hub, radius + impact * 4, 0, Math.PI * 2);
      context.stroke();
    }
    const arrival = clamp((elapsed - 2790) / 240) * afterglow;
    glow(
      context,
      finish,
      artWidth * 0.1,
      `rgba(122, 255, 181, ${arrival * 0.62})`,
    );
    glow(
      context,
      head,
      mobile ? 18 : 24,
      `rgba(123, 255, 194, ${0.92 * afterglow})`,
    );
    dot(context, head, 3.1, `rgba(246, 255, 248, ${afterglow})`);
  };
}

export function HeroParticles() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let draw: (time: number) => void = () => {};
    let frame = 0;
    let visible = false;
    let elapsed = 0;
    let previousTime = 0;
    const tick = (time: number) => {
      if (previousTime) elapsed += Math.min(time - previousTime, 50);
      previousTime = time;
      draw(elapsed);
      frame = requestAnimationFrame(tick);
    };
    const sync = () => {
      const playing = visible && !document.hidden && !motion.matches;
      canvas.dataset.motion = playing ? "playing" : "paused";
      if (playing && !frame) {
        frame = requestAnimationFrame(tick);
      } else if (!playing) {
        cancelAnimationFrame(frame);
        frame = 0;
        previousTime = 0;
        if (motion.matches) draw(stillTime);
      }
    };
    const resize = () => {
      const { width, height } = canvas.getBoundingClientRect();
      if (!width || !height) return;
      const ratio = Math.min(window.devicePixelRatio, 1.75);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw = makeScene(context, width, height, ratio);
      draw(motion.matches ? stillTime : elapsed);
    };

    resize();
    const sizes = new ResizeObserver(resize);
    sizes.observe(canvas);
    const visibility = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    visibility.observe(canvas);
    document.addEventListener("visibilitychange", sync);
    motion.addEventListener("change", sync);
    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      visibility.disconnect();
      document.removeEventListener("visibilitychange", sync);
      motion.removeEventListener("change", sync);
    };
  }, []);

  return (
    <canvas
      ref={ref}
      className="hero-particles"
      aria-hidden="true"
      data-motion="paused"
    />
  );
}
