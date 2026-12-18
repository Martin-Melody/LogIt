import { browser } from "$app/environment";
import { apiClient } from "./client";
import { testServerConnection } from "./testConnection";
import { getServerMode } from "./serverConfig";

export type ConnectionState = "connected" | "disconnected" | "unknown";

class ConnectionStatus {
  state = $state<ConnectionState>("unknown");

  private intervalId: ReturnType<typeof setInterval> | null = null;

  async check(): Promise<void> {
    if (!browser) return;
    if (getServerMode() === "offline") {
      this.state = "unknown";
      return;
    }
    const result = await testServerConnection(apiClient.getBaseUrl());
    this.state = result === "ok" ? "connected" : "disconnected";
  }

  // The signal coming back or the app resuming only prompts a re-check; the server answers, not the event.
  private recheck = () => {
    if (document.visibilityState !== "hidden") void this.check();
  };

  startPolling(intervalMs = 30_000): void {
    if (this.intervalId) return;
    void this.check();
    this.intervalId = setInterval(() => void this.check(), intervalMs);
    window.addEventListener("online", this.recheck);
    // Losing signal too: "Offline" showed up to 30 s late in a workout (31.75).
    window.addEventListener("offline", this.recheck);
    document.addEventListener("visibilitychange", this.recheck);
  }

  stopPolling(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
      window.removeEventListener("online", this.recheck);
      window.removeEventListener("offline", this.recheck);
      document.removeEventListener("visibilitychange", this.recheck);
    }
  }
}

export const connectionStatus = new ConnectionStatus();
