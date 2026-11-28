// The newest survey photo of the focus building and its findings, for the 3D wall (O5): GET the building's inspections
// from the core API (newest first), take the first one with an analysed rectified photo, and reload on the core's live
// messages, so a phone photo shows on the wall seconds after its findings come in.
import { useEffect, useState } from "react";

import { connectLive } from "../api/client";
import { core } from "../api/core";
import { CORE_WS } from "../config";
import { effectiveType, mainCapture, numbered, shortZone } from "../inspection/model";
import type { SurveyPhoto } from "../twin3d/surveyWalls";
import type { Inspection } from "../types/contracts";

const RELOAD_ON = new Set(["finding", "review", "inspection", "capture"]);

export function surveyPhotoOf(inspection: Inspection): SurveyPhoto | null {
  const capture = mainCapture(inspection);
  if (!capture?.rectified_url) return null;
  return {
    inspectionId: inspection.inspection_id,
    photoUrl: capture.rectified_url,
    marks: numbered(inspection.findings)
      .filter(({ finding }) => finding.box_wall_m?.length === 4)
      .map(({ n, finding }) => ({
        n,
        findingId: finding.finding_id,
        label: `D${n} ${effectiveType(finding).replace(/_/g, " ")} at ${shortZone(finding.zone_id)}`,
        boxWallM: finding.box_wall_m as [number, number, number, number],
        escalation: finding.priority?.escalation ?? null,
        rejected: finding.review.status === "rejected",
      })),
  };
}

export function useSurveyWall(buildingId: string): SurveyPhoto | null {
  const [photo, setPhoto] = useState<SurveyPhoto | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      core
        .buildingInspections(buildingId)
        .then((list) => {
          if (!alive) return;
          const found = list.map(surveyPhotoOf).find((p) => p !== null) ?? null;
          setPhoto(found);
        })
        .catch(() => alive && setPhoto(null));
    load();
    const close = connectLive(CORE_WS, (m) => RELOAD_ON.has(m.channel) && load(), () => {});
    return () => {
      alive = false;
      close();
    };
  }, [buildingId]);

  return photo;
}
