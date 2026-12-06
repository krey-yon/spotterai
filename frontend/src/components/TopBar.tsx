import { useEffect, useRef, useState } from "react";
import { ChevronDown, Globe, Snowflake, Sparkles } from "lucide-react";
import type { DataMode, LocationValue } from "../types/routing";

export interface PresetLane {
  id: string;
  label: string;
  tag: string;
  mode: DataMode;
  origin: LocationValue;
  destination: LocationValue;
}

export const SPOTTER_PRESET_LANES: PresetLane[] = [
  {
    id: "trenton-buffalo-demo",
    label: "Trenton, NJ → Buffalo, NY",
    tag: "Demo storm",
    mode: "demo",
    origin: { name: "Trenton, NJ", lng: -74.7429, lat: 40.2171 },
    destination: { name: "Buffalo, NY", lng: -78.8784, lat: 42.8864 },
  },
  {
    id: "trenton-buffalo-live",
    label: "Trenton, NJ → Buffalo, NY",
    tag: "Live OSRM",
    mode: "live",
    origin: { name: "Trenton, NJ", lng: -74.7429, lat: 40.2171 },
    destination: { name: "Buffalo, NY", lng: -78.8784, lat: 42.8864 },
  },
  {
    id: "champaign-chicago",
    label: "Champaign, IL → Chicago, IL",
    tag: "Live OSRM",
    mode: "live",
    origin: { name: "Champaign, IL", lng: -88.2434, lat: 40.1164 },
    destination: { name: "Chicago, IL", lng: -87.6298, lat: 41.8781 },
  },
  {
    id: "woodruff-athens",
    label: "Woodruff, SC → Athens, TN",
    tag: "Live OSRM",
    mode: "live",
    origin: { name: "Woodruff, SC", lng: -82.0373, lat: 34.7393 },
    destination: { name: "Athens, TN", lng: -84.593, lat: 35.4429 },
  },
  {
    id: "aberdeen-athol",
    label: "Aberdeen, WA → Athol, ID",
    tag: "Live OSRM",
    mode: "live",
    origin: { name: "Aberdeen, WA", lng: -123.8157, lat: 46.9754 },
    destination: { name: "Athol, ID", lng: -116.7074, lat: 47.9463 },
  },
];

interface TopBarProps {
  mode: DataMode;
  onSelectMode: (nextMode: DataMode) => void;
  onSelectLane: (lane: PresetLane) => void;
}

export function TopBar({ mode, onSelectMode, onSelectLane }: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  return (
    <header className="border-b border-slate-200/70 bg-white">
      <div className="dashboard-shell dashboard-header flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div
            className="dashboard-logo flex h-8 w-8 items-center justify-center rounded-lg bg-[#1D5FD1] text-white shadow-xs"
            aria-hidden="true"
          >
            <Snowflake className="h-4.5 w-4.5" strokeWidth={2.2} />
          </div>
          <h1 className="text-[19px] font-bold tracking-tight text-slate-900">
            Route Weather
          </h1>
        </div>

        <div
          ref={menuRef}
          className="relative flex items-center gap-2.5"
          onKeyDown={(event) => {
            if (event.key === "Escape" && menuOpen) {
              setMenuOpen(false);
              menuRef.current?.querySelector("button")?.focus();
            }
          }}
        >
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            title={mode === "demo" ? "Synthetic winter storm replay. Choose a data source or preset lane." : "Live OSRM and Open-Meteo. Choose a data source or preset lane."}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5FD1] focus-visible:ring-offset-1 ${
              mode === "demo"
                ? "border-slate-200/90 bg-[#EBF0F6] text-slate-800 hover:bg-slate-200/80"
                : "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
            }`}
          >
            <span>{mode === "demo" ? "Demo replay" : "Live API"}</span>
            <ChevronDown className="h-3.5 w-3.5 opacity-75" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-full z-40 mt-1.5 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
            >
              <div className="border-b border-slate-100 bg-slate-50 px-3 py-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Data Source (Zero API Keys)
                </p>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectMode("demo");
                      setMenuOpen(false);
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                      mode === "demo"
                        ? "border-[#1D5FD1] bg-[#EFF6FF] text-[#1D5FD1]"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Demo data
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectMode("live");
                      setMenuOpen(false);
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                      mode === "live"
                        ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <Globe className="h-3.5 w-3.5" />
                    Live API
                  </button>
                </div>
              </div>

              <div className="p-1.5">
                <div className="px-2 py-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Publicly Reported Carrier Lanes
                  </p>
                  <p className="text-[10.5px] text-slate-500">
                    Road King Express · illustrative public lanes, not verified Spotter runs
                  </p>
                </div>
                {SPOTTER_PRESET_LANES.map((lane) => (
                  <button
                    key={lane.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onSelectLane(lane);
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-100"
                  >
                    <span className="truncate font-medium text-slate-800">
                      {lane.label}
                    </span>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        lane.mode === "demo"
                          ? "bg-blue-50 text-[#1D5FD1]"
                          : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {lane.tag}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
