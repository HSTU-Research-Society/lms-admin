"use client";

export interface CodeLabDraft {
  enabled: boolean;
  language: "python" | "r";
  title: string;
  instructions: string;
  starterCode: string;
  hiddenTests: string;
}

export const DEFAULT_CODE_LAB: CodeLabDraft = {
  enabled: false,
  language: "python",
  title: "",
  instructions: "",
  starterCode: "# Write your solution here\n",
  hiddenTests: "# Hidden assertions (e.g. assert result == 42)\n"
};

export function CodeLabBuilder({
  lab,
  onChange
}: {
  lab: CodeLabDraft;
  onChange: (next: CodeLabDraft) => void;
}) {
  return (
    <div className="space-y-3 rounded-lg border border-zinc-200 bg-zinc-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-zinc-900">
          <input
            type="checkbox"
            checked={lab.enabled}
            onChange={(e) => onChange({ ...lab, enabled: e.target.checked })}
            className="h-4 w-4 rounded border-zinc-300 accent-zinc-900"
          />
          Attach In-Browser Code Lab (Python Pyodide / R WebR WASM)
        </label>

        {lab.enabled && (
          <select
            value={lab.language}
            onChange={(e) => {
              const lang = e.target.value as "python" | "r";
              onChange({
                ...lab,
                language: lang,
                starterCode:
                  lab.starterCode === DEFAULT_CODE_LAB.starterCode && lang === "r"
                    ? "# Write your R solution here\n"
                    : lab.starterCode,
                hiddenTests:
                  lab.hiddenTests === DEFAULT_CODE_LAB.hiddenTests && lang === "r"
                    ? "# Hidden R assertions (e.g. stopifnot(result == 42))\n"
                    : lab.hiddenTests
              });
            }}
            className="rounded border border-zinc-300 bg-white px-2.5 py-1 text-xs text-zinc-800"
          >
            <option value="python">Python (Pyodide WASM)</option>
            <option value="r">R (WebR WASM)</option>
          </select>
        )}
      </div>

      {lab.enabled && (
        <div className="space-y-2.5 pt-1">
          <input
            value={lab.title}
            onChange={(e) => onChange({ ...lab, title: e.target.value })}
            placeholder="Lab title (e.g. Linear Regression Residuals in Python)"
            className="w-full rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs"
          />
          <textarea
            rows={2}
            value={lab.instructions}
            onChange={(e) => onChange({ ...lab, instructions: e.target.value })}
            placeholder="Lab instructions (supports Markdown + KaTeX)..."
            className="w-full rounded-md border border-zinc-300 bg-white p-2.5 font-mono text-xs"
          />
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                Starter Code (visible to student)
              </label>
              <textarea
                rows={6}
                value={lab.starterCode}
                onChange={(e) => onChange({ ...lab, starterCode: e.target.value })}
                className="w-full rounded-md border border-zinc-300 bg-white p-2.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                Hidden Test Assertions (auto-marks lab passed)
              </label>
              <textarea
                rows={6}
                value={lab.hiddenTests}
                onChange={(e) => onChange({ ...lab, hiddenTests: e.target.value })}
                placeholder={
                  lab.language === "r"
                    ? "stopifnot(exists('ans'), abs(ans - 3.5) < 1e-6)"
                    : "assert 'ans' in globals(), 'Define ans'\nassert abs(ans - 3.5) < 1e-6"
                }
                className="w-full rounded-md border border-zinc-300 bg-white p-2.5 font-mono text-xs"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
