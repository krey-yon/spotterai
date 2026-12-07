import { Loader2 } from "lucide-react";

export function RouteComparisonSkeleton() {
  return (
    <section
      role="status"
      aria-live="polite"
      aria-label="Loading routes"
      className="dashboard-panel comparison-panel overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-slate-50/75 px-3.5 py-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div className="rw-skeleton t-skel h-8 w-8 shrink-0 rounded-lg" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="rw-skeleton t-skel h-4 w-52 max-w-full rounded" />
            <div className="rw-skeleton t-skel h-3 w-40 max-w-full rounded" />
          </div>
        </div>
        <div className="rw-skeleton t-skel h-7 w-32 shrink-0 rounded-lg" />
      </div>

      <div className="overflow-x-auto">
        <table className="dashboard-table comparison-table" aria-hidden="true">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-400">
              <th scope="col" className="w-7 py-2 pl-4 pr-1.5">#</th>
              <th scope="col" className="px-1.5 py-2">Route</th>
              <th scope="col" className="text-right">Distance</th>
              <th scope="col" className="px-1.5 py-2 text-right">Severe</th>
              <th scope="col" className="px-1.5 py-2 text-right">High</th>
              <th scope="col" className="py-2 pl-1.5 pr-4 text-right">Arrival</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {[0, 1, 2].map((idx) => (
              <tr key={idx}>
                <td className="py-2.5 pl-4 pr-1.5">
                  <div className="rw-skeleton t-skel h-3.5 w-3.5 rounded-full" />
                </td>
                <td className="px-1.5 py-2.5">
                  <div className="flex items-center gap-2">
                    <div className="rw-skeleton t-skel h-5 w-8 rounded-[5px]" />
                    <div className="rw-skeleton t-skel h-3.5 w-24 rounded" />
                  </div>
                </td>
                <td className="text-right">
                  <div className="rw-skeleton t-skel ml-auto h-3.5 w-12 rounded" />
                </td>
                <td className="px-1.5 py-2.5 text-right">
                  <div className="rw-skeleton t-skel ml-auto h-3.5 w-10 rounded" />
                </td>
                <td className="px-1.5 py-2.5 text-right">
                  <div className="rw-skeleton t-skel ml-auto h-3.5 w-10 rounded" />
                </td>
                <td className="py-2.5 pl-1.5 pr-4 text-right">
                  <div className="rw-skeleton t-skel ml-auto h-3.5 w-24 rounded" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function CheckpointDetailSkeleton() {
  return (
    <section
      role="status"
      aria-live="polite"
      aria-label="Loading checkpoints"
      className="dashboard-panel checkpoint-panel overflow-hidden"
      data-expanded="false"
      data-collapsed="false"
    >
      <div className="border-b border-slate-200 px-3 py-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="rw-skeleton t-skel h-5 w-8 rounded-[5px]" />
            <div className="rw-skeleton t-skel h-4 w-36 rounded" />
          </div>
          <div className="rw-skeleton t-skel h-5 w-14 rounded-md" />
        </div>
        <div className="rw-skeleton t-skel mt-1.5 h-3 w-64 max-w-full rounded" />
      </div>

      <div className="checkpoint-scroll overflow-hidden">
        <table className="dashboard-table checkpoint-table" aria-hidden="true">
          <thead className="bg-slate-50/95">
            <tr className="border-b border-slate-200 text-xs font-semibold text-slate-400">
              <th scope="col" className="w-8 py-2 pl-4 pr-1.5">#</th>
              <th scope="col" className="px-1.5 py-2">Checkpoint</th>
              <th scope="col" className="px-1.5 py-2">ETA (ET)</th>
              <th scope="col">Weather</th>
              <th scope="col">Risk</th>
              <th scope="col">Data</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {Array.from({ length: 10 }, (_, idx) => (
              <tr key={idx}>
                <td className="py-2 text-center">
                  <div className="rw-skeleton t-skel mx-auto h-3 w-4 rounded" />
                </td>
                <td className="py-2">
                  <div className="rw-skeleton t-skel h-3.5 w-36 rounded" />
                </td>
                <td className="px-1.5 py-2">
                  <div className="rw-skeleton t-skel h-3 w-12 rounded" />
                </td>
                <td className="py-2">
                  <div className="rw-skeleton t-skel h-3.5 w-20 rounded" />
                </td>
                <td className="py-2">
                  <div className="rw-skeleton t-skel h-3 w-16 rounded" />
                </td>
                <td className="py-2">
                  <div className="rw-skeleton t-skel h-4 w-10 rounded" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function MapLoadingOverlay() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading map routes and weather"
      className="pointer-events-auto absolute inset-0 z-20 flex items-center justify-center rounded-[var(--rw-radius)] bg-white/45 backdrop-blur-[1.5px] transition-opacity"
    >
      <div className="inline-flex items-center gap-2 rounded-full border border-slate-200/90 bg-white/95 px-4 py-2 text-xs font-semibold text-slate-800 shadow-lg">
        <Loader2 className="h-4 w-4 animate-spin text-[#1D5FD1]" aria-hidden="true" />
        <span>Loading routes &amp; weather...</span>
      </div>
    </div>
  );
}
