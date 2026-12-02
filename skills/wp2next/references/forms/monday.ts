/**
 * apps/web/src/lib/forms/monday.ts — monday.com destination (server-side GraphQL, plain fetch).
 *
 * Env (server only): MONDAY_API_TOKEN = the API token of a monday.com user the CLIENT owns (a
 * dedicated member with access to the leads board only), never a personal login of the maker.
 * Optional MONDAY_API_VERSION (default below; pinned on purpose, bump it deliberately).
 *
 * Where items go: wp2next.json `forms.monday.boards` (copied into ./config.ts), keyed by form type
 * or "*": { boardId, groups: { <topic> | "*": groupId }, columns: { <field>: { id, type } } }.
 * A form is only sent when BOTH a board and a group match. Nothing is ever created in a board's
 * top group (often a curated list). Board, group and column ids are public, not secrets.
 *
 * One create_item (mapped columns), then one create_update holding EVERY submitted field plus page,
 * referrer and UTM data, so nothing is lost while column mappings are incomplete. A failed update is
 * logged; the item still counts as delivered.
 *
 * Docs (checked 2026-12): https://developer.monday.com/api-reference/docs/api-versioning ,
 * https://developer.monday.com/api-reference/reference/items , .../updates , .../docs/rate-limits ,
 * column formats: .../reference/email, phone, status, dropdown, long-text, link, date.
 */
import { FORMS_CONFIG } from "./config";
import {
  backoff,
  brief,
  describe,
  escapeHtml,
  flatten,
  request,
  retryAfterMs,
  withRetries,
  type Adapter,
  type DeliveryResult,
  type MondayBoardConfig,
  type MondayColumnType,
} from "./shared";

const API = "https://api.monday.com/v2";
const API_VERSION = "2026-10"; // current stable since 2026-10-26 (checked 2026-12)

const CREATE_ITEM = `mutation ($board: ID!, $group: String!, $name: String!, $cols: JSON) {
  create_item(board_id: $board, group_id: $group, item_name: $name, column_values: $cols, create_labels_if_missing: true) { id }
}`;
const CREATE_UPDATE = `mutation ($item: ID!, $body: String!) { create_update(item_id: $item, body: $body) { id } }`;

type Gql = { ok: true; data: Record<string, unknown> } | { ok: false; error: string; httpStatus?: number };

/** Finds `retry_in_seconds` anywhere in a monday error reply (rate-limit and complexity errors carry it). */
function retrySeconds(node: unknown): number | undefined {
  if (!node || typeof node !== "object") return undefined;
  for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
    if (k === "retry_in_seconds" && typeof v === "number") return v;
    const inner = retrySeconds(v);
    if (inner !== undefined) return inner;
  }
  return undefined;
}

/** `create` = a non-idempotent mutation (create_item / create_update). A timeout or network error
 *  (status 0) may mean monday already created it, so those are not retried; neither is a 5xx with no
 *  error body. Rate limits (429, retry_in_seconds) are rejected before anything is created: retried. */
async function gql(token: string, query: string, variables: Record<string, unknown>, create = false): Promise<Gql> {
  return withRetries<Gql>(async (n) => {
    const reply = await request(API, {
      method: "POST",
      headers: {
        Authorization: token, // monday uses the bare token, no "Bearer"
        "API-Version": process.env.MONDAY_API_VERSION ?? API_VERSION,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query, variables }),
    });
    let parsed: { data?: Record<string, unknown> | null; errors?: unknown[]; error_message?: string } | undefined;
    try {
      parsed = JSON.parse(reply.text);
    } catch {
      parsed = undefined;
    }
    if (reply.ok && parsed?.data && !parsed.errors?.length) return { value: { ok: true, data: parsed.data } };
    const value: Gql = {
      ok: false,
      httpStatus: reply.status,
      error: brief(parsed?.errors ? JSON.stringify(parsed.errors) : parsed?.error_message ?? reply.text),
    };
    const secs = retrySeconds(parsed);
    if (secs !== undefined) return { value, retryInMs: secs * 1000 };
    if (reply.status === 429) return { value, retryInMs: retryAfterMs(reply, backoff(n)) };
    const explicitError = Boolean(parsed?.errors?.length || parsed?.error_message);
    if (!create && (reply.status === 0 || reply.status >= 500)) return { value, retryInMs: retryAfterMs(reply, backoff(n)) };
    if (create && reply.status >= 500 && explicitError) return { value, retryInMs: retryAfterMs(reply, backoff(n)) };
    return { value };
  });
}

const digitsPhone = (v: string) => v.replace(/[^\d+]/g, "");
const isoDate = (v: string) => (/^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : undefined);

function columnValue(type: MondayColumnType, v: string, country: string): unknown {
  switch (type) {
    case "email":
      return { email: v, text: v };
    case "phone":
      return { phone: digitsPhone(v), countryShortName: country };
    case "long_text":
      return { text: v.slice(0, 2000) }; // the full text is in the update
    case "status":
      return { label: v };
    case "dropdown":
      return { labels: [v] };
    case "link":
      return /^https?:\/\//.test(v) ? { url: v, text: v.slice(0, 200) } : undefined;
    case "date": {
      const d = isoDate(v);
      return d ? { date: d } : undefined;
    }
    case "numbers":
      return Number.isFinite(Number(v)) ? String(Number(v)) : undefined;
    case "text":
    default:
      return v.slice(0, 2000);
  }
}

function pickBoard(formType: string): MondayBoardConfig | undefined {
  const boards = FORMS_CONFIG.monday?.boards ?? {};
  return boards[formType] ?? boards["*"];
}

export const monday: Adapter = async (s) => {
  const token = process.env.MONDAY_API_TOKEN;
  if (!token) return { status: "failed", error: "MONDAY_API_TOKEN is not set." };
  const board = pickBoard(s.formType);
  if (!board?.boardId) return { status: "skipped", reason: `No forms.monday.boards entry for "${s.formType}".` };

  const flat = flatten(s);
  const topic = flat[board.topicField ?? "topic"];
  const group = (topic && board.groups[topic]) || board.groups["*"];
  if (!group) return { status: "skipped", reason: "No group for this topic; items never go to the top group." };

  const country = FORMS_CONFIG.monday?.defaultCountry ?? "US";
  const cols: Record<string, unknown> = {};
  for (const [field, col] of Object.entries(board.columns ?? {})) {
    const v = flat[field];
    if (!v) continue;
    const cv = columnValue(col.type, v, country);
    if (cv !== undefined) cols[col.id] = cv;
  }
  const name =
    (board.itemName ?? "{firstName} {lastName}")
      .replace(/\{(\w+)\}/g, (_, k: string) => flat[k] ?? "")
      .replace(/\s+/g, " ")
      .trim() ||
    s.fields.email ||
    s.formSubject;

  const item = await gql(token, CREATE_ITEM, {
    board: board.boardId,
    group,
    name: name.slice(0, 255),
    cols: JSON.stringify(cols), // column_values is a JSON *string* keyed by column id
  }, true);
  if (!item.ok) return { status: "failed", error: item.error, httpStatus: item.httpStatus };
  const itemId = (item.data.create_item as { id?: string } | undefined)?.id;
  if (!itemId) return { status: "failed", error: "create_item returned no id." };

  const { fields, meta } = describe(s);
  const rows = (pairs: [string, string][]) =>
    pairs.map(([k, v]) => `<p><strong>${escapeHtml(k)}:</strong> ${escapeHtml(v).replace(/\n/g, "<br>")}</p>`).join("");
  const update = await gql(token, CREATE_UPDATE, { item: itemId, body: rows(fields) + "<hr>" + rows(meta) }, true);
  if (!update.ok) {
    console.error("monday create_update failed (item kept):", update.error);
    return { status: "created", id: itemId, note: "update failed" } satisfies DeliveryResult;
  }
  return { status: "created", id: itemId };
};
