/**
 * The link SSRF guard (14 Nov 2026), with plain values: every blocked range at both edges, the IPv6 and mapped forms, and the shapes of address a person (or an
 * attacker) can type. This is the rule that stops "read this page for me" from becoming "read my network for me".
 */
import test from "node:test";
import assert from "node:assert/strict";
import { parseLinkUrl, isBlockedAddress, parseV6, bareHost } from "./link-guard.ts";

const blocked = (ips) => ips.forEach((ip) => assert.equal(isBlockedAddress(ip), true, `${ip} must be blocked`));
const open = (ips) => ips.forEach((ip) => assert.equal(isBlockedAddress(ip), false, `${ip} must be allowed`));

test("IPv4: every non-public range is blocked at BOTH edges, and the addresses just outside each are allowed", () => {
  blocked(["0.0.0.0", "0.255.255.255", "10.0.0.0", "10.255.255.255", "100.64.0.0", "100.127.255.255", "127.0.0.1", "127.255.255.255", "169.254.0.0", "169.254.169.254",
    "169.254.255.255", "172.16.0.0", "172.31.255.255", "192.0.0.0", "192.0.0.255", "192.0.2.1", "192.88.99.1", "192.168.0.0", "192.168.255.255", "198.18.0.0", "198.19.255.255",
    "198.51.100.7", "203.0.113.9", "224.0.0.1", "239.255.255.255", "240.0.0.1", "255.255.255.255"]);
  open(["1.1.1.1", "8.8.8.8", "9.255.255.255", "11.0.0.0", "100.63.255.255", "100.128.0.0", "126.255.255.255", "128.0.0.1", "169.253.255.255", "169.255.0.0", "172.15.255.255",
    "172.32.0.0", "192.0.1.1", "192.0.3.1", "192.88.98.1", "192.169.0.1", "192.167.255.255", "198.17.255.255", "198.20.0.0", "198.51.99.1", "198.51.101.1", "203.0.112.1", "203.0.114.1",
    "223.255.255.255", "93.184.216.34"]);
});

test("IPv6: loopback, unspecified, unique-local (including the AWS metadata address), link-local, multicast and documentation are blocked; a public address is not", () => {
  blocked(["::", "::1", "fc00::1", "fd00:ec2::254", "fdff:ffff::1", "fe80::1", "febf::1", "fec0::1", "ff02::1", "ff00::", "2001:db8::1", "2001::1", "64:ff9b:1::1"]);
  open(["2606:4700:4700::1111", "2001:4860:4860::8888", "2a00:1450:4009:81f::200e", "2620:fe::fe"]);
});

test("an IPv4 address written inside an IPv6 one is judged as the IPv4 address it is", () => {
  blocked(["::ffff:127.0.0.1", "::ffff:7f00:1", "::ffff:10.1.2.3", "::ffff:169.254.169.254", "::ffff:a9fe:a9fe", "::127.0.0.1", "64:ff9b::7f00:1", "64:ff9b::169.254.169.254", "2002:7f00:1::1", "2002:a9fe:a9fe::1"]);
  open(["::ffff:8.8.8.8", "::ffff:808:808", "64:ff9b::808:808", "2002:808:808::1"]);
});

test("a string that is not an address is blocked: the guard fails closed", () => {
  blocked(["", "not an ip", "999.1.1.1", "1.2.3", "1.2.3.4.5", "::g", ":::", "1::2::3", "12345::1"]);
});

test("parseV6 reads the forms and rejects the broken ones", () => {
  assert.deepEqual(parseV6("::1"), [0, 0, 0, 0, 0, 0, 0, 1]);
  assert.deepEqual(parseV6("2001:db8::ff00:42:8329"), [0x2001, 0xdb8, 0, 0, 0, 0xff00, 0x42, 0x8329]);
  assert.deepEqual(parseV6("::ffff:1.2.3.4"), [0, 0, 0, 0, 0, 0xffff, 0x102, 0x304]);
  assert.deepEqual(parseV6("[fe80::1%eth0]"), [0xfe80, 0, 0, 0, 0, 0, 0, 1]);
  assert.equal(parseV6("1:2:3:4:5:6:7"), null);
  assert.equal(parseV6("1:2:3:4:5:6:7:8:9"), null);
  assert.equal(parseV6("1::2::3"), null);
  assert.equal(parseV6("127.0.0.1"), null);
});

test("web addresses: a scheme is optional and https is assumed, and what is accepted is exactly an ordinary public web address", () => {
  const ok = (raw) => { const r = parseLinkUrl(raw); assert.equal(r.ok, true, raw); return r.url.href; };
  assert.equal(ok("https://en.wikipedia.org/wiki/Impact_assessment"), "https://en.wikipedia.org/wiki/Impact_assessment");
  assert.equal(ok("  example.com/page  "), "https://example.com/page");
  assert.equal(ok("http://example.com"), "http://example.com/");
  assert.equal(ok("https://example.com:443/x"), "https://example.com/x");
  assert.equal(ok("http://example.com:80/x"), "http://example.com/x");
  assert.equal(ok("https://bücher.example/straße"), "https://xn--bcher-kva.example/stra%C3%9Fe");
  assert.equal(ok("https://8.8.8.8/"), "https://8.8.8.8/");
  assert.equal(ok("https://[2606:4700:4700::1111]/"), "https://[2606:4700:4700::1111]/");
});

test("not web addresses at all: other schemes, nothing, spaces, junk", () => {
  for (const raw of ["", "   ", "ftp://example.com/file", "file:///etc/passwd", "javascript:alert(1)", "data:text/html,<b>x</b>", "mailto:a@b.co", "gopher://example.com", "not a url", "http://", "https://", "exa mple.com", "x".repeat(3000), "ws://example.com"]) {
    const r = parseLinkUrl(raw);
    assert.equal(r.ok, false, raw);
    assert.equal(r.reason, "invalid", raw);
  }
});

test("addresses that are refused as not public: loopback, private, metadata, localhost names, credentials, odd ports, and every disguise of an IP", () => {
  for (const raw of [
    "http://127.0.0.1/", "http://127.0.0.1:80/", "https://localhost/", "http://localhost", "http://LOCALHOST./", "http://foo.localhost/", "http://10.0.0.5/", "http://192.168.1.1/", "http://172.16.0.1/",
    "http://169.254.169.254/latest/meta-data/", "http://[::1]/", "http://[::ffff:127.0.0.1]/", "http://[fd00:ec2::254]/", "http://[fe80::1]/",
    "http://2130706433/", "http://0x7f000001/", "http://0x7f.1/", "http://017700000001/", "http://127.1/", "http://0/", "http://0.0.0.0/", "http://100.64.0.1/",
    "http://user:pass@example.com/", "http://user@example.com/", "https://example.com:8080/", "https://example.com:3000/", "http://example.com:6379/", "https://example.com:22/",
    "http://intranet/", "http://db/", "http://printer.local/", "http://nas.lan/", "http://corp.internal/", "http://router.home.arpa/", "http://169.254.169.254.nip.io.localhost/",
  ]) {
    const r = parseLinkUrl(raw);
    assert.equal(r.ok, false, raw);
    assert.equal(r.reason, "not_public", raw);
  }
});

test("the hostname given to the resolver has no brackets and no trailing dot", () => {
  assert.equal(bareHost(new URL("http://[2606:4700::1]/")), "2606:4700::1");
  assert.equal(bareHost(new URL("https://Example.COM./x")), "example.com");
});
