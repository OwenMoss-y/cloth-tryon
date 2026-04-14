import { v4 as uuidv4 } from 'uuid';
import { writeFileSync, mkdirSync, existsSync } from 'fs';
import path from 'path';
import { getSql } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { VolcEngineService } from '@/lib/volcengine';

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
    const session = await getSession();

    if (!session) {
      return Response.json({
        success: false,
        error: 'UNAUTHORIZED',
        message: '请先登录'
      }, { status: 401 });
    }

    const { userImage, productImage } = await request.json();

    if (!userImage || !productImage) {
      return Response.json({
        success: false,
        error: 'MISSING_IMAGE',
        message: '缺少本人图或商品图'
      }, { status: 400 });
    }

    const prompt = '虚拟试衣：把第二张图片中的服装换为第一张图片的人物身上，保持人物的原始姿势、脸部和体型，仅保留服装的款式、颜色和图案。风格真实自然，不要夸张或动漫化效果。';

    await logGenerationRequest({
      requestId,
      userId: session.id,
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
    const sql = await getSql();

    if (result.success) {
      await sql`
        INSERT INTO generation_history (user_id, request_id, user_image, product_image, result_image)
        VALUES (${session.id}, ${requestId}, ${userImage}, ${productImage}, ${result.imageUrl})
      `;

      await logGenerationResult({
        requestId,
        userId: session.id,
        success: true,
        duration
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
      userId: session.id,
      success: false,
      error: result.error,
      duration
    });

    return Response.json({
      success: false,
      error: result.error,
      message: result.message
    }, { status: 500 });

  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('Tryon generation error:', errorMessage);

    return Response.json({
      success: false,
      error: 'GENERATION_ERROR',
      message: '图片生成失败'
    }, { status: 500 });
  }
}
