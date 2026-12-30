import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/crm/db";
import { isHostingerBackend } from "@/lib/crm/backend";
import { reviewTargets, personalReviews } from "@/lib/crm/adapter.hostinger";
import { monthLabel, type PerformanceReview } from "@/lib/crm/hrms";
import { card, field, useEmployees, nameOf } from "./shared";

const areas = ["Work quality", "Timeliness", "Teamwork", "Ownership"];
const labels = [
  "",
  "Needs support",
  "Developing",
  "Meets expectations",
  "Exceeds expectations",
  "Outstanding",
];
function decode(text: string) {
  const match = /^Monthly scores \[([1-5],[1-5],[1-5],[1-5])\]\n/.exec(text);
  return {
    scores: match?.[1]?.split(",").map(Number) ?? [0, 0, 0, 0],
    note: match ? text.slice(match[0].length) : text,
  };
}
function ReviewDetails({ row }: { row: PerformanceReview }) {
  const { scores, note } = decode(row.comments ?? "");
  return (
    <div className="mt-3 grid gap-3 break-words text-sm">
      <strong className="text-xl text-primary">
        {row.rating} / {row.rating > 5 ? 10 : 5}
      </strong>
      {scores[0] !== 0 && (
        <div className="grid gap-2 sm:grid-cols-2">
          {areas.map((a, i) => (
            <p className="rounded-lg bg-muted p-3" key={a}>
              {a} · {scores[i]}/5
            </p>
          ))}
        </div>
      )}
      {row.goals_met != null && <p>Goals met · {row.goals_met}%</p>}
      {[
        ["Strengths", row.strengths],
        ["Areas to improve", row.improvements],
        ["Feedback & next month goals", note],
      ].map(([k, v]) =>
        v ? (
          <div key={k}>
            <b>{k}</b>
            <p className="whitespace-pre-wrap">{v}</p>
          </div>
        ) : null,
      )}
    </div>
  );
}
function Editor({
  period,
  userId,
  old,
  name,
}: {
  period: string;
  userId: string;
  old: PerformanceReview | undefined;
  name: string;
}) {
  const qc = useQueryClient();
  const saved = decode(old?.comments ?? "");
  const [scores, rate] = useState(saved.scores);
  const [goals, target] = useState(String(old?.goals_met ?? ""));
  const [strengths, good] = useState(old?.strengths ?? "");
  const [improvements, improve] = useState(old?.improvements ?? "");
  const [note, write] = useState(saved.note);
  const [preview, show] = useState(false);
  const rating = Math.round((scores.reduce((a, b) => a + b, 0) / 4) * 10) / 10;
  const input = {
    user_id: userId,
    period_month: period,
    rating,
    goals_met: goals ? Number(goals) : null,
    strengths: strengths.trim() || null,
    improvements: improvements.trim() || null,
    comments: "Monthly scores [" + scores.join(",") + "]\n" + note.trim(),
  };
  const save = useMutation({
    mutationFn: () => db.saveReview(input),
    onSuccess: async () => {
      await Promise.all(
        ["reviews", "personal-reviews"].map((key) => qc.invalidateQueries({ queryKey: [key] })),
      );
      toast.success("Review published in My HR");
      show(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <fieldset disabled={save.isPending} className="mt-4 grid min-w-0 gap-4">
      <p className="text-sm">
        {name} · {monthLabel(period)} · {old ? "Editing published review" : "New review"}
      </p>
      {preview ? (
        <>
          <ReviewDetails row={{ ...input, id: "", reviewer_id: null }} />
          <p>
            Publishing will {old ? "replace this month’s review and " : ""}notify {name}.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => show(false)}>
              Back to edit
            </Button>
            <Button onClick={() => save.mutate()}>Publish review</Button>
          </div>
        </>
      ) : (
        <>
          <div className="grid gap-3 lg:grid-cols-2">
            {areas.map((area, i) => (
              <div key={area} className="rounded-xl border p-3">
                <b>{area}</b>
                <div className="my-2 flex flex-wrap gap-1">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <button
                      key={value}
                      type="button"
                      aria-label={area + " " + value + " of 5"}
                      aria-pressed={scores[i] === value}
                      className={
                        "size-10 rounded-lg border font-semibold " +
                        (scores[i] === value ? "bg-primary text-primary-foreground" : "bg-card")
                      }
                      onClick={() => rate(scores.map((s, n) => (n === i ? value : s)))}
                    >
                      {value}
                    </button>
                  ))}
                </div>
                <small>{labels[scores[i] ?? 0] || "Choose a score"}</small>
              </div>
            ))}
          </div>
          <b>{scores.includes(0) ? "Rate all four areas" : "Average · " + rating + " / 5"}</b>
          <label>
            Goals met (%)
            <input
              className={field}
              type="number"
              min="0"
              max="100"
              value={goals}
              onChange={(e) => target(e.target.value)}
            />
          </label>
          <label>
            Strengths
            <textarea
              className={field + " h-24 py-2"}
              maxLength={4000}
              value={strengths}
              onChange={(e) => good(e.target.value)}
            />
          </label>
          <label>
            Areas to improve
            <textarea
              className={field + " h-24 py-2"}
              maxLength={4000}
              value={improvements}
              onChange={(e) => improve(e.target.value)}
            />
          </label>
          <label>
            Feedback & next month goals
            <textarea
              className={field + " h-24 py-2"}
              maxLength={3950}
              value={note}
              onChange={(e) => write(e.target.value)}
            />
          </label>
          {Number(goals) < 0 || Number(goals) > 100 ? (
            <p role="alert">Goals must be between 0 and 100.</p>
          ) : (
            <Button disabled={scores.includes(0)} onClick={() => show(true)}>
              Preview monthly review
            </Button>
          )}
        </>
      )}
    </fieldset>
  );
}
export function ReviewTab({
  manage,
  period,
  meId,
  compact = false,
}: {
  manage: boolean;
  period: string;
  meId: string;
  compact?: boolean;
}) {
  const employees = useEmployees();
  const [user, choose] = useState("");
  const scope = useQuery({
    queryKey: ["review-targets", meId, period],
    queryFn: () => reviewTargets(period),
    enabled: manage && isHostingerBackend,
  });
  const reviews = useQuery({
    queryKey: manage ? ["reviews", period] : ["personal-reviews", meId, period],
    queryFn: () =>
      !manage && isHostingerBackend ? personalReviews(period) : db.listReviews(period),
    refetchInterval: manage ? false : 60000,
  });
  if (reviews.error || employees.error || (manage && scope.error))
    return <p role="alert">Could not load monthly reviews. Refresh and try again.</p>;
  const allowed = new Set(scope.data ?? []);
  const people = (employees.data ?? []).filter(
    (e) =>
      e.id !== meId &&
      e.is_active &&
      e.roles.some((r) => r !== "customer" && r !== "vendor") &&
      (!isHostingerBackend || scope.data === null || allowed.has(e.id)),
  );
  const selected = people.find((e) => e.id === user);
  const rows = (reviews.data ?? []).filter((r) =>
    manage ? r.user_id !== meId : r.user_id === meId,
  );
  const done = new Map(rows.map((r) => [r.user_id, r]));
  if (manage && compact && !people.length) return null;
  return (
    <section className={card + " mt-4 min-w-0"}>
      <h2 className="text-section">Monthly review · {monthLabel(period)}</h2>
      {reviews.isPending ? (
        <p>Loading…</p>
      ) : manage ? (
        <>
          {people.length > 0 && (
            <>
              <p className="my-3 text-sm">
                {people.filter((e) => done.has(e.id)).length} of {people.length} published
              </p>
              <label>
                Employee
                <select className={field} value={user} onChange={(e) => choose(e.target.value)}>
                  <option value="">Choose an employee</option>
                  {people.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.full_name || e.email} · {done.has(e.id) ? "Reviewed" : "Pending"}
                    </option>
                  ))}
                </select>
              </label>
              {selected && (
                <Editor
                  key={user + period}
                  period={period}
                  userId={user}
                  old={done.get(user)}
                  name={selected.full_name || selected.email || "Employee"}
                />
              )}
            </>
          )}
          {!compact &&
            rows.map((row) => (
              <details className="mt-3 rounded-lg border p-3" key={row.id}>
                <summary className="cursor-pointer">
                  {nameOf(employees.data, row.user_id)} · {row.rating}/{row.rating > 5 ? 10 : 5}
                </summary>
                <ReviewDetails row={row} />
              </details>
            ))}
        </>
      ) : rows.length ? (
        rows.map((row) => (
          <div key={row.id}>
            <p className="mt-2 text-sm">Reviewed by {nameOf(employees.data, row.reviewer_id)}</p>
            <ReviewDetails row={row} />
          </div>
        ))
      ) : (
        <p className="mt-3">No review published for this month.</p>
      )}
    </section>
  );
}
