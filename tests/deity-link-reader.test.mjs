import test from 'node:test';
import assert from 'node:assert/strict';

const { findLink, isPrivateAddress, pageText, readPublicPage } = await import(new URL('../src/lib/deity/link-reader.ts', import.meta.url));

test('finds pasted websites with or without a scheme and ignores emails', () => {
  assert.equal(findLink('you can use www.kobaops.com to see')?.href, 'https://www.kobaops.com/');
  assert.equal(findLink('see https://kobaops.com/about.')?.href, 'https://kobaops.com/about');
  assert.equal(findLink('email me at troy@kobaops.com'), null);
  assert.equal(findLink('I am senior e-commerce operations manager'), null);
  assert.equal(findLink('http://127.0.0.1/admin'), null);
  assert.equal(findLink('http://localhost:3000'), null);
  assert.equal(findLink('https://example.com:8443/'), null);
  assert.equal(findLink('https://user:pw@site.com/'), null);
  assert.equal(findLink('https://site.com/cv.pdf'), null);
});

test('private and internal addresses are refused', () => {
  for (const address of ['10.1.2.3', '127.0.0.1', '169.254.169.254', '172.20.0.1', '192.168.1.1', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1'])
    assert.equal(isPrivateAddress(address), true, address);
  for (const address of ['76.76.21.21', '2606:4700::1111']) assert.equal(isPrivateAddress(address), false, address);
});

test('page text drops scripts and keeps title, description and copy', () => {
  const page = pageText('<html><head><title>Koba &amp; Ops</title><meta name="description" content="E-commerce operations"><script>steal()</script><style>p{}</style></head><body><h1>We run stores</h1><p>Retail &amp; fashion</p></body></html>');
  assert.equal(page.title, 'Koba & Ops');
  assert.equal(page.description, 'E-commerce operations');
  assert.match(page.text, /We run stores\nRetail & fashion/);
  assert.doesNotMatch(page.text, /steal|p\{\}/);
});

test('reads a public page, follows a checked redirect and refuses a private one', async () => {
  const seen = [];
  const transport = async url => {
    seen.push(String(url));
    if (String(url) === 'https://kobaops.com/') return new Response(null, { status: 301, headers: { location: 'https://www.kobaops.com/' } });
    return new Response('<title>Koba</title><p>Operations</p>', { headers: { 'content-type': 'text/html; charset=utf-8' } });
  };
  const page = await readPublicPage(new URL('https://kobaops.com/'), transport, async () => true);
  assert.equal(page.url, 'https://www.kobaops.com/');
  assert.equal(page.title, 'Koba');
  assert.deepEqual(seen, ['https://kobaops.com/', 'https://www.kobaops.com/']);

  const internal = async () => new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/latest' } });
  assert.equal(await readPublicPage(new URL('https://kobaops.com/'), internal, async () => true), null);
  assert.equal(await readPublicPage(new URL('https://kobaops.com/'), transport, async () => false), null);
  const binary = async () => new Response('x', { headers: { 'content-type': 'image/png' } });
  assert.equal(await readPublicPage(new URL('https://kobaops.com/'), binary, async () => true), null);
});
