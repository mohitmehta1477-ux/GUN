import { z } from "zod";
import {
  encryptCredentials,
  decryptCredentials,
  credentialsKeyReady,
} from "./social-credentials.mjs";
import { research } from "./vidiq.mjs";
import { withTransaction } from "./transaction.mjs";
const setting = "social_vidiq_v1";
const input = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("save"),
      key: z
        .string()
        .trim()
        .min(8)
        .max(2048)
        .regex(/^[!-~]+$/),
    })
    .strict(),
  ...["status", "test", "disconnect", "environment"].map((action) =>
    z.object({ action: z.literal(action) }).strict(),
  ),
]);
async function load(db, env) {
  const [[row]] = await db.execute("SELECT value FROM app_settings WHERE `key`=?", [setting]);
  if (!row)
    return {
      source: env.VIDIQ_API_KEY?.trim() ? "Hostinger" : "Not configured",
      key: env.VIDIQ_API_KEY?.trim() || "",
    };
  try {
    const data = typeof row.value === "string" ? JSON.parse(row.value) : row.value;
    if (data.disabled === true) return { source: "Disconnected", key: "" };
    const decoded = decryptCredentials(data.sealed, env);
    if (decoded.service !== setting || typeof decoded.key !== "string") throw Error();
    return { source: "CRM", key: decoded.key };
  } catch {
    return { source: "Saved key unavailable", key: "" };
  }
}
export async function videoKey(db, env = process.env) {
  return (await load(db, env)).key;
}
export async function videoSettings(db, actor, data, f, env = process.env) {
  if (!actor.superAdmin) throw Error("permission-denied");
  const parsed = input.safeParse(data);
  if (!parsed.success) return { problem: "Enter a valid vidIQ API key without spaces." };
  const d = parsed.data;
  const ready = credentialsKeyReady(env);
  const current = await load(db, env);
  const status = ({ source, key }) => ({
    source,
    configured: !!key,
    ready,
    environment: !!env.VIDIQ_API_KEY?.trim(),
  });
  if (d.action === "status") return status(current);
  if (d.action === "save" && !ready)
    return { problem: "Server credential encryption must be configured first." };
  let tools;
  if (d.action !== "disconnect") {
    const key =
      d.action === "save" ? d.key : d.action === "environment" ? env.VIDIQ_API_KEY : current.key;
    if (!key) return { problem: "No usable key is configured." };
    const check = await research(f, actor.id, "check", "", key);
    if (check.problem) return { problem: check.problem };
    tools = check.tools;
    if (d.action === "test") return { ...status(current), tools };
  }
  await withTransaction(db, async (c) => {
    if (d.action === "environment")
      await c.execute("DELETE FROM app_settings WHERE `key`=?", [setting]);
    else {
      const value =
        d.action === "disconnect"
          ? { disabled: true }
          : { sealed: encryptCredentials({ service: setting, key: d.key }, env) };
      await c.execute(
        "INSERT INTO app_settings (`key`,value) VALUES (?,?) ON DUPLICATE KEY UPDATE value=VALUES(value),updated_at=UTC_TIMESTAMP(6)",
        [setting, JSON.stringify(value)],
      );
    }
    await c.execute(
      "INSERT INTO audit_logs(id,actor_id,entity_type,entity_id,entity_label,action) VALUES(UUID(),?,'settings',?,'vidIQ',?)",
      [actor.id, actor.id, "vidiq_" + d.action],
    );
  });
  return { ...status(await load(db, env)), tools };
}
