import { Capacitor, registerPlugin } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { LocalNotifications } from "@capacitor/local-notifications";
import { BiometricAuth } from "@aparajita/capacitor-biometric-auth";
import { SecureStorage } from "@aparajita/capacitor-secure-storage";

const native = Capacitor.isNativePlatform();
const MessageWatch = registerPlugin("MessageWatch");
let pushListenersReady = false;
let pushRegistrationPromise = null;
let activeTokenHandler = null;
let activeReceivedHandler = null;
let pendingToken = null;

async function installPushListeners() {
  if (pushListenersReady) return;
  await Promise.all([
    PushNotifications.addListener("registration", result => {
      const value = result && result.value;
      if (typeof value !== "string" || !value) {
        if (pendingToken) {
          clearTimeout(pendingToken.timeout);
          pendingToken.reject(new Error("توکن Firebase خالی دریافت شد."));
          pendingToken = null;
        }
        return;
      }
      if (typeof activeTokenHandler === "function") activeTokenHandler(value);
      if (pendingToken) {
        clearTimeout(pendingToken.timeout);
        pendingToken.resolve(value);
        pendingToken = null;
      }
    }),
    PushNotifications.addListener("registrationError", error => {
      window.dispatchEvent(new CustomEvent("modirino-fcm-error", { detail: error }));
      if (pendingToken) {
        clearTimeout(pendingToken.timeout);
        pendingToken.reject(new Error("ثبت دستگاه در Firebase ناموفق بود: " + (error && (error.error || error.message) || "خطای ناشناخته")));
        pendingToken = null;
      }
    }),
    PushNotifications.addListener("pushNotificationReceived", async notification => {
      try {
        await LocalNotifications.schedule({
          notifications: [{
            id: Math.floor(Date.now() % 2147483647),
            title: notification && notification.title ? notification.title : "پیام جدید در مدیرینو",
            body: notification && notification.body ? notification.body : "پیام جدید تلگرام دریافت شد.",
            channelId: "modirino_messages",
            schedule: { at: new Date(Date.now() + 250) },
            extra: notification && notification.data ? notification.data : {}
          }]
        });
      } catch (error) {
        window.dispatchEvent(new CustomEvent("modirino-local-notification-error", { detail: error }));
      }
      if (typeof activeReceivedHandler === "function") activeReceivedHandler(notification);
      window.dispatchEvent(new CustomEvent("modirino-push-received", { detail: notification }));
    }),
    PushNotifications.addListener("pushNotificationActionPerformed", action => {
      const notification = action && action.notification ? action.notification : action;
      window.dispatchEvent(new CustomEvent("modirino-push-open", { detail: notification }));
    }),
    LocalNotifications.addListener("localNotificationActionPerformed", action => {
      const notification = action && action.notification ? action.notification : {};
      window.dispatchEvent(new CustomEvent("modirino-push-open", {
        detail: { title: notification.title, body: notification.body, data: notification.extra || {} }
      }));
    })
  ]);
  pushListenersReady = true;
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
    let permission = await PushNotifications.checkPermissions();
    if (permission.receive !== "granted") permission = await PushNotifications.requestPermissions();
    if (permission.receive !== "granted") throw new Error("اجازه نمایش اعلان برای مدیرینو فعال نیست.");
    return true;
  },
  async startBackgroundWatch(token) {
    if (!native) throw new Error("سرویس اعلان مستقل فقط در نسخه اندروید فعال است.");
    if (typeof token !== "string" || !token) throw new Error("نشست ورود مدیرینو معتبر نیست.");
    await MessageWatch.start({ token });
    return true;
  },
  async stopBackgroundWatch() {
    if (!native) return;
    await MessageWatch.stop();
  },
  async checkPushState() {
    if (!native) return { native: false, receive: "unavailable" };
    const permission = await PushNotifications.checkPermissions();
    return { native: true, platform: Capacitor.getPlatform(), receive: permission.receive };
  },
  async registerPush(onToken, onReceived) {
    if (!native) throw new Error("اعلان FCM فقط در نسخه اندروید فعال است.");
    if (pushRegistrationPromise) return pushRegistrationPromise;
    activeTokenHandler = typeof onToken === "function" ? onToken : null;
    activeReceivedHandler = typeof onReceived === "function" ? onReceived : null;
    pushRegistrationPromise = (async () => {
      if (Capacitor.getPlatform() === "android") {
        await LocalNotifications.createChannel({
          id: "modirino_messages",
          name: "پیام‌های مدیرینو",
          description: "اعلان پیام‌های جدید تلگرام",
          importance: 5,
          visibility: 1,
          sound: "default",
          vibration: true
        });
      }
      let permission = await PushNotifications.checkPermissions();
      if (permission.receive !== "granted") {
        permission = await PushNotifications.requestPermissions();
      }
      if (permission.receive !== "granted") throw new Error("اجازه اعلان داده نشد. مجوز مدیرینو را از تنظیمات گوشی فعال کن.");
      await installPushListeners();
      const tokenPromise = new Promise((resolve, reject) => {
        if (pendingToken) {
          clearTimeout(pendingToken.timeout);
          pendingToken.reject(new Error("درخواست قبلی ثبت اعلان جایگزین شد."));
        }
        const timeout = setTimeout(() => {
          pendingToken = null;
          reject(new Error("Firebase در زمان تعیین‌شده توکن دستگاه را برنگرداند. اتصال اینترنت و تنظیمات Firebase را بررسی کن."));
        }, 30000);
        pendingToken = { resolve, reject, timeout };
      });
      try {
        await PushNotifications.register();
      } catch (error) {
        if (pendingToken) {
          clearTimeout(pendingToken.timeout);
          pendingToken = null;
        }
        throw error;
      }
      return tokenPromise;
    })();
    try {
      return await pushRegistrationPromise;
    } finally {
      pushRegistrationPromise = null;
    }
  }
};
