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

test("recognizes a conversational greeting", () => {
  assert.equal(classifyBusinessMessage("سلام خوبی؟").greeting, true);
  assert.equal(classifyBusinessMessage("سلام علی").greeting, true);
});

test("recognizes download requests without requiring VPN keyword", () => {
  assert.equal(classifyBusinessMessage("لینک دانلود برنامه رو می‌فرستی؟").asksDownload, true);
  assert.equal(classifyBusinessMessage("توضیحات در مورد فیلتر شکن").asksFeatures, true);
});

test("routes renewal and payment/card requests to a human", () => {
  assert.equal(classifyBusinessMessage("تمدید اشتراک من").asksRenewal, true);
  assert.equal(classifyBusinessMessage("تمدید").asksRenewal, true);
  assert.equal(classifyBusinessMessage("شماره کارت رو می‌فرستی؟").asksCard, true);
  assert.equal(classifyBusinessMessage("رسید واریز رو فرستادم").asksPayment, true);
});

test("parses fenced and prefaced model JSON", () => {
  assert.deepEqual(parseBusinessAiJson('پاسخ:\n\x60\x60\x60json\n{"vpn_related":true}\n\x60\x60\x60'), { vpn_related: true });
  assert.equal(parseBusinessAiJson("not json"), null);
});
