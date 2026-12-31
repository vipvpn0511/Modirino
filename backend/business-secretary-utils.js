export function normalizeBusinessText(value) {
  return String(value || "")
    .normalize("NFKC")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\u200c\u200d\u200e\u200f\ufeff]/g, "")
    .replace(/[٠١٢٣٤٥٦٧٨٩]/g, digit => "۰۱۲۳۴۵۶۷۸۹"["٠١٢٣٤٥٦٧٨٩".indexOf(digit)])
    .replace(/[إأٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .toLowerCase()
    .replace(/[!！?؟،,؛;:.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function classifyBusinessMessage(value) {
  const text = normalizeBusinessText(value);
  const mentionsVpn = /\bvpn\b|فیلتر\s*شکن|وی\s*پی\s*ان|سارونت|saronet|تونل|tunnel/i.test(text);
  const nameGreeting = /^(?:آقای\s+خزیمه|اقای\s+خزیمه|خزیمه|علی(?:\s+جان)?|علی جان|داداش)(?:\s+سلام)?[!！؟?.,،]*$/iu.test(text);
  const greeting = nameGreeting || /^(?:(?:سلام|درود|وقت بخیر|صبح بخیر|عصر بخیر|شب بخیر)(?:\s+(?:(?:آقای|اقای)\s+خزیمه|خزیمه|علی(?:\s+جان)?|داداش|دوست عزیز|عزیز|خوبی|چطوری|خوبی\s+داداش|داداش\s+خوبی|چطوری\s+داداش|چه خبر|حال شما چطوره|حال شما خوبه))*|(?:آقای|اقای)\s+خزیمه\s+سلام|علی\s+جان\s+سلام|hi|hello|hey)[!！؟?.,،]*$/iu.test(text);
  const asksDownload = /دانلود|لینک\s*(?:نصب|برنامه)|اپلیکیشن|فایل\s*نصب/i.test(text);
  const asksFeatures = /قابلیت|امکانات|توضیح|توضیحات|چطوره|چیه|چیست|سرور|کشور|حجم نامحدود|نحوه استفاده/i.test(text) && mentionsVpn;
  const hasServiceContext = mentionsVpn || /اکانت|اشتراک|سرویس|حساب کاربری|شارژ/i.test(text);
  const mentionsExpiry = /تموم\s*شده|تمام\s*شده|تموم\s*شد|تمام\s*شد|به\s*پایان\s*رسیده|منقضی|اتمام\s*(?:حجم|اشتراک|شارژ)|شارژم?\s*تموم/i.test(text);
  const asksRenewal = /تمدید|شارژ\s*(?:کن|کنید|میکنی|می\s*کنی|میکنید|می\s*کنید|اکانت|اشتراک|سرویس|حساب)?|کی\s*(?:تمدید|شارژ)|تمدید\s*نشد/i.test(text) || (mentionsExpiry && hasServiceContext);
  const asksCard = /شماره\s*کارت|کارت\s*(?:(?:رو|را)\s*)?(?:بده|بفرست|ارسال\s*کن|می?دی|محبت\s*میکنی|لطف\s*میکنی)|کارت\s*محبت|شماره\s*حساب|اطلاعات\s*واریز|کجا\s*واریز|برای\s*واریز|کارت\s*پاسارگاد/i.test(text);
  const asksPayment = /پرداخت|واریز|رسید|شماره\s*کارت|کارت\s*بانکی|فیش/i.test(text);
  const asksPurchase = /خرید|تهیه|فعال\s*سازی/i.test(text) && hasServiceContext;
  const asksDuration = /چند\s*ماهه|چند\s*ماه\s*(?:هست|دارین|دارید|می?شه|می?باشد)|پلن|مدت\s*(?:اشتراک|سرویس)|یک\s*ماهه|دو\s*ماهه|سه\s*ماهه/i.test(text);
  const asksAmount = /مبلغ|قیمت|هزینه|تعرفه|چند\s*تومن|چقدر\s*(?:میشه|هست)/i.test(text);
  const asksComplaint = /ناراضی|راضی\s*نیستم|اعتراض|شکایت|افتضاح|کلاهبردار|بازپرداخت|پس\s*دادن\s*پول|پولم\s*(?:برنگشته|رفته)/i.test(text);
  const asksTechnicalSupport = /وصل\s*نمی?شه|اتصال\s*(?:ندارم|برقرار\s*نمیشه)|قطع\s*و\s*وصل|قطعی|کند\s*شده|سرعت\s*(?:پایین|کمه)|کار\s*نمی?کنه|کانکت\s*نمی?شه|خطا|ارور|مشکل\s*(?:فنی|اتصال)/i.test(text);
  const explicitVpnRelated = mentionsVpn || asksDownload || asksFeatures || asksRenewal || asksPurchase || asksPayment || asksCard || asksComplaint || (asksTechnicalSupport && hasServiceContext) || ((asksDuration || asksAmount) && hasServiceContext);
  return { text, mentionsVpn, greeting, asksDownload, asksFeatures, asksRenewal, asksCard, asksPayment, asksPurchase, asksDuration, asksAmount, asksComplaint, asksTechnicalSupport, hasServiceContext, explicitVpnRelated };
}

export function parseBusinessAiJson(value) {
  let text = String(value || "").trim();
  if (!text) return null;
  text = text.replace(/^\x60{3}(?:json)?\s*/i, "").replace(/\s*\x60{3}$/i, "").trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(text.slice(start, end + 1));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}


// Remove the forced bot-label prefix that made every outgoing message sound scripted.
export function cleanBusinessReply(value) {
  return String(value || "")
    .replace(/^\s*(?:🤖\s*)?(?:منشی\s+هوشمند\s+مدیرینو\s*[:：،-]\s*)+/u, "")
    .replace(/^\s*🤖\s*/u, "")
    .trim();
}


export function buildNaturalBusinessReply(value) {
  const text = normalizeBusinessText(value).replace(/[؟?!.,،؛:…]/g, " ").replace(/\s+/g, " ").trim();
  if (/^(مرسی|ممنون|دمت گرم|دستت درد نکنه|لطف داری|سپاس|خیلی ممنون|مرسی دمت گرم|ممنون داداش)$/.test(text)) {
    return "قربونت، انجام وظیفه‌ست 🌹 هر وقت کاری داشتی روی من حساب کن.";
  }
  if (/^(خوبی|خوبی داداش|چطوری|چه خبر|خوبی علی|حالت چطوره)$/.test(text)) {
    return "مرسی، خوبم 😊 تو چطوری؟ اوضاع روبراهه؟";
  }
  if (/^(خوبم|من خوبم|مرسی خوبم|خوبم مرسی)$/.test(text)) {
    return "خدا رو شکر، همیشه سلامت و خوش‌حال باشی 🌹";
  }
  if (/^(باشه|اوکی|اوکیه|چشم|درسته)$/.test(text)) {
    return "پس عالیه 😊 هر وقت لازم شد پیام بده.";
  }
  return "";
}

export function isCustomerMessageEcho(customerMessage, candidateReply) {
  const normalize = value => normalizeBusinessText(value).replace(/[^\p{L}\p{N}]+/gu, "");
  const customer = normalize(customerMessage);
  const reply = normalize(candidateReply);
  if (customer.length >= 5 && reply.includes(customer)) return true;
  const tokens = normalizeBusinessText(customerMessage).split(/[^\p{L}\p{N}]+/u).filter(token => token.length >= 3);
  if (tokens.length < 2) return false;
  const unique = [...new Set(tokens)];
  const matched = unique.filter(token => normalizeBusinessText(candidateReply).includes(token));
  return matched.length >= 2 && matched.length / unique.length >= 0.8;
}


// Deterministic support triage: safe fallback when AI is unavailable and a guardrail
// when the model under-classifies payment, complaints, or technical incidents.
export function classifySupportIntent(value) {
  const text = normalizeBusinessText(value);
  const has = pattern => pattern.test(text);
  let category = "other";
  let priority = "normal";
  let needs_human = false;
  let summary = "پیام عمومی مشتری";
  let reply = "ممنون از پیامتون 🌹 لطفاً کمی بیشتر توضیح بدید تا دقیق‌تر راهنمایی‌تون کنیم.";

  const complaint = has(/شکایت|ناراضی|اعتراض|افتضاح|کلاهبردار|بازپرداخت|پس\s*دادن\s*پول|پولم\s*(?:برنگشته|رفته)/u);
  const refund = has(/بازپرداخت|استرداد|پس\s*دادن\s*پول|پولم\s*برنگشته/u);
  const paymentFailure = has(/پرداخت\s*(?:ناموفق|ناموفق\s*بود)|پرداخت.{0,30}(?:ثبت|تأیید|تایید)\s*نشد|واریز\s*(?:کردم|زدم).{0,20}(?:ثبت|تأیید|تایید)\s*نشد|رسید.{0,20}(?:تأیید|تایید)\s*نشد/u);
  const receipt = has(/رسید|فیش\s*واریز|واریز\s*کردم/u);
  const technical = has(/وصل\s*نمی?شه|اتصال\s*(?:ندارم|برقرار\s*نمیشه)|قطع\s*و\s*وصل|قطعی|کند\s*شده|سرعت\s*(?:پایین|کمه)|کار\s*نمی?کنه|خطا|ارور|مشکل\s*(?:فنی|اتصال)|کانکت\s*نمی?شه/u);
  const urgent = has(/فوری|اضطراری|همین\s*الان|هک\s*شدم|سرقت\s*(?:حساب|اطلاعات)|دسترسی\s*غیرمجاز/u);

  if (complaint || refund) {
    category = "complaint"; priority = urgent ? "urgent" : "high"; needs_human = true;
    summary = refund ? "درخواست بازپرداخت یا استرداد وجه" : "شکایت یا نارضایتی مشتری";
    reply = "متوجه نگرانی‌تون هستم. درخواست شما برای بررسی مستقیم به مدیر ارجاع شد؛ نتیجه پس از بررسی اعلام می‌شه.";
  } else if (paymentFailure) {
    category = "payment"; priority = "high"; needs_human = true;
    summary = "مشکل در ثبت یا تأیید پرداخت";
    reply = "پیام و اطلاعات پرداخت شما دریافت شد. بررسی وضعیت پرداخت توسط مدیر انجام می‌شه؛ لطفاً رسید واریز رو هم ارسال کنید.";
  } else if (receipt) {
    category = "payment"; priority = "normal"; needs_human = true;
    summary = "ارسال رسید؛ نیازمند بررسی دستی پرداخت";
    reply = "رسید شما دریافت شد و برای بررسی پرداخت به مدیر ارجاع شد. فعال‌سازی پس از تأیید مدیر انجام می‌شه.";
  } else if (technical) {
    category = "support"; priority = urgent ? "urgent" : "high"; needs_human = true;
    summary = "گزارش مشکل فنی یا اتصال سرویس";
    reply = "مشکل شما دریافت شد و برای بررسی فنی به مدیر ارجاع شد. اگر ممکنه نام برنامه و متن خطا رو هم بفرستید.";
  } else if (has(/تمدید|شارژ\s*(?:کن|کنید|اکانت|اشتراک)?|منقضی|تمام\s*شد/u)) {
    category = "renewal"; summary = "درخواست تمدید یا شارژ اشتراک";
    reply = "برای تمدید، گزینه «تمدید اشتراک» رو انتخاب کنید تا درخواست‌تون ثبت و توسط مدیر بررسی بشه.";
  } else if (has(/خرید|تهیه\s*اشتراک|اشتراک\s*جدید/u)) {
    category = "purchase"; summary = "درخواست خرید اشتراک";
    reply = "برای خرید، گزینه «خرید اشتراک» رو انتخاب کنید تا پلن موردنظرتون ثبت بشه.";
  } else if (has(/قیمت|تعرفه|چند\s*تومن|هزینه|مبلغ/u)) {
    category = "price"; summary = "پرسش درباره قیمت یا تعرفه";
    reply = "پلن‌های اشتراک یک‌ماهه، دوماهه و سه‌ماهه موجوده. بفرمایید کدوم مدت مدنظرتونه تا راهنمایی‌تون کنم.";
  }
  if (urgent && category !== "other" && priority === "normal") priority = "high";
  return { category, priority, needs_human, summary, reply };
}
