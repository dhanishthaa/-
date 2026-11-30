import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SEO_PAGES, renderStaticSeoHead } from "./seo/site";

const indexDocument = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const homeDocument = readFileSync(new URL("../home/index.html", import.meta.url), "utf8");
const adminDocument = readFileSync(new URL("../isth/frag/minda/index.html", import.meta.url), "utf8");
const serverDocument = readFileSync(new URL("../../server/index.ts", import.meta.url), "utf8");
const cloudflareHeaders = readFileSync(new URL("../public/_headers", import.meta.url), "utf8");
const routeDocuments = [
  homeDocument,
  readFileSync(new URL("../about/index.html", import.meta.url), "utf8"),
];
const securityDocuments = [...routeDocuments, adminDocument];
const routeBootstrap = readFileSync(new URL("../public/isth-route-bootstrap.js", import.meta.url), "utf8");

describe("static-host security policy", () => {
  it("declares a restrictive Content Security Policy compatible with Supabase and required assets", () => {
    expect(indexDocument).toContain('http-equiv="Content-Security-Policy"');
    expect(indexDocument).toContain("default-src 'self'");
    expect(indexDocument).toContain("script-src 'self' https://www.instagram.com https://static.cloudflareinsights.com");
    expect(indexDocument).toContain("frame-src https://www.instagram.com");
    expect(indexDocument).toContain("object-src 'none'");
    expect(indexDocument).toContain("base-uri 'self'");
    expect(indexDocument).toContain("connect-src 'self' https://nhdjqitrvyblhmbpgkax.supabase.co");
    expect(indexDocument).not.toContain("myshopify.com");
    expect(indexDocument).not.toMatch(/connect-src[^\"]*https:\/\/\*\.(?:myshopify|shopify)\.com/);
    expect(indexDocument).toContain("style-src 'self' 'unsafe-inline' https://fonts.googleapis.com");
    expect(indexDocument).toContain("font-src 'self' data: https://fonts.gstatic.com");
    expect(indexDocument).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(homeDocument).toContain("script-src 'self' https://www.instagram.com https://static.cloudflareinsights.com");
    expect(homeDocument).toContain("frame-src https://www.instagram.com");
    securityDocuments.forEach((document) => {
      expect(document).toContain("connect-src 'self'");
      expect(document).not.toContain("myshopify.com");
      expect(document).not.toMatch(/connect-src[^\"]*https:\/\/\*\.(?:myshopify|shopify)\.com/);
    });
    expect(serverDocument).toContain("connect-src 'self'");
    expect(serverDocument).not.toContain("myshopify.com");
    expect(serverDocument).not.toMatch(/connect-src[^\"]*https:\/\/\*\.(?:myshopify|shopify)\.com/);
    expect(serverDocument).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(cloudflareHeaders).not.toContain("Content-Security-Policy");
  });

  it("keeps the landing route bootstrap and its initial paint styles in same-origin assets", () => {
    expect(indexDocument).toContain('href="/isth-boot.css?v=20261031-2"');
    expect(indexDocument).toContain('src="/isth-route-bootstrap.js"');
    expect(indexDocument).not.toMatch(/<script>\s*\(function/);
    expect(routeBootstrap).toContain("window.history.replaceState");
    expect(routeBootstrap).toContain('classList.remove("isth-landing-boot")');
    expect(indexDocument).toContain('<meta name="theme-color" content="#080808" />');
  });

  it("uses the centralized build-time SEO title system", () => {
    expect(indexDocument).toContain("<!--isth-seo-head-->");
    expect(indexDocument).not.toContain("<title>");
    routeDocuments.forEach((document) => expect(document).not.toContain("<title>"));
    expect(renderStaticSeoHead(SEO_PAGES.landing)).toContain("<title>ISTH Perfumes &amp; Fragrances | Official Website</title>");
  });
});
