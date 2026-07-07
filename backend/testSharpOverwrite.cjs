const sharp = require('sharp');

async function run() {
  const bg = await sharp({ create: { width: 100, height: 100, channels: 3, background: 'red'} }).png().toBuffer();
  
  const mid = await sharp({ create: { width: 50, height: 50, channels: 3, background: 'blue'} }).png().toBuffer();
  
  const top = await sharp({ create: { width: 25, height: 25, channels: 3, background: 'green'} }).png().toBuffer();

  let img = sharp(bg).composite([{ input: mid, top: 0, left: 0 }]);
  
  // See if second composite overwrites
  await img.composite([{ input: top, top: 50, left: 50 }]).toFile('test-overwrite.png');
  
  console.log('done');
}
run();
