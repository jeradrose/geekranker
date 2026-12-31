import React from "react";
import { Button } from "@mui/material";

const PRESERVED_PREF_KEYS = ["savedUsernames", "singleColumnView", "gamesPerPage"] as const;

export const clearAppCacheSafely = (): void => {
  try {
    const saved: Array<[string, string]> = [];
    for (const key of PRESERVED_PREF_KEYS) {
      const val = localStorage.getItem(key);
      if (val !== null) {
        saved.push([key, val]);
      }
    }
    localStorage.clear();
    for (const [key, val] of saved) {
      localStorage.setItem(key, val);
    }
  } catch {
    try {
      localStorage.clear();
    } catch {
      // Ignore storage errors if storage is blocked or unavailable
    }
  }
};

export interface ErrorBoundaryProps {
  children: React.ReactNode;
  onReload?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error("Unhandled Geek Ranker error:", error, info);
  }

  private handleReload = (): void => {
    const reload = this.props.onReload ?? (() => window.location.reload());
    reload();
  };

  private handleClearCacheAndReload = (): void => {
    clearAppCacheSafely();
    this.handleReload();
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 16,
          backgroundColor: "#eee",
          fontFamily: "'Open Sans', sans-serif",
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            maxWidth: 460,
            width: "100%",
            padding: 24,
            borderRadius: 20,
            backgroundColor: "#fcfcfc",
            border: "3px solid #348CE9",
            textAlign: "center",
            boxSizing: "border-box",
          }}
        >
          <h1 style={{ fontSize: 20, margin: "0 0 8px 0", color: "#1f3b5c" }}>
            Something went wrong
          </h1>
          <p style={{ fontSize: 14, color: "#555", margin: "0 0 20px 0", fontWeight: 400 }}>
            An unexpected error interrupted Geek Ranker. Reloading usually fixes it — or clear cached game data if the problem persists.
          </p>
          <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
            <Button variant="contained" size="small" onClick={this.handleReload}>
              Reload
            </Button>
            <Button variant="outlined" size="small" onClick={this.handleClearCacheAndReload}>
              Clear cache &amp; reload
            </Button>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
