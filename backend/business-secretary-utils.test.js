import test from "node:test";
import assert from "node:assert/strict";
import { classifyBusinessMessage, normalizeBusinessText, parseBusinessAiJson } from "./business-secretary-utils.js";

test("normalizes Persian Arabic variants and zero-width joiners", () => {
  assert.equal(normalizeBusinessText("فیلتر‌ شکن ي ك"), "فیلتر شکن ی ک");
});

test("recognizes common spellings of VPN", () => {
  for (const phrase of ["فیلترشکن", "فیلتر شکن", "فیلتر‌شکن", "VPN", "وی پی ان"]) {
    assert.equal(classifyBusinessMessage(phrase).mentionsVpn, true, phrase);
  }
});

test("recognizes customer greetings and owner-name greetings", () => {
  for (const phrase of ["سلام خوبی؟", "سلام داداش", "آقای خزیمه سلام", "سلام آقای خزیمه", "علی جان سلام", "علی", "علی جان"]) {
    assert.equal(classifyBusinessMessage(phrase).greeting, true, phrase);
  }
});

test("recognizes expiry, renewal and charging phrases", () => {
  for (const phrase of ["سلام داداش فیلتر شکنم تموم شده", "سلام داداش تمدید میکنی", "بی زحمت شارژ کن", "شارژ تموم شده", "شارژ کن", "کی تمدید میکنی", "تمدید نشد داداش", "تمدید کن"]) {
    assert.equal(classifyBusinessMessage(phrase).asksRenewal, true, phrase);
  }
});

test("recognizes card requests in polite conversational wording", () => {
  for (const phrase of ["سلام شماره کارت بفرس", "شماره کارت محبت میکنی", "بی زحمت شماره کارت مبلغ بفرست", "شماره کارت رو می‌فرستی؟", "کارت رو میدی؟"]) {
    assert.equal(classifyBusinessMessage(phrase).asksCard, true, phrase);
  }
});

test("recognizes plan duration questions", () => {
  for (const phrase of ["چند ماهه دارین", "چند ماهه هست"]) {
    assert.equal(classifyBusinessMessage(phrase).asksDuration, true, phrase);
  }
});

test("recognizes download and feature requests", () => {
  assert.equal(classifyBusinessMessage("لینک دانلود برنامه رو می‌فرستی؟").asksDownload, true);
  assert.equal(classifyBusinessMessage("توضیحات در مورد فیلتر شکن").asksFeatures, true);
});


test("download-only requests are classified independently from purchase and renewal", () => {
  for (const phrase of ["لینک دانلود برنامه", "لینک دانلود برنامه رو بده", "دانلود اپلیکیشن", "لینک نصب فیلترشکن"]) {
    const intent = classifyBusinessMessage(phrase);
    assert.equal(intent.asksDownload, true, phrase);
    assert.equal(intent.asksPurchase, false, phrase);
    assert.equal(intent.asksRenewal, false, phrase);
  }
});

test("parses fenced and prefaced model JSON", () => {
  assert.deepEqual(parseBusinessAiJson('پاسخ:\n\x60\x60\x60json\n{"vpn_related":true}\n\x60\x60\x60'), { vpn_related: true });
  assert.equal(parseBusinessAiJson("not json"), null);
});


test("cleans forced bot branding while preserving the natural reply", async () => {
  const { cleanBusinessReply } = await import("./business-secretary-utils.js");
  assert.equal(cleanBusinessReply("🤖 منشی هوشمند مدیرینو: سلام داداش، خوبی؟"), "سلام داداش، خوبی؟");
  assert.equal(cleanBusinessReply("منشی هوشمند مدیرینو: حتماً، الان لینک رو می‌فرستم."), "حتماً، الان لینک رو می‌فرستم.");
  assert.equal(cleanBusinessReply("چه خبر؟ 🌹"), "چه خبر؟ 🌹");
});


test("answers thanks naturally without repeating customer words", async () => {
  const { buildNaturalBusinessReply } = await import("./business-secretary-utils.js");
  for (const phrase of ["مرسی دمت گرم", "ممنون", "دمت گرم", "دستت درد نکنه"]) {
    const reply = buildNaturalBusinessReply(phrase);
    assert.ok(reply && !reply.includes(phrase), phrase);
  }
});

test("handles casual greetings and acknowledgements naturally", async () => {
  const { buildNaturalBusinessReply } = await import("./business-secretary-utils.js");
  assert.match(buildNaturalBusinessReply("خوبی داداش"), /خوبم/);
  assert.match(buildNaturalBusinessReply("باشه"), /عالیه/);
});

test("detects copied customer wording despite punctuation", async () => {
  const { isCustomerMessageEcho } = await import("./business-secretary-utils.js");
  assert.equal(isCustomerMessageEcho("مرسی دمت گرم", "متوجه شدم 🙂 مرسی، دمت گرم"), true);
  assert.equal(isCustomerMessageEcho("سلام داداش خوبی", "سلام داداش خوبی، متوجه شدم"), true);
  assert.equal(isCustomerMessageEcho("سلام", "سلام، خوش اومدی"), false);
});
