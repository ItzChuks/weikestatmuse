// Your PocketBase backend URL (no trailing slash).
// After deploying the backend on Railway, paste its public domain here, e.g.
//   https://weike-backend-production.up.railway.app
const RAILWAY_URL = "https://weikestatmuse-production.up.railway.app";

const isLocal = ["localhost", "127.0.0.1"].includes(location.hostname);

export const PB_URL = window.WEIKE_PB_URL || (isLocal ? "http://127.0.0.1:8090" : RAILWAY_URL);

export const SITE_NAME = "Weike Stat Muse";
