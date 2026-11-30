import express from "express";
import { createServer } from "http";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const server = createServer(app);
  app.disable("x-powered-by");
  app.use((_req, res, next) => {
    res.setHeader("Content-Security-Policy", "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; img-src 'self' https: data: blob:; media-src 'self' https: blob:; font-src 'self' https://fonts.cdnfonts.com data:; style-src 'self' 'unsafe-inline' https://fonts.cdnfonts.com; script-src 'self' https://www.instagram.com https://static.cloudflareinsights.com; connect-src 'self' https://*.supabase.co https://www.instagram.com https://cloudflareinsights.com https://*.cloudflareinsights.com; upgrade-insecure-requests");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    next();
  });

  // Keep the server fallback consistent with the Cloudflare Pages _redirects file.
  // Query strings are preserved so old inbound links do not lose campaign/order context.
  const legacyProductRedirects: Record<string, string> = {
    "/products/eclat-courinne/": "/products/first-love/",
    "/products/lesprit-epice/": "/products/cashmere-oud/",
    "/products/17k-pirate/": "/products/orion/",
    "/products/sacree-marine/": "/products/the-ocean/",
    "/products/nuit-de-velours/": "/products/velvet-night/",
    "/products/enigme-imperial/": "/products/imperial/",
    "/products/reve-oud/": "/products/northern-star/",
  };
  app.use((req, res, next) => {
    const target = legacyProductRedirects[req.path];
    if (!target) return next();
    const query = req.originalUrl.includes("?") ? req.originalUrl.slice(req.originalUrl.indexOf("?")) : "";
    return res.redirect(301, `${target}${query}`);
  });

  // Serve static files from dist/public in production
  const staticPath =
    process.env.NODE_ENV === "production"
      ? path.resolve(__dirname, "public")
      : path.resolve(__dirname, "..", "dist", "public");

  app.use(express.static(staticPath));

  // Handle client-side routing - serve index.html for all routes
  app.get("/{*splat}", (_req, res) => {
    res.sendFile(path.join(staticPath, "index.html"));
  });

  const port = process.env.PORT || 3000;

  server.listen(port, () => {
    console.log(`Server running on http://localhost:${port}/`);
  });
}

startServer().catch(console.error);
