import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const rootDir = process.cwd();
const svgPath = path.join(rootDir, 'public', 'favicon.svg');
const publicDir = path.join(rootDir, 'public');

async function generatePlaceholderScreenshot(
  svgBuffer,
  width,
  height,
  badgeSize,
  outFileName
) {
  const badgeBuffer = await sharp(svgBuffer)
    .resize(badgeSize, badgeSize, { fit: 'cover' })
    .png()
    .toBuffer();

  await sharp({
    create: {
      width,
      height,
      channels: 4,
      background: '#121826',
    },
  })
    .composite([{ input: badgeBuffer, gravity: 'center' }])
    .png()
    .toFile(path.join(publicDir, outFileName));
}

async function generateAssets() {
  const svgBuffer = await fs.readFile(svgPath);

  await sharp(svgBuffer)
    .resize(192, 192, { fit: 'cover' })
    .png()
    .toFile(path.join(publicDir, 'pwa-192x192.png'));

  await sharp(svgBuffer)
    .resize(512, 512, { fit: 'cover' })
    .png()
    .toFile(path.join(publicDir, 'pwa-512x512.png'));

  await sharp(svgBuffer)
    .resize(180, 180, { fit: 'cover' })
    .png()
    .toFile(path.join(publicDir, 'apple-touch-icon.png'));

  // Maskable safe zone (~72% of 512px = 368px centered on #121826 background)
  const innerSize = 368;
  const resizedInner = await sharp(svgBuffer)
    .resize(innerSize, innerSize, { fit: 'cover' })
    .png()
    .toBuffer();

  await sharp({
    create: {
      width: 512,
      height: 512,
      channels: 4,
      background: '#121826',
    },
  })
    .composite([{ input: resizedInner, gravity: 'center' }])
    .png()
    .toFile(path.join(publicDir, 'pwa-maskable-512x512.png'));

  // Temporary screenshots matching manifest dimensions (replace with real app captures before live deploy)
  await generatePlaceholderScreenshot(
    svgBuffer,
    1280,
    720,
    240,
    'screenshot-wide.png'
  );

  await generatePlaceholderScreenshot(
    svgBuffer,
    390,
    844,
    180,
    'screenshot-mobile.png'
  );

  console.log('Generated PWA assets in public/:');
  console.log('- public/pwa-192x192.png (192x192)');
  console.log('- public/pwa-512x512.png (512x512)');
  console.log('- public/pwa-maskable-512x512.png (512x512 maskable safe zone)');
  console.log('- public/apple-touch-icon.png (180x180)');
  console.log('- public/screenshot-wide.png (1920x1140 temporary)');
  console.log('- public/screenshot-mobile.png (1080x2100 temporary)');
}

generateAssets().catch((err) => {
  console.error('Failed to generate PWA assets:', err);
  process.exit(1);
});