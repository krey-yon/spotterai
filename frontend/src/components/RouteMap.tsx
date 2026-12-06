import { useEffect, useMemo, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import { ChevronDown, ChevronUp, Minus, Pause, Play, Plus } from "lucide-react";
import { formatEtMonthDayTime } from "../lib/format";
import { RISK_LEGEND_ITEMS } from "../lib/risk";
import type { Checkpoint, HeatmapFrame, RouteOption } from "../types/routing";
import { FallbackCorridorMap } from "./FallbackCorridorMap";

// Free zero-key Carto Voyager GL basemap with rich blue water & soft land tones matching reference UI
const VOYAGER_STYLE =
  "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json";

export function isWebGLAvailable(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return false;
  }
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("map") === "2d") {
      return false;
    }
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl2") ||
      canvas.getContext("webgl") ||
      canvas.getContext("experimental-webgl");
    return Boolean(gl);
  } catch {
    return false;
  }
}

interface RouteMapProps {
  routes: RouteOption[];
  selectedRouteId: string;
  selectedCheckpoint: Checkpoint | null;
  originName: string;
  destinationName: string;
  heatmapFrames: HeatmapFrame[];
  hourOffset: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onHourChange: (hour: number) => void;
  onSelectRoute: (routeId: string) => void;
  onSelectCheckpoint: (checkpoint: Checkpoint) => void;
}

function buildHeatmapGeoJson(frame?: HeatmapFrame) {
  if (!frame) {
    return { type: "FeatureCollection" as const, features: [] };
  }
  return {
    type: "FeatureCollection" as const,
    features: frame.points.map((pt) => ({
      type: "Feature" as const,
      properties: {
        intensity: pt[2],
        risk_score: pt[3],
        wind_mph: pt[4],
        snow_in_hr: pt[5],
        rain_in_hr: pt[6],
      },
      geometry: {
        type: "Point" as const,
        coordinates: [pt[0], pt[1]],
      },
    })),
  };
}

function buildCheckpointsGeoJson(routes: RouteOption[], selectedRouteId: string) {
  const features: Array<{
    type: "Feature";
    properties: Record<string, unknown>;
    geometry: { type: "Point"; coordinates: [number, number] };
  }> = [];

  for (const route of routes) {
    const isSelected = route.id === selectedRouteId;
    for (const cp of route.checkpoints) {
      features.push({
        type: "Feature",
        properties: {
          route_id: route.id,
          is_selected: isSelected ? 1 : 0,
          index: cp.index,
          label: cp.label,
          risk_level: cp.risk_level,
          risk_label: cp.risk_label,
          risk_color: cp.risk_color,
          eta_utc: cp.eta_utc,
          wind_mph: cp.wind_mph,
          wind_dir: cp.wind_dir,
          snow_in_hr: cp.snow_in_hr,
          rain_in_hr: cp.rain_in_hr,
          distance_miles: cp.distance_miles,
          load_override_applied: cp.load_override_applied,
          reasons: JSON.stringify(cp.reasons ?? []),
        },
        geometry: {
          type: "Point",
          coordinates: [cp.lng, cp.lat],
        },
      });
    }
  }
  return { type: "FeatureCollection" as const, features };
}

function createPopupHtml(cp: {
  label: string;
  risk_label: string;
  risk_color: string;
  eta_utc: string;
  distance_miles: number;
  wind_mph: number | null;
  wind_dir: string;
  snow_in_hr: number | null;
  rain_in_hr: number | null;
  load_override_applied?: boolean;
  reasons?: string[];
}) {
  const snowText = cp.snow_in_hr !== null ? `${cp.snow_in_hr.toFixed(1)} in/hr` : "Unknown";
  const rainText = cp.rain_in_hr !== null ? `${cp.rain_in_hr.toFixed(2)} in/hr` : "Unknown";
  const windText =
    cp.wind_mph !== null ? `${cp.wind_dir} ${Math.round(cp.wind_mph)} mph` : "Unknown";
  const reasonsHtml =
    cp.reasons && cp.reasons.length > 0
      ? `<div style="margin-top:6px;padding:4px 7px;border-radius:6px;background:${
          cp.load_override_applied ? "#FEF3C7" : "#F1F5F9"
        };color:${cp.load_override_applied ? "#92400E" : "#334155"};font-size:11px;font-weight:500;">${cp.reasons.join(" · ")}</div>`
      : "";

  return `
    <div style="min-width:235px;max-width:300px;font-size:12px;line-height:1.4;color:#0f172a;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;padding-right:22px;">
        <strong style="font-size:12.5px;">${cp.label}</strong>
        <span style="background:${cp.risk_color};color:#fff;padding:1px 7px;border-radius:999px;font-size:10.5px;font-weight:700;white-space:nowrap;">${cp.risk_label}</span>
      </div>
      <div style="color:#475569;margin-bottom:4px;">
        ETA: <strong>${formatEtMonthDayTime(cp.eta_utc)} ET</strong> · ${cp.distance_miles.toFixed(0)} mi
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;font-variant-numeric:tabular-nums;">
        <span>Rain: <strong>${rainText}</strong></span>
        <span>Snow: <strong>${snowText}</strong></span>
        <span>Wind: <strong>${windText}</strong></span>
      </div>
      ${reasonsHtml}
    </div>
  `;
}

export function RouteMap({
  routes,
  selectedRouteId,
  selectedCheckpoint,
  originName,
  destinationName,
  heatmapFrames,
  hourOffset,
  isPlaying,
  onTogglePlay,
  onHourChange,
  onSelectRoute,
  onSelectCheckpoint,
}: RouteMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const [mapReady, setMapReady] = useState(false);
  const [legendOpen, setLegendOpen] = useState(true);
  const [webglFallback, setWebglFallback] = useState<boolean>(() => !isWebGLAvailable());
  const [fallbackReason, setFallbackReason] = useState<string>("");

  const selectedRoute = useMemo(
    () => routes.find((r) => r.id === selectedRouteId) ?? routes[0],
    [routes, selectedRouteId],
  );

  const activeFrame = heatmapFrames[hourOffset] ?? heatmapFrames[0];

  const callbacksRef = useRef({ onSelectRoute, onSelectCheckpoint });
  callbacksRef.current = { onSelectRoute, onSelectCheckpoint };

  const routesRef = useRef(routes);
  routesRef.current = routes;

  useEffect(() => {
    if (webglFallback || !containerRef.current) return;
    if (!isWebGLAvailable()) {
      setWebglFallback(true);
      return;
    }

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: VOYAGER_STYLE,
        center: [-76.7, 41.6],
        zoom: 5.9,
        attributionControl: { compact: true },
      });
    } catch (err) {
      console.warn("MapLibre WebGL initialization failed; switching to 2D fallback:", err);
      setFallbackReason("WebGL unavailable in this browser");
      setWebglFallback(true);
      return;
    }

    map.on("error", (ev) => {
      const msg = String((ev as { error?: Error })?.error?.message ?? "");
      if (msg.toLowerCase().includes("webgl")) {
        setFallbackReason("WebGL context error");
        setWebglFallback(true);
      }
    });

    const canvas = map.getCanvas();
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setFallbackReason("WebGL context lost");
      setWebglFallback(true);
    };
    canvas.addEventListener("webglcontextlost", handleContextLost);

    map.on("load", () => {
      try {
        map.addSource("weather-heatmap-src", {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
        });

        map.addLayer({
          id: "weather-heatmap-layer",
          type: "heatmap",
          source: "weather-heatmap-src",
          paint: {
            "heatmap-weight": [
              "interpolate",
              ["linear"],
              ["get", "intensity"],
              0,
              0.12,
              1,
              1.0,
            ],
            "heatmap-intensity": [
              "interpolate",
              ["linear"],
              ["zoom"],
              4,
              0.85,
              8,
              1.25,
            ],
            "heatmap-radius": [
              "interpolate",
              ["linear"],
              ["zoom"],
              4,
              52,
              7,
              88,
              9,
              116,
            ],
            "heatmap-opacity": 0.62,
            "heatmap-color": [
              "interpolate",
              ["linear"],
              ["heatmap-density"],
              0,
              "rgba(125, 211, 252, 0)",
              0.12,
              "rgba(125, 211, 252, 0.44)",
              0.32,
              "rgba(59, 110, 246, 0.56)",
              0.55,
              "rgba(168, 85, 247, 0.64)",
              0.78,
              "rgba(236, 72, 153, 0.72)",
              1.0,
              "rgba(201, 59, 59, 0.82)",
            ],
          },
        });

        for (let i = 0; i < 3; i++) {
          const srcId = `route-src-${i}`;
          const casingId = `route-casing-${i}`;
          const lineId = `route-line-${i}`;

          map.addSource(srcId, {
            type: "geojson",
            data: { type: "FeatureCollection", features: [] },
          });

          map.addLayer({
            id: casingId,
            type: "line",
            source: srcId,
            layout: { "line-cap": "round", "line-join": "round" },
            paint: {
              "line-color": "#ffffff",
              "line-width": 8,
              "line-opacity": 0.94,
            },
          });

          map.addLayer({
            id: lineId,
            type: "line",
            source: srcId,
            layout: { "line-cap": "round", "line-join": "round" },
            paint: {
              "line-color": ["coalesce", ["get", "color"], "#3B6EF6"],
              "line-width": 5,
              "line-opacity": 0.96,
            },
          });

          const handleRouteClick = () => {
            const targetRoute = routesRef.current[i];
            if (targetRoute) {
              callbacksRef.current.onSelectRoute(targetRoute.id);
            }
          };

          map.on("click", lineId, handleRouteClick);
          map.on("mouseenter", lineId, () => {
            map.getCanvas().style.cursor = "pointer";
          });
          map.on("mouseleave", lineId, () => {
            map.getCanvas().style.cursor = "";
          });
        }

        map.addSource("checkpoints-src", {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
        });

        map.addLayer({
          id: "checkpoints-circle",
          type: "circle",
          source: "checkpoints-src",
          paint: {
            "circle-radius": [
              "case",
              ["==", ["get", "is_selected"], 1],
              5.2,
              3.8,
            ],
            "circle-color": "#ffffff",
            "circle-stroke-width": [
              "case",
              ["==", ["get", "is_selected"], 1],
              2.6,
              2.0,
            ],
            "circle-stroke-color": ["coalesce", ["get", "risk_color"], "#1D5FD1"],
          },
        });

        map.on("click", "checkpoints-circle", (e) => {
          const feat = e.features?.[0];
          if (!feat || feat.geometry.type !== "Point") return;
          const props = feat.properties as Record<string, unknown>;
          const coords = feat.geometry.coordinates as [number, number];
          const routeId = String(props.route_id ?? "");
          const idx = Number(props.index);
          const curRoute =
            routesRef.current.find((r) => r.id === routeId) ?? routesRef.current[0];
          const cp = curRoute?.checkpoints.find((c) => c.index === idx);
          if (curRoute && routeId) {
            callbacksRef.current.onSelectRoute(curRoute.id);
          }
          if (cp) {
            callbacksRef.current.onSelectCheckpoint(cp);
          }

          let parsedReasons: string[] = [];
          try {
            parsedReasons = JSON.parse(String(props.reasons ?? "[]")) as string[];
          } catch {
            parsedReasons = [];
          }

          popupRef.current?.remove();
          popupRef.current = new maplibregl.Popup({ offset: 12 })
            .setLngLat(coords)
            .setHTML(
              createPopupHtml({
                label: String(props.label ?? ""),
                risk_label: String(props.risk_label ?? "Low"),
                risk_color: String(props.risk_color ?? "#3B6EF6"),
                eta_utc: String(props.eta_utc ?? ""),
                distance_miles: Number(props.distance_miles ?? 0),
                wind_mph:
                  props.wind_mph === null || props.wind_mph === undefined
                    ? null
                    : Number(props.wind_mph),
                wind_dir: String(props.wind_dir ?? "W"),
                snow_in_hr:
                  props.snow_in_hr === null || props.snow_in_hr === undefined
                    ? null
                    : Number(props.snow_in_hr),
                rain_in_hr:
                  props.rain_in_hr === null || props.rain_in_hr === undefined
                    ? null
                    : Number(props.rain_in_hr),
                load_override_applied: Boolean(props.load_override_applied),
                reasons: parsedReasons,
              }),
            )
            .addTo(map);
        });

        map.on("mouseenter", "checkpoints-circle", () => {
          map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", "checkpoints-circle", () => {
          map.getCanvas().style.cursor = "";
        });

        setMapReady(true);
      } catch (err) {
        console.warn("MapLibre layer setup error; switching to 2D fallback:", err);
        setFallbackReason("Map rendering unavailable");
        setWebglFallback(true);
      }
    });

    mapRef.current = map;
    return () => {
      canvas.removeEventListener("webglcontextlost", handleContextLost);
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      popupRef.current?.remove();
      try {
        map.remove();
      } catch {
        // Ignore teardown errors if WebGL context already failed
      }
      mapRef.current = null;
      setMapReady(false);
    };
  }, [webglFallback]);

  // Update heatmap frame in memory at 60fps
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || webglFallback) return;
    try {
      const src = map.getSource("weather-heatmap-src") as
        | maplibregl.GeoJSONSource
        | undefined;
      if (src) {
        src.setData(buildHeatmapGeoJson(activeFrame));
      }
    } catch {
      // Ignore transient map teardown state
    }
  }, [activeFrame, mapReady, webglFallback]);

  // Update routes, selection emphasis, route pills (R1/R2/R3), and origin/destination labels
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || webglFallback) return;

    try {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];

      const badgeFractions = [0.54, 0.44, 0.5];

      for (let i = 0; i < 3; i++) {
        const route = routes[i];
        const src = map.getSource(`route-src-${i}`) as
          | maplibregl.GeoJSONSource
          | undefined;
        if (!src) continue;
        if (!route) {
          src.setData({ type: "FeatureCollection", features: [] });
          continue;
        }

        src.setData(route.segments_geojson);
        const isSelected = route.id === selectedRoute?.id;
        map.setPaintProperty(`route-casing-${i}`, "line-width", isSelected ? 9.5 : 7.0);
        map.setPaintProperty(`route-casing-${i}`, "line-opacity", isSelected ? 0.96 : 0.85);
        map.setPaintProperty(`route-line-${i}`, "line-width", isSelected ? 5.5 : 4.0);
        map.setPaintProperty(`route-line-${i}`, "line-opacity", isSelected ? 1.0 : 0.88);

        const coords = route.geometry.coordinates;
        if (coords.length > 0) {
          const frac = badgeFractions[i % badgeFractions.length];
          const midCoord =
            coords[Math.min(coords.length - 1, Math.floor(coords.length * frac))];
          const badgeEl = document.createElement("button");
          badgeEl.type = "button";
          badgeEl.textContent = route.code;
          badgeEl.style.cssText = `
            background:${route.badge_color};
            color:#fff;
            font-size:11px;
            font-weight:700;
            padding:2px 8px;
            border-radius:6px;
            border:2px solid #ffffff;
            box-shadow:0 2px 6px rgba(15,23,42,0.28);
            cursor:pointer;
            transform:${isSelected ? "scale(1.06)" : "scale(0.98)"};
          `;
          badgeEl.onclick = () => callbacksRef.current.onSelectRoute(route.id);
          const marker = new maplibregl.Marker({ element: badgeEl })
            .setLngLat(midCoord)
            .addTo(map);
          markersRef.current.push(marker);
        }
      }

      const cpSrc = map.getSource("checkpoints-src") as
        | maplibregl.GeoJSONSource
        | undefined;
      if (cpSrc && selectedRoute) {
        cpSrc.setData(buildCheckpointsGeoJson(routes, selectedRoute.id));
      }

      const refRoute = selectedRoute ?? routes[0];
      if (refRoute && refRoute.geometry.coordinates.length >= 2) {
        const startCoord = refRoute.geometry.coordinates[0];
        const endCoord =
          refRoute.geometry.coordinates[refRoute.geometry.coordinates.length - 1];

        const makeEndpoint = (title: string, coord: [number, number]) => {
          const wrap = document.createElement("div");
          wrap.style.cssText =
            "display:flex;flex-direction:column;align-items:center;pointer-events:none;";
          const pill = document.createElement("div");
          pill.textContent = title;
          pill.style.cssText =
            "background:#1E293B;color:#FFFFFF;font-size:12px;font-weight:600;padding:4px 10px;border-radius:7px;box-shadow:0 3px 10px rgba(15,23,42,0.28);white-space:nowrap;margin-bottom:4px;";
          const dot = document.createElement("div");
          dot.style.cssText =
            "width:14px;height:14px;border-radius:999px;background:#1D5FD1;border:3px solid #FFFFFF;box-shadow:0 1px 5px rgba(15,23,42,0.35);";
          wrap.appendChild(pill);
          wrap.appendChild(dot);

          const marker = new maplibregl.Marker({ element: wrap, anchor: "bottom" })
            .setLngLat(coord)
            .addTo(map);
          markersRef.current.push(marker);
        };

        makeEndpoint(originName, startCoord);
        makeEndpoint(destinationName, endCoord);
      }
    } catch {
      // Ignore transient map teardown state
    }
  }, [routes, selectedRoute, originName, destinationName, mapReady, webglFallback]);

  // Fit bounds when route set changes & clear stale popups
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || webglFallback || routes.length === 0) return;

    try {
      popupRef.current?.remove();
      popupRef.current = null;

      const bounds = new maplibregl.LngLatBounds();
      let count = 0;
      for (const r of routes) {
        for (const pt of r.geometry.coordinates) {
          bounds.extend(pt);
          count++;
        }
      }
      if (count > 0) {
        map.fitBounds(bounds, {
          padding: { top: 108, bottom: 168, left: 105, right: 95 },
          duration: 500,
        });
      }
    } catch {
      // Ignore transient map teardown state
    }
  }, [routes, mapReady, webglFallback]);

  // Open popup when user clicks a checkpoint row
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || webglFallback || !selectedCheckpoint) return;

    try {
      popupRef.current?.remove();
      popupRef.current = new maplibregl.Popup({ offset: 12 })
        .setLngLat([selectedCheckpoint.lng, selectedCheckpoint.lat])
        .setHTML(createPopupHtml(selectedCheckpoint))
        .addTo(map);
      map.easeTo({
        center: [selectedCheckpoint.lng, selectedCheckpoint.lat],
        duration: 350,
      });
    } catch {
      // Ignore transient map teardown state
    }
  }, [selectedCheckpoint, mapReady, webglFallback]);

  return (
    <div className="relative h-[500px] w-full overflow-hidden rounded-xl border border-slate-200 bg-[#DCEAF7] shadow-xs lg:h-[680px]">
      {webglFallback ? (
        <FallbackCorridorMap
          routes={routes}
          selectedRouteId={selectedRoute?.id ?? ""}
          selectedCheckpoint={selectedCheckpoint}
          originName={originName}
          destinationName={destinationName}
          activeFrame={activeFrame}
          reasonMessage={fallbackReason}
          onSelectRoute={onSelectRoute}
          onSelectCheckpoint={onSelectCheckpoint}
        />
      ) : (
        <div ref={containerRef} className="h-full w-full" />
      )}

      {/* Top floating Forecast slider bar */}
      <div className="absolute top-3 left-3 right-3 z-10 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/90 bg-white/95 px-3 py-2 shadow-md backdrop-blur-xs">
        <span className="text-[13px] font-bold text-slate-900">Forecast</span>

        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? "Pause forecast playback" : "Play forecast playback"}
          className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5FD1]"
        >
          {isPlaying ? (
            <Pause className="h-3.5 w-3.5" />
          ) : (
            <Play className="h-3.5 w-3.5 translate-x-px" />
          )}
        </button>

        <button
          type="button"
          onClick={() => onHourChange(Math.max(0, hourOffset - 1))}
          disabled={hourOffset <= 0}
          aria-label="Step forecast backward 1 hour"
          title="Step back 1 hour"
          className="h-7 rounded-md border border-slate-300 bg-white px-1.5 text-[11.5px] font-semibold text-slate-700 tabular-nums hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5FD1]"
        >
          −1h
        </button>

        <div className="flex min-w-[120px] flex-1 items-center gap-1.5">
          <button
            type="button"
            onClick={() => onHourChange(0)}
            title="Jump to departure (+0h)"
            className="text-xs font-medium text-slate-600 tabular-nums hover:text-[#1D5FD1] focus-visible:outline-none focus-visible:underline"
          >
            0h
          </button>
          <input
            type="range"
            min={0}
            max={48}
            step={1}
            value={hourOffset}
            aria-label="Forecast hour offset (0 to 48 hours)"
            onChange={(e) => onHourChange(Number(e.target.value))}
            className="rw-slider w-full cursor-pointer"
          />
          <span className="text-xs font-medium text-slate-600 tabular-nums">48h</span>
        </div>

        <button
          type="button"
          onClick={() => onHourChange(Math.min(48, hourOffset + 1))}
          disabled={hourOffset >= 48}
          aria-label="Step forecast forward 1 hour"
          title="Step forward 1 hour"
          className="h-7 rounded-md border border-slate-300 bg-white px-1.5 text-[11.5px] font-semibold text-slate-700 tabular-nums hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5FD1]"
        >
          +1h
        </button>

        <select
          aria-label="Select forecast hour"
          title="Select forecast overlay hour (0–48h)"
          value={hourOffset}
          onChange={(e) => onHourChange(Number(e.target.value))}
          className="h-7 rounded-md border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-800 tabular-nums focus:border-[#1D5FD1] focus:outline-none focus:ring-2 focus:ring-[#1D5FD1]/20"
        >
          {Array.from({ length: 49 }, (_, hr) => {
            const frame = heatmapFrames[hr];
            const stamp = frame ? `${formatEtMonthDayTime(frame.timestamp_utc)} ET` : "";
            return (
              <option key={hr} value={hr}>
                +{hr}h{stamp ? `  ${stamp}` : ""}
              </option>
            );
          })}
        </select>

        <span
          title="Forecast slider updates the weather overlay only; route risk scores stay locked to each checkpoint's truck ETA."
          className="hidden sm:inline-flex items-center rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700"
        >
          Scores @ truck ETA
        </span>
      </div>

      {/* Left floating zoom controls (WebGL mode only) */}
      {!webglFallback && (
        <div className="absolute top-[74px] left-3 z-10 flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white/95 shadow-md">
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => mapRef.current?.zoomIn()}
            className="flex h-8 w-8 items-center justify-center border-b border-slate-200 text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1D5FD1]"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => mapRef.current?.zoomOut()}
            className="flex h-8 w-8 items-center justify-center text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1D5FD1]"
          >
            <Minus className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Bottom-left collapsible Route Weather legend */}
      <div className="absolute bottom-3 left-3 z-10 w-fit rounded-xl border border-slate-200/90 bg-white/95 shadow-md backdrop-blur-xs">
        <button
          type="button"
          onClick={() => setLegendOpen((prev) => !prev)}
          aria-expanded={legendOpen}
          className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs font-bold text-slate-900 hover:bg-slate-50/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5FD1] ${
            legendOpen ? "rounded-t-xl border-b border-slate-100" : "rounded-xl"
          }`}
        >
          <span>Route Weather (Next 48h)</span>
          <span className="inline-flex items-center gap-0.5 text-xs font-medium text-slate-600">
            {legendOpen ? (
              <>
                <span>Hide</span>
                <ChevronDown className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                <span>Show</span>
                <ChevronUp className="h-3.5 w-3.5" />
              </>
            )}
          </span>
        </button>
        {legendOpen && (
          <div className="space-y-2.5 p-3 pt-2">
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                Route lines · risk at truck ETA
              </p>
              <ul className="space-y-1.5">
                {RISK_LEGEND_ITEMS.map((item) => (
                  <li
                    key={item.slug}
                    className="flex items-center gap-2 whitespace-nowrap text-xs"
                  >
                    <span
                      className="h-2.5 w-6 shrink-0 rounded-full"
                      style={{ backgroundColor: item.color }}
                      aria-hidden="true"
                    />
                    <span className="text-slate-700">
                      <strong className="font-semibold text-slate-900">{item.label}</strong>
                      {" — "}
                      {item.description}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="border-t border-slate-200/80 pt-2">
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                <span>Map overlay · forecast</span>
                <span className="normal-case font-semibold text-[#1D5FD1] tabular-nums">
                  +{hourOffset}h
                  {activeFrame ? ` · ${formatEtMonthDayTime(activeFrame.timestamp_utc)} ET` : ""}
                </span>
              </div>
              <div
                aria-hidden="true"
                className="mt-1.5 h-2 w-full rounded-full"
                style={{
                  background:
                    "linear-gradient(90deg, #7DD3FC 0%, #3B6EF6 35%, #9333EA 68%, #C93B3B 100%)",
                }}
              />
              <div className="mt-1 flex justify-between text-[10.5px] font-medium text-slate-600">
                <span>Calm</span>
                <span>Moderate</span>
                <span>Storm / High</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
