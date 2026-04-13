function extractBase64(dataUri: string): string {
  return dataUri.replace(/^data:image\/\w+;base64,/, '');
}

function validateImageDimensions(base64Data: string): { valid: boolean; shortestSide: number; anySide: number; width: number; height: number } {
  const buffer = Buffer.from(base64Data, 'base64');
  const { width, height } = getImageDimensionsFromBuffer(buffer);
  const shortestSide = Math.min(width, height);
  const anySide = Math.max(width, height);

  return {
    valid: shortestSide >= 128 && anySide >= 64,
    shortestSide,
    anySide,
    width,
    height
  };
}

function getImageDimensionsFromBuffer(buffer: Buffer): { width: number; height: number } {
  if (buffer[0] === 0xFF && buffer[1] === 0xD8) {
    return getJpegDimensions(buffer);
  } else if (buffer[0] === 0x89 && buffer[1] === 0x50) {
    return getPngDimensions(buffer);
  } else if (buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46) {
    return getWebPDimensions(buffer);
  }
  return { width: 0, height: 0 };
}

function getJpegDimensions(buffer: Buffer): { width: number; height: number } {
  let offset = 2;
  while (offset < buffer.length) {
    if (buffer[offset] !== 0xFF) break;
    const marker = buffer[offset + 1];
    if (marker === 0xC0 || marker === 0xC2) {
      return {
        height: buffer.readUInt16BE(offset + 5),
        width: buffer.readUInt16BE(offset + 7)
      };
    }
    const length = buffer.readUInt16BE(offset + 2);
    offset += 2 + length;
  }
  return { width: 0, height: 0 };
}

function getPngDimensions(buffer: Buffer): { width: number; height: number } {
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20)
  };
}

function getWebPDimensions(buffer: Buffer): { width: number; height: number } {
  const hasChunkData = buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46;
  if (!hasChunkData) return { width: 0, height: 0 };
  
  const isWebP = buffer[8] === 0x57 && buffer[9] === 0x45 && buffer[10] === 0x42 && buffer[11] === 0x50;
  if (!isWebP) return { width: 0, height: 0 };
  
  const vp8Offset = 12;
  if (buffer[vp8Offset] !== 0x56 || buffer[vp8Offset + 1] !== 0x50 || buffer[vp8Offset + 2] !== 0x38 || buffer[vp8Offset + 3] !== 0x20) {
    return { width: 0, height: 0 };
  }
  
  const bits = buffer.readUInt32LE(vp8Offset + 7);
  const width = bits & 0x3FFF;
  const height = (bits >> 16) & 0x3FFF;
  
  return { width, height };
}

function checkImageAspectRatio(width: number, height: number): { valid: boolean; ratio: string } {
  const ratio = width / height;
  const validRatios = [
    { min: 0.66, max: 0.8, name: '2:3' },
    { min: 0.75, max: 0.8, name: '3:4' },
    { min: 0.8, max: 0.85, name: '4:5' }
  ];

  for (const r of validRatios) {
    if (ratio >= r.min && ratio <= r.max) {
      return { valid: true, ratio: r.name };
    }
  }
  return { valid: false, ratio: `${width}x${height}` };
}

export async function POST(request: Request) {
  try {
    const { image } = await request.json();

    if (!image) {
      return Response.json({
        valid: false,
        error: 'MISSING_IMAGE',
        message: '缺少图片数据'
      }, { status: 400 });
    }

    const base64Data = extractBase64(image);
    const dimensions = validateImageDimensions(base64Data);

    if (!dimensions.valid) {
      return Response.json({
        valid: false,
        error: 'IMAGE_TOO_SMALL',
        message: '图片尺寸不满足要求（最短边需 ≥ 128px）',
        details: {
          shortestSide: dimensions.shortestSide,
          anySide: dimensions.anySide,
          requirement: '最短边 ≥ 128px'
        }
      });
    }

    const aspectRatio = checkImageAspectRatio(dimensions.width, dimensions.height);

    return Response.json({
      valid: true,
      dimensions: {
        width: dimensions.width,
        height: dimensions.height,
        shortestSide: dimensions.shortestSide,
        aspectRatio: aspectRatio.ratio,
        aspectRatioIdeal: aspectRatio.valid
      }
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('Image validation error:', errorMessage);
    return Response.json({
      valid: false,
      error: 'VALIDATION_ERROR',
      message: '图片校验失败'
    }, { status: 500 });
  }
}
