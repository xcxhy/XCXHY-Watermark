const sharp = require('sharp');
async function run() {
  const orig = await sharp({ create: { width: 50, height: 50, channels: 4, background: { r: 0, g: 0, b: 255, alpha: 0.5 } } }).png().toBuffer();
  
  // mock generateFrameBackground (svg gradient)
  const svg = `<svg width="100" height="100"><defs><linearGradient id="grad" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" style="stop-color:red;stop-opacity:1"/><stop offset="100%" style="stop-color:green;stop-opacity:1"/></linearGradient></defs><rect width="100" height="100" fill="url(#grad)"/></svg>`;
  const frameBackground = Buffer.from(svg);

  // similar pipeline
  let pipeline = sharp(orig).extend({ top: 25, bottom: 25, left: 25, right: 25, background: {r:0,g:0,b:0,alpha:0} });

  pipeline.composite([{
    input: frameBackground,
    top: 0,
    left: 0,
    blend: 'dest-over'
  }]);

  await pipeline.toFile('test-bg-svg.png');
  console.log('done svg');
}
run();
