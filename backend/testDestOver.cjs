const sharp = require('sharp');

async function run() {
  // original image is blue 50x50
  const orig = await sharp({ create: { width: 50, height: 50, channels: 4, background: {r:0,g:0,b:255,alpha:1} } }).png().toBuffer();
  
  // frame is red 100x100
  const frame = await sharp({ create: { width: 100, height: 100, channels: 3, background: 'red'} }).png().toBuffer();
  
  // watermark is green 25x25
  const wm = await sharp({ create: { width: 25, height: 25, channels: 3, background: 'green'} }).png().toBuffer();

  const composites = [];
  composites.push({
    input: frame,
    top: 0,
    left: 0,
    blend: 'dest-over'
  });
  
  composites.push({
    input: wm,
    top: 50,
    left: 50,
  });

  await sharp(orig)
    .extend({ top: 25, bottom: 25, left: 25, right: 25, background: {r:0,g:0,b:0,alpha:0} })
    .composite(composites)
    .toFile('dest-over-test.png');
    
  console.log('done');
}
run();
