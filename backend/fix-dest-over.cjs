const sharp = require('sharp');
async function test() {
  const fg = await sharp({ create: { width: 1000, height: 1000, channels: 3, background: 'blue' } }).png().toBuffer();
  const pipeline = sharp(fg).extend({ top: 250, bottom: 250, left: 250, right: 250, background: { r: 0, g: 0, b: 0, alpha: 0 } });
  const svg = `<svg width="1500" height="1500"><defs><linearGradient id="g" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#ff0000" /><stop offset="100%" stop-color="#00ff00" /></linearGradient></defs><rect width="1500" height="1500" fill="url(#g)" /></svg>`;
  let out = await pipeline.composite([{ input: Buffer.from(svg), top: 0, left: 0, blend: 'dest-over' }]).toBuffer();
  await sharp(out).toFile('test-issue3.png');
}
test();
