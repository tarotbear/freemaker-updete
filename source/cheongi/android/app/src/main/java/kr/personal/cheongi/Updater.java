package kr.personal.cheongi;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.widget.ProgressBar;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/**
 * 자동 업데이트.
 * 공개 GitHub 저장소(freemaker-updete)에서 update.json 을 읽어 versionCode 가 더 크면
 * APK 를 내려받아 SHA-256 을 확인한 뒤 PackageInstaller 로 설치 화면을 띄운다.
 * (같은 서명 키로 만든 APK 만 설치되므로 다른 사람이 만든 APK 로 바뀔 수 없다)
 */
final class Updater {
    private static final String BASE = BuildConfig.UPDATE_BASE;
    private static final String MANIFEST = "cheongi/update.json";
    private static final String ACTION_INSTALL = "kr.personal.cheongi.INSTALL_STATUS";
    private static final long AUTO_INTERVAL_MS = 6L * 3600_000L;

    private final Activity act;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private JSONObject pending;   // 설치 권한 설정에서 돌아오면 이어서 설치할 정보
    private boolean busy;

    Updater(Activity act) { this.act = act; }

    static int currentCode(Context c) {
        try {
            PackageInfo p = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
            return Build.VERSION.SDK_INT >= 28 ? (int) p.getLongVersionCode() : p.versionCode;
        } catch (Exception e) { return 0; }
    }

    /** 앱 시작 시: 6시간에 한 번만 조용히 확인 */
    void autoCheck() {
        SharedPreferences sp = act.getSharedPreferences("update", Context.MODE_PRIVATE);
        long now = System.currentTimeMillis();
        if (now - sp.getLong("last", 0) < AUTO_INTERVAL_MS) return;
        sp.edit().putLong("last", now).apply();
        check(false);
    }

    /** manual=true 이면 '최신 버전입니다'·오류도 알려 준다 */
    void check(boolean manual) {
        if (busy) return;
        busy = true;
        new Thread(() -> {
            try {
                JSONObject m = new JSONObject(new String(get(MANIFEST, null), "UTF-8"));
                int code = m.getInt("versionCode");
                ui.post(() -> {
                    busy = false;
                    if (code > currentCode(act)) askInstall(m);
                    else if (manual) toast("최신 버전입니다 (v" + BuildConfig.VERSION_NAME + ")");
                });
            } catch (Exception e) {
                ui.post(() -> { busy = false; if (manual) toast("업데이트 확인 실패: " + e.getMessage()); });
            }
        }).start();
    }

    private void askInstall(JSONObject m) {
        if (act.isFinishing()) return;
        new AlertDialog.Builder(act)
                .setTitle("새 버전 v" + m.optString("versionName"))
                .setMessage(m.optString("notes", "새 버전이 있습니다."))
                .setPositiveButton("업데이트", (d, w) -> install(m))
                .setNegativeButton("나중에", null)
                .show();
    }

    private void install(JSONObject m) {
        if (Build.VERSION.SDK_INT >= 26 && !act.getPackageManager().canRequestPackageInstalls()) {
            pending = m;
            toast("'이 출처 허용'을 켠 뒤 뒤로 돌아오세요");
            act.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + act.getPackageName())));
            return;
        }
        ProgressBar bar = new ProgressBar(act, null, android.R.attr.progressBarStyleHorizontal);
        bar.setMax(100);
        bar.setPadding(48, 32, 48, 32);
        AlertDialog dlg = new AlertDialog.Builder(act).setTitle("내려받는 중…").setView(bar).setCancelable(false).show();
        busy = true;
        new Thread(() -> {
            PackageInstaller.Session session = null;
            try {
                PackageInstaller pi = act.getPackageManager().getPackageInstaller();
                PackageInstaller.SessionParams sp = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                sp.setAppPackageName(act.getPackageName());
                int id = pi.createSession(sp);
                session = pi.openSession(id);
                MessageDigest sha = MessageDigest.getInstance("SHA-256");
                try (OutputStream out = session.openWrite("cheongi.apk", 0, -1)) {
                    stream(m.getString("apk"), out, sha, bar);
                    session.fsync(out);
                }
                String want = m.optString("sha256", "").toLowerCase();
                if (!want.isEmpty() && !want.equals(hex(sha.digest()))) throw new Exception("파일 검증(SHA-256) 실패");
                Intent cb = new Intent(ACTION_INSTALL).setPackage(act.getPackageName());
                int fl = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
                session.commit(PendingIntent.getBroadcast(act, id, cb, fl).getIntentSender());
                session.close();
                ui.post(dlg::dismiss);
            } catch (Exception e) {
                if (session != null) session.abandon();
                ui.post(() -> { dlg.dismiss(); toast("업데이트 실패: " + e.getMessage()); });
            } finally {
                ui.post(() -> busy = false);
            }
        }).start();
    }

    /** 설치 권한 설정 화면에서 돌아왔을 때 */
    void onResume() {
        if (pending == null) return;
        JSONObject m = pending;
        pending = null;
        if (Build.VERSION.SDK_INT < 26 || act.getPackageManager().canRequestPackageInstalls()) install(m);
    }

    /** PackageInstaller 결과: 사용자 확인이 필요하면 설치 화면을 띄운다 */
    final BroadcastReceiver receiver = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) {
            int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                Intent confirm = i.getParcelableExtra(Intent.EXTRA_INTENT);
                if (confirm != null) act.startActivity(confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            } else if (st != PackageInstaller.STATUS_SUCCESS) {
                toast("설치 취소 또는 실패: " + i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
            }
        }
    };

    void register() {
        IntentFilter f = new IntentFilter(ACTION_INSTALL);
        if (Build.VERSION.SDK_INT >= 33) act.registerReceiver(receiver, f, Context.RECEIVER_NOT_EXPORTED);
        else act.registerReceiver(receiver, f);
    }

    void unregister() {
        try { act.unregisterReceiver(receiver); } catch (Exception ignored) { }
    }

    // ---------- 네트워크 ----------
    private static HttpURLConnection open(String path) throws Exception {
        // 캐시를 피하려고 시각을 붙인다
        HttpURLConnection c = (HttpURLConnection) new URL(BASE + path + "?t=" + System.currentTimeMillis()).openConnection();
        c.setUseCaches(false);
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setRequestProperty("User-Agent", "cheongi-updater");
        int rc = c.getResponseCode();
        if (rc != 200) { c.disconnect(); throw new Exception("서버 응답 " + rc); }
        return c;
    }

    private static byte[] get(String path, MessageDigest sha) throws Exception {
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        stream(path, bo, sha, null);
        return bo.toByteArray();
    }

    private static void stream(String path, OutputStream out, MessageDigest sha, ProgressBar bar) throws Exception {
        HttpURLConnection c = open(path);
        try (InputStream in = c.getInputStream()) {
            long total = c.getContentLengthLong(), done = 0;
            if (bar != null && total <= 0) bar.post(() -> bar.setIndeterminate(true));
            byte[] buf = new byte[65536];
            int n, lastPct = -1;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                if (sha != null) sha.update(buf, 0, n);
                done += n;
                if (bar != null && total > 0) {
                    int pct = (int) (done * 100 / total);
                    if (pct != lastPct) { lastPct = pct; final int p = pct; bar.post(() -> bar.setProgress(p)); }
                }
            }
        } finally { c.disconnect(); }
    }

    private static String hex(byte[] b) {
        StringBuilder s = new StringBuilder();
        for (byte x : b) s.append(String.format("%02x", x));
        return s.toString();
    }

    private void toast(String s) { Toast.makeText(act, s, Toast.LENGTH_LONG).show(); }
}
