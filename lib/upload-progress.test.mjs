import { strict as assert } from "node:assert";
import test from "node:test";
import { readFileSync } from "node:fs";
import { buildUploadRequest, cleanPath, displayPercent, uploadWithProgress } from "./upload-progress.ts";
import { storageVerdict } from "./upload-failure.ts";

/** A fake XMLHttpRequest the test drives by hand. */
function fakeXhr() {
  const x = {
    opened: null,
    headers: {},
    body: null,
    status: 0,
    statusText: "",
    responseText: "",
    upload: {},
    open(m, u) { x.opened = [m, u]; },
    setRequestHeader(k, v) { x.headers[k] = v; },
    send(b) { x.body = b; },
  };
  return x;
}
const config = (xhr) => ({ storageUrl: "https://p.supabase.co/storage/v1", apikey: "KEY", bearer: async () => "JWT", xhr: () => xhr });
const start = (xhr, opts = {}) => {
  const seen = [];
  const p = uploadWithProgress("u1/s1/squeezed.ogg", "TOK", new Blob(["abc"], { type: "audio/ogg" }), { upsert: true, onProgress: (v) => seen.push(v), config: config(xhr), ...opts });
  return { p, seen };
};
const tick = () => new Promise((r) => setTimeout(r, 0));

test("the percentage shown is whole, never above 99 until the request is done, and 100 only then", () => {
  assert.equal(displayPercent(0, 100, false), 0);
  assert.equal(displayPercent(50, 100, false), 50);
  assert.equal(displayPercent(99.9, 100, false), 99);
  assert.equal(displayPercent(100, 100, false), 99, "all the bytes handed over is not done");
  assert.equal(displayPercent(150, 100, false), 99);
  assert.equal(displayPercent(1, 3, false), 33);
  assert.equal(displayPercent(2, 3, false), 66, "floored, not rounded: 66.7 is 66");
  assert.equal(displayPercent(100, 100, true), 100);
  assert.equal(displayPercent(0, 0, true), 100);
});

test("a body of unknown size, a negative or a non-number is 0, never a guess or NaN", () => {
  assert.equal(displayPercent(10, 0, false), 0);
  assert.equal(displayPercent(10, -5, false), 0);
  assert.equal(displayPercent(-10, 100, false), 0);
  assert.equal(displayPercent(Number.NaN, 100, false), 0);
  assert.equal(displayPercent(Number.POSITIVE_INFINITY, 100, false), 0);
});

test("paths are cleaned the way storage-js cleans them", () => {
  assert.equal(cleanPath("a//b/c.ogg"), "a/b/c.ogg");
  assert.equal(cleanPath("/a/b/"), "a/b");
});

test("the request is storage-js's: PUT to the signed-upload path with the token, the key, the bearer and x-upsert", () => {
  const r = buildUploadRequest({ storageUrl: "https://p.supabase.co/storage/v1/", bucket: "sources", path: "u//s/f.ogg", token: "a.b+c/d=", upsert: true, apikey: "KEY", bearer: "JWT" });
  assert.equal(r.method, "PUT");
  assert.equal(r.url, "https://p.supabase.co/storage/v1/object/upload/sign/sources/u/s/f.ogg?token=a.b%2Bc%2Fd%3D");
  assert.deepEqual(r.headers, { apikey: "KEY", authorization: "Bearer JWT", "x-upsert": "true" });
  assert.equal(r.cacheControl, "3600");
  assert.equal(buildUploadRequest({ storageUrl: "https://x/storage/v1", bucket: "sources", path: "a", token: "t", upsert: false, apikey: "k", bearer: "b" }).headers["x-upsert"], "false");
});

test("it sends one multipart body: the cache control, then the file under an empty name", async () => {
  const xhr = fakeXhr();
  const { p } = start(xhr);
  await tick();
  assert.deepEqual(xhr.opened, ["PUT", "https://p.supabase.co/storage/v1/object/upload/sign/sources/u1/s1/squeezed.ogg?token=TOK"]);
  assert.deepEqual(xhr.headers, { apikey: "KEY", authorization: "Bearer JWT", "x-upsert": "true" });
  assert.ok(xhr.body instanceof FormData);
  assert.deepEqual([...xhr.body.keys()], ["cacheControl", ""]);
  assert.equal(xhr.body.get("cacheControl"), "3600");
  assert.equal(xhr.body.get("").size, 3);
  xhr.status = 200; xhr.onload();
  await p;
});

test("progress is reported once per whole percent, capped at 99, and 100 comes only with the response", async () => {
  const xhr = fakeXhr();
  const { p, seen } = start(xhr);
  await tick();
  for (const loaded of [0, 10, 10, 50, 99, 100, 100]) xhr.upload.onprogress({ loaded, total: 100, lengthComputable: true });
  assert.deepEqual(seen, [0, 10, 50, 99], "100 bytes of 100 handed over is still 99, and a repeat is not reported twice");
  xhr.status = 200; xhr.onload();
  assert.deepEqual(await p, { error: null });
  assert.deepEqual(seen, [0, 10, 50, 99, 100]);
});

test("a body whose size the browser cannot tell is not a percentage, whatever total it reports", async () => {
  const xhr = fakeXhr();
  const { p, seen } = start(xhr);
  await tick();
  xhr.upload.onprogress({ loaded: 250, total: 500, lengthComputable: false });
  assert.deepEqual(seen, [0]);
  xhr.status = 200; xhr.onload(); await p;
});

test("every 2xx is success and nothing else is", async () => {
  for (const [status, ok] of [[200, true], [201, true], [204, true], [199, false], [300, false], [400, false]]) {
    const xhr = fakeXhr();
    const { p } = start(xhr);
    await tick();
    xhr.status = status; xhr.responseText = "{}"; xhr.onload();
    assert.equal((await p).error === null, ok, String(status));
  }
});

test("an HTTP answer is storage-js's error shape, and storageVerdict sorts it exactly as before", async () => {
  const cases = [
    [400, "refused", false],
    [401, "signed_out", false],
    [403, "signed_out", false],
    [413, "too_large", true],
    [413, "refused", false],
    [500, "refused", false],
  ];
  for (const [status, expected, over] of cases) {
    const xhr = fakeXhr();
    const { p } = start(xhr);
    await tick();
    xhr.status = status; xhr.statusText = "Text"; xhr.responseText = JSON.stringify({ statusCode: String(status), error: "E", message: `msg ${status}` }); xhr.onload();
    const { error } = await p;
    assert.equal(error.name, "StorageApiError");
    assert.equal(error.status, status);
    assert.equal(error.statusCode, String(status));
    assert.equal(error.message, `msg ${status}`);
    const v = storageVerdict(error, over);
    assert.equal(v.kind === "too_large" ? "too_large" : v.cause, expected, `${status} over=${over}`);
  }
});

test("the status code is the body's statusCode, else its code, else the HTTP status (storage-js's order)", async () => {
  for (const [body, expected] of [[{ statusCode: "413" }, "413"], [{ statusCode: "", code: "InvalidKey" }, "InvalidKey"], [{ code: "Other" }, "Other"], [{}, "400"]]) {
    const xhr = fakeXhr();
    const { p } = start(xhr);
    await tick();
    xhr.status = 400; xhr.responseText = JSON.stringify(body); xhr.onload();
    assert.equal((await p).error.statusCode, expected, JSON.stringify(body));
  }
});

test("without an `upsert` option the upload does not overwrite (x-upsert false), as storage-js's default", async () => {
  const xhr = fakeXhr();
  const p = uploadWithProgress("a/b", "t", new Blob(["x"]), { config: config(xhr) });
  await tick();
  assert.equal(xhr.headers["x-upsert"], "false");
  xhr.status = 200; xhr.onload(); await p;
});

test("an answer with no JSON keeps its status and takes its message from the status text", async () => {
  const xhr = fakeXhr();
  const { p } = start(xhr);
  await tick();
  xhr.status = 502; xhr.statusText = "Bad Gateway"; xhr.responseText = "<html>"; xhr.onload();
  const { error } = await p;
  assert.equal(error.status, 502);
  assert.equal(error.message, "Bad Gateway");
  assert.equal(error.statusCode, "502");
});

test("no answer at all (dropped, refused, timed out, aborted) is an unknown error with NO status, which storageVerdict reads as a lost connection", async () => {
  for (const event of ["onerror", "ontimeout", "onabort"]) {
    const xhr = fakeXhr();
    const { p } = start(xhr);
    await tick();
    xhr[event]();
    const { error } = await p;
    assert.equal(error.name, "StorageUnknownError");
    assert.equal(error.status, undefined);
    assert.deepEqual(storageVerdict(error, false), { kind: "failure", cause: "connection" }, event);
  }
});

test("a failed failure does not report 100: a bar never reaches 100 on an upload that did not finish", async () => {
  const xhr = fakeXhr();
  const { p, seen } = start(xhr);
  await tick();
  xhr.upload.onprogress({ loaded: 100, total: 100, lengthComputable: true });
  xhr.onerror();
  await p;
  assert.deepEqual(seen, [99]);
});

test("the bearer is the session token, read when the upload starts; a session that cannot be read is a connection-class failure, not a throw", async () => {
  const xhr = fakeXhr();
  const { p } = start(xhr, { config: { ...config(xhr), bearer: async () => "FRESH" } });
  await tick();
  assert.equal(xhr.headers.authorization, "Bearer FRESH");
  xhr.status = 200; xhr.onload(); await p;
  const res = await uploadWithProgress("a", "t", new Blob(["x"]), { config: { ...config(fakeXhr()), bearer: async () => { throw new Error("no session"); } } });
  assert.equal(res.error.name, "StorageUnknownError");
  assert.equal(res.error.status, undefined);
});

test("with no configuration it fails as an unknown error and never throws", async () => {
  const res = await uploadWithProgress("a", "t", new Blob(["x"]));
  assert.equal(res.error.name, "StorageUnknownError");
});

test("no tus, and the module is pure: no Supabase client, no fetch", () => {
  const src = readFileSync(new URL("./upload-progress.ts", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(src, /supabase|\bfetch\(|tus-js|\btus\b/i);
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.ok(!pkg.dependencies["tus-js-client"] && !pkg.devDependencies["tus-js-client"]);
});
