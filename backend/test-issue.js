import sharp from 'sharp';
async function run() {
  const meta = await sharp('test-base.png').metadata();
  console.log(meta);
}
run();
