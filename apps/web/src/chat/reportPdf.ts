// The damage report as a PDF saved to the device (owner: Omar), made when the user sends the report to the expert.
// Each A4 page is laid out in HTML (so Arabic shapes and reads right to left like on screen), turned into an image
// (html-to-image) and placed in the PDF (jsPDF). Loaded on demand by AgentChat, so the libraries stay out of the map.
import { jsPDF } from "jspdf";
import { toJpeg } from "html-to-image";

import { zoneShot } from "../twin3d/zoneShots";
import type { ChatDamage, ChatDamageItem } from "../types/contracts";

const PAGE_W = 794; // A4 at 96 dpi
const PAGE_H = 1123;
const PER_PAGE = 3;
const COLOR: Record<ChatDamageItem["priority"], string> = { high: "#b5615f", medium: "#b28a35", low: "#5d8c69" };
const PRIO: Record<ChatDamageItem["priority"], [string, string]> = { high: ["High", "عالية"], medium: ["Medium", "متوسطة"], low: ["Low", "منخفضة"] };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** "a, then b. c" -> ["a", "b", "c"] (same split as the chat cards), without the "avoid" sentence. */
function steps(text: string, ar: boolean): string[] {
  return text
    .split(/\.\s+|،\s*ثم\s+|,\s*then\s+|;\s+/)
    .map((s) => s.replace(/\.$/, "").trim())
    .filter((s) => s && !(ar ? /^و?يُ?تجنب/.test(s) : /^avoid/i.test(s)));
}

/** A flat facade with the zone filled, for findings with no 3D picture (map not open). */
function sketch(item: ChatDamageItem, rows: number, cols: number): string {
  const W = 320;
  const H = 150;
  const top = 34;
  const cw = (W - 28) / cols;
  const rh = (H - top - 12) / rows;
  let cells = "";
  for (let r = 1; r <= rows; r++)
    for (let c = 1; c <= cols; c++) {
      const on = r === item.row && c === item.col;
      cells += `<rect x="${14 + (c - 1) * cw + 1}" y="${top + (rows - r) * rh + 1}" width="${cw - 2}" height="${rh - 2}" fill="${on ? COLOR[item.priority] : "none"}" stroke="${on ? "#fff" : "rgba(255,255,255,.4)"}" stroke-width="${on ? 2 : 0.8}"/>`;
    }
  let teeth = "";
  for (let i = 0; i < 19; i++) teeth += `<path d="M${14 + i * 16} ${top} l0 -8 l4 0 l4 -8 l4 8 l4 0 l0 8z" fill="#9a6a45"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#e9dccb"/>${teeth}<rect x="14" y="${top}" width="${W - 28}" height="${H - top - 12}" fill="#b07a50"/>${cells}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function chips(label: string, items: string[], tone = ""): string {
  if (!items.length) return "";
  const bg = tone === "avoid" ? "#f6e3e2" : "#f3ece2";
  const fg = tone === "avoid" ? "#8f3f3d" : "#3b2a1c";
  return `<div style="display:flex;flex-wrap:wrap;gap:5px;align-items:center;margin-top:6px">
    <span style="font-size:11px;color:#8a7560;min-width:52px">${esc(label)}</span>
    ${items.map((x) => `<span style="font-size:11.5px;padding:2px 9px;border-radius:6px;background:${bg};color:${fg}">${esc(x)}</span>`).join("")}
  </div>`;
}

function card(item: ChatDamageItem, n: number, picture: string, ar: boolean): string {
  const t = (en: string, a: string) => (ar ? a : en);
  const L = (a: string | null, e: string | null) => (ar ? a : e) ?? "";
  const color = COLOR[item.priority];
  const conf = item.confidence !== null ? Math.round(item.confidence * 100) : null;
  const flags: string[] = [];
  if (item.fix_moisture_source_first) flags.push(t("Moisture source first", "الرطوبة أولاً"));
  if (item.growing) flags.push(item.growth_pct !== null ? t(`Growing ${item.growth_pct}%`, `يكبر ${item.growth_pct}%`) : t("Growing", "يكبر"));
  if (item.needs_review) flags.push(t("Expert to confirm the type", "يحتاج تأكيد المختص للنوع"));
  if (item.refer_to_engineer) flags.push(t("Structural engineer", "مهندس إنشائي"));
  if (item.test_on_small_area_first) flags.push(t("Test a small area first", "جرّب على مساحة صغيرة"));
  const first = L(item.first_step_ar, item.first_step_en);
  const list = steps(L(item.step_ar, item.step_en), ar);
  return `<div style="display:flex;gap:16px;padding:14px;border:1px solid #e6d9c7;border-radius:12px;border-inline-start:5px solid ${color};margin-bottom:14px;background:#fffdf9">
    <div style="width:230px;flex:none">
      <img src="${picture}" style="width:230px;height:138px;object-fit:cover;border-radius:8px;display:block"/>
      <div style="margin-top:6px;font:600 12px ui-monospace,monospace;color:#3b2a1c;direction:ltr;text-align:${ar ? "right" : "left"}">${esc(item.zone)}</div>
    </div>
    <div style="flex:1;min-width:0">
      <div style="display:flex;align-items:center;gap:8px">
        <span style="width:22px;height:22px;border-radius:50%;background:${color};color:#fff;font-weight:700;font-size:12px;display:inline-flex;align-items:center;justify-content:center">${n}</span>
        <b style="font-size:16px;color:#2a1c12">${esc(L(item.name_ar, item.name_en))}</b>
        <span style="margin-inline-start:auto;font-size:11.5px;font-weight:700;color:${color};border:1px solid ${color};border-radius:999px;padding:1px 9px">${esc(t(...PRIO[item.priority]))}</span>
      </div>
      <div style="font-size:11.5px;color:#7a6652;margin-top:4px">
        ${conf !== null ? `${t("AI certainty", "ثقة الكشف")} <b style="color:#2a1c12">${conf}%</b>` : ""}
        ${item.crack_width_mm !== null ? ` · ${t("Width", "العرض")} <b style="color:#2a1c12">${item.crack_width_mm} mm</b>` : ""}
      </div>
      ${flags.length ? `<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:6px">${flags.map((f) => `<span style="font-size:10.5px;padding:1px 8px;border-radius:999px;border:1px solid #d7b9a0;color:#7a4a30">${esc(f)}</span>`).join("")}</div>` : ""}
      ${first ? `<div style="font-size:12px;color:#8a6a25;margin-top:8px">${esc(first)}</div>` : ""}
      <ol style="margin:8px 0 0;padding-inline-start:20px;font-size:12.5px;line-height:1.55;color:#2a1c12">${list.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
      ${chips(t("Materials", "المواد"), ar ? item.materials_ar : item.materials_en)}
      ${chips(t("Tools", "الأدوات"), ar ? item.tools_ar : item.tools_en)}
      ${chips(t("Avoid", "تجنّب"), ar ? item.avoid_ar : item.avoid_en, "avoid")}
      <div style="font-size:10.5px;color:#8a7560;margin-top:8px">${t("Source", "المصدر")}: ${esc(L(item.source_label_ar, item.source_label_en))}</div>
    </div>
  </div>`;
}

function pageHtml(body: string, page: number, pages: number, ar: boolean, header: string): string {
  const t = (en: string, a: string) => (ar ? a : en);
  return `<div dir="${ar ? "rtl" : "ltr"}" style="width:${PAGE_W}px;height:${PAGE_H}px;box-sizing:border-box;padding:40px 44px 34px;background:#fff;color:#2a1c12;font-family:'IBM Plex Sans Arabic','Segoe UI',Tahoma,sans-serif;display:flex;flex-direction:column">
    ${header}
    <div style="flex:1">${body}</div>
    <div style="display:flex;justify-content:space-between;border-top:1px solid #e6d9c7;padding-top:10px;font-size:10.5px;color:#8a7560">
      <span>${t("The final decision is the expert's.", "القرار النهائي للمختص.")}</span>
      <span>${t(`Page ${page} of ${pages}`, `صفحة ${page} من ${pages}`)}</span>
    </div>
  </div>`;
}

export interface ReportOptions {
  ar: boolean;
  buildingName: string;
  buildingId: string;
}

/** Builds the PDF and saves it to the device (the browser's download). */
export async function downloadDamageReport(damage: ChatDamage, opts: ReportOptions): Promise<void> {
  const { ar } = opts;
  const t = (en: string, a: string) => (ar ? a : en);
  const now = new Date();
  const dateText = now.toLocaleString(ar ? "ar-SA-u-nu-latn-ca-gregory" : "en-GB", { dateStyle: "long", timeStyle: "short" });
  const counts = (["high", "medium", "low"] as const)
    .map((p) => ({ p, n: damage.items.filter((i) => i.priority === p).length }))
    .filter((c) => c.n);

  // the 3D zone pictures from the map when it is open, else the flat drawing
  const pictures = await Promise.all(
    damage.items.map(async (i) => (await zoneShot(i.zone_id, { high: "#c07a7a", medium: "#c9a24d", low: "#6b9e78" }[i.priority], 4000)) ?? sketch(i, damage.rows, damage.cols)),
  );

  const firstHeader = `<div style="display:flex;align-items:flex-start;justify-content:space-between;border-bottom:2px solid #c9a24d;padding-bottom:14px;margin-bottom:16px">
      <div>
        <div style="font-size:24px;font-weight:700;color:#2a1c12">${t("Damage report", "تقرير التلف")}</div>
        <div style="font-size:13px;color:#7a6652;margin-top:2px">${esc(opts.buildingName)} · ${t("Main wall W01", "الجدار الرئيسي W01")}</div>
        <div style="font-size:11.5px;color:#8a7560;margin-top:2px">${esc(dateText)}</div>
      </div>
      <div style="text-align:center">
        <div style="font-family:'Reem Kufi',serif;font-size:34px;font-weight:700;color:#b28a35;line-height:1">حَدَق</div>
        <div style="font-size:10.5px;color:#8a7560;margin-top:4px">${t("At-Turaif digital twin", "التوأم الرقمي لحي الطريف")}</div>
      </div>
    </div>
    <div style="display:flex;gap:10px;margin-bottom:16px">
      <div style="flex:1;border-radius:10px;background:#f7f1e8;padding:10px 14px">
        <div style="font-size:26px;font-weight:700;color:#b28a35">${damage.items.length}</div>
        <div style="font-size:11.5px;color:#7a6652">${t("findings in the latest wall photo", "نتائج في آخر صورة للجدار")}</div>
      </div>
      ${counts.map(({ p, n }) => `<div style="flex:1;border-radius:10px;background:#f7f1e8;padding:10px 14px"><div style="font-size:26px;font-weight:700;color:${COLOR[p]}">${n}</div><div style="font-size:11.5px;color:#7a6652">${t(`${PRIO[p][0]} priority`, `أولوية ${PRIO[p][1]}`)}</div></div>`).join("")}
      <div style="flex:1.4;border-radius:10px;border:1px dashed #c9a24d;padding:10px 14px;font-size:12px;color:#8a6a25;display:flex;align-items:center">${t("Sent to the conservation expert for review and approval", "أُرسل لمختص الترميم للمراجعة والاعتماد")}</div>
    </div>`;
  const nextHeader = `<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e6d9c7;padding-bottom:8px;margin-bottom:14px;font-size:12px;color:#7a6652">
      <span>${t("Damage report", "تقرير التلف")} · ${esc(opts.buildingName)}</span><span style="font-family:'Reem Kufi',serif;color:#b28a35;font-size:16px">حَدَق</span></div>`;

  // three findings on the first page (under the summary), three on each next page
  const chunks: number[][] = [];
  for (let i = 0; i < damage.items.length; i += PER_PAGE) chunks.push(damage.items.slice(i, i + PER_PAGE).map((_, k) => i + k));
  if (!chunks.length) chunks.push([]);

  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-10000px;top:0;z-index:-1;pointer-events:none";
  document.body.appendChild(host);
  try {
    const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
    for (let p = 0; p < chunks.length; p++) {
      const body = chunks[p].map((i) => card(damage.items[i], i + 1, pictures[i], ar)).join("");
      host.innerHTML = pageHtml(body, p + 1, chunks.length, ar, p === 0 ? firstHeader : nextHeader);
      const node = host.firstElementChild as HTMLElement;
      await Promise.all([...node.querySelectorAll("img")].map((img) => (img.complete ? Promise.resolve() : new Promise((r) => ((img.onload = r), (img.onerror = r))))));
      // fonts: the page's own (no web-font download, so it also works offline)
      const jpeg = await toJpeg(node, { quality: 0.92, pixelRatio: 2, backgroundColor: "#ffffff", width: PAGE_W, height: PAGE_H, skipFonts: true });
      if (p > 0) pdf.addPage();
      pdf.addImage(jpeg, "JPEG", 0, 0, 210, 297);
    }
    const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    pdf.save(`hadaq-damage-report-${opts.buildingId}-${day}.pdf`);
  } finally {
    host.remove();
  }
}
