const json = (data, status = 200, env = {}) => new Response(JSON.stringify(data), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...corsHeaders(env) }
});
const id = () => crypto.randomUUID();

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const respond = (data, status = 200) => json(data, status, env);
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders(env) });
    }
    if (url.pathname === "/api/health" && request.method === "GET") {
      return respond({ ok: true, service: "modirino-api", version: "0.1.0", database_bound: Boolean(env.DB) });
    }
    if (url.pathname === "/api/telegram/webhook" && request.method === "POST") {
      if (!env.DB || !env.BOT_WEBHOOK_SECRET || !env.BOT_TOKEN) return respond({ ok: false, error: "service_not_configured" }, 503);
      const supplied = request.headers.get("X-Telegram-Bot-Api-Secret-Token") || "";
      if (!constantTimeEqual(supplied, env.BOT_WEBHOOK_SECRET)) return respond({ ok: false, error: "unauthorized" }, 401);
      let update;
      try { update = await request.json(); } catch { return respond({ ok: false, error: "invalid_json" }, 400); }
      const message = update.message || update.edited_message;
      if (!message?.chat?.id) return respond({ ok: true, ignored: true });
      const peerId = String(message.chat.id);
      const conversationId = "bot:" + peerId;
      const sentAt = new Date((message.date || Math.floor(Date.now()/1000))*1000).toISOString();
      const body = message.text || message.caption || (message.photo ? "[تصویر]" : "[پیام چندرسانه‌ای]");
      const sender = message.from || {};
      const title = [sender.first_name, sender.last_name].filter(Boolean).join(" ") || message.chat.title || "کاربر تلگرام";
      const externalId = String(message.message_id || id());
      try {
        await env.DB.prepare(
          "INSERT INTO conversations (id,source,peer_id,title,username,last_message_at,unread_count) VALUES (?,'bot',?,?,?,?,1) ON CONFLICT(source,peer_id) DO UPDATE SET title=excluded.title, username=excluded.username, last_message_at=excluded.last_message_at, unread_count=conversations.unread_count+1, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')"
        ).bind(conversationId, peerId, title, sender.username || null, sentAt).run();
        await env.DB.prepare(
          "INSERT OR IGNORE INTO messages (id,conversation_id,external_id,direction,sender_name,body,sent_at) VALUES (?,?,?,'in',?,?,?)"
        ).bind(id(), conversationId, externalId, title, body, sentAt).run();
        await env.DB.prepare("INSERT OR IGNORE INTO webhook_events (id,source,processed) VALUES (?,'telegram-bot',1)")
          .bind(String(update.update_id || id())).run();
        return respond({ ok: true, stored: true });
      } catch {
        return respond({ ok: false, error: "storage_failed" }, 500);
      }
    }
    if (url.pathname === "/api/conversations" && request.method === "GET") {
      if (!env.DB) return respond({ ok: false, error: "database_not_configured" }, 503);
      if (!authorized(request, env)) return respond({ ok: false, error: "unauthorized" }, 401);
      const { results } = await env.DB.prepare(
        "SELECT id,source,peer_id,title,username,last_message_at,unread_count,is_archived FROM conversations ORDER BY last_message_at DESC LIMIT 100"
      ).all();
      return respond({ ok: true, conversations: results });
    }
    if (url.pathname === "/api/messages" && request.method === "GET") {
      if (!env.DB) return respond({ ok: false, error: "database_not_configured" }, 503);
      if (!authorized(request, env)) return respond({ ok: false, error: "unauthorized" }, 401);
      const conversationId = url.searchParams.get("conversation_id");
      if (!conversationId || conversationId.length > 200) return respond({ ok: false, error: "conversation_id_required" }, 400);
      const { results } = await env.DB.prepare(
        "SELECT id,external_id,direction,sender_name,body,sent_at FROM messages WHERE conversation_id=? ORDER BY sent_at DESC LIMIT 100"
      ).bind(conversationId).all();
      return respond({ ok: true, messages: results });
    }
    return respond({ ok: false, error: "not_found" }, 404);
  }
};

function authorized(request, env) {
  if (!env.ADMIN_API_KEY) return false;
  return constantTimeEqual((request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""), env.ADMIN_API_KEY);
}
function constantTimeEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i=0; i<a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function corsHeaders(env) {
  const origin = env.ALLOWED_ORIGIN || "https://vipvpn0511.github.io";
  return { "access-control-allow-origin": origin, "access-control-allow-methods": "GET,POST,OPTIONS", "access-control-allow-headers": "Authorization,Content-Type,X-Telegram-Bot-Api-Secret-Token", "vary": "Origin" };
}
