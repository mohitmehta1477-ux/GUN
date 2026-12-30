import { socialFileUrl } from "./shared";

export function firstCard(ids: string[], id: string) {
  if (!id) return [];
  return [
    id,
    ...ids
      .slice(1)
      .map((old) => (old === id ? (ids[0] ?? "") : old))
      .filter(Boolean),
  ];
}
export function CardOrder({
  ids,
  files,
  change,
}: {
  ids: string[];
  files: { id: string; name: string; mime?: string }[];
  change?: (list: string[]) => void;
}) {
  if (ids.length < 2) return null;
  function move(i: number, to: number) {
    const next = ids.slice();
    next.splice(to, 0, ...next.splice(i, 1));
    change?.(next);
  }
  return (
    <div className="min-w-0 space-y-2">
      <strong className="text-sm">Carousel order · {ids.length} cards</strong>
      <ol className="grid gap-2">
        {ids.map((id, i) => {
          const file = files.find((f) => f.id === id);
          return (
            // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- drag is optional alongside keyboard-accessible move buttons
            <li
              key={id}
              draggable={!!change}
              onDragStart={(e) => e.dataTransfer.setData("application/x-ihe-card", id)}
              onDragOver={(e) => {
                if (change) e.preventDefault();
              }}
              onDrop={(e) => {
                e.preventDefault();
                const from = ids.indexOf(e.dataTransfer.getData("application/x-ihe-card"));
                if (change && from >= 0 && from !== i) move(from, i);
              }}
              className="flex min-w-0 flex-wrap items-center gap-2 rounded-xl border bg-card p-2 text-sm"
            >
              {file?.mime?.startsWith("video/") ? (
                <span>Video</span>
              ) : (
                <img
                  draggable={false}
                  loading="lazy"
                  className="size-14 rounded-lg object-cover"
                  alt={"Card " + (i + 1)}
                  src={socialFileUrl(id)}
                />
              )}
              <div className="min-w-0 flex-1 basis-24">
                <b>
                  {i + 1}
                  {!i ? " · Cover" : ""}
                </b>
                <p className="truncate text-xs">{file?.name ?? "Image"}</p>
              </div>
              {change && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={"Move card " + (i + 1) + " earlier"}
                    disabled={!i}
                    className="size-11 rounded-lg border disabled:opacity-30"
                    onClick={() => move(i, i - 1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label={"Move card " + (i + 1) + " later"}
                    disabled={i === ids.length - 1}
                    className="size-11 rounded-lg border disabled:opacity-30"
                    onClick={() => move(i, i + 1)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="h-11 rounded-lg border px-2 text-xs disabled:opacity-40"
                    disabled={!i}
                    onClick={() => move(i, 0)}
                  >
                    Make first
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
