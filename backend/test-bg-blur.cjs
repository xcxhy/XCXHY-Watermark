const sharp = require('sharp');
const fs = require('fs');
async function debugBlur() {
  const width = 800; // Overall
  const height = 600; // Overall
  let blurAmount = 20;

  const origBuffer = await sharp({ create: { width: 600, height: 400, channels: 3, background: {r: 255, g: 0, b: 0} } }).jpeg().toBuffer();
  
  // Math bounds from real implementation
  const scaleRatio = Math.max(width / 600, height / 400) * 1.2;
  const tW = Math.round(600 * scaleRatio);
  const tH = Math.round(400 * scaleRatio);
  
  const extractL = Math.max(0, Math.floor((tW - width) / 2));
  const extractT = Math.max(0, Math.floor((tH - height) / 2));

  // The actual fix logic
  if (blurAmount > 1000) blurAmount = 1000;
  if (blurAmount < 0.3) blurAmount = 0.3;

  try {
    const bgBlur = await sharp(origBuffer)
      .resize(tW, tH, { fit: 'cover' })
      .blur(blurAmount)
      .extract({ left: extractL, top: extractT, width, height })
      .png()
      .toBuffer();
    
    await sharp(bgBlur).toFile('blurred-bg-success.png');
    console.log('Background size:', (await sharp(bgBlur).metadata()).width, (await sharp(bgBlur).metadata()).height);
  } catch (err) {
    console.error('Error during sharp pipeline', err);
  }
}
debugBlur().catch(console.error);
