// Regression tests for the shared launcher endpoint's cross-browser behavior.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

async function loadWorker() {
  const source = fs.readFileSync("worker.js", "utf8");
  const url = "data:text/javascript;base64," + Buffer.from(source).toString("base64");
  return (await import(url)).default;
}

function mockAssets() {
  const requests = [];
  return {
    requests,
    ASSETS: {
      async fetch(request) {
        requests.push(request);
        return new Response("window.__shauryaLauncherLoaded = true;", {
          status: 200,
          headers: {"Content-Type": "text/javascript"}
        });
      }
    }
  };
}

test("cross-origin Safari-like GET does not forward browser request headers", async () => {
  const worker = await loadWorker();
  const assets = mockAssets();
  const response = await worker.fetch(new Request("https://navigation.shauryaswebsites.com/launcher.js", {
    headers: {
      Origin: "https://gerry.shauryaswebsites.com",
      Referer: "https://gerry.shauryaswebsites.com/",
      "Sec-Fetch-Site": "cross-site",
      "User-Agent": "Safari"
    }
  }), assets);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("Content-Type"), /text\/javascript/);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "https://gerry.shauryaswebsites.com");
  assert.equal(assets.requests.length, 1);
  assert.equal(assets.requests[0].method, "GET");
  assert.equal(assets.requests[0].headers.get("Origin"), null);
  assert.equal(assets.requests[0].headers.get("Referer"), null);
  assert.equal(assets.requests[0].headers.get("Sec-Fetch-Site"), null);
});

test("Chrome-like HEAD returns headers without a response body", async () => {
  const worker = await loadWorker();
  const assets = mockAssets();
  const response = await worker.fetch(new Request("https://navigation.shauryaswebsites.com/launcher.js", {
    method: "HEAD",
    headers: { Origin: "https://feedback.shauryaswebsites.com", "Sec-Fetch-Mode": "no-cors" }
  }), assets);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "https://feedback.shauryaswebsites.com");
  assert.equal(await response.text(), "");
  assert.equal(assets.requests[0].headers.get("Origin"), null);
});

test("preflight allows trusted origins only", async () => {
  const worker = await loadWorker();
  const assets = mockAssets();
  const allowed = await worker.fetch(new Request("https://navigation.shauryaswebsites.com/launcher.js", {
    method: "OPTIONS", headers: {Origin: "https://conquest.shauryaswebsites.com"}
  }), assets);
  assert.equal(allowed.status, 204);
  assert.equal(allowed.headers.get("Access-Control-Allow-Origin"), "https://conquest.shauryaswebsites.com");
  const denied = await worker.fetch(new Request("https://navigation.shauryaswebsites.com/launcher.js", {
    method: "OPTIONS", headers: {Origin: "https://unrelated.example"}
  }), assets);
  assert.equal(denied.status, 403);
  assert.equal(assets.requests.length, 0);
});

test("successful requests without Origin work as ordinary scripts", async () => {
  const worker = await loadWorker();
  const assets = mockAssets();
  const result = await worker.fetch(new Request("https://navigation.shauryaswebsites.com/launcher.js"), assets);
  assert.equal(result.status, 200);
  assert.match(await result.text(), /__shauryaLauncherLoaded/);
});
