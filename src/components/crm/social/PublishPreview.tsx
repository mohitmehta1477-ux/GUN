import { useState } from "react";
import { socialFileUrl } from "./shared";
export function PublishPreview({
  items,
  text,
  video,
}: {
  items: { id: string; mime: string; name: string }[];
  text: string;
  video: undefined | { title: string; description: string; tags: number; cover: boolean };
}) {
  const [open, set] = useState(false);
  const [index, select] = useState(0);
  const i = Math.min(index, items.length - 1);
  const item = items[i];
  return (
    <>
      {video && (
        <div className="rounded-lg bg-card p-2 text-xs">
          <strong>YouTube checklist · optional</strong>
          <ul className="grid grid-cols-2 gap-1 py-1">
            {[
              [video.title.trim(), "Custom title"],
              [video.description.trim(), "Description"],
              [video.tags, video.tags + " tags"],
              [video.cover, "Custom thumbnail"],
            ].map(([ok, name]) => (
              <li key={String(name)}>
                {ok ? "✓" : "○"} {name}
              </li>
            ))}
          </ul>
        </div>
      )}
      <details onToggle={(e) => set(e.currentTarget.open)}>
        <summary className="cursor-pointer">Preview media · mobile layout</summary>
        {open && (
          <article className="mx-auto my-2 w-full max-w-xs overflow-hidden rounded-2xl border bg-card">
            {item &&
              (item.mime.startsWith("video/") ? (
                <video
                  controls
                  playsInline
                  preload="metadata"
                  className="max-h-96 w-full"
                  key={item.id}
                  src={socialFileUrl(item.id)}
                />
              ) : (
                <img
                  alt={item.name}
                  className="max-h-96 w-full object-contain"
                  src={socialFileUrl(item.id)}
                />
              ))}
            {items.length > 1 && (
              <div className="flex items-center justify-between border-y px-2">
                <button
                  type="button"
                  className="size-11"
                  disabled={!i}
                  aria-label="Previous card"
                  onClick={() => select(i - 1)}
                >
                  ←
                </button>
                {i + 1} / {items.length}
                <button
                  type="button"
                  className="size-11"
                  disabled={i === items.length - 1}
                  aria-label="Next card"
                  onClick={() => select(i + 1)}
                >
                  →
                </button>
              </div>
            )}
            {video && <strong className="block p-2">{video.title || "Task title"}</strong>}
            {text && <p className="whitespace-pre-wrap p-2">{text}</p>}
          </article>
        )}
      </details>
    </>
  );
}
