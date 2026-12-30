import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { socialRequest } from "@/lib/crm/social";
type Result = {
  source: string;
  configured: boolean;
  ready: boolean;
  environment: boolean;
  problem?: string;
  tools?: string[];
};
const request = (action: string, key?: string) =>
  socialRequest<Result>("social-studio", {
    op: "vidiqSettings",
    config: { action, ...(key ? { key } : {}) },
  });
export function VideoSettings() {
  const input = useRef<HTMLInputElement>(null);
  const qc = useQueryClient();
  const status = useQuery({
    queryKey: ["vidiq-settings"],
    queryFn: () => request("status"),
    retry: false,
  });
  const [busy, setBusy] = useState(false);
  const [feedback, tell] = useState("");
  async function act(action: string) {
    if (busy) return;
    if (
      action === "disconnect" &&
      !window.confirm(
        "Remove the CRM key and disable vidIQ for the team, including the Hostinger fallback?",
      )
    )
      return;
    const secret = action === "save" ? input.current?.value.trim() : undefined;
    if (action === "save" && !secret) {
      tell("Paste your API key first.");
      return;
    }
    if (input.current) input.current.value = "";
    setBusy(true);
    tell("");
    try {
      await qc.cancelQueries({ queryKey: ["vidiq-settings"] });
      const res = await request(action, secret);
      if (res.problem) return tell(res.problem);
      qc.setQueryData(["vidiq-settings"], res);
      tell(
        action === "disconnect"
          ? "Disconnected."
          : (action === "test" ? "Connection verified. " : "Verified and saved. ") +
              "Available tools · " +
              res.tools?.join(", "),
      );
    } catch {
      tell("Request failed. Refresh the connection status before trying again.");
    } finally {
      setBusy(false);
    }
  }
  const data = status.data;
  return (
    <section className="grid min-w-0 gap-3 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">vidIQ · YouTube research</h2>
        <span className="rounded-full bg-muted px-3 py-1 text-sm">
          {data?.source ?? (status.isError ? "Unavailable" : "Checking…")}
        </span>
      </div>
      <p className="text-sm">
        Super Admin only. Keys are encrypted on the server. Testing checks available tools without
        generating content.
      </p>
      <a
        className="text-sm underline"
        href="https://app.vidiq.com/account/settings/mcp"
        target="_blank"
        rel="noreferrer"
      >
        Create a vidIQ API key ↗
      </a>
      {data && !data.ready && (
        <p role="alert">
          Configure SOCIAL_CREDENTIALS_KEY on the server before saving. Keep the existing key if
          other accounts are connected.
        </p>
      )}
      <fieldset disabled={busy || !data} className="grid min-w-0 gap-3">
        <label className="grid gap-1 text-sm">
          New API key
          <input
            ref={input}
            type="password"
            autoComplete="new-password"
            spellCheck={false}
            maxLength={2048}
            disabled={!data?.ready}
            placeholder={data?.configured ? "Enter a new key to replace" : "Paste key here"}
            className="h-11 w-full rounded-lg border bg-background px-3"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={!data?.ready} onClick={() => act("save")}>
            Test & save
          </Button>
          {data?.configured && (
            <Button type="button" variant="outline" onClick={() => act("test")}>
              Test connection
            </Button>
          )}
          {data?.environment && data.source !== "Hostinger" && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                if (window.confirm("Replace the CRM setting with the Hostinger key?"))
                  void act("environment");
              }}
            >
              Use Hostinger key
            </Button>
          )}
          {(data?.configured || data?.source === "Saved key unavailable") && (
            <Button type="button" variant="outline" onClick={() => act("disconnect")}>
              Disconnect
            </Button>
          )}
        </div>
      </fieldset>
      <p role="status" className="text-sm">
        {busy ? "Checking…" : feedback}
      </p>
    </section>
  );
}
