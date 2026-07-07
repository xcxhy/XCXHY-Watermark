const sharp = require('sharp');
async function run() {
  const buf = await sharp({ create: { width: 100, height: 50, channels: 3, background: 'red' } }).withMetadata({ orientation: 8 }).jpeg().toBuffer();
  console.log('original meta:', await sharp(buf).metadata().then(m => `${m.width}x${m.height} o:${m.orientation}`));
  console.log('rotated meta:', await sharp(buf).rotate().metadata().then(m => `${m.width}x${m.height} o:${m.orientation}`));
}
run();
