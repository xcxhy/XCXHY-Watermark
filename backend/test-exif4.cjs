const sharp = require('sharp');
async function test() {
  const orig = await sharp({ create: { width: 10, height: 10, channels: 3, background: 'red' } }).withMetadata({ exif: { IFD0: { Copyright: 'test-original-exif' } } }).jpeg().toBuffer();
  
  // Convert to lossless PNG with metadata
  const losslessPng = await sharp(orig).withMetadata().png().toBuffer();
  
  const bg = await sharp({ create: { width: 20, height: 20, channels: 3, background: 'blue' } }).png().toBuffer();
  const out = await sharp(bg).composite([{ input: losslessPng }]).withMetadata().jpeg().toBuffer();
  
  const meta = await sharp(out).metadata();
  console.log(meta.exif ? meta.exif.toString('ascii') : 'no exif');
}
test();
