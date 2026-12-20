package com.royals.electolab;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(BillingPlugin.class);
        registerPlugin(PlayStorePlugin.class);
        registerPlugin(PdfSharePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
