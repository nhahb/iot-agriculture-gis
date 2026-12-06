import { useEffect, useRef } from "react";
import { useTheme } from "@/context/ThemeContext";

const FurrowSurveyCanvas = () => {
  const canvasRef = useRef(null);
  const { theme } = useTheme();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const styles = getComputedStyle(document.documentElement);
      const token = (name) => styles.getPropertyValue(name).trim();

      const paper = token("--color-paper");
      const contour = token("--color-contour");
      const water = token("--color-water");
      const hedge = token("--color-hedge");
      const signal = token("--color-signal");
      const ink = token("--color-ink");
      const grid = token("--color-grid");

      const w = rect.width;
      const h = rect.height;

      // Base paper ground
      ctx.fillStyle = paper;
      ctx.fillRect(0, 0, w, h);

      // Subtle survey grid
      ctx.strokeStyle = grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      const step = 48;
      for (let x = step; x < w; x += step) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, h);
      }
      for (let y = step; y < h; y += step) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(w, y + 0.5);
      }
      ctx.stroke();

      // Topographic contours (smooth parametric elevation rings)
      ctx.save();
      const cx1 = w * 0.72;
      const cy1 = h * 0.34;
      const cx2 = w * 0.24;
      const cy2 = h * 0.78;

      for (let i = 1; i <= 14; i++) {
        ctx.beginPath();
        const isMajor = i % 5 === 0;
        ctx.strokeStyle = contour;
        ctx.globalAlpha = isMajor ? 0.52 : 0.24;
        ctx.lineWidth = isMajor ? 1.35 : 0.85;

        const rBase = i * Math.min(w, h) * 0.055;
        const pts = 72;
        for (let p = 0; p <= pts; p++) {
          const ang = (p / pts) * Math.PI * 2;
          const wave =
            Math.sin(ang * 3 + i * 0.35) * (rBase * 0.09) +
            Math.cos(ang * 2 - i * 0.2) * (rBase * 0.06);
          const x = cx1 + Math.cos(ang) * (rBase * 1.18 + wave);
          const y = cy1 + Math.sin(ang) * (rBase * 0.78 + wave);
          if (p === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
      }

      for (let i = 1; i <= 8; i++) {
        ctx.beginPath();
        ctx.strokeStyle = contour;
        ctx.globalAlpha = i % 4 === 0 ? 0.42 : 0.2;
        ctx.lineWidth = i % 4 === 0 ? 1.2 : 0.8;
        const rBase = i * Math.min(w, h) * 0.06;
        for (let p = 0; p <= 64; p++) {
          const ang = (p / 64) * Math.PI * 2;
          const wave = Math.sin(ang * 2 + i * 0.4) * (rBase * 0.1);
          const x = cx2 + Math.cos(ang) * (rBase * 1.1 + wave);
          const y = cy2 + Math.sin(ang) * (rBase * 0.72 + wave);
          if (p === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
      }
      ctx.restore();

      // Irrigation canal / stream in slate water
      ctx.save();
      ctx.strokeStyle = water;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(w * 0.05, h * 0.58);
      ctx.bezierCurveTo(w * 0.32, h * 0.48, w * 0.54, h * 0.68, w * 0.96, h * 0.54);
      ctx.stroke();
      ctx.restore();

      // Surveyed holding boundary (tangerine title plan edge)
      const parcel = [
        [w * 0.16, h * 0.17],
        [w * 0.64, h * 0.12],
        [w * 0.86, h * 0.28],
        [w * 0.78, h * 0.62],
        [w * 0.34, h * 0.66],
        [w * 0.14, h * 0.44],
      ];

      ctx.save();
      ctx.beginPath();
      parcel.forEach(([x, y], idx) => {
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.strokeStyle = signal;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Internal dotted hedge division
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = hedge;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(w * 0.46, h * 0.14);
      ctx.lineTo(w * 0.52, h * 0.64);
      ctx.moveTo(w * 0.15, h * 0.34);
      ctx.lineTo(w * 0.82, h * 0.42);
      ctx.stroke();
      ctx.restore();

      // Three surveyor sensor markers (disc, diamond, triangle)
      const stations = [
        { x: w * 0.33, y: h * 0.27, shape: "disc", active: true },
        { x: w * 0.66, y: h * 0.31, shape: "diamond", active: false },
        { x: w * 0.58, y: h * 0.51, shape: "triangle", active: false },
      ];

      stations.forEach((st) => {
        ctx.save();
        ctx.fillStyle = st.active ? signal : ink;
        ctx.strokeStyle = paper;
        ctx.lineWidth = 2;
        ctx.beginPath();
        if (st.shape === "disc") {
          ctx.arc(st.x, st.y, 6, 0, Math.PI * 2);
        } else if (st.shape === "diamond") {
          ctx.moveTo(st.x, st.y - 6.5);
          ctx.lineTo(st.x + 6.5, st.y);
          ctx.lineTo(st.x, st.y + 6.5);
          ctx.lineTo(st.x - 6.5, st.y);
          ctx.closePath();
        } else {
          ctx.moveTo(st.x, st.y - 6.5);
          ctx.lineTo(st.x + 6.5, st.y + 5);
          ctx.lineTo(st.x - 6.5, st.y + 5);
          ctx.closePath();
        }
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      });
    };

    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [theme]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="h-full w-full block"
    />
  );
};

export default FurrowSurveyCanvas;
