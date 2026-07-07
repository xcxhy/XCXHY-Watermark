const sharp = require('sharp');
async function test() {
  const bg = await sharp({ create: { width: 20, height: 20, channels: 3, background: 'blue' } }).jpeg().toBuffer();
  console.log(!!(await sharp(bg).metadata()).exif);
}
test();
