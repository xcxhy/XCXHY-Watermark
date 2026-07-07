const sharp = require('sharp');
async function test() {
  const fg = await sharp({ create: { width: 50, height: 50, channels: 3, background: 'blue' } }).jpeg().toBuffer(); // Jpeg has no alpha!
  
  const origImageForBlur = await sharp({ create: { width: 50, height: 50, channels: 3, background: 'red' } }).png().toBuffer();
  const blurredImage = await sharp(origImageForBlur).resize(150, 150).blur(5).extract({left: 25, top: 25, width: 100, height: 100}).png().toBuffer(); // force PNG buffer
  
  // ensureAlpha() before extend!
  let pipeline = sharp(fg)
    .ensureAlpha()
    .extend({ top: 25, bottom: 25, left: 25, right: 25, background: { r: 0, g: 0, b: 0, alpha: 0 } });
  
  pipeline = pipeline.composite([
    { input: blurredImage, top: 0, left: 0, blend: 'dest-over' }
  ]);
  
  await pipeline.toFile('test-issue6.png');
}
test();
