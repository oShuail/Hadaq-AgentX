// Full-screen weather over the map while a simulation plays (owner: Omar), in the spirit of the iOS Weather app:
// slanted rain with a grey wash, a sand storm of drifting grains in an ochre haze, or heat (a warm glare, rising haze
// bands and a slow shimmer). One canvas under the HUD, pointer events off, lighter when the user asks for less motion.
import { useEffect, useRef } from "react";

import type { Hazard } from "../sim/hazards";

interface Props {
  hazard: Hazard | null; // null = clear sky (the layer fades out)
  strength: number; // 0..1
}

interface Drop {
  x: number;
  y: number;
  v: number; // speed
  l: number; // length or size
  a: number; // alpha
  p: number; // phase
}

export default function WeatherFx({ hazard, strength }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const state = useRef({ hazard, strength, fade: 0 });
  state.current.hazard = hazard;
  state.current.strength = strength;

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    let raf = 0;
    let w = 0;
    let h = 0;
    let drops: Drop[] = [];
    let current: Hazard | null = null;
    let last = performance.now();
    let t = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = c.clientWidth;
      h = c.clientHeight;
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const spawn = (kind: Hazard, s: number) => {
      const area = (w * h) / (1400 * 800);
      const n = Math.round((kind === "rain" ? 520 : kind === "sand" ? 700 : 46) * (0.35 + 0.65 * s) * area * (calm ? 0.35 : 1));
      drops = Array.from({ length: n }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        v: kind === "rain" ? 900 + Math.random() * 700 : kind === "sand" ? 260 + Math.random() * 520 : 12 + Math.random() * 22,
        l: kind === "rain" ? 12 + Math.random() * 20 : kind === "sand" ? 0.6 + Math.random() * 1.8 : 60 + Math.random() * 160,
        a: kind === "rain" ? 0.18 + Math.random() * 0.35 : kind === "sand" ? 0.25 + Math.random() * 0.5 : 0.03 + Math.random() * 0.05,
        p: Math.random() * Math.PI * 2,
      }));
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;
      const st = state.current;
      // fade in when a hazard is on, out when it goes away (the last hazard keeps drawing while it fades)
      st.fade = Math.max(0, Math.min(1, st.fade + (st.hazard ? dt * 1.2 : -dt * 1.5)));
      if (st.hazard && st.hazard !== current) {
        current = st.hazard;
        spawn(current, st.strength);
      }
      ctx.clearRect(0, 0, w, h);
      if (!current || st.fade <= 0) {
        if (!st.hazard) current = null;
        return;
      }
      const s = st.strength;
      const f = st.fade;

      if (current === "rain") {
        // a grey wash, darker with a stronger storm
        ctx.fillStyle = `rgba(40, 48, 58, ${(0.18 + 0.22 * s) * f})`;
        ctx.fillRect(0, 0, w, h);
        const slant = 0.18 + 0.22 * s; // wind pushes the rain sideways
        ctx.strokeStyle = "rgba(205, 220, 235, 1)";
        ctx.lineCap = "round";
        for (const d of drops) {
          d.y += d.v * dt;
          d.x -= d.v * slant * dt;
          if (d.y > h + 20 || d.x < -40) {
            d.y = -20 - Math.random() * 60;
            d.x = Math.random() * (w + 200);
          }
          ctx.globalAlpha = d.a * f;
          ctx.lineWidth = d.l > 24 ? 1.4 : 1;
          ctx.beginPath();
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(d.x + d.l * slant, d.y - d.l);
          ctx.stroke();
        }
        // now and then, far lightning in a severe storm
        if (s > 0.6 && Math.sin(t * 0.7) > 0.995) {
          ctx.globalAlpha = 0.18 * f;
          ctx.fillStyle = "#eef4ff";
          ctx.fillRect(0, 0, w, h);
        }
        ctx.globalAlpha = 1;
      } else if (current === "sand") {
        // an ochre haze that thickens towards the ground
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, `rgba(176, 128, 74, ${(0.16 + 0.2 * s) * f})`);
        g.addColorStop(1, `rgba(150, 100, 52, ${(0.32 + 0.3 * s) * f})`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        // gusts: soft bands sweeping across
        for (let k = 0; k < 3; k++) {
          const y = ((t * (40 + k * 25) + k * 300) % (h + 400)) - 200;
          const band = ctx.createLinearGradient(0, y - 120, 0, y + 120);
          band.addColorStop(0, "rgba(200, 150, 90, 0)");
          band.addColorStop(0.5, `rgba(200, 150, 90, ${0.1 * s * f})`);
          band.addColorStop(1, "rgba(200, 150, 90, 0)");
          ctx.fillStyle = band;
          ctx.fillRect(0, y - 120, w, 240);
        }
        ctx.fillStyle = "rgba(232, 196, 140, 1)";
        for (const d of drops) {
          d.x -= d.v * (0.6 + 0.6 * s) * dt;
          d.y += Math.sin(t * 3 + d.p) * 18 * dt + 10 * dt;
          if (d.x < -10) {
            d.x = w + Math.random() * 60;
            d.y = Math.random() * h;
          }
          if (d.y > h) d.y = 0;
          ctx.globalAlpha = d.a * f;
          ctx.fillRect(d.x, d.y, d.l * 3, d.l);
        }
        ctx.globalAlpha = 1;
      } else {
        // heat: a warm glare from the top corner, rising haze bands, a slow shimmer
        const glare = ctx.createRadialGradient(w * 0.15, -h * 0.1, 0, w * 0.15, -h * 0.1, Math.max(w, h) * 0.9);
        glare.addColorStop(0, `rgba(255, 214, 140, ${(0.35 + 0.2 * s) * f})`);
        glare.addColorStop(0.45, `rgba(240, 150, 70, ${(0.12 + 0.12 * s) * f})`);
        glare.addColorStop(1, "rgba(200, 90, 40, 0)");
        ctx.fillStyle = glare;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = `rgba(210, 110, 50, ${(0.08 + 0.1 * s) * (0.75 + 0.25 * Math.sin(t * 1.3)) * f})`;
        ctx.fillRect(0, 0, w, h);
        for (const d of drops) {
          d.y -= d.v * dt;
          if (d.y < -d.l) {
            d.y = h + Math.random() * 80;
            d.x = Math.random() * w;
          }
          const x = d.x + Math.sin(t * 1.6 + d.p) * 14;
          const band = ctx.createLinearGradient(x - d.l, 0, x + d.l, 0);
          band.addColorStop(0, "rgba(255, 230, 190, 0)");
          band.addColorStop(0.5, `rgba(255, 230, 190, ${d.a * (0.6 + s) * f})`);
          band.addColorStop(1, "rgba(255, 230, 190, 0)");
          ctx.fillStyle = band;
          ctx.fillRect(x - d.l, d.y, d.l * 2, 3 + d.l * 0.04);
        }
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return <canvas ref={canvas} className="weather-fx" aria-hidden="true" />;
}
