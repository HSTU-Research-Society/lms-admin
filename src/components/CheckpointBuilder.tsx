"use client";

export interface CheckpointOptionDraft {
  text: string;
  isCorrect: boolean;
  misconception?: string;
  hint?: string;
}

export interface CheckpointDraft {
  id: string;
  prompt: string;
  options: CheckpointOptionDraft[];
}

export function CheckpointBuilder({
  checkpoints,
  onChange
}: {
  checkpoints: CheckpointDraft[];
  onChange: (next: CheckpointDraft[]) => void;
}) {
  function addCheckpoint() {
    onChange([
      ...checkpoints,
      {
        id: `cp-${Date.now()}-${checkpoints.length + 1}`,
        prompt: "",
        options: [
          { text: "", isCorrect: true },
          { text: "", isCorrect: false, misconception: "", hint: "" }
        ]
      }
    ]);
  }

  function removeCheckpoint(idx: number) {
    onChange(checkpoints.filter((_, i) => i !== idx));
  }

  function updatePrompt(idx: number, prompt: string) {
    onChange(checkpoints.map((cp, i) => (i === idx ? { ...cp, prompt } : cp)));
  }

  function addOption(cpIdx: number) {
    onChange(
      checkpoints.map((cp, i) =>
        i === cpIdx
          ? {
              ...cp,
              options: [
                ...cp.options,
                { text: "", isCorrect: false, misconception: "", hint: "" }
              ]
            }
          : cp
      )
    );
  }

  function removeOption(cpIdx: number, optIdx: number) {
    onChange(
      checkpoints.map((cp, i) =>
        i === cpIdx ? { ...cp, options: cp.options.filter((_, oi) => oi !== optIdx) } : cp
      )
    );
  }

  function updateOption(
    cpIdx: number,
    optIdx: number,
    patch: Partial<CheckpointOptionDraft>
  ) {
    onChange(
      checkpoints.map((cp, i) => {
        if (i !== cpIdx) return cp;
        const nextOpts = cp.options.map((opt, oi) => {
          if (patch.isCorrect) {
            return oi === optIdx ? { ...opt, ...patch, isCorrect: true } : { ...opt, isCorrect: false };
          }
          return oi === optIdx ? { ...opt, ...patch } : opt;
        });
        return { ...cp, options: nextOpts };
      })
    );
  }

  return (
    <div className="space-y-3 rounded-lg border border-zinc-200 bg-zinc-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-zinc-900">
            Misconception Checkpoints (Oppia-Style) — {checkpoints.length}
          </p>
          <p className="text-[11px] text-zinc-500">
            Optional KaTeX micro-questions. Wrong options show tailored misconception explanations
            and hints until answered correctly.
          </p>
        </div>
        <button
          type="button"
          onClick={addCheckpoint}
          className="rounded-md border border-zinc-300 bg-white px-3 py-1 text-xs font-medium text-zinc-800 hover:bg-zinc-100"
        >
          + Add Checkpoint
        </button>
      </div>

      {checkpoints.map((cp, cpIdx) => (
        <div key={cp.id} className="space-y-3 rounded-lg border border-zinc-200 bg-white p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-semibold text-zinc-600">
              CHECKPOINT #{cpIdx + 1}
            </span>
            <button
              type="button"
              onClick={() => removeCheckpoint(cpIdx)}
              className="text-xs text-red-600 hover:underline"
            >
              Remove
            </button>
          </div>

          <textarea
            rows={2}
            value={cp.prompt}
            onChange={(e) => updatePrompt(cpIdx, e.target.value)}
            placeholder="Question prompt (supports Markdown + KaTeX, e.g. What happens to $p$-value when $n$ doubles?)"
            className="w-full rounded-md border border-zinc-300 p-2 font-mono text-xs"
          />

          <div className="space-y-2">
            {cp.options.map((opt, optIdx) => (
              <div
                key={optIdx}
                className={`space-y-2 rounded-md border p-2.5 ${
                  opt.isCorrect ? "border-emerald-300 bg-emerald-50/40" : "border-zinc-200 bg-zinc-50/50"
                }`}
              >
                <div className="flex items-center gap-2">
                  <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-[11px] font-medium text-zinc-700">
                    <input
                      type="radio"
                      name={`correct-${cp.id}`}
                      checked={opt.isCorrect}
                      onChange={() => updateOption(cpIdx, optIdx, { isCorrect: true })}
                    />
                    Correct
                  </label>
                  <input
                    value={opt.text}
                    onChange={(e) => updateOption(cpIdx, optIdx, { text: e.target.value })}
                    placeholder={`Option ${String.fromCharCode(65 + optIdx)} (Markdown + KaTeX)`}
                    className="flex-1 rounded border border-zinc-300 bg-white px-2.5 py-1 text-xs"
                  />
                  {cp.options.length > 2 && (
                    <button
                      type="button"
                      onClick={() => removeOption(cpIdx, optIdx)}
                      className="text-xs text-zinc-400 hover:text-red-600"
                    >
                      ×
                    </button>
                  )}
                </div>

                {!opt.isCorrect && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      value={opt.misconception ?? ""}
                      onChange={(e) =>
                        updateOption(cpIdx, optIdx, { misconception: e.target.value })
                      }
                      placeholder="Misconception explanation (why this choice is wrong)..."
                      className="rounded border border-zinc-300 bg-white px-2.5 py-1 text-xs"
                    />
                    <input
                      value={opt.hint ?? ""}
                      onChange={(e) => updateOption(cpIdx, optIdx, { hint: e.target.value })}
                      placeholder="Hint to nudge the student..."
                      className="rounded border border-zinc-300 bg-white px-2.5 py-1 text-xs"
                    />
                  </div>
                )}
              </div>
            ))}

            <button
              type="button"
              onClick={() => addOption(cpIdx)}
              className="text-xs font-medium text-zinc-700 hover:underline"
            >
              + Add Option
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
