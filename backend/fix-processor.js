const fs = require('fs');

const path = 'src/services/imageProcessor.ts';
let code = fs.readFileSync(path, 'utf8');

// 1. 修改 extractDominantColor
code = code.replace(
  /async function extractDominantColor\(\s*imagePath: string,/,
  `async function extractDominantColor(\n  imageSource: string | Buffer,`
);

code = code.replace(
  /const { data } = await sharp\(imagePath\)/,
  `const s = typeof imageSource === 'string' ? sharp(imageSource).rotate() : sharp(imageSource);\n    const { data } = await s`
);

// 2. 修改 generateFrameBackground
code = code.replace(
  /originalImagePath: string,/,
  `originalImageSource: string | Buffer,`
);

code = code.replace(
  /if \(colorType === 'blur'\) \{\s*\/\/ 模糊背景\s*return await sharp\(imagePath\)/g,
  `if (colorType === 'blur') {\n    // 模糊背景\n    const s = typeof originalImageSource === 'string' ? sharp(originalImageSource).rotate() : sharp(originalImageSource);\n    return await s`
);
// fix previous syntax error oconst fs = require('fs');

cons
 
const path =  sharp\(imagelet code = fs.readFileSync(path, 'utf8');

//na
// 1. 修改 extractDominantColor
code alIcode = code.replace(
  /async fugi  /async function e    `async function extractDominantColor(\n  imageSource: stringit);

code = code.replace(
  /const { data } = await sharp\(imagePath\)/,
Do
ina  /const { data } =ri  `const s = typeof imageSource === 'string' /e);

// 2. 修改 generateFrameBackground
code = code.replace(
  /originalImagePath: string,/,
  `originalImageSource: string |);

//code = code.replace(
  /originalIma
c  /originalImagePat
   `originalImageSource: string\));

code = code.replace(
  /if \(colorTyta
(\)  /if \(colorsourceIm  `if (colorType === 'blur') {\n    // 模糊背景\n    const s = typeof originalImagmageB);
// fix previous syntax error oconst fs = require('fs');

cons
 
const path =  sharp\(imagelet code = fs.readFileSync(path, 'utf8');

//na
// 1. 修改 extractDominantColor
code alIcode = codIma/eB
cons
 
const path =  sharp\(imagelet code = fs.readFi,\s 
cageW
//na
// 1. 修改 extractDominantColor
code alIcode = code.replacimageWidcode alIcode = code.replace(
  /eP  /async fugi  /async functce
code = code.replace(
  /const { data } = await sharp\(imagePath\)/,
Do
ina  /const { data } =ri  `s.w  /const { data } =coDo
ina  /const { data } =ri  `const s = typeoF rot
// 2. 修改 generateFrameBackground
code = code');
