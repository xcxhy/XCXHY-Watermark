const sharp = require('sharp');

async function run() {
  const p = sharp('test-dest.jpg').rotate();
  const meta = await p.metadata();
  console.log(meta.width, meta.height);
}
// wait, I don't have test-dest.jpg, let's just make one with orientation.
