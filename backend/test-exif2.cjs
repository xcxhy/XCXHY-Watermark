const sharp = require('sharp');
async function test() {
  const orig = await sharp({ create: { width: 10, height: 10, channels: 3, background: 'red' } }).withMetadata({ exif: { IFD0: { Copyright: 'test-original-exif' } } }).jpeg().toBuffer();
  
  const bg = await sharp({ create: { width: 20, height: 20, channels: 3, background: 'blue' } }).jpeg().toBuffer();
  const out = await sharp(bg).composite([{ input: orig }]).withMetadata().jpeg().toBuffer();
  
  const meta2 = await sharp(out).metadata();
  console.log(meta2.exif.toString('ascii'));
}
test();
