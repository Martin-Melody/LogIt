import type { CapacitorConfig } from "@capacitor/cli";

const devServerUrl = process.env.CAPACITOR_DEV_URL;

const config: CapacitorConfig = {
  appId: "ie.logit.app",
  appName: "LogIt",
  webDir: "build",
  server: {
    // http/cleartext are only for local live-reload against CAPACITOR_DEV_URL —
    // production builds must use the default https scheme (no cleartext traffic).
    ...(devServerUrl && {
      url: devServerUrl,
      androidScheme: "http",
      cleartext: true,
    }),
  },
  plugins: {
    CapacitorSQLite: {
      iosDatabaseLocation: "Library/Databases",
      androidIsEncryption: false,
    },
    SplashScreen: {
      // Held until the web layer calls SplashScreen.hide() (see lib/platform/nativeShell.ts),
      // so users never see a white flash between the native splash and the app.
      launchAutoHide: false,
      backgroundColor: "#0e0e10", // the mark's launcher black (res/values/ic_launcher_background.xml)
      androidScaleType: "CENTER_CROP",
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: false,
    },
    LocalNotifications: {
      // The LogIt plates (scripts/brandMark.mjs, small cut) instead of the generic bell, on Plan Blue.
      smallIcon: "ic_stat_logit",
      iconColor: "#00BCFF",
    },
  },
};

export default config;
