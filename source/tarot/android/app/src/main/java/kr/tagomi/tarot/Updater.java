package kr.tagomi.tarot;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * 자동 업데이트: 공개 배포 저장소(freemaker-updete)의 tarot/update.json 을 읽어
 * 설치된 versionCode 보다 크면 APK 를 내려받고, SHA-256 과 패키지·버전을 확인한 뒤 설치 창을 띄운다.
 * 토큰이 필요 없다. 같은 서명 키로 만든 APK 만 안드로이드가 설치를 허락한다.
 */
class Updater {
    interface Sink { void send(String event, JSONObject data); }

    static final String BASE = "https://raw.githubusercontent.com/tarotbear/freemaker-updete/main/";
    static final String MANIFEST = BASE + "tarot/update.json";
    private static final String ACTION_INSTALL = "kr.tagomi.tarot.INSTALL_RESULT";

    private final Activity act;
    private final Sink sink;
    private final SharedPreferences prefs;
    private volatile boolean busy;
    private JSONObject latest; // 마지막으로 찾은 새 버전 정보

    Updater(Activity act, Sink sink) {
        this.act = act;
        this.sink = sink;
        this.prefs = act.getSharedPreferences("updater", Context.MODE_PRIVATE);
        // 예전 버전(1.1.0)이 저장했을 수 있는 저장소·토큰 설정은 더 쓰지 않으므로 지운다
        if (prefs.contains("token") || prefs.contains("repo")) prefs.edit().remove("token").remove("repo").apply();
    }

    // ------------------------------------------------------------------ 설정
    JSONObject config() {
        JSONObject o = new JSONObject();
        try {
            o.put("auto", prefs.getBoolean("auto", true));
            o.put("version", currentVersionName());
            o.put("versionCode", currentVersionCode());
            o.put("lastCheck", prefs.getLong("lastCheck", 0));
        } catch (Exception ignored) { }
        return o;
    }

    void setAuto(boolean auto) { prefs.edit().putBoolean("auto", auto).apply(); }

    String currentVersionName() {
        try { return pkgInfo().versionName; } catch (Exception e) { return "?"; }
    }

    long currentVersionCode() {
        try {
            PackageInfo p = pkgInfo();
            return Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode;
        } catch (Exception e) { return 0; }
    }

    private PackageInfo pkgInfo() throws PackageManager.NameNotFoundException {
        return act.getPackageManager().getPackageInfo(act.getPackageName(), 0);
    }

    /** 앱을 켤 때: 자동 확인이 켜져 있고 6시간이 지났으면 조용히 확인한다. */
    void autoCheck() {
        if (!prefs.getBoolean("auto", true)) return;
        long last = prefs.getLong("lastCheck", 0);
        if (System.currentTimeMillis() - last < 6L * 3600 * 1000) return;
        check(true);
    }

    // ------------------------------------------------------------------ 확인
    void check(boolean quiet) {
        if (busy) {
            // 답을 보내지 않으면 화면의 [지금 확인] 버튼이 계속 "확인 중…"으로 남는다
            if (!quiet) {
                JSONObject b = new JSONObject();
                put(b, "state", "busy");
                put(b, "message", "이미 확인하거나 내려받는 중입니다. 잠시 뒤 다시 눌러 주세요.");
                sink.send("check", b);
            }
            return;
        }
        busy = true;
        new Thread(() -> {
            JSONObject out = new JSONObject();
            try {
                out.put("quiet", quiet);
                // raw.githubusercontent.com 은 몇 분 캐시하므로 쿼리로 우회한다
                String body = new String(get(MANIFEST + "?t=" + System.currentTimeMillis() / 60000, null), "UTF-8");
                JSONObject m = new JSONObject(body);
                prefs.edit().putLong("lastCheck", System.currentTimeMillis()).apply();
                long code = m.getLong("versionCode");
                if (code <= currentVersionCode()) {
                    out.put("state", "none");
                    out.put("version", currentVersionName());
                } else {
                    String apk = m.getString("apk");
                    if (!apk.matches("[A-Za-z0-9_./-]+\\.apk") || apk.contains("..")) throw new Exception("업데이트 정보가 올바르지 않습니다");
                    latest = new JSONObject();
                    latest.put("version", m.optString("versionName", String.valueOf(code)));
                    latest.put("versionCode", code);
                    latest.put("notes", m.optString("notes", ""));
                    latest.put("size", m.optLong("size", 0));
                    latest.put("sha256", m.getString("sha256").toLowerCase());
                    latest.put("url", BASE + apk);
                    out.put("state", "available");
                    out.put("version", latest.getString("version"));
                    out.put("notes", latest.getString("notes"));
                    out.put("size", latest.getLong("size"));
                }
            } catch (HttpError he) {
                put(out, "state", "error");
                put(out, "message", he.code == 404 ? "아직 올라온 업데이트가 없습니다." : "업데이트 서버 응답 오류 (" + he.code + ")");
            } catch (Exception e) {
                put(out, "state", "error");
                put(out, "message", e.getMessage() != null && e.getMessage().contains("업데이트") ? e.getMessage() : "업데이트 확인 실패: 인터넷 연결을 확인해 주세요.");
            } finally {
                busy = false;
            }
            sink.send("check", out);
        }).start();
    }

    // ------------------------------------------------------------------ 내려받기·설치
    void downloadAndInstall() {
        if (busy || latest == null) {
            JSONObject o = new JSONObject();
            put(o, "state", "error");
            put(o, "message", busy ? "다른 업데이트 작업이 진행 중입니다. 잠시 뒤 다시 눌러 주세요." : "업데이트 정보를 다시 확인해 주세요 (설정 › 앱 업데이트 › 지금 확인).");
            sink.send("install", o);
            return;
        }
        if (Build.VERSION.SDK_INT >= 26 && !act.getPackageManager().canRequestPackageInstalls()) {
            JSONObject o = new JSONObject();
            put(o, "state", "permission");
            put(o, "message", "‘이 출처의 앱 설치 허용’을 켠 뒤 다시 [업데이트]를 눌러 주세요.");
            sink.send("install", o);
            act.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + act.getPackageName())));
            return;
        }
        busy = true;
        new Thread(() -> {
            JSONObject o = new JSONObject();
            try {
                File dir = new File(act.getCacheDir(), "update");
                dir.mkdirs();
                for (File f : dir.listFiles()) f.delete();
                File apk = new File(dir, "tagomi-" + latest.getString("version") + ".apk");
                final long size = latest.optLong("size");
                java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-256");
                try (OutputStream os = new java.security.DigestOutputStream(new FileOutputStream(apk), md)) {
                    get(latest.getString("url") + "?v=" + latest.getLong("versionCode"), new Progress(os, size));
                }
                StringBuilder hex = new StringBuilder();
                for (byte b : md.digest()) hex.append(String.format("%02x", b));
                if (!hex.toString().equals(latest.getString("sha256"))) { apk.delete(); throw new Exception("받은 파일이 손상되었습니다 (SHA-256 불일치). 다시 시도해 주세요"); }
                // 받은 파일이 이 앱의 더 새 버전인지 확인
                PackageInfo pi = act.getPackageManager().getPackageArchiveInfo(apk.getPath(), 0);
                if (pi == null || !act.getPackageName().equals(pi.packageName)) throw new Exception("받은 파일이 이 앱이 아닙니다");
                long code = Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode;
                if (code <= currentVersionCode()) throw new Exception("받은 파일이 지금보다 새 버전이 아닙니다");
                install(apk);
                put(o, "state", "installing");
            } catch (Exception e) {
                put(o, "state", "error");
                put(o, "message", e.getMessage() != null && e.getMessage().contains("파일") ? e.getMessage() : "내려받기 실패: 인터넷 연결을 확인해 주세요.");
            } finally {
                busy = false;
            }
            sink.send("install", o);
        }).start();
    }

    private void install(File apk) throws Exception {
        PackageInstaller pi = act.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(act.getPackageName());
        if (Build.VERSION.SDK_INT >= 31) params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        int id = pi.createSession(params);
        try (PackageInstaller.Session s = pi.openSession(id)) {
            try (InputStream in = new FileInputStream(apk); OutputStream out = s.openWrite("base.apk", 0, apk.length())) {
                byte[] buf = new byte[65536]; int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                s.fsync(out);
            }
            Intent cb = new Intent(ACTION_INSTALL).setPackage(act.getPackageName());
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            PendingIntent p = PendingIntent.getBroadcast(act, id, cb, flags);
            s.commit(p.getIntentSender());
        }
    }

    /** 설치 결과를 받는다. 사용자 확인이 필요하면 설치 확인 창을 연다. */
    BroadcastReceiver receiver() {
        return new BroadcastReceiver() {
            @Override
            public void onReceive(Context c, Intent i) {
                int status = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
                JSONObject o = new JSONObject();
                if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                    Intent confirm = i.getParcelableExtra(Intent.EXTRA_INTENT);
                    if (confirm != null) {
                        confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        try { act.startActivity(confirm); } catch (Exception ignored) { }
                    }
                    put(o, "state", "confirm");
                } else if (status == PackageInstaller.STATUS_SUCCESS) {
                    put(o, "state", "done");
                } else {
                    put(o, "state", "error");
                    String m = i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
                    put(o, "message", "설치가 막혔습니다" + (m != null ? " (" + m + ")" : "") + ". 보안 설정(자동 차단 등)이 켜져 있으면 설치가 거부될 수 있습니다.");
                }
                sink.send("install", o);
            }
        };
    }

    IntentFilter filter() { return new IntentFilter(ACTION_INSTALL); }

    // ------------------------------------------------------------------ HTTP
    static class HttpError extends Exception { final int code; HttpError(int c) { super("HTTP " + c); code = c; } }

    class Progress extends OutputStream {
        final OutputStream os; final long total; long done; int lastPct = -1;
        Progress(OutputStream os, long total) { this.os = os; this.total = total; }
        @Override public void write(int b) throws java.io.IOException { write(new byte[]{(byte) b}, 0, 1); }
        @Override public void write(byte[] b, int off, int len) throws java.io.IOException {
            os.write(b, off, len); done += len;
            int pct = total > 0 ? (int) (done * 100 / total) : -1;
            if (pct != lastPct && pct >= 0) {
                lastPct = pct;
                JSONObject o = new JSONObject(); put(o, "state", "progress"); put(o, "pct", pct);
                sink.send("install", o);
            }
        }
    }

    /** GET (리다이렉트는 https 로만 따라간다). sinkOut 이 있으면 그쪽으로 흘려보낸다. */
    private byte[] get(String url, OutputStream sinkOut) throws Exception {
        String u = url;
        for (int hop = 0; hop < 5; hop++) {
            if (!u.startsWith("https://")) throw new Exception("안전하지 않은 주소");
            HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setRequestProperty("User-Agent", "TagomiTarot-Updater");
            c.setRequestProperty("Cache-Control", "no-cache");
            int code = c.getResponseCode();
            if (code >= 300 && code < 400) {
                String loc = c.getHeaderField("Location");
                c.disconnect();
                if (loc == null) throw new HttpError(code);
                u = new URL(new URL(u), loc).toString();
                continue;
            }
            if (code != 200) { c.disconnect(); throw new HttpError(code); }
            try (InputStream in = c.getInputStream()) {
                OutputStream out = sinkOut != null ? sinkOut : new ByteArrayOutputStream();
                byte[] buf = new byte[65536]; int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                return sinkOut != null ? new byte[0] : ((ByteArrayOutputStream) out).toByteArray();
            } finally { c.disconnect(); }
        }
        throw new Exception("너무 많은 이동");
    }

    private static void put(JSONObject o, String k, Object v) { try { o.put(k, v); } catch (Exception ignored) { } }
}
