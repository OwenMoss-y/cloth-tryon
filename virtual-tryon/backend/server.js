require('dotenv').config();
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const axios = require('axios');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

const frontendPath = path.join(__dirname, '..');
app.use(express.static(frontendPath));

app.get('/', (req, res) => {
  res.sendFile(path.join(frontendPath, 'index.html'));
});

const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (['image/jpeg', 'image/png'].includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPEG and PNG files are allowed'));
    }
  }
});

const VOLCENGINE_API_BASE = 'https://ark.cn-beijing.volces.com/api/v3';
const VOLCENGINE_MODEL = 'doubao-seedream-5.0-lite';

if (!process.env.VOLCENGINE_API_KEY) {
  console.warn('Warning: VOLCENGINE_API_KEY is not set. API calls will fail.');
}

function getArkEndpoint() {
  return `${VOLCENGINE_API_BASE}/images/generations`;
}

function extractBase64(dataUri) {
  return dataUri.replace(/^data:image\/\w+;base64,/, '');
}

function getImageFormat(dataUri) {
  if (dataUri.startsWith('data:image/png')) return 'png';
  if (dataUri.startsWith('data:image/jpeg') || dataUri.startsWith('data:image/jpg')) return 'jpeg';
  return 'jpeg';
}

async function callVolcengineImageAPI(images, prompt) {
  const apiKey = process.env.VOLCENGINE_API_KEY;

  const payload = {
    model: VOLCENGINE_MODEL,
    prompt,
    image: images,
    size: '1728x2304',
    response_format: 'url',
    sequential_image_generation: 'disabled'
  };

  const response = await axios.post(getArkEndpoint(), payload, {
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    timeout: 55000
  });

  return response.data;
}

function validateImageDimensions(base64Data) {
  const buffer = Buffer.from(base64Data, 'base64');
  const { width, height } = getImageDimensionsFromBuffer(buffer);
  const shortestSide = Math.min(width, height);
  const anySide = Math.max(width, height);

  return {
    valid: shortestSide >= 768 && anySide >= 512,
    shortestSide,
    anySide,
    width,
    height
  };
}

function getImageDimensionsFromBuffer(buffer) {
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.length);

  if (buffer[0] === 0xFF && buffer[1] === 0xD8) {
    return getJpegDimensions(buffer);
  } else if (buffer[0] === 0x89 && buffer[1] === 0x50) {
    return getPngDimensions(buffer);
  }

  return { width: 0, height: 0 };
}

function getJpegDimensions(buffer) {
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

function getPngDimensions(buffer) {
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20)
  };
}

function checkImageAspectRatio(width, height) {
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

async function logRating(ratingData) {
  const logEntry = {
    timestamp: new Date().toISOString(),
    type: 'rating',
    ...ratingData
  };

  const logFile = path.join(__dirname, 'logs', 'ratings.log');
  const logDir = path.dirname(logFile);

  if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir, { recursive: true });
  }

  fs.appendFileSync(logFile, JSON.stringify(logEntry) + '\n');
}

async function logGenerationRequest(requestData) {
  const logEntry = {
    timestamp: new Date().toISOString(),
    type: 'generation_request',
    ...requestData
  };

  const logFile = path.join(__dirname, 'logs', 'generation.log');
  const logDir = path.dirname(logFile);

  if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir, { recursive: true });
  }

  fs.appendFileSync(logFile, JSON.stringify(logEntry) + '\n');
}

async function logGenerationResult(resultData) {
  const logEntry = {
    timestamp: new Date().toISOString(),
    type: 'generation_result',
    ...resultData
  };

  const logFile = path.join(__dirname, 'logs', 'generation.log');
  const logDir = path.dirname(logFile);

  if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir, { recursive: true });
  }

  fs.appendFileSync(logFile, JSON.stringify(logEntry) + '\n');
}

app.post('/api/tryon', async (req, res) => {
  const requestId = uuidv4();
  const startTime = Date.now();

  try {
    const { userImage, productImage } = req.body;

    if (!userImage || !productImage) {
      return res.status(400).json({
        success: false,
        error: 'MISSING_IMAGE',
        message: '缺少本人图或商品图'
      });
    }

    const userBase64 = extractBase64(userImage);
    const productBase64 = extractBase64(productImage);

    const userDimensions = validateImageDimensions(userBase64);
    const productDimensions = validateImageDimensions(productBase64);

    if (!userDimensions.valid) {
      return res.status(400).json({
        success: false,
        error: 'IMAGE_TOO_SMALL',
        message: '本人图尺寸不满足要求（最短边需 ≥ 768px）',
        details: {
          shortestSide: userDimensions.shortestSide,
          anySide: userDimensions.anySide
        }
      });
    }

    if (!productDimensions.valid) {
      return res.status(400).json({
        success: false,
        error: 'IMAGE_TOO_SMALL',
        message: '商品图尺寸不满足要求（最短边需 ≥ 768px）',
        details: {
          shortestSide: productDimensions.shortestSide,
          anySide: productDimensions.anySide
        }
      });
    }

    const userFormat = getImageFormat(userImage);
    const productFormat = getImageFormat(productImage);

    const userImageData = `data:image/${userFormat};base64,${userBase64}`;
    const productImageData = `data:image/${productFormat};base64,${productBase64}`;

    const prompt = '虚拟试衣：把第二张图片中的服装穿在第一张图片的人物身上，保持人物的原始姿势、脸部和体型，仅保留服装的款式、颜色和图案。风格真实自然，不要夸张或动漫化效果。';

    await logGenerationRequest({
      requestId,
      userImageSize: userDimensions,
      productImageSize: productDimensions
    });

    const result = await callVolcengineImageAPI(
      [userImageData, productImageData],
      prompt
    );

    const duration = Date.now() - startTime;

    if (result.data && result.data.length > 0) {
      const generatedImage = result.data[0].url || result.data[0].b64_json;

      await logGenerationResult({
        requestId,
        success: true,
        duration,
        model: VOLCENGINE_MODEL
      });

      res.json({
        success: true,
        requestId,
        image: generatedImage,
        duration
      });
    } else {
      await logGenerationResult({
        requestId,
        success: false,
        error: 'NO_IMAGE_RETURNED',
        duration
      });

      res.status(500).json({
        success: false,
        error: 'GENERATION_FAILED',
        message: '图片生成失败，未返回有效结果'
      });
    }
  } catch (error) {
    const duration = Date.now() - startTime;

    await logGenerationResult({
      requestId,
      success: false,
      error: error.message,
      duration
    });

    console.error('Tryon generation error:', error.response?.data || error.message);

    if (error.code === 'ECONNABORTED' || error.message.includes('timeout')) {
      return res.status(504).json({
        success: false,
        error: 'TIMEOUT',
        message: '图片生成超时，请稍后重试'
      });
    }

    res.status(500).json({
      success: false,
      error: 'GENERATION_ERROR',
      message: error.response?.data?.error?.message || '图片生成失败'
    });
  }
});

app.post('/api/validate-image', async (req, res) => {
  try {
    const { image } = req.body;

    if (!image) {
      return res.status(400).json({
        valid: false,
        error: 'MISSING_IMAGE',
        message: '缺少图片数据'
      });
    }

    const base64Data = extractBase64(image);
    const dimensions = validateImageDimensions(base64Data);

    if (!dimensions.valid) {
      return res.json({
        valid: false,
        error: 'IMAGE_TOO_SMALL',
        message: '图片尺寸不满足要求（最短边需 ≥ 768px）',
        details: {
          shortestSide: dimensions.shortestSide,
          anySide: dimensions.anySide,
          requirement: '最短边 ≥ 768px'
        }
      });
    }

    const aspectRatio = checkImageAspectRatio(dimensions.width, dimensions.height);

    res.json({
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
    console.error('Image validation error:', error.message);
    res.status(500).json({
      valid: false,
      error: 'VALIDATION_ERROR',
      message: '图片校验失败'
    });
  }
});

app.post('/api/rating', async (req, res) => {
  try {
    const { requestId, rating } = req.body;

    if (!requestId || rating === undefined) {
      return res.status(400).json({
        success: false,
        error: 'MISSING_PARAMS',
        message: '缺少请求ID或评分'
      });
    }

    if (rating < 1 || rating > 5) {
      return res.status(400).json({
        success: false,
        error: 'INVALID_RATING',
        message: '评分需在 1-5 之间'
      });
    }

    await logRating({ requestId, rating });

    res.json({ success: true });
  } catch (error) {
    console.error('Rating log error:', error.message);
    res.status(500).json({
      success: false,
      error: 'LOG_ERROR',
      message: '评分记录失败'
    });
  }
});

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    model: VOLCENGINE_MODEL
  });
});

app.use((err, req, res, next) => {
  console.error('Server error:', err);

  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({
      success: false,
      error: 'FILE_TOO_LARGE',
      message: '图片大小不能超过 10MB'
    });
  }

  res.status(500).json({
    success: false,
    error: 'SERVER_ERROR',
    message: err.message || '服务器内部错误'
  });
});

app.listen(PORT, () => {
  console.log(`Virtual Try-On Backend running on port ${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/api/health`);
  console.log(`API endpoint: http://localhost:${PORT}/api/tryon`);
});
