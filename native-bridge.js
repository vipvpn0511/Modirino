import { Capacitor, registerPlugin } from "@capacitor/core";
const SmsRadar = registerPlugin("SmsRadar");
import { BiometricAuth } from "@aparajita/capacitor-biometric-auth";
import { SecureStorage } from "@aparajita/capacitor-secure-storage";
import { LocalNotifications } from "@capacitor/local-notifications";

const native = Capacitor.isNativePlatform();
let pushyRegistrationPromise = null;
let pushyListenersReady = false;
let notificationChannelPromise = null;

function ensureNotificationChannel() {
  if (!native) return Promise.resolve();
  if (!notificationChannelPromise) {
    notificationChannelPromise = LocalNotifications.createChannel({
      id: "modirino_messages_v2",
      name: "پیام‌های تلگرام",
      description: "اعلان پیام‌های جدید مدیرینو",
      importance: 5,
      visibility: 1,
      sound: "default",
      vibration: true,
      vibrationPattern: [0, 250, 100, 250],
      lights: true,
      lightColor: "#168cff"
    }).catch(() => {});
  }
  return notificationChannelPromise;
}


function installPushyListeners() {
  if (!native) throw new Error("اعلان Pushy فقط در نسخه اندروید فعال است.");
  if (!window.Pushy) throw new Error("ماژول اعلان Pushy در این نسخه نصب نشده است.");
  if (!pushyListenersReady) {
    window.Pushy.setNotificationListener(data => {
      const payload = data || {};
      if (document.visibilityState === "visible") {
        const title = String(payload.title || "پیام جدید در مدیرینو").slice(0, 100);
        const body = String(payload.body || payload.message || "پیام متنی جدید دریافت شد.").slice(0, 220);
        const conversationId = String(payload.conversation_id || "");
        const notificationId = Math.max(1, Math.abs(Array.from(title + body + Date.now()).reduce((a, c) => ((a << 5) - a + c.charCodeAt(0)) | 0, 0)));
        ensureNotificationChannel().then(() => LocalNotifications.schedule({ notifications: [{
          id: notificationId,
          title,
          body,
          channelId: "modirino_messages_v2",
          schedule: { at: new Date(Date.now() + 300) },
          extra: { conversation_id: conversationId, url: String(payload.url || "") }
        }] })).catch(() => {});
      }
      window.dispatchEvent(new CustomEvent("modirino-push-received", { detail: payload }));
    });
    window.Pushy.setNotificationClickListener(data => {
      window.dispatchEvent(new CustomEvent("modirino-push-open", { detail: { data: data || {} } }));
    });
    pushyListenersReady = true;
  }
  window.Pushy.listen();
  return true;
}

window.ModirinoNative = {
  isNative: native,
  async checkBiometry() {
    if (!native) return { isAvailable: false, reason: "native_only" };
    return BiometricAuth.checkBiometry();
  },
  async authenticate() {
    if (!native) throw new Error("ورود اثر انگشتی فقط در نسخه اندروید فعال است.");
    const status = await BiometricAuth.checkBiometry();
    if (!status.isAvailable) throw new Error("قفل اثر انگشتی روی این دستگاه فعال نیست.");
    await BiometricAuth.authenticate({
      reason: "برای ورود امن به مدیرینو احراز هویت کنید",
      androidTitle: "ورود به مدیرینو",
      androidSubtitle: "تأیید هویت مدیر",
      cancelTitle: "انصراف",
      allowDeviceCredential: true,
      androidConfirmationRequired: false
    });
    return true;
  },
  async saveSession(value) {
    if (!native) return;
    if (typeof value !== "string" || !value) throw new Error("نشست ورود معتبر نیست.");
    await SecureStorage.set("modirino_session", value);
  },
  async getSession() {
    if (!native) return null;
    const value = await SecureStorage.get("modirino_session");
    return typeof value === "string" ? value : null;
  },
  async clearSession() {
    if (!native) return;
    await SecureStorage.remove("modirino_session");
  },
  async requestNotificationPermission() {
    if (!native) throw new Error("اعلان مستقل فقط در نسخه اندروید فعال است.");
    if (!window.Pushy) throw new Error("ماژول اعلان Pushy در این نسخه نصب نشده است.");
    await ensureNotificationChannel();
    let permission = await LocalNotifications.checkPermissions();
    if (permission.display !== "granted") permission = await LocalNotifications.requestPermissions();
    if (permission.display !== "granted") throw new Error("اجازه نمایش اعلان در تنظیمات اندروید داده نشد.");
    return permission;
  },
  async registerPushy() {
    if (!native) throw new Error("اعلان مستقل فقط در نسخه اندروید فعال است.");
    if (!window.Pushy) throw new Error("ماژول اعلان Pushy در این نسخه نصب نشده است.");
    if (pushyRegistrationPromise) return pushyRegistrationPromise;
    pushyRegistrationPromise = new Promise((resolve, reject) => {
      try {
        installPushyListeners();
        window.Pushy.register((error, deviceToken) => {
          if (error) return reject(new Error("ثبت دستگاه در Pushy ناموفق بود: " + String(error.message || error)));
          if (!deviceToken) return reject(new Error("Pushy توکن دستگاه را برنگرداند."));
          resolve(deviceToken);
        });
      } catch (error) { reject(error); }
    });
    try { return await pushyRegistrationPromise; }
    finally { pushyRegistrationPromise = null; }
  },
  async stopBackgroundWatch() {
    return true;
  },
  async initializePushy() {
    if (!native) return false;
    await ensureNotificationChannel();
    installPushyListeners();
    return true;
  },
  async requestSmsPermission() {
    if (!native) throw new Error("دریافت SMS فقط در نسخه اندروید فعال است.");
    return SmsRadar.requestSmsPermission();
  },
  async getSmsDeviceToken() {
    if (!native) return "";
    const result = await SmsRadar.getDeviceToken();
    return result && result.token ? result.token : "";
  },
  async saveSmsDeviceToken(token) {
    if (!native) return false;
    return SmsRadar.saveDeviceToken({ token });
  },
  async saveSmsRadarKeywords(keywords) {
    if (!native) return false;
    return SmsRadar.saveRadarKeywords({ keywords });
  },
  async checkPushState() {
    if (!native) return { native: false, provider: "unavailable" };
    return { native: true, provider: "Pushy MQTT", available: Boolean(window.Pushy) };
  },
  async registerPush() {
    return this.registerPushy();
  }
};

if (native) {
  try { installPushyListeners(); } catch (_) {}
  document.addEventListener("deviceready", function () {
    try { installPushyListeners(); } catch (_) {}
  }, { once: true });
}
