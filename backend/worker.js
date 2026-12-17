const json = (data, status = 200, env = {}) => new Response(JSON.stringify(data), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...corsHeaders(env) }
});
const id = () => crypto.randomUUID();
const WEBHOOK_URL = "https://modirino-api.aliboysad2021.workers.dev/api/telegram/webhook";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const respond = (data, status = 200) => json(data, status, env);
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders(env) });
    }
    if (url.pathname === "/" || url.pathname === "/admin") {
      return new Response(`<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>مدیرینو | راه‌اندازی تلگرام</title><style>body{margin:0;background:#101014;color:#f5f1e8;font:16px sans-serif;display:grid;place-items:center;min-height:100vh}.card{width:min(90%,420px);box-sizing:border-box;padding:26px;border:1px solid #6d5930;border-radius:22px;background:#1b1a1b}h2{color:#e6c477}input,button{box-sizing:border-box;width:100%;padding:14px;border-radius:12px;margin:9px 0;font-size:15px}input{background:#101014;border:1px solid #555;color:white}button{background:#d6b66c;border:0;font-weight:bold}pre{white-space:pre-wrap;overflow-wrap:anywhere;color:#bce6c5}</style><main class="card"><h2>مدیرینو | اتصال ربات</h2><p>کلید مدیریتی را وارد کن تا Webhook ربات ثبت شود. کلید فقط برای همین درخواست استفاده می‌شود و ذخیره نمی‌شود.</p><input id="key" type="password" autocomplete="off" placeholder="ADMIN_API_KEY"><button id="set">ثبت اتصال ربات</button><button id="check">بررسی وضعیت اتصال</button><pre id="out">آماده</pre><script>const out=document.getElementById('out'),key=document.getElementById('key');async function call(path,method){if(!key.value){out.textContent='ابتدا کلید مدیریتی را وارد کن.';return}out.textContent='در حال بررسی...';try{const r=await fetch(path,{method,headers:{'Authorization':'Bearer '+key.value}});const d=await r.json();out.textContent=JSON.stringify(d,null,2)}catch(e){out.textContent='خطا در ارتباط با سرور'}}document.getElementById('set').onclick=()=>call('/api/admin/telegram/set-webhook','POST');document.getElementById('check').onclick=()=>call('/api/admin/telegram/webhook-info','GET');</script></main></html>`, {headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store"}});
    }
    if (url.pathname === "/api/health" && request.method === "GET") {
      return respond({ ok: true, service: "modirino-api", version: "0.2.0", database_bound: Boolean(env.DB), admin_api_key_configured: Boolean(env.ADMIN_API_KEY), bot_token_configured: Boolean(env.BOT_TOKEN), bot_webhook_secret_configured: Boolean(env.BOT_WEBHOOK_SECRET) });
    }

    // Admin-only Telegram setup. Bot credentials are read from Worker secrets and never returned.
    if (url.pathname === "/api/admin/telegram/set-webhook" && request.method === "POST") {
      if (!authorized(request, env)) return respond({ ok: false, error: "unauthorized" }, 401);
      if (!env.BOT_TOKEN || !env.BOT_WEBHOOK_SECRET) return respond({ ok: false, error: "telegram_secrets_not_configured" }, 503);
      return telegramAdminCall(env, "setWebhook", {
        url: WEBHOOK_URL,
        secret_token: env.BOT_WEBHOOK_SECRET,
        allowed_updates: ["message", "edited_message"]
      }, respond);
    }
    if (url.pathname === "/api/admin/telegram/webhook-info" && request.method === "GET") {
      if (!authorized(request, env)) return respond({ ok: false, error: "unauthorized" }, 401);
      if (!env.BOT_TOKEN) return respond({ ok: false, error: "bot_token_not_configured" }, 503);
      return telegramAdminCall(env, "getWebhookInfo", undefined, respond);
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

async function telegramAdminCall(env, method, body, respond) {
  try {
    const response = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
      method: body ? "POST" : "GET",
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await response.json();
    if (!response.ok || !data.ok) return respond({ ok: false, telegram_ok: false, description: data.description || "Telegram API request failed" }, 502);
    if (method === "getWebhookInfo") {
      const info = data.result || {};
      return respond({ ok: true, telegram_ok: true, webhook: {
        url: info.url || "",
        has_custom_certificate: Boolean(info.has_custom_certificate),
        pending_update_count: info.pending_update_count || 0,
        last_error_date: info.last_error_date || null,
        last_error_message: info.last_error_message || null,
        max_connections: info.max_connections || null,
        allowed_updates: info.allowed_updates || []
      }});
    }
    return respond({ ok: true, telegram_ok: true, description: data.description || "Webhook configured" });
  } catch {
    return respond({ ok: false, error: "telegram_api_unavailable" }, 502);
  }
}

function authorized(request, env) {
  if (!env.ADMIN_API_KEY) return false;
  return constantTimeEqual((request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim(), env.ADMIN_API_KEY.trim());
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
