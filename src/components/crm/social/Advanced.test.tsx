import { cleanup, fireEvent, screen, render } from "@testing-library/react";
import { it, expect, afterEach } from "vitest";
import { reportCsv, ReportGrid } from "./ReportGrid";
import { batchWarnings } from "./batch-check";
afterEach(cleanup);
it("keeps report filters, numeric sorting and pages consistent", () => {
  render(
    <ReportGrid
      title="Sales"
      expanded
      rows={Array.from({ length: 27 }, (_, i) => ({ name: "Visit " + i, amount: String(i) }))}
    />,
  );
  expect(screen.queryByText("Visit 25")).toBeNull();
  fireEvent.click(screen.getByText("Next"));
  expect(screen.getByText("Visit 25")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Visit 2" } });
  expect(screen.getByText("Export CSV (8)")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /amount/i }));
  expect(screen.getAllByRole("row")[1]).toHaveTextContent("Visit 2");
  fireEvent.click(screen.getByRole("button", { name: /amount/i }));
  expect(screen.getAllByRole("row")[1]).toHaveTextContent("Visit 26");
});
it("keeps CSV text inert and preserves negative numbers, Hindi and quotes", () => {
  expect(reportCsv(["title", "amount"], [{ title: ' =SUM("घर")', amount: -5 }])).toContain(
    `"' =SUM(""घर"")","-5"`,
  );
});
it("flags repeated account slots across timezones but keeps platforms independent", () => {
  const a = {
    id: "1",
    platform: "instagram",
    account: "100",
    runAt: "2030-01-01T12:00:00Z",
    caption: "Tour",
  };
  const b = { ...a, id: "2", runAt: "2030-01-01T17:30:20+05:30", caption: "  tour  " };
  expect(batchWarnings([a, b])).toHaveLength(2);
  expect(batchWarnings([a, { ...b, account: "2" }, { ...b, platform: "facebook" }])).toHaveLength(
    0,
  );
});
import { CardOrder, firstCard } from "./CardOrder";
it("moves the second photo to the cover without dropping the first", () => {
  let output: string[] = [];
  render(
    <CardOrder
      ids={["a", "b", "c"]}
      files={[]}
      change={(ids) => {
        output = ids;
      }}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Move card 2 earlier" }));
  expect(output).toEqual(["b", "a", "c"]);
  expect(firstCard(["a", "b", "c"], "c")).toEqual(["c", "b", "a"]);
});

import { vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { VideoSettings } from "./VideoSettings";
it("clears the vidIQ input immediately and never stores the key in query state", async () => {
  const qc = new QueryClient();
  const key = "private-test-key";
  const fetcher = vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
    if (typeof init?.body !== "string") throw Error("Missing JSON");
    const data = JSON.parse(init.body).data;
    const saved = data.config.action === "save";
    return Response.json({
      ready: true,
      configured: saved,
      source: saved ? "CRM" : "Not configured",
      tools: ["keywords"],
    });
  });
  try {
    render(
      <QueryClientProvider client={qc}>
        <VideoSettings />
      </QueryClientProvider>,
    );
    await screen.findByText("Not configured");
    const input: HTMLInputElement = screen.getByLabelText("New API key");
    fireEvent.change(input, { target: { value: key } });
    fireEvent.click(screen.getByRole("button", { name: "Test & save" }));
    expect(input.value).toBe("");
    await screen.findByText(/Verified and saved/);
    const body = fetcher.mock.calls.at(-1)?.[1]?.body;
    if (typeof body !== "string") throw Error("Missing request");
    expect(JSON.parse(body).data).toEqual({
      op: "vidiqSettings",
      config: { action: "save", key },
    });
    expect(JSON.stringify(qc.getQueriesData({}))).not.toContain(key);
  } finally {
    fetcher.mockRestore();
    qc.clear();
  }
});
it("drags a carousel cover to the last position", () => {
  let output: string[] = [];
  render(
    <CardOrder
      ids={["a", "b", "c"]}
      files={[]}
      change={(ids) => {
        output = ids;
      }}
    />,
  );
  const items = screen.getAllByRole("listitem");
  const dataTransfer = { getData: () => "a" };
  fireEvent.drop(items[2]!, { dataTransfer });
  expect(output).toEqual(["b", "c", "a"]);
});
