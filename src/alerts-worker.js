import "./service.js";
import { read } from "./connections.js";
self.addEventListener("activate", (event) => event.waitUntil(read()));

// An unpacked upgrade can open a dashboard while the previous registration
// still controls it. Activate this build without waiting for that tab to close.
self.addEventListener("install", (event) =>
  event.waitUntil(self.skipWaiting()),
);
