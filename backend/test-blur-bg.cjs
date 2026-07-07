const sharp = require('sharp');
const fs = require('fs');

async function test() {
  const orig = await sharp({ create: { width: 100, height: 100, channels: 3, background: 'red' } }).png().toBuffer();
  
  const originalImageWidth = 100;
  const originalImageHeight = 100;
  const width = 120; // with frame
  const height = 120; // with frame
  const blurAmount = 20;

  const scaleRatio = Math.max(width / originalImageWidth, height / originalImageHeight) * 1.2;
  const blurredImage = await sharp(orig)
    .resize(
      Math.round(originalImageWidth * scaleRatio),
      Math.round(originalImageHeight * scaleRatio),
      { fit: 'cover' }
    )
    .blur(blurAmount)
    .extract({
      left: Math.round((originalImageWidth * scaleRatio - width) / 2),
      top: Math.round((originalImageHeight * scaleRatio - height) / 2),
      width: width,
      height: height
    })
    .png()
    .toBuffer();
  
  await sharp(blurredImage).toFile('/Users/xcxhy/AIProject/XCXHY-Watermark/backend/blur_output.png');
  console.log('Done test');
}
test().catch(console.error);
