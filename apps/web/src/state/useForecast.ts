// The next 7 days (O6): two simulations through the core on the same forecast, the wall as it is and with the
// drainage fixed. The core forwards them to the simulation service (:8200), which counts the approved findings
// (coupling) and falls back to a cached forecast, the real 2023 storm, then a synthetic storm when offline.
import { friendlyError } from "../api/errors";
import { useCallback, useEffect, useRef, useState } from "react";

import { core } from "../api/core";
import type { SimulationResult } from "../types/contracts";
import { runHazard } from "../sim/hazards";
import { loadWeek } from "../sim/weather";
import registry from "../../../../contracts/building_b01.json";

const WALL = registry.walls[0];

export interface Forecast {
  status: "idle" | "running" | "done" | "failed";
  baseline: SimulationResult | null;
  drained: SimulationResult | null;
  error: string | null;
  run: () => void;
}

const HOURS = 168;
const POLL_MS = 1000;
const GIVE_UP_MS = 120_000;

export async function finished(runId: string): Promise<SimulationResult> {
  const end = Date.now() + GIVE_UP_MS;
  while (Date.now() < end) {
    const run = await core.simulation(runId);
    if (run.status === "done" && run.result) return run.result;
    if (run.status === "failed") throw new Error(run.error ?? "the simulation failed");
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
  throw new Error("the simulation took too long");
}

export function useForecast(enabled: boolean): Forecast {
  const [state, setState] = useState<Omit<Forecast, "run">>({ status: "idle", baseline: null, drained: null, error: null });
  const busy = useRef(false);

  const run = useCallback(() => {
    if (busy.current) return;
    busy.current = true;
    setState((s) => ({ ...s, status: "running", error: null }));
    const weather = { mode: "forecast" as const, hours: HOURS };
    Promise.all([core.simulate("baseline", weather), core.simulate("drainage_fixed", weather)])
      .then(([a, b]) => Promise.all([finished(a.run_id), finished(b.run_id)]))
      .then(([baseline, drained]) => setState({ status: "done", baseline, drained, error: null }))
      // core down: the browser's rain model on the same Open-Meteo week
      .catch(() =>
        loadWeek().then((week) => {
          const wall = { buildingId: "B01", wallId: WALL.id, rows: WALL.rows, cols: WALL.cols, facingDeg: WALL.azimuth_deg, damaged: {} };
          const label = `${week.source} · ${week.days[0]?.date ?? ""} / ${week.days[week.days.length - 1]?.date ?? ""}`;
          const baseline = { ...runHazard("rain", week.hours, wall, { label }), weather_provenance: "forecast" as const };
          const drained = { ...runHazard("rain", week.hours, wall, { label, drained: true }), weather_provenance: "forecast" as const };
          setState({ status: "done", baseline, drained, error: null });
        }),
      )
      .catch((e: unknown) => setState((s) => ({ ...s, status: "failed", error: friendlyError(e) })))
      .finally(() => {
        busy.current = false;
      });
  }, []);

  // first time the Moisture layer opens
  useEffect(() => {
    if (enabled && state.status === "idle") run();
  }, [enabled, state.status, run]);

  return { ...state, run };
}
