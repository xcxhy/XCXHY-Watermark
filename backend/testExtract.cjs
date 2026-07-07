const sharp = require('sharp');
async function run() {
  const buf = await sharp({ create: { width: 100, height: 50, channels: 3, background: 'red' } }).withMetadata({ orientation: 8 }).jpeg().toBuffer();
  // after rotation, dimension is 50x100
  await sharp(buf).rotate().extract({ left: 0, top: 0, width: 50, height: 50 }).toFile('test-ext.jpg');
  console.log('done');
}
run();
