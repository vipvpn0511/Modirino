import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { BiometricAuth } from "@aparajita/capacitor-biometric-auth";
import { SecureStorage } from "@aparajita/capacitor-secure-storage";

const native = Capacitor.isNativePlatform();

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
    await SecureStorage.set("modirino_session", value);
  },
  async getSession() {
    if (!native) return null;
    return SecureStorage.get("modirino_session");
  },
  async clearSession() {
    if (!native) return;
    await SecureStorage.remove("modirino_session");
  },
  async registerPush(onToken, onReceived) {
    if (!native) throw new Error("اعلان FCM فقط در نسخه اندروید فعال است.");
    // Android 8+ requires the channel to exist before FCM notifications arrive.
    if (Capacitor.getPlatform() === "android") {
      await PushNotifications.createChannel({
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
    if (permission.receive !== "granted") throw new Error("اجازه اعلان داده نشد.");
    await PushNotifications.addListener("registration", result => {
      if (typeof onToken === "function") onToken(result.value);
    });
    await PushNotifications.addListener("registrationError", error => {
      window.dispatchEvent(new CustomEvent("modirino-fcm-error", { detail: error }));
    });
    await PushNotifications.addListener("pushNotificationReceived", notification => {
      if (typeof onReceived === "function") onReceived(notification);
    });
    await PushNotifications.register();
    return true;
  }
};
