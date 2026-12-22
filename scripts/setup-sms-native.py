from pathlib import Path
import re

main = next(Path("android/app/src/main").rglob("MainActivity.java"))
package = re.search(r"package\s+([\w.]+);", main.read_text()).group(1)
base = main.parent

plugin = r'''package __PACKAGE__;
import android.Manifest;
import android.content.Context;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;
import org.json.JSONArray;

@CapacitorPlugin(name = "SmsRadar", permissions = {
  @Permission(alias = "sms", strings = { Manifest.permission.RECEIVE_SMS, Manifest.permission.SEND_SMS })
})
public class SmsRadarPlugin extends Plugin {
  @PluginMethod public void requestSmsPermission(PluginCall call) {
    if (getPermissionState("sms") == PermissionState.GRANTED && getPermissionState("sms") == PermissionState.GRANTED) {
      JSObject result = new JSObject(); result.put("granted", true); call.resolve(result);
    } else requestPermissionForAlias("sms", call, "smsPermissionCallback");
  }
  @PermissionCallback private void smsPermissionCallback(PluginCall call) {
    JSObject result = new JSObject();
    result.put("granted", getPermissionState("sms") == PermissionState.GRANTED);
    call.resolve(result);
  }
  @PluginMethod public void saveDeviceToken(PluginCall call) {
    String token = call.getString("token", "");
    if (token.length() != 64) { call.reject("invalid_token"); return; }
    try { SmsTokenStore.save(getContext(), token); }
    catch (Exception e) { call.reject("secure_token_storage_failed", e); return; }
    JSObject result = new JSObject(); result.put("saved", true); call.resolve(result);
  }
  @PluginMethod public void getDeviceToken(PluginCall call) {
    try {
      String token = SmsTokenStore.read(getContext());
      JSObject result = new JSObject(); result.put("token", token); call.resolve(result);
    } catch (Exception e) { call.reject("secure_token_read_failed", e); }
  }
  @PluginMethod public void saveRadarKeywords(PluginCall call) {
    JSONArray keywords = call.getData().optJSONArray("keywords");
    if (keywords == null) keywords = new JSONArray();
    getContext().getSharedPreferences("modirino_sms", Context.MODE_PRIVATE)
      .edit().putString("keywords", keywords.toString()).apply();
    JSObject result = new JSObject(); result.put("saved", true);
    result.put("count", keywords.length()); call.resolve(result);
  }
  @PluginMethod public void saveSmsAutoReplyEnabled(PluginCall call) {
    boolean enabled = call.getBoolean("enabled", false);
    getContext().getSharedPreferences("modirino_sms", Context.MODE_PRIVATE)
      .edit().putBoolean("sms_auto_reply_enabled", enabled).apply();
    JSObject result = new JSObject(); result.put("saved", true); result.put("enabled", enabled); call.resolve(result);
  }
}
'''.replace("__PACKAGE__", package)
(base / "SmsRadarPlugin.java").write_text(plugin)

token_store = r'''package __PACKAGE__;
import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

public final class SmsTokenStore {
  private static final String ALIAS = "modirino_sms_device_token_v1";
  private static final String PREFS = "modirino_sms_secure";
  private SmsTokenStore() {}
  private static SecretKey key() throws Exception {
    KeyStore store = KeyStore.getInstance("AndroidKeyStore");
    store.load(null);
    if (!store.containsAlias(ALIAS)) {
      KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
      generator.init(new KeyGenParameterSpec.Builder(ALIAS,
        KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .setRandomizedEncryptionRequired(true).build());
      generator.generateKey();
    }
    return (SecretKey) store.getKey(ALIAS, null);
  }
  public static void save(Context context, String value) throws Exception {
    Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
    cipher.init(Cipher.ENCRYPT_MODE, key());
    byte[] encrypted = cipher.doFinal(value.getBytes(StandardCharsets.UTF_8));
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
      .putString("iv", Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP))
      .putString("ciphertext", Base64.encodeToString(encrypted, Base64.NO_WRAP)).apply();
  }
  public static String read(Context context) throws Exception {
    SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    String ivValue = prefs.getString("iv", ""), cipherValue = prefs.getString("ciphertext", "");
    if (ivValue.isEmpty() || cipherValue.isEmpty()) {
      // Migrate the previous private SharedPreferences token into Android Keystore encryption.
      SharedPreferences legacy = context.getSharedPreferences("modirino_sms", Context.MODE_PRIVATE);
      String oldToken = legacy.getString("device_token", "");
      if (oldToken.length() != 64) return "";
      save(context, oldToken);
      legacy.edit().remove("device_token").apply();
      return oldToken;
    }
    byte[] iv = Base64.decode(ivValue, Base64.NO_WRAP);
    byte[] encrypted = Base64.decode(cipherValue, Base64.NO_WRAP);
    Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
    cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, iv));
    return new String(cipher.doFinal(encrypted), StandardCharsets.UTF_8);
  }
}
'''.replace("__PACKAGE__", package)
(base / "SmsTokenStore.java").write_text(token_store)

receiver = r'''package __PACKAGE__;
import android.content.*;
import android.provider.Telephony;
import android.telephony.SmsMessage;
import android.util.Log;
import java.net.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import org.json.*;

public class SmsRadarReceiver extends BroadcastReceiver {
  private static String norm(String value) {
    return Normalizer.normalize(value == null ? "" : value, Normalizer.Form.NFKC)
      .replace('ي','ی').replace('ى','ی').replace('ك','ک')
      .replace("\u200c","").replace("\u200f","").toLowerCase();
  }
  private static boolean isSensitiveSms(String sender, String body) {
    String from = norm(sender), text = norm(body);
    if (from.matches("^\\+?\\d{3,8}$")) return true;
    if (from.matches(".*(بانک|bank|pasargad|mellat|saman|melli|tejarat|saderat|sepah|parsian|ayandeh|refah).*")) return true;
    if (text.matches("(?s).*(رمز پویا|رمز یکبار مصرف|رمز یکبارمصرف|رمز دوم|رمز ورود|کد تایید|کد تأیید|کد ورود|کد اعتبارسنجی|otp|one time password|verification code).*")) return true;
    if (text.matches("(?s).*(برداشت از حساب|واریز موفق|واریز به حساب|انتقال وجه انجام|تراکنش.{0,30}(موفق|ناموفق)|مانده حساب|موجودی حساب|خرید با کارت|پرداخت موفق|رمز اینترنت بانک|همراه بانک).*")) return true;
    return false;
  }
  @Override public void onReceive(Context context, Intent intent) {
    if (!Telephony.Sms.Intents.SMS_RECEIVED_ACTION.equals(intent.getAction())) return;
    SharedPreferences prefs = context.getSharedPreferences("modirino_sms", Context.MODE_PRIVATE);
    String token;
    try { token = SmsTokenStore.read(context); }
    catch (Exception e) { Log.e("ModirinoSmsRadar", "Secure SMS token unavailable", e); return; }
    if (token.length() != 64) return;
    boolean autoReplyEnabled = prefs.getBoolean("sms_auto_reply_enabled", false);
    JSONArray keys;
    try { keys = new JSONArray(prefs.getString("keywords", "[]")); }
    catch (Exception e) { return; }
    StringBuilder body = new StringBuilder(), sender = new StringBuilder();
    long received = System.currentTimeMillis();
    for (SmsMessage sms : Telephony.Sms.Intents.getMessagesFromIntent(intent)) {
      if (sms == null) continue;
      if (sender.length() == 0) sender.append(sms.getOriginatingAddress() == null ? "ناشناس" : sms.getOriginatingAddress());
      body.append(sms.getMessageBody() == null ? "" : sms.getMessageBody());
      if (sms.getTimestampMillis() > 0) received = sms.getTimestampMillis();
    }
    final String message = body.toString(), from = sender.toString();
    final long receivedAt = received;
    if (message.isEmpty() || from.isEmpty()) return;
    if (isSensitiveSms(from, message)) return;
    String normalized = norm(message);
    boolean matched = false;
    for (int i=0; i<keys.length(); i++) {
      String keyword = norm(keys.optString(i, ""));
      if (!keyword.isEmpty() && normalized.contains(keyword)) { matched = true; break; }
    }
    // By default only keyword matches leave the device. When the owner explicitly
    // enables AI SMS auto-reply, ordinary incoming text messages are also processed.
    if (!matched && !autoReplyEnabled) return;
    final PendingResult pending = goAsync();
    new Thread(() -> {
      HttpURLConnection connection = null;
      try {
        URL url = new URL("https://modirino-api.aliboysad2021.workers.dev/api/sms/ingest");
        connection = (HttpURLConnection) url.openConnection();
        connection.setRequestMethod("POST"); connection.setConnectTimeout(12000);
        connection.setReadTimeout(12000); connection.setDoOutput(true);
        connection.setRequestProperty("Content-Type", "application/json; charset=utf-8");
        connection.setRequestProperty("X-Modirino-SMS-Token", token);
        JSONObject payload = new JSONObject();
        payload.put("sender", from); payload.put("body", message);
        payload.put("received_at", new java.text.SimpleDateFormat(
          "yyyy-MM-dd'T'HH:mm:ss.SSSXXX", java.util.Locale.US
        ).format(new java.util.Date(receivedAt)));
        byte[] bytes = payload.toString().getBytes(StandardCharsets.UTF_8);
        try (OutputStream output = connection.getOutputStream()) { output.write(bytes); }
        int responseCode = connection.getResponseCode();
        String responseText = "";
        InputStream responseStream = responseCode >= 200 && responseCode < 300 ? connection.getInputStream() : connection.getErrorStream();
        if (responseStream != null) {
          ByteArrayOutputStream buffer = new ByteArrayOutputStream();
          byte[] chunk = new byte[2048]; int count;
          while ((count = responseStream.read(chunk)) != -1) buffer.write(chunk, 0, count);
          responseText = buffer.toString("UTF-8");
        }
        if (responseCode >= 200 && responseCode < 300 && !responseText.isEmpty()) {
          JSONObject result = new JSONObject(responseText);
          String reply = result.optString("sms_reply", "").trim();
          if (!reply.isEmpty() && android.content.pm.PackageManager.PERMISSION_GRANTED ==
              context.checkSelfPermission(android.Manifest.permission.SEND_SMS)) {
            android.telephony.SmsManager manager;
            if (android.os.Build.VERSION.SDK_INT >= 31) manager = context.getSystemService(android.telephony.SmsManager.class);
            else manager = android.telephony.SmsManager.getDefault();
            if (manager != null) {
              java.util.ArrayList<String> parts = manager.divideMessage(reply);
              if (parts.size() > 1) manager.sendMultipartTextMessage(from, null, parts, null, null);
              else manager.sendTextMessage(from, null, reply, null, null);
              Log.i("ModirinoSmsRadar", "AI SMS reply sent");
            }
          }
        }
        Log.i("ModirinoSmsRadar", "SMS radar response " + responseCode);
      } catch (Exception error) {
        Log.e("ModirinoSmsRadar", "SMS upload failed", error);
      } finally {
        if (connection != null) connection.disconnect();
        pending.finish();
      }
    }).start();
  }
}
'''.replace("__PACKAGE__", package)
(base / "SmsRadarReceiver.java").write_text(receiver)

activity = main.read_text()
if "SmsRadarPlugin.class" not in activity:
    if "import com.getcapacitor.BridgeActivity;" in activity:
        activity = activity.replace("import com.getcapacitor.BridgeActivity;",
                                    "import com.getcapacitor.BridgeActivity;\nimport android.os.Bundle;")
    activity = activity.replace("public class MainActivity extends BridgeActivity {",
        "public class MainActivity extends BridgeActivity {\n"
        "  @Override public void onCreate(Bundle savedInstanceState) {\n"
        "    registerPlugin(SmsRadarPlugin.class);\n"
        "    super.onCreate(savedInstanceState);\n"
        "  }")
    main.write_text(activity)

manifest = Path("android/app/src/main/AndroidManifest.xml")
xml = manifest.read_text()
receiver_tag = '<receiver android:name=".SmsRadarReceiver" android:enabled="true" android:exported="false"><intent-filter><action android:name="android.provider.Telephony.SMS_RECEIVED" /></intent-filter></receiver>'
if "SmsRadarReceiver" not in xml:
    xml = xml.replace("</application>", receiver_tag + "\n    </application>")
manifest.write_text(xml)
