import sharp from 'sharp';
async function run() {
  await sharp({ create: { width: 500, height: 500, channels: 4, background: "white" } }).png().toFile("test-base.png");
  
  // 模拟将图片画到底层并附加水印，观察会不会变糊
  const base = sharp("test-base.png");
  const comp = await base.composite([{
    input: Buffer.from('<svg width="500" height="500"><circle cx="250" cy="250" r="100" fill="red"/></svg>'),
    top: 0, left: 0
  }]).toBuffer();
  
  await sharp(comp).toFile("out.png");
}
run();
