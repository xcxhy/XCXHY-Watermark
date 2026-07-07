const sharp = require('sharp');
async function test() {
  const fg = await sharp({ create: { width: 50, height: 50, channels: 3, background: 'blue' } }).jpeg().toBuffer(); // Jpeg has no alpha!
  const origImageForBlur = await sharp({ create: { width: 50, height: 50, channels: 3, background: 'red' } }).png().toBuffer();
  
  // Create background first
  let backgroundBuffer;
  const blurredImage = await sharp(origImageForBlur).resize(150, 150).blur(5).extract({left: 25, top: 25, width: 100, height: 100}).png().toBuffer();
  backgroundBuffer = blurredImage;
  
  // Composite original image (fg) onto background buffer
  await sharp(backgroundBuffer)
    .composite([
      { input: fg, top: 25, left: 25 }
    ])
    .png()
    .toFile('test-issue7.png');
}
test();
