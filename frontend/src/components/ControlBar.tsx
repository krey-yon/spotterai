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

const MAX_PAYLOAD_LBS = 200000;

interface LocationInputProps {
  id: string;
  label: string;
  value: LocationValue;
  placeholder: string;
  error?: string;
  onChange: (next: LocationValue) => void;
}

function LocationField({
  id,
  label,
  value,
  placeholder,
  error,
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
      <label htmlFor={id} className="text-xs font-semibold text-slate-700">
        {label}
      </label>
      <div className="relative flex items-center">
        <MapPin
          className="pointer-events-none absolute left-2.5 h-4 w-4 text-slate-600"
          aria-hidden="true"
        />
        <input
          id={id}
          type="text"
          value={text}
          placeholder={placeholder}
          autoComplete="off"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          onFocus={() => setFocused(true)}
          onChange={(e) => {
            const v = e.target.value;
            setText(v);
            onChange({ name: v });
          }}
          className={`h-9 w-full rounded-lg border bg-white pl-8 pr-7 text-[13px] font-medium text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 ${
            error
              ? "border-red-500 focus:border-red-600 focus:ring-red-200"
              : "border-slate-300 focus:border-[#1D5FD1] focus:ring-[#1D5FD1]/20"
          }`}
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
            className="absolute right-1.5 flex h-6 w-6 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5FD1]"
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
                <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-500" />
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
  const [weightFocused, setWeightFocused] = useState(false);
  const [weightDigits, setWeightDigits] = useState(String(loadWeightLbs));
  const [submittedErrors, setSubmittedErrors] = useState<{
    origin?: string;
    destination?: string;
  }>({});

  useEffect(() => {
    if (!weightFocused) {
      setWeightDigits(String(loadWeightLbs));
    }
  }, [loadWeightLbs, weightFocused]);

  const numericWeight = weightDigits ? Number(weightDigits) : 0;
  const weightError =
    weightDigits.length === 0
      ? "Enter payload weight"
      : numericWeight > MAX_PAYLOAD_LBS
        ? "Max 200,000 lb"
        : undefined;

  const originError =
    submittedErrors.origin && !origin.name.trim() ? submittedErrors.origin : undefined;
  const destError =
    submittedErrors.destination && !destination.name.trim()
      ? submittedErrors.destination
      : undefined;

  const intervals: CheckpointInterval[] = [10, 25, 50];

  const handleWeightChange = (raw: string) => {
    const digitsOnly = raw.replace(/[^0-9]/g, "");
    setWeightDigits(digitsOnly);
    if (digitsOnly.length > 0) {
      const val = Number(digitsOnly);
      if (Number.isFinite(val) && val <= MAX_PAYLOAD_LBS) {
        onLoadWeightChange(val);
      }
    }
  };

  const handleWeightBlur = () => {
    setWeightFocused(false);
    if (weightDigits.length > 0) {
      const val = Number(weightDigits);
      if (Number.isFinite(val) && val <= MAX_PAYLOAD_LBS) {
        onLoadWeightChange(val);
      }
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: { origin?: string; destination?: string } = {};
    if (!origin.name.trim()) nextErrors.origin = "Enter an origin";
    if (!destination.name.trim()) nextErrors.destination = "Enter a destination";

    if (nextErrors.origin || nextErrors.destination || weightError) {
      setSubmittedErrors(nextErrors);
      return;
    }

    setSubmittedErrors({});
    onSubmit();
  };

  const displayWeightValue = weightFocused
    ? weightDigits
    : weightError
      ? weightDigits
      : new Intl.NumberFormat("en-US").format(loadWeightLbs);

  const activeWeightForRule = Number.isFinite(numericWeight) ? numericWeight : loadWeightLbs;

  return (
    <form
      onSubmit={handleFormSubmit}
      noValidate
      className="border-b border-slate-200 bg-[#F8FAFC] px-4 py-2.5 sm:px-6"
    >
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-end gap-2.5 lg:flex-nowrap">
        {/* Origin + Swap + Destination */}
        <div className="grid w-full grid-cols-[1fr_auto_1fr] items-end gap-1.5 lg:w-[39%] lg:min-w-[370px]">
          <LocationField
            id="origin-input"
            label="Origin"
            value={origin}
            placeholder="e.g., Trenton, NJ"
            error={originError}
            onChange={(next) => {
              onOriginChange(next);
              if (next.name.trim() && submittedErrors.origin) {
                setSubmittedErrors((prev) => ({ ...prev, origin: undefined }));
              }
            }}
          />
          <button
            type="button"
            onClick={onSwapLocations}
            title="Swap origin and destination"
            aria-label="Swap origin and destination"
            className="mb-0.5 flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5FD1]"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
          </button>
          <LocationField
            id="destination-input"
            label="Destination"
            value={destination}
            placeholder="e.g., Buffalo, NY"
            error={destError}
            onChange={(next) => {
              onDestinationChange(next);
              if (next.name.trim() && submittedErrors.destination) {
                setSubmittedErrors((prev) => ({ ...prev, destination: undefined }));
              }
            }}
          />
        </div>

        {/* Departure (ET) */}
        <div className="relative flex min-w-[175px] flex-1 flex-col gap-1">
          <label
            htmlFor="departure-input"
            className="text-xs font-semibold text-slate-700"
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
              title="Select departure date and time (Eastern Time)"
              onClick={() => setEditingDate(true)}
              className="flex h-9 w-full items-center gap-2 rounded-lg border border-slate-300 bg-white px-2.5 text-left text-[13px] font-medium text-slate-900 hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5FD1]"
            >
              <Calendar className="h-4 w-4 shrink-0 text-slate-600" aria-hidden="true" />
              <span className="truncate tabular-nums">
                {formatEtMonthDayTime(departureUtc)} ET
              </span>
            </button>
          )}
        </div>

        {/* Payload */}
        <div className="flex w-[166px] shrink-0 flex-col gap-1">
          <div className="flex items-center justify-between gap-1">
            <label
              htmlFor="payload-input"
              className="text-xs font-semibold text-slate-700"
            >
              Payload
            </label>
            {activeWeightForRule > 40000 && activeWeightForRule <= MAX_PAYLOAD_LBS ? (
              <span
                title="Load rule active: 35–44 mph wind elevates to Severe; 45–54 mph elevates to No Travel"
                className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-900"
              >
                &gt;40k rule
              </span>
            ) : activeWeightForRule > 30000 && activeWeightForRule <= MAX_PAYLOAD_LBS ? (
              <span
                title="Load rule active: 45–54 mph wind elevates to No Travel"
                className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-900"
              >
                &gt;30k rule
              </span>
            ) : null}
          </div>
          <div className="relative flex items-center">
            <Truck
              className="pointer-events-none absolute left-2.5 h-4 w-4 text-slate-600"
              aria-hidden="true"
            />
            <input
              id="payload-input"
              type="text"
              inputMode="numeric"
              aria-invalid={Boolean(weightError)}
              aria-describedby={weightError ? "payload-error" : undefined}
              value={displayWeightValue}
              onFocus={() => setWeightFocused(true)}
              onChange={(e) => handleWeightChange(e.target.value)}
              onBlur={handleWeightBlur}
              className={`h-9 w-full rounded-lg border bg-white pl-8 pr-7 text-[13px] font-medium text-slate-900 tabular-nums focus:outline-none focus:ring-2 ${
                weightError
                  ? "border-red-500 focus:border-red-600 focus:ring-red-200"
                  : "border-slate-300 focus:border-[#1D5FD1] focus:ring-[#1D5FD1]/20"
              }`}
            />
            <span className="pointer-events-none absolute right-2.5 text-xs font-medium text-slate-600">
              lb
            </span>
          </div>
        </div>

        {/* Checkpoint interval segmented control */}
        <div className="flex shrink-0 flex-col gap-1">
          <span className="text-xs font-semibold text-slate-700">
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

        {/* Calculate Routes button (never silently disabled on missing inputs) */}
        <button
          type="submit"
          disabled={loading}
          className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#1D5FD1] px-4 text-[13px] font-semibold text-white shadow-xs transition-colors hover:bg-[#174EB0] disabled:cursor-wait disabled:bg-slate-600 disabled:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5FD1] focus-visible:ring-offset-1"
        >
          <RouteIcon className="h-4 w-4" aria-hidden="true" />
          <span>{loading ? "Calculating..." : "Calculate Routes"}</span>
        </button>
      </div>

      {/* Inline validation error strip so the input row alignment never shifts */}
      {(originError || destError || weightError) && (
        <div
          role="alert"
          className="mx-auto mt-1.5 flex max-w-[1440px] flex-wrap items-center gap-4 text-xs font-semibold text-red-700"
        >
          {originError && <span id="origin-input-error">{originError}</span>}
          {destError && <span id="destination-input-error">{destError}</span>}
          {weightError && <span id="payload-error">{weightError}</span>}
        </div>
      )}
    </form>
  );
}
