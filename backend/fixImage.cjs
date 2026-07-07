const fs = require('fs');
const path = require('path');

const filePath = path.join(process.cwd(), 'src/services/imageProcessor.ts');
let code = fs.readFileSync(filePath, 'utf8');

// 1. extractDominantColor
code = code.replace(
  /async function extractDominantColor\(\s*imagePath: string,/,
  `async function extractDominantColor(\n  imageSource: string | Buffer,`
);
code = code.replace(
  /const\s*\{\s*data\s*\}\s*=\s*await\s*sharp\(imagePath\)/,
  `const s = typeof imageSource === 'string' ? sharp(imageSource).rotate() : sharp(imageSource);\n    const { data } = await s`
);

// 2. generateFrameBackground signature
code = code.replace(
  /originalImagePath:\s*string,/,
  `originalImageSource: string | Buffer,`
);

// 3. blur branch
code = code.replace(
  /if\s*\(colorType === 'blur'\)\s*\{\s*\/\/\s*模糊背景\s*return\s*await\s*sharp\(imagePath\)/g,
  `if (colorType === 'blur') {\n      // 模糊背景\n      const s = typeof originalImageSource === 'string' ? sharp(originalImageSource).rotate() : sharp(originalImageSource);\n      return await s`
);

// fix any residual 'return await sharp(imagePath).resize' which might occur if code format differs
code = code.replace(
  /return\s*await\s*sharp\(imagePath\)\s*\.resize/g,
  `const s = typeof originalImageSource === 'string' ? sharp(originalImageSource).rotate() : sharp(originalImageSource);\n      return await s.resize`
);

// 4. extractDominantColor calls in generateFrameBackground
code = code.replace(
  /start\s*=\s*await\s*extractDominantColor\(\s*originalImagePath,/g,
  `start = await extractDominantColor(\n        originalImageSource,`
);
code = code.replace(
  /end\s*=\s*await\s*extractDominantColor\(\s*originalImagePath,/g,
  `end = await extractDominantColor(\n        originalImageSource,`
);

// 5. applyWatermark EXIF prep
code = code.replace(
  /let\s+image\s*=\s*sharp\(imagePath\);\s*const\s+metadata\s*=\s*await\s+image\.metadata\(\);/,
  `const sourceImageBuffer = await sharp(imagePath).rotate().toBuffer();\n    let image = sharp(sourceImageBuffer);\n    const metadata = await image.metadata();`
);

// 6. fix variables in applyWatermark
code = code.replace(
  /frameConfig,\s*imagePath,\s*imageWidth,/g,
  `frameConfig,\n          sourceImageBuffer,\n          imageWidth,`
);

code = code.replace(
  /input:\s*imagePath,/g,
  `input: sourceImageBuffer,`
);

fs.writeFileSync(filePath, code);
console.log('Fixed imageProcessor.ts');
