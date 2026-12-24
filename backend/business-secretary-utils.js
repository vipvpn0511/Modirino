export function normalizeBusinessText(value) {
  return String(value || "")
    .normalize("NFKC")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\u200c\u200d\u200e\u200f\ufeff]/g, "")
    .toLowerCase()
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
  const explicitVpnRelated = mentionsVpn || asksDownload || asksFeatures || asksRenewal || asksPurchase || asksPayment || asksCard || ((asksDuration || asksAmount) && hasServiceContext);
  return { text, mentionsVpn, greeting, asksDownload, asksFeatures, asksRenewal, asksCard, asksPayment, asksPurchase, asksDuration, asksAmount, hasServiceContext, explicitVpnRelated };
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
