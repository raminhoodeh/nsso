/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const sharp = require("sharp");

const source = fs.readFileSync("src/components/home/HomeVisionPlayer.tsx", "utf8");

test("homepage plays the local film on demand without a YouTube dependency", () => {
  assert.match(source, /data-home-video-player="native-controls"/);
  assert.match(source, /<video\b/);
  assert.match(source, /preload="none"/);
  assert.match(source, /playsInline/);
  assert.doesNotMatch(source, /<iframe\b|youtu\.?be/i);
  assert.doesNotMatch(source, /\scontrols(?:=|\s|>)/);
});

for (const cut of ["film", "portrait"]) {
  test(`the ${cut} trailer has a matching poster and is ready for progressive playback`, async () => {
    const url = `/trailers/v8/nsso-${cut}-mobile.mp4`;
    const poster = `/trailers/v8/${cut}.webp`;
    assert.ok(source.includes(url) && source.includes(poster));
    const data = fs.readFileSync("public" + url);
    assert.equal(data.toString("ascii", 4, 8), "ftyp");
    const atoms = [];
    for (let pos = 0; pos < data.length;) {
      const size = data.readUInt32BE(pos);
      assert.ok(size >= 8 && pos + size <= data.length);
      atoms.push(data.toString("ascii", pos + 4, pos + 8));
      pos += size;
    }
    assert.ok(atoms.includes("moov") && atoms.indexOf("moov") < atoms.indexOf("mdat"));
    const { width, height } = await sharp("public" + poster).metadata();
    assert.equal(width / height, cut === "portrait" ? 9 / 16 : 16 / 9);
  });
}

test("both cuts use the full English caption track", () => {
  const captions = fs.readFileSync("public/trailers/v8/captions.vtt", "utf8");
  assert.match(captions, /^WEBVTT\n\n/);
  assert.equal(captions.match(/ --> /g).length, 24);
  assert.match(captions, /proud of who you are/i);
});
