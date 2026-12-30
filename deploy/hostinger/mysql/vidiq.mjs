// A fresh session per request keeps provider results out of shared CRM caches.
const methods = {
  keywords: ["keyword_research"],
  trends: ["trending_videos"],
  channel: ["channel_stats"],
  titles: ["generate_titles", "generate_video_titles"],
  score: ["score_title", "score_titles", "title_score", "score_video_title"],
};
const pending = new Set();
function argsFor(schema, text) {
  const args = {};
  const fields = schema?.properties ?? {};
  const names = [
    "query",
    "channel_id",
    "channelId",
    "channel",
    "handle",
    "channel_handle",
    "channel_url",
    "channelUrl",
    "search_query",
    "niche",
    "keyword",
    "keywords",
    "topic",
    "video_topic",
    "videoTopic",
    "video_idea",
    "videoIdea",
    "idea",
    "title",
    "titles",
    "video_title",
    "videoTitle",
    "description",
    "prompt",
    "context",
    "input",
    "search_term",
    "seed_keyword",
    "seedKeyword",
    "seed",
    "text",
    "q",
  ];
  const candidates = names.filter((key) => Object.hasOwn(fields, key));
  const required = schema?.required ?? [];
  const key = candidates.find((k) => required.includes(k)) ?? candidates[0];
  if (!key) return null;
  for (const k of new Set([...required, key])) {
    const spec = fields[k];
    if (!spec) return null;
    if (k !== key && spec.default !== undefined) {
      args[k] = spec.default;
      continue;
    }
    if (!names.includes(k)) return null;
    if (spec.type === "array" && spec.items?.type === "string") args[k] = [text];
    else if (spec.type === "string" && !spec.enum) args[k] = text;
    else return null;
  }
  return args;
}
async function readReply(response, id) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const stream = response.headers.get("content-type")?.includes("text/event-stream");
  let size = 0,
    buffer = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      size += value?.length ?? 0;
      if (size > 2000000) throw Error("limit");
      buffer += decoder.decode(value, { stream: !done });
      if (stream) {
        const chunks = buffer.split(/\r?\n\r?\n/);
        buffer = done ? "" : (chunks.pop() ?? "");
        for (const block of chunks) {
          const data = block
            .split(/\r?\n/)
            .filter((l) => l.startsWith("data:"))
            .map((l) => l.slice(5))
            .join("\n")
            .trim();
          if (!data || data === "[DONE]") continue;
          const msg = JSON.parse(data);
          if (msg.id === id) return msg;
        }
      }
      if (done) break;
    }
    return JSON.parse(buffer);
  } finally {
    await reader.cancel().catch(() => {});
  }
}
export async function research(fetcher, actor, kind, text, key = process.env.VIDIQ_API_KEY) {
  if (!key?.trim())
    return {
      problem: "Ask the Super Admin to connect vidIQ in Settings → API.",
    };
  if (kind !== "check" && !Object.hasOwn(methods, kind)) return { problem: "Unsupported tool." };
  if (pending.has(actor)) return { problem: "A vidIQ request is still running." };
  pending.add(actor);
  const headers = {
    Authorization: "Bearer " + key.trim(),
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  };
  const signal = AbortSignal.timeout(28000);
  let seq = 0;
  async function rpc(method, params, notice = false) {
    const id = ++seq;
    const response = await fetcher("https://mcp.vidiq.com/mcp", {
      method: "POST",
      redirect: "error",
      headers: { ...headers },
      signal,
      body: JSON.stringify({ jsonrpc: "2.0", method, params, ...(notice ? {} : { id }) }),
    });
    if (!response.ok) throw Error(String(response.status));
    const session = response.headers.get("mcp-session-id");
    if (session) headers["Mcp-Session-Id"] = session;
    if (notice) {
      await response.body?.cancel();
      return;
    }
    const msg = await readReply(response, id);
    if (msg.id !== id || msg.error || !msg.result) throw Error("rpc");
    return msg.result;
  }
  try {
    const hello = await rpc("initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "ihe-crm", version: "1.0" },
    });
    headers["MCP-Protocol-Version"] = hello.protocolVersion || "2025-06-18";
    await rpc("notifications/initialized", {}, true);
    const available = new Set();
    let cursor;
    for (let page = 0; page < 6; page++) {
      const list = await rpc("tools/list", cursor ? { cursor } : {});
      if (kind === "check") {
        for (const t of list.tools)
          for (const [k, names] of Object.entries(methods)) {
            if (names.includes(t.name.replace(/^vidiq_/, "")) && argsFor(t.inputSchema, "sample"))
              available.add(k);
          }
        cursor = list.nextCursor;
        if (cursor) continue;
        break;
      }
      const tool = list.tools.find((t) => methods[kind].includes(t.name.replace(/^vidiq_/, "")));
      if (tool) {
        const args = argsFor(tool.inputSchema, text);
        if (!args)
          return { problem: "This vidIQ tool needs additional fields. Open vidIQ to continue." };
        const result = await rpc("tools/call", { name: tool.name, arguments: args });
        if (result.isError)
          return {
            problem: "vidIQ declined the request. Check your credits, account access and input.",
          };
        const content =
          result.structuredContent ??
          result.content
            ?.filter((c) => c.type === "text")
            .map((c) => c.text)
            .join("\n");
        const output = typeof content === "string" ? content : JSON.stringify(content, null, 2);
        if (!output) return { problem: "No text results from vidIQ." };
        return { output: output.replaceAll(key.trim(), "[redacted]").slice(0, 16000) };
      }
      cursor = list.nextCursor;
      if (!cursor) break;
    }
    if (kind === "check")
      return available.size
        ? { tools: [...available] }
        : { problem: "No compatible research tools on this connection." };
    return { problem: "This tool is unavailable on your vidIQ connection." };
  } catch (e) {
    return {
      problem: ["401", "403"].includes(e.message)
        ? "Check the vidIQ API key and account permissions."
        : e.message === "429"
          ? "vidIQ rate limit reached. Try again later."
          : "Could not confirm a vidIQ result. Check account usage before retrying.",
    };
  } finally {
    pending.delete(actor);
  }
}
