package com.royals.electolab;

import android.graphics.Color;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(BillingPlugin.class);
        registerPlugin(PlayStorePlugin.class);
        registerPlugin(PdfSharePlugin.class);
        super.onCreate(savedInstanceState);

        // Prevent white screen flashes on Android WebView surface transitions & ad returns
        int darkBg = Color.parseColor("#050811");
        if (getWindow() != null && getWindow().getDecorView() != null) {
            getWindow().getDecorView().setBackgroundColor(darkBg);
        }
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().setBackgroundColor(darkBg);
        }
    }
}
