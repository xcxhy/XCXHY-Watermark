import sharp from 'sharp';
async function run() {
  const buf = await sharp({ create: { width: 100, height: 100, channels: 4, background: {r:255,g:0,b:0,alpha:0.5} } }) // half transparent red
    .png().toBuffer();
  
  const modified = await sharp(buf).ensureAlpha().composite([
    {
      input: Buffer.from([255, 255, 255, Math.round(0.5 * 255)]),
      raw: { width: 1, height: 1, channels: 4 },
      tile: true,
      blend: 'dest-in'
    }
  ]).png().toBuffer();

  const stats = await sharp(modified).stats();
  console.log(stats.channels.map(c => c.mean));
}
run();
