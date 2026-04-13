# Virtual Try-On Backend

## Setup

1. Install dependencies:
```bash
npm install
```

2. Configure environment:
```bash
cp .env.example .env
```

3. Add your Volcano Engine API key to `.env`:
```
VOLCENGINE_API_KEY=your_api_key_here
```

4. Start the server:
```bash
npm start
# or for development with auto-reload:
npm run dev
```

## API Endpoints

### Health Check
```
GET /api/health
```

### Virtual Try-On
```
POST /api/tryon
Content-Type: application/json

{
  "userImage": "data:image/png;base64,...",
  "productImage": "data:image/png;base64,..."
}
```

**Response (success):**
```json
{
  "success": true,
  "requestId": "uuid",
  "image": "https://...",
  "duration": 12345
}
```

**Response (error):**
```json
{
  "success": false,
  "error": "ERROR_CODE",
  "message": "错误描述"
}
```

### Image Validation
```
POST /api/validate-image
Content-Type: application/json

{
  "image": "data:image/png;base64,..."
}
```

**Response:**
```json
{
  "valid": true,
  "dimensions": {
    "width": 1024,
    "height": 1366,
    "shortestSide": 1024,
    "aspectRatio": "3:4",
    "aspectRatioIdeal": true
  }
}
```

### Rating Log
```
POST /api/rating
Content-Type: application/json

{
  "requestId": "uuid",
  "rating": 4
}
```

## Error Codes

| Code | Description |
|------|-------------|
| MISSING_IMAGE | 缺少本人图或商品图 |
| IMAGE_TOO_SMALL | 图片尺寸不满足要求 |
| GENERATION_FAILED | 图片生成失败 |
| GENERATION_ERROR | 生成过程出错 |
| TIMEOUT | 生成超时（>60s） |

## Logs

Rating and generation logs are stored in:
- `logs/ratings.log` - User rating data
- `logs/generation.log` - Generation request/result data
