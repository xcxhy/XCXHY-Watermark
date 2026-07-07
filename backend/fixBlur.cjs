const fs = require('fs');
const path = require('path');

const filePath = path.join(process.cwd(), 'src/services/imageProcessor.ts');
let code = fs.readFileSync(filePath, 'utf8');

code = code.replace(
  /const blurredImage = await sharp\(originalImagePath\)/g,
  `const s = typeof originalImageSource === 'string' ? sharp(originalImageSource).rotate() : sharp(originalImageSource);\n    const blurredImage = await s`
);

fs.writeFileSync(filePath, code);
console.log('Fixed blur originalImagePath');
