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
