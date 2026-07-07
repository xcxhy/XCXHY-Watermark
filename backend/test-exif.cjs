const sharp = require('sharp');
const fs = require('fs');

async function test() {
  const orig = await sharp({ create: { width: 10, height: 10, channels: 3, background: 'red' } }).withMetadata({ exif: { IFD0: { Copyright: 'test' } } }).jpeg().toBuffer();
  
  // Method 1: load from memory buffer
  const meta1 = await sharp(orig).metadata();
  console.log('Original EXIF exists?', !!meta1.exif);
  
  // Method 2: new background, composite original
  const bg = await sharp({ create: { width: 20, height: 20, channels: 3, background: 'blue' } }).jpeg().toBuffer();
  const out = await sharp(bg).composite([{ input: orig }]).withMetadata().jpeg().toBuffer();
  
  const meta2 = await sharp(out).metadata();
  console.log('Output EXIF exists?', !!meta2.exif);
}
test();
