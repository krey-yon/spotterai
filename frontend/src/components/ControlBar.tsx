import { useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  Calendar,
  MapPin,
  Route as RouteIcon,
  Truck,
  X,
} from "lucide-react";
import { useGeocodeSearch } from "../hooks/useGeocodeSearch";
import {
  etLocalInputToUtcIso,
  formatEtMonthDayTime,
  toEtLocalInputValue,
} from "../lib/format";
import type { CheckpointInterval, GeocodeResult, LocationValue } from "../types/routing";

interface LocationInputProps {
  id: string;
  label: string;
  value: LocationValue;
  placeholder: string;
  onChange: (next: LocationValue) => void;
}

function LocationField({
  id,
  label,
  value,
  placeholder,
  onChange,
}: LocationInputProps) {
  const [text, setText] = useState(value.name);
  const [focused, setFocused] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setText(value.name);
  }, [value.name]);

  const { results, clearResults } = useGeocodeSearch(
    text,
    focused && value.lat === undefined && text.trim().length >= 2,
  );

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setFocused(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const handleSelect = (item: GeocodeResult) => {
    setText(item.label);
    onChange({ name: item.label, lng: item.lng, lat: item.lat });
    setFocused(false);
    clearResults();
  };

  return (
    <div ref={containerRef} className="relative flex flex-col gap-1 min-w-0">
      <label htmlFor={id} className="text-[11px] font-medium text-slate-600">
        {label}
      </label>
      <div className="relative flex items-center">
        <MapPin
          className="pointer-events-none absolute left-2.5 h-4 w-4 text-slate-500"
          aria-hidden="true"
        />
        <input
          id={id}
          type="text"
          value={text}
          placeholder={placeholder}
          autoComplete="off"
          onFocus={() => setFocused(true)}
          onChange={(e) => {
            const v = e.target.value;
            setText(v);
            onChange({ name: v });
          }}
          className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-7 text-[13px] font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#1D5FD1] focus:outline-none focus:ring-2 focus:ring-[#1D5FD1]/20"
        />
        {text && (
          <button
            type="button"
            aria-label={`Clear ${label}`}
            onClick={() => {
              setText("");
              onChange({ name: "" });
              clearResults();
            }}
            className="absolute right-1.5 flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5FD1]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {focused && results.length > 0 && (
        <ul
          role="listbox"
          aria-label={`${label} suggestions`}
          className="absolute top-full left-0 z-30 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
        >
          {results.map((item) => (
            <li key={`${item.label}-${item.lat}-${item.lng}`}>
              <button
                type="button"
                onClick={() => handleSelect(item)}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-slate-700 hover:bg-blue-50 hover:text-[#1D5FD1]"
              >
                <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="truncate font-medium">{item.label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

interface ControlBarProps {
  origin: LocationValue;
  destination: LocationValue;
  departureUtc: string;
  loadWeightLbs: number;
  intervalMiles: CheckpointInterval;
  loading: boolean;
  onOriginChange: (next: LocationValue) => void;
  onDestinationChange: (next: LocationValue) => void;
  onSwapLocations: () => void;
  onDepartureChange: (isoUtc: string) => void;
  onLoadWeightChange: (lbs: number) => void;
  onIntervalChange: (interval: CheckpointInterval) => void;
  onSubmit: () => void;
}

export function ControlBar({
  origin,
  destination,
  departureUtc,
  loadWeightLbs,
  intervalMiles,
  loading,
  onOriginChange,
  onDestinationChange,
  onSwapLocations,
  onDepartureChange,
  onLoadWeightChange,
  onIntervalChange,
  onSubmit,
}: ControlBarProps) {
  const [editingDate, setEditingDate] = useState(false);
  const [weightInput, setWeightInput] = useState(String(loadWeightLbs));

  useEffect(() => {
    setWeightInput(new Intl.NumberFormat("en-US").format(loadWeightLbs));
  }, [loadWeightLbs]);

  const intervals: CheckpointInterval[] = [10, 25, 50];

  const handleWeightBlur = () => {
    const numeric = Number(weightInput.replace(/[^0-9]/g, ""));
    const clamped = Number.isFinite(numeric)
      ? Math.min(200000, Math.max(0, numeric))
      : 42000;
    onLoadWeightChange(clamped);
    setWeightInput(new Intl.NumberFormat("en-US").format(clamped));
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className="border-b border-slate-200 bg-[#F8FAFC] px-4 py-2.5 sm:px-6"
    >
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-end gap-2.5 lg:flex-nowrap">
        {/* Origin + Swap + Destination */}
        <div className="grid w-full grid-cols-[1fr_auto_1fr] items-end gap-1.5 lg:w-[40%] lg:min-w-[380px]">
          <LocationField
            id="origin-input"
            label="Origin"
            value={origin}
            placeholder="e.g., Trenton, NJ"
            onChange={onOriginChange}
          />
          <button
            type="button"
            onClick={onSwapLocations}
            aria-label="Swap origin and destination"
            className="mb-0.5 flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5FD1]"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
          </button>
          <LocationField
            id="destination-input"
            label="Destination"
            value={destination}
            placeholder="e.g., Buffalo, NY"
            onChange={onDestinationChange}
          />
        </div>

        {/* Departure (ET) */}
        <div className="relative flex min-w-[175px] flex-1 flex-col gap-1">
          <label
            htmlFor="departure-input"
            className="text-[11px] font-medium text-slate-600"
          >
            Departure (ET)
          </label>
          {editingDate ? (
            <input
              id="departure-input"
              type="datetime-local"
              value={toEtLocalInputValue(departureUtc)}
              onChange={(e) => {
                if (e.target.value) {
                  onDepartureChange(etLocalInputToUtcIso(e.target.value));
                }
              }}
              onBlur={() => setEditingDate(false)}
              autoFocus
              className="h-9 w-full rounded-lg border border-[#1D5FD1] bg-white px-2.5 text-[12.5px] font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1D5FD1]/20"
            />
          ) : (
            <button
              id="departure-input"
              type="button"
              onClick={() => setEditingDate(true)}
              className="flex h-9 w-full items-center gap-2 rounded-lg border border-slate-300 bg-white px-2.5 text-left text-[13px] font-medium text-slate-900 hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5FD1]"
            >
              <Calendar className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
              <span className="truncate tabular-nums">
                {formatEtMonthDayTime(departureUtc)} ET
              </span>
            </button>
          )}
        </div>

        {/* Payload */}
        <div className="flex w-[156px] shrink-0 flex-col gap-1">
          <div className="flex items-center justify-between gap-1">
            <label
              htmlFor="payload-input"
              className="text-[11px] font-medium text-slate-600"
            >
              Payload
            </label>
            {loadWeightLbs > 40000 ? (
              <span
                title="Load rule active: 35–44 mph wind elevates to Severe; 45–54 mph elevates to No Travel"
                className="rounded bg-amber-100 px-1.5 py-0.5 text-[9.5px] font-semibold text-amber-800"
              >
                &gt;40k rule
              </span>
            ) : loadWeightLbs > 30000 ? (
              <span
                title="Load rule active: 45–54 mph wind elevates to No Travel"
                className="rounded bg-amber-100 px-1.5 py-0.5 text-[9.5px] font-semibold text-amber-800"
              >
                &gt;30k rule
              </span>
            ) : null}
          </div>
          <div className="relative flex items-center">
            <Truck
              className="pointer-events-none absolute left-2.5 h-4 w-4 text-slate-500"
              aria-hidden="true"
            />
            <input
              id="payload-input"
              type="text"
              inputMode="numeric"
              value={weightInput}
              onFocus={() => setWeightInput(String(loadWeightLbs))}
              onChange={(e) => setWeightInput(e.target.value)}
              onBlur={handleWeightBlur}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  handleWeightBlur();
                }
              }}
              className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-7 text-[13px] font-medium text-slate-900 tabular-nums focus:border-[#1D5FD1] focus:outline-none focus:ring-2 focus:ring-[#1D5FD1]/20"
            />
            <span className="pointer-events-none absolute right-2.5 text-xs font-medium text-slate-500">
              lb
            </span>
          </div>
        </div>

        {/* Checkpoint interval segmented control */}
        <div className="flex shrink-0 flex-col gap-1">
          <span className="text-[11px] font-medium text-slate-600">
            Checkpoint every
          </span>
          <div
            role="group"
            aria-label="Checkpoint sampling interval"
            className="inline-flex h-9 overflow-hidden rounded-lg border border-slate-300 bg-white"
          >
            {intervals.map((val, idx) => {
              const active = intervalMiles === val;
              return (
                <button
                  key={val}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onIntervalChange(val)}
                  className={`px-3 text-[13px] font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1D5FD1] ${
                    idx > 0 ? "border-l border-slate-200" : ""
                  } ${
                    active
                      ? "bg-[#1D5FD1] text-white"
                      : "bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {val} mi
                </button>
              );
            })}
          </div>
        </div>

        {/* Calculate Routes button */}
        <button
          type="submit"
          disabled={loading || !origin.name.trim() || !destination.name.trim()}
          className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#1D5FD1] px-4 text-[13px] font-semibold text-white shadow-xs transition-colors hover:bg-[#174EB0] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5FD1] focus-visible:ring-offset-1"
        >
          <RouteIcon className="h-4 w-4" aria-hidden="true" />
          <span>{loading ? "Calculating..." : "Calculate Routes"}</span>
        </button>
      </div>
    </form>
  );
}
