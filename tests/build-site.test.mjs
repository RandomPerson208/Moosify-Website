import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../scripts/build-site.mjs", import.meta.url));
let out;

function build(env = {}) {
  return spawnSync(process.execPath, [script], {
    env: { PATH: process.env.PATH, OUT_DIR: out, ...env },
    encoding: "utf8"
  });
}

function allFiles(dir, prefix = "") {
  return readdirSync(dir, { withFileTypes: true }).flatMap((item) =>
    item.isDirectory() ? allFiles(join(dir, item.name), `${prefix}${item.name}/`) : [`${prefix}${item.name}`]
  );
}

describe("Static site build (Vercel)", () => {
  before(() => { out = mkdtempSync(join(tmpdir(), "moosify-site-")); });
  after(() => { rmSync(out, { recursive: true, force: true }); });

  it("fills in the Worker URL, chat status and Google client ID on every page", () => {
    const result = build({ API_URL: "https://api.example.com", CHAT_STATUS: "down", GOOGLE_CLIENT_ID: "abc.apps.googleusercontent.com" });
    assert.strictEqual(result.status, 0, result.stderr);
    for (const page of ["index.html", "404.html", "shop/phones/index.html", "chat/index.html", "checkout/index.html"]) {
      const html = readFileSync(join(out, page), "utf8");
      assert.match(html, /apiUrl: "https:\/\/api\.example\.com"/, page);
      assert.match(html, /chatStatus: "down"/, page);
      assert.match(html, /googleClientId: "abc\.apps\.googleusercontent\.com"/, page);
      assert.doesNotMatch(html, /__[A-Z_]+_PLACEHOLDER__/, page);
    }
  });

  it("works with no environment variables, using scripts/site-config.json", () => {
    const defaults = JSON.parse(readFileSync(fileURLToPath(new URL("../scripts/site-config.json", import.meta.url)), "utf8"));
    assert.match(defaults.apiUrl, /^https:\/\//);
    assert.match(defaults.googleClientId, /\.apps\.googleusercontent\.com$/);
    const result = build({ VERCEL_ENV: "production" });
    assert.strictEqual(result.status, 0, result.stderr);
    const html = readFileSync(join(out, "index.html"), "utf8");
    assert.match(html, /chatStatus: "up"/);
    assert.ok(html.includes(`apiUrl: ${JSON.stringify(defaults.apiUrl)}`));
    assert.ok(html.includes(`googleClientId: ${JSON.stringify(defaults.googleClientId)}`));
  });

  it("includes every page route and the shared assets", () => {
    build({ API_URL: "https://api.example.com" });
    for (const file of [
      "index.html", "404.html", "google0dc127fce4c14c1e.html", "assets/moosify.js", "assets/moosify.css",
      "login/index.html", "chat/index.html", "cart/index.html", "checkout/index.html", "products/index.html",
      "shop/index.html", "features/index.html", "mobile-lab/index.html", "shop/phones/index.html",
      "playroom/index.html", "playroom/excuses/index.html", "playroom/courtroom/index.html", "playroom/pet-rock/index.html", "playroom/button/index.html"
    ]) {
      assert.ok(existsSync(join(out, file)), file);
    }
  });

  it("never publishes source code, tests, secrets or config", () => {
    build({ API_URL: "https://api.example.com" });
    const files = allFiles(out);
    const forbidden = /(^|\/)(\.env|\.git|node_modules|tests|migrations|scripts|server\.mjs|cloudflare-worker\.js|accounts\.js|moosy-prompt\.js|wrangler\.toml|package(-lock)?\.json|vercel\.json|\.DS_Store)(\/|$)/;
    assert.deepStrictEqual(files.filter((file) => forbidden.test(file)), []);
  });

  it("lets environment variables override the defaults", () => {
    const result = build({ VERCEL_ENV: "production", API_URL: "https://other.example.com", GOOGLE_CLIENT_ID: "override.apps.googleusercontent.com" });
    assert.strictEqual(result.status, 0, result.stderr);
    const html = readFileSync(join(out, "index.html"), "utf8");
    assert.match(html, /apiUrl: "https:\/\/other\.example\.com"/);
    assert.match(html, /googleClientId: "override\.apps\.googleusercontent\.com"/);
  });
});
