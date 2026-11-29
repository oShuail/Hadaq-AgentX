// The fixed camera on Qasr Salwa's main wall (owner: Abdurhmn, view by Omar): a security-camera view of the facade with
// the running clock, REC, the newest detections drawn on the wall, an optional wall-zone grid and full screen.
// The picture and where the wall sits in it are in camera/wallPhoto.ts; detection boxes come from the camera's own
// frames and are mapped onto it through the wall (wall_bbox_px in the registry camera entry).
import { useEffect, useRef, useState } from "react";

import { CCTV_PICTURE, boxFractions, points, wallQuad, zoneFractions } from "../camera/wallPhoto";
import { useT } from "../i18n";
import type { Detection, Photo } from "../types/contracts";
import registry from "../../../../contracts/building_b01.json";

const REG_WALL_BOX: number[] | null = (registry as { cameras?: { wall_bbox_px?: number[] }[] }).cameras?.[0]?.wall_bbox_px ?? null;

export interface PhotoPrivacy {
  checked: boolean;
  faces_hidden: number;
}

/** Privacy note the API puts on the new_photo event: faces are hidden before a photo is stored. */
export function privacyText(p: PhotoPrivacy, ar = false): string {
  if (!p.checked) return ar ? "لم يُفحص للخصوصية" : "privacy not checked";
  if (ar) return p.faces_hidden ? `أُخفي ${p.faces_hidden} ${p.faces_hidden === 1 ? "وجه" : "وجوه"}` : "لا وجوه في الصورة";
  return p.faces_hidden ? `${p.faces_hidden} face${p.faces_hidden === 1 ? "" : "s"} hidden` : "no faces found";
}

const CLS: Record<string, [string, string]> = {
  crack: ["Crack", "شق"],
  erosion: ["Erosion", "تآكل"],
  plaster_loss: ["Plaster loss", "فقد لياسة"],
  moisture_stain: ["Moisture stain", "بقعة رطوبة"],
  missing_material: ["Missing material", "فقد مادة"],
  spalling: ["Spalling", "تقشر"],
  efflorescence: ["Salt", "تزهر أملاح"],
};

const pad = (n: number) => String(n).padStart(2, "0");
const stamp = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}  ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

interface Props {
  photo: Photo | null;
  detections: Detection[];
  privacy?: PhotoPrivacy | null;
  wallBox?: number[] | null; // the wall in the camera's own frames (default: the registry camera entry)
  rows?: number;
  cols?: number;
}

export default function CameraFeed({ photo, detections, privacy, wallBox = REG_WALL_BOX, rows = registry.walls[0].rows, cols = registry.walls[0].cols }: Props) {
  const { t, ar } = useT();
  const screen = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => new Date());
  const [grid, setGrid] = useState(false);
  const [full, setFull] = useState(false);
  const pic = CCTV_PICTURE;
  const mine = photo ? detections.filter((d) => d.photo_id === photo.photo_id) : [];
  const camId = photo?.camera_id ?? "B01-CAM01";

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement === screen.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void screen.current?.requestFullscreen?.();
  };

  return (
    <div className="cam">
      <div className="cam-head">
        <strong>{t("Front camera", "الكاميرا الأمامية")}</strong>
        <span className="cam-id" dir="ltr">{camId}</span>
        {privacy && (
          <span className={`ptag ${privacy.checked ? "" : "warn"}`} title={t("Faces are hidden before a photo is stored", "تُخفى الوجوه قبل حفظ الصورة")}>
            {privacyText(privacy, ar)}
          </span>
        )}
      </div>

      <div className={`cam-screen${full ? " full" : ""}`} ref={screen} onDoubleClick={toggleFull}>
        <div className="cam-frame" style={{ aspectRatio: `${pic.w} / ${pic.h}` }}>
          <img src={pic.url} alt={t("Live view of the main wall", "بث مباشر للجدار الرئيسي")} draggable={false} />
          <svg className="cam-overlay" viewBox={`0 0 ${pic.w} ${pic.h}`} preserveAspectRatio="none" aria-hidden="true">
            {grid &&
              Array.from({ length: rows }, (_, i) => i + 1).flatMap((r) =>
                Array.from({ length: cols }, (_, c) => c + 1).map((c) => {
                  const f = zoneFractions(r, c, rows, cols);
                  return <polygon key={`z${r}-${c}`} className="cam-zone" points={points(wallQuad(pic, f.u0, f.v0, f.u1, f.v1))} />;
                }),
              )}
            {wallBox &&
              mine.map((d) => {
                const f = boxFractions(d.bbox_xyxy, wallBox);
                const q = wallQuad(pic, f.u0, f.v0, f.u1, f.v1);
                const alert = d.change === "new" || d.change === "grown";
                const name = CLS[d.cls] ? t(...CLS[d.cls]) : d.cls.replace("_", " ");
                return (
                  <g key={d.detection_id} className={`cam-det${alert ? " alert" : ""}`}>
                    <polygon points={points(q)} />
                    <text x={q[0][0]} y={q[0][1] - 8} direction={ar ? "rtl" : "ltr"}>
                      {name} {Math.round(d.confidence * 100)}%
                    </text>
                  </g>
                );
              })}
          </svg>
          <div className="cam-fx" aria-hidden="true" />
          <div className="cam-osd" dir="ltr">
            <span className="rec">
              <i /> REC
            </span>
            <span className="time">{stamp(now)}</span>
            <span className="label">{camId} · W01</span>
            <span className="tools">
              <button className={grid ? "on" : ""} onClick={() => setGrid((g) => !g)} aria-pressed={grid} title={t("Wall zones", "مناطق الجدار")}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <rect x="3" y="5" width="18" height="14" rx="1" />
                  <path d="M3 12h18M9 5v14M15 5v14" />
                </svg>
              </button>
              <button onClick={toggleFull} title={full ? t("Exit full screen", "إنهاء ملء الشاشة") : t("Full screen", "ملء الشاشة")} aria-label={full ? t("Exit full screen", "إنهاء ملء الشاشة") : t("Full screen", "ملء الشاشة")}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  {full ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
                </svg>
              </button>
            </span>
          </div>
        </div>
      </div>

      {mine.length > 0 && (
        <div className="cam-dets">
          {mine.map((d) => (
            <span key={d.detection_id} className={`cam-chip${d.change === "new" || d.change === "grown" ? " alert" : ""}`}>
              {CLS[d.cls] ? t(...CLS[d.cls]) : d.cls} · <b dir="ltr">{d.zone_id.split("-").pop()}</b> · <span dir="ltr">{Math.round(d.confidence * 100)}%</span>
              {d.change === "grown" && d.growth_pct !== null && <span dir="ltr"> +{Math.round(d.growth_pct)}%</span>}
              {d.change === "new" && <> · {t("new", "جديد")}</>}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
