import { v4 as uuidv4 } from 'uuid';
import { writeFileSync, mkdirSync, existsSync } from 'fs';
import path from 'path';
import { VolcEngineService, extractBase64 } from '@/lib/volcengine';

async function logRating(ratingData: Record<string, unknown>) {
  const logEntry = {
    timestamp: new Date().toISOString(),
    type: 'rating',
    ...ratingData
  };

  const logDir = path.join(process.cwd(), 'logs');
  if (!existsSync(logDir)) {
    mkdirSync(logDir, { recursive: true });
  }

  const logFile = path.join(logDir, 'ratings.log');
  writeFileSync(logFile, JSON.stringify(logEntry) + '\n', { flag: 'a' });
}

async function logGenerationRequest(requestData: Record<string, unknown>) {
  const logEntry = {
    timestamp: new Date().toISOString(),
    type: 'generation_request',
    ...requestData
  };

  const logDir = path.join(process.cwd(), 'logs');
  if (!existsSync(logDir)) {
    mkdirSync(logDir, { recursive: true });
  }

  const logFile = path.join(logDir, 'generation.log');
  writeFileSync(logFile, JSON.stringify(logEntry) + '\n', { flag: 'a' });
}

async function logGenerationResult(resultData: Record<string, unknown>) {
  const logEntry = {
    timestamp: new Date().toISOString(),
    type: 'generation_result',
    ...resultData
  };

  const logDir = path.join(process.cwd(), 'logs');
  if (!existsSync(logDir)) {
    mkdirSync(logDir, { recursive: true });
  }

  const logFile = path.join(logDir, 'generation.log');
  writeFileSync(logFile, JSON.stringify(logEntry) + '\n', { flag: 'a' });
}

export async function POST(request: Request) {
  const requestId = uuidv4();
  const startTime = Date.now();

  try {
    const { userImage, productImage } = await request.json();

    if (!userImage || !productImage) {
      return Response.json({
        success: false,
        error: 'MISSING_IMAGE',
        message: '缺少本人图或商品图'
      }, { status: 400 });
    }

    const userBase64 = extractBase64(userImage);
    const productBase64 = extractBase64(productImage);

    const prompt = '虚拟试衣：把第二张图片中的服装换为第一张图片的人物身上，保持人物的原始姿势、脸部和体型，仅保留服装的款式、颜色和图案。风格真实自然，不要夸张或动漫化效果。';

    await logGenerationRequest({
      requestId,
      prompt: prompt.substring(0, 50) + '...'
    });

    const apiKey = process.env.VOLCENGINE_API_KEY;
    if (!apiKey) {
      return Response.json({
        success: false,
        error: 'API_KEY_MISSING',
        message: '火山引擎 API Key 未配置'
      }, { status: 500 });
    }

    const volcEngine = new VolcEngineService(apiKey);

    const result = await volcEngine.generateImage({
      images: [userImage, productImage],
      prompt,
      size: '2K',
      watermark: false
    });

    const duration = Date.now() - startTime;

    if (result.success) {
      await logGenerationResult({
        requestId,
        success: true,
        duration,
        imageUrl: result.imageUrl
      });

      return Response.json({
        success: true,
        requestId,
        image: result.imageUrl,
        duration
      });
    }

    await logGenerationResult({
      requestId,
      success: false,
      error: result.error,
      message: result.message,
      duration
    });

    const statusMap: Record<string, number> = {
      'AUTH_ERROR': 401,
      'RATE_LIMIT': 429,
      'TIMEOUT': 504,
      'NETWORK_ERROR': 503,
      'BAD_REQUEST': 400
    };

    return Response.json({
      success: false,
      error: result.error,
      message: result.message
    }, { status: statusMap[result.error] || 500 });

  } catch (error: unknown) {
    const duration = Date.now() - startTime;
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';

    await logGenerationResult({
      requestId,
      success: false,
      error: 'UNEXPECTED_ERROR',
      message: errorMessage,
      duration
    });

    console.error('Tryon generation unexpected error:', errorMessage);

    return Response.json({
      success: false,
      error: 'UNEXPECTED_ERROR',
      message: '发生未知错误，请稍后重试'
    }, { status: 500 });
  }
}
