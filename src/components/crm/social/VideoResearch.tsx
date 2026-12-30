import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { socialRequest } from "@/lib/crm/social";
import { Button } from "@/components/ui/button";
import type { PostDraft } from "./post-formats";
export function VideoResearch({
  taskId,
  draft,
  change,
}: {
  taskId: string;
  draft: PostDraft;
  change: (patch: Partial<PostDraft>) => void;
}) {
  const [topic, setTopic] = useState<string>();
  const [pick, select] = useState("");
  const text = (topic ?? draft.title).trim();
  const query = useMutation({
    retry: false,
    mutationFn: (kind: string) =>
      socialRequest<{ output?: string; problem?: string }>("social-studio", {
        op: "vidiq",
        kind,
        id: taskId,
        text,
      }),
  });
  return (
    <details className="rounded-xl border p-3 text-sm">
      <summary className="cursor-pointer font-semibold">
        vidIQ · YouTube keywords & AI titles
      </summary>
      <div className="mt-3 grid min-w-0 gap-3">
        <label>
          Topic, title or YouTube channel ID sent to vidIQ
          <textarea
            className="block w-full rounded-lg border bg-background p-2"
            maxLength={250}
            value={topic ?? draft.title}
            onChange={(e) => setTopic(e.target.value)}
            disabled={query.isPending}
          />
        </label>
        <p>
          Each request may use vidIQ credits. Only the text above is shared. No video upload or
          automatic publishing. Use a channel ID for channel stats. Available tools depend on your
          connection.
        </p>
        <div className="flex flex-wrap gap-2">
          {[
            ["keywords", "Research keywords"],
            ["titles", "Suggest titles"],
            ["score", "Score title"],
            ["trends", "Trending videos"],
            ["channel", "Channel stats"],
          ].map(([kind, label]) => (
            <Button
              type="button"
              variant="outline"
              key={kind}
              disabled={text.length < 2 || query.isPending}
              onClick={() => {
                select("");
                query.mutate(kind ?? "");
              }}
            >
              {label}
            </Button>
          ))}
        </div>
        {query.isPending && <p role="status">Waiting for vidIQ…</p>}
        {(query.error || query.data?.problem) && (
          <p role="alert">{query.data?.problem || query.error?.message}</p>
        )}
        {query.data?.output && (
          <>
            <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-muted p-3 text-xs">
              {query.data.output}
            </pre>
            <label>
              Paste your chosen title or keywords
              <input
                className="block w-full rounded-lg border bg-background p-2"
                value={pick}
                maxLength={450}
                onChange={(e) => select(e.target.value)}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                disabled={!pick.trim() || pick.trim().length > 100}
                onClick={() => change({ title: pick.trim() })}
              >
                Use as title
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={!pick.trim()}
                onClick={() =>
                  change({
                    tags: Array.from(
                      new Set(
                        (draft.tags + "," + pick)
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean),
                      ),
                    ).join(", "),
                  })
                }
              >
                Add tags
              </Button>
            </div>
          </>
        )}
        <a
          href="https://app.vidiq.com/account/settings/mcp"
          target="_blank"
          rel="noreferrer"
          className="underline"
        >
          vidIQ account settings
        </a>
      </div>
    </details>
  );
}
