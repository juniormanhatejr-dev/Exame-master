package mz.co.examemaster.utils;

import android.annotation.SuppressLint;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/**
 * Utilitário centralizado de segurança de navegação e WebView para o Exame Master.
 *
 * Responsabilidades:
 * 1. Impedir redireccionamentos automáticos ou não autorizados para domínios de tracking/publicidade.
 * 2. Permitir apenas ligações HTTPS para domínios educativos oficiais e autorizados.
 * 3. Desactivar funcionalidades de risco em WebViews (acesso a ficheiros locais, popups automáticos).
 */
public final class SafeNavigationHelper {

    private static final Set<String> ALLOWED_DOMAINS = Collections.unmodifiableSet(new HashSet<>(Arrays.asList(
            "examemaster.mz",
            "www.examemaster.mz",
            "examemaster.co.mz",
            "www.examemaster.co.mz",
            "commondatastorage.googleapis.com"
    )));

    private SafeNavigationHelper() {
    }

    /**
     * Valida se o URL utiliza HTTPS e pertence à lista de domínios educativos autorizados.
     */
    public static boolean isAllowedEducationalUrl(String rawUrl) {
        if (rawUrl == null || rawUrl.trim().isEmpty()) {
            return false;
        }
        Uri uri;
        try {
            uri = Uri.parse(rawUrl.trim());
        } catch (Exception e) {
            return false;
        }

        String scheme = uri.getScheme();
        String host = uri.getHost();
        if (scheme == null || host == null) {
            return false;
        }

        if (!"https".equalsIgnoreCase(scheme)) {
            return false;
        }

        String normalizedHost = host.toLowerCase(Locale.ROOT);
        for (String allowed : ALLOWED_DOMAINS) {
            if (normalizedHost.equals(allowed) || normalizedHost.endsWith("." + allowed)) {
                return true;
            }
        }
        return false;
    }

    /**
     * Configura uma instância de WebView com protecção estrita contra redireccionamentos externos,
     * popups de JavaScript e acesso indevido ao sistema de ficheiros.
     */
    @SuppressLint("SetJavaScriptEnabled")
    public static void configureSafeWebView(WebView webView) {
        if (webView == null) {
            return;
        }

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setDomStorageEnabled(false);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.setSafeBrowsingEnabled(true);
        }

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (request == null || request.getUrl() == null) {
                    return true;
                }
                String url = request.getUrl().toString();
                if (isAllowedEducationalUrl(url)) {
                    return false;
                }
                // Bloqueia qualquer redireccionamento para domínios externos não autorizados
                return true;
            }

            @Override
            @SuppressWarnings("deprecation")
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return !isAllowedEducationalUrl(url);
            }
        });
    }

    /**
     * Abre uma ligação externa no navegador apenas quando explicitamente solicitada pelo utilizador
     * e após validação rigorosa de esquema HTTPS e domínio autorizado.
     */
    public static boolean openExternalUrlSafely(Context context, String rawUrl) {
        if (context == null || !isAllowedEducationalUrl(rawUrl)) {
            if (context != null) {
                Toast.makeText(
                        context,
                        "Navegação bloqueada: domínio externo não autorizado.",
                        Toast.LENGTH_SHORT
                ).show();
            }
            return false;
        }

        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(rawUrl.trim()));
            intent.addCategory(Intent.CATEGORY_BROWSABLE);
            context.startActivity(intent);
            return true;
        } catch (Exception e) {
            return false;
        }
    }
}
