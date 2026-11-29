// Survey photos on the 3D wall (O5, owner: Omar): the newest rectified photo of the focus building's wall, stretched
// over the facade, with a numbered mark at each finding's place in wall metres. A click on a mark opens the review page.
//
// Wall coordinates (contract v2): u = metres from the left end (the C1 side, base_line.start), v = metres up from the
// base. The rectified image has the same frame (left edge = C1, bottom = base), so it maps onto the plane directly.
import * as THREE from "three";

import { st } from "./sceneLang";
import { CSS2DObject } from "three/addons/renderers/CSS2DRenderer.js";

import type { Escalation, WallSpec } from "../types/contracts";
import type { FocusPlacement } from "./focus";

export interface SurveyMark {
  n: number; // D1, D2, ... the same number as on the review page
  findingId: string;
  label: string; // shown on hover
  boxWallM: [number, number, number, number]; // u0, v0, u1, v1
  escalation: Escalation | null;
  rejected: boolean;
}

export interface SurveyPhoto {
  inspectionId: string;
  photoUrl: string | null;
  marks: SurveyMark[];
}

// 0.9 m out, so the model's facade relief does not poke through. It writes no depth, so the zone panels (0.4 m,
// drawn after it) still tint it when Qasr Salwa is selected.
const PHOTO_OFFSET = 0.9;
const MARK_OFFSET = 1.1;
const ESC_COLOR: Record<Escalation, string> = { urgent: "#c07a7a", high: "#c9a24d", medium: "#9c8f78", low: "#6b9e78" };

const SHOW_MARKS = false;

export class SurveyWall {
  group = new THREE.Group();
  private plane: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private marks = new THREE.Group();
  private loader = new THREE.TextureLoader();
  private url: string | null = null;
  private visible = true;

  constructor(
    private wall: WallSpec,
    private place: FocusPlacement,
    private onOpen: (inspectionId: string) => void,
  ) {
    this.group.name = "survey-photos";
    this.loader.setCrossOrigin("anonymous");
    const material = new THREE.MeshBasicMaterial({ color: "#ffffff", side: THREE.DoubleSide, transparent: true, opacity: 0.96, depthWrite: false });
    this.plane = new THREE.Mesh(new THREE.PlaneGeometry(place.wallLength, wall.height_m), material);
    const [ox, oy] = place.out;
    this.plane.position.set(place.midX + ox * PHOTO_OFFSET, place.ground + wall.height_m / 2, -(place.midY + oy * PHOTO_OFFSET));
    this.plane.rotation.y = Math.PI - place.az; // plane normal (+Z) out of the facade; local -X = base_line.start = C1
    this.plane.renderOrder = 2;
    this.plane.visible = false;
    this.group.add(this.plane, this.marks);
  }

  /** Wall metres -> a point just in front of the facade. */
  private at(u: number, v: number, offset: number): THREE.Vector3 {
    const along = this.place.wallLength / 2 - u * (this.place.wallLength / (this.wall.width_m ?? this.place.wallLength));
    const [lx, ly] = this.place.left;
    const [ox, oy] = this.place.out;
    const x = this.place.midX + lx * along + ox * offset;
    const y = this.place.midY + ly * along + oy * offset;
    return new THREE.Vector3(x, this.place.ground + v, -y);
  }

  set(photo: SurveyPhoto | null) {
    this.clearMarks();
    if (!photo) {
      this.plane.visible = false;
      this.url = null;
      return;
    }
    if (photo.photoUrl && photo.photoUrl !== this.url) {
      this.url = photo.photoUrl;
      this.loader.load(
        photo.photoUrl,
        (texture) => {
          texture.colorSpace = THREE.SRGBColorSpace;
          this.plane.material.map?.dispose();
          this.plane.material.map = texture;
          this.plane.material.needsUpdate = true;
          this.plane.visible = this.visible;
        },
        undefined,
        () => {
          this.plane.visible = false; // the photo did not load: the marks still show where the damage is
        },
      );
    }
    // the finding marks (D1, D2…) are not drawn on the map any more: the photo on the facade is enough there, and the
    // findings are listed on the building page. Set SHOW_MARKS to bring them back.
    if (!SHOW_MARKS) return;
    for (const m of photo.marks) {
      const [u0, v0, u1, v1] = m.boxWallM;
      const el = document.createElement("button");
      el.className = `survey-mark${m.rejected ? " rejected" : ""}`;
      el.textContent = `D${m.n}`;
      el.title = `${m.label} · ${st("open the review page", "فتح صفحة المراجعة")}`;
      el.style.setProperty("--esc", m.escalation ? ESC_COLOR[m.escalation] : "#b8a58f");
      el.style.pointerEvents = "auto";
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        this.onOpen(photo.inspectionId);
      });
      const mark = new CSS2DObject(el);
      mark.position.copy(this.at((u0 + u1) / 2, (v0 + v1) / 2, MARK_OFFSET));
      mark.visible = this.visible;
      this.marks.add(mark);
    }
  }

  setVisible(v: boolean) {
    this.visible = v;
    this.group.visible = v;
    this.plane.visible = v && !!this.plane.material.map;
    for (const m of this.marks.children) m.visible = v; // CSS2D labels follow their own flag
  }

  private clearMarks() {
    for (const m of [...this.marks.children]) this.marks.remove(m); // CSS2DObject removes its element on "removed"
  }

  dispose() {
    this.clearMarks();
    this.plane.material.map?.dispose();
    this.plane.material.dispose();
    this.plane.geometry.dispose();
  }
}
