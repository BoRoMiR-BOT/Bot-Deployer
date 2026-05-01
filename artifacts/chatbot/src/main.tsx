import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

function getOrCreateUserId(): string {
  let userId = localStorage.getItem("byteghost_user_id");
  if (!userId) {
    userId = crypto.randomUUID();
    localStorage.setItem("byteghost_user_id", userId);
  }
  return userId;
}

const userId = getOrCreateUserId();

const originalFetch = window.fetch.bind(window);
window.fetch = function (input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  if (url.includes("/api/")) {
    const headers = new Headers(init?.headers);
    headers.set("x-user-id", userId);
    return originalFetch(input, { ...init, headers });
  }
  return originalFetch(input, init);
};

createRoot(document.getElementById("root")!).render(<App />);
