"use client";

export interface PeerReviewCriterionDraft {
  id: string;
  criterion: string;
  description: string;
  maxScore: number;
}

export interface PeerReviewConfigDraft {
  enabled: boolean;
  requiredReviews: number;
  rubric: PeerReviewCriterionDraft[];
}

export const DEFAULT_PEER_REVIEW_CONFIG: PeerReviewConfigDraft = {
  enabled: false,
  requiredReviews: 2,
  rubric: [
    {
      id: "clarity",
      criterion: "Clarity & Research Question",
      description: "Is the hypothesis or research problem clearly stated and motivated?",
      maxScore: 5
    },
    {
      id: "methodology",
      criterion: "Methodology & Rigor",
      description: "Is the experimental or analytical approach sound and reproducible?",
      maxScore: 5
    },
    {
      id: "citations",
      criterion: "Citations & Literature Context",
      description: "Are claims grounded in relevant prior work with proper citations?",
      maxScore: 5
    }
  ]
};

export function PeerReviewBuilder({
  config,
  onChange
}: {
  config: PeerReviewConfigDraft;
  onChange: (next: PeerReviewConfigDraft) => void;
}) {
  function addCriterion() {
    onChange({
      ...config,
      rubric: [
        ...config.rubric,
        {
          id: `crit-${Date.now()}`,
          criterion: "",
          description: "",
          maxScore: 5
        }
      ]
    });
  }

  function updateCriterion(idx: number, patch: Partial<PeerReviewCriterionDraft>) {
    onChange({
      ...config,
      rubric: config.rubric.map((c, i) => (i === idx ? { ...c, ...patch } : c))
    });
  }

  function removeCriterion(idx: number) {
    onChange({
      ...config,
      rubric: config.rubric.filter((_, i) => i !== idx)
    });
  }

  return (
    <div className="space-y-3 rounded-lg border border-zinc-200 bg-zinc-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-zinc-900">
          <input
            type="checkbox"
            checked={config.enabled}
            onChange={(e) => onChange({ ...config, enabled: e.target.checked })}
            className="h-4 w-4 rounded border-zinc-300 accent-zinc-900"
          />
          Enable Structured Peer Review (Open edX ORA-Style)
        </label>

        {config.enabled && (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-zinc-600">Peers to review:</span>
            <input
              type="number"
              min={1}
              max={5}
              value={config.requiredReviews}
              onChange={(e) =>
                onChange({ ...config, requiredReviews: Math.max(1, Number(e.target.value) || 2) })
              }
              className="w-16 rounded border border-zinc-300 bg-white px-2 py-1 text-xs"
            />
          </div>
        )}
      </div>

      {config.enabled && (
        <div className="space-y-2.5 pt-1">
          <p className="text-[11px] text-zinc-500">
            Students submit their draft, review {config.requiredReviews} anonymized classmates using
            this rubric, and unlock assignment completion once done.
          </p>

          {config.rubric.map((crit, idx) => (
            <div
              key={crit.id}
              className="grid gap-2 rounded-md border border-zinc-200 bg-white p-2.5 sm:grid-cols-[1fr_1.4fr_80px_auto]"
            >
              <input
                value={crit.criterion}
                onChange={(e) => updateCriterion(idx, { criterion: e.target.value })}
                placeholder="Criterion (e.g. Clarity)"
                className="rounded border border-zinc-300 px-2.5 py-1 text-xs"
              />
              <input
                value={crit.description}
                onChange={(e) => updateCriterion(idx, { description: e.target.value })}
                placeholder="Short rubric description..."
                className="rounded border border-zinc-300 px-2.5 py-1 text-xs"
              />
              <input
                type="number"
                min={3}
                max={10}
                value={crit.maxScore}
                onChange={(e) =>
                  updateCriterion(idx, { maxScore: Math.max(3, Number(e.target.value) || 5) })
                }
                title="Max scale (e.g. 5)"
                className="rounded border border-zinc-300 px-2 py-1 text-xs"
              />
              <button
                type="button"
                onClick={() => removeCriterion(idx)}
                className="px-1.5 text-xs text-red-600 hover:underline"
              >
                ×
              </button>
            </div>
          ))}

          <button
            type="button"
            onClick={addCriterion}
            className="text-xs font-medium text-zinc-700 hover:underline"
          >
            + Add Rubric Criterion
          </button>
        </div>
      )}
    </div>
  );
}
