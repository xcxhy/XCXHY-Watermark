const fs = require('fs');

const path = 'src/services/imageProcessor.ts';
let code = fs.readFileSync(path, 'utf8');

code = code.replace(
  /await image\s*\.composite\(compositeImages\)\s*\.toFile\(outputPath\);/,
  "await pipeline.composite(compositeImages).withMetadata().toFile(outputPath);"
);
code = code.replace(
  /await image\.toFile\(outputPath\);/,
  "await pipeline.withMetadata().toFile(outputPath);"
);

fs.writeFileSync(path, code);
