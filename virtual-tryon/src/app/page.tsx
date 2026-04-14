'use client';

import { useState, useEffect, useRef } from 'react';

type PageType = 'upload' | 'loading' | 'result' | 'error';

interface ErrorData {
  title: string;
  message: string;
}

export default function Home() {
  const [page, setPage] = useState<PageType>('upload');
  const [userImage, setUserImage] = useState<string | null>(null);
  const [productImage, setProductImage] = useState<string | null>(null);
  const [regenerateCount, setRegenerateCount] = useState(0);
  const [selectedRating, setSelectedRating] = useState(0);
  const [loadingSeconds, setLoadingSeconds] = useState(0);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<ErrorData>({ title: '', message: '' });
  const [toast, setToast] = useState<string | null>(null);
  const [resultImageUrl, setResultImageUrl] = useState<string | null>(null);
  const [currentRequestId, setCurrentRequestId] = useState<string | null>(null);
  const [user, setUser] = useState<{ id: string; username: string; credits: number } | null>(null);

  const loadingTimerRef = useRef<NodeJS.Timeout | null>(null);
  const progressTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    fetch('/api/auth/me')
      .then(res => res.json())
      .then(data => {
        if (data.authenticated) {
          setUser(data.user);
        }
      })
      .catch(console.error);
  }, []);

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      setUser(null);
      window.location.href = '/login';
    } catch (err) {
      console.error('Logout error:', err);
    }
  };

  useEffect(() => {
    return () => {
      if (loadingTimerRef.current) clearTimeout(loadingTimerRef.current);
      if (progressTimerRef.current) clearInterval(progressTimerRef.current);
    };
  }, []);

  const showToast = (message: string) => {
    setToast(message);
    setTimeout(() => setToast(null), 3000);
  };

  const handleFileChange = (type: 'user' | 'product', file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result as string;
      if (type === 'user') {
        setUserImage(result);
      } else {
        setProductImage(result);
      }
    };
    reader.readAsDataURL(file);
  };

  const removeImage = (type: 'user' | 'product') => {
    if (type === 'user') {
      setUserImage(null);
    } else {
      setProductImage(null);
    }
  };

  const canSubmit = userImage && productImage;

  const startGeneration = async () => {
    if (!canSubmit) return;

    setPage('loading');
    setLoadingSeconds(0);
    setProgress(0);

    loadingTimerRef.current = setTimeout(() => {
      const timer = setInterval(() => {
        setLoadingSeconds(prev => {
          if (prev >= 59) {
            clearInterval(timer);
            setError({ title: '生成超时', message: '图片生成超时，请稍后重试' });
            setPage('error');
            return prev;
          }
          return prev + 1;
        });
      }, 1000);
      loadingTimerRef.current = timer;
    }, 100);

    progressTimerRef.current = setInterval(() => {
      setProgress(prev => {
        if (prev >= 90) return prev;
        return prev + Math.random() * 10;
      });
    }, 500);

    try {
      const response = await fetch('/api/tryon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userImage,
          productImage
        })
      });

      const data = await response.json();

      if (progressTimerRef.current) clearInterval(progressTimerRef.current);
      if (loadingTimerRef.current) clearTimeout(loadingTimerRef.current);

      setProgress(100);

      if (data.success) {
        setCurrentRequestId(data.requestId);
        setResultImageUrl(data.image);
        setPage('result');
      } else {
        handleAPIError(data);
      }
    } catch (err) {
      if (progressTimerRef.current) clearInterval(progressTimerRef.current);
      if (loadingTimerRef.current) clearTimeout(loadingTimerRef.current);

      console.error('API error:', err);
      setError({ title: '网络错误', message: '服务器连接失败，请稍后重试' });
      setPage('error');
    }
  };

  const handleAPIError = (data: { error?: string; message?: string }) => {
    const errorMap: Record<string, ErrorData> = {
      'MISSING_IMAGE': { title: '图片缺失', message: '请确保已上传本人图和商品图' },
      'IMAGE_TOO_SMALL': { title: '图片尺寸不足', message: data.message || '图片最短边需 ≥ 128px' },
      'GENERATION_FAILED': { title: '生成失败', message: '图片生成失败，请稍后重试' },
      'GENERATION_ERROR': { title: '生成错误', message: data.message || '生成过程出错' },
      'TIMEOUT': { title: '生成超时', message: '图片生成超时，请稍后重试' }
    };

    const errorData = errorMap[data.error || ''] || { title: '操作失败', message: data.message || '请稍后重试' };
    setError(errorData);
    setPage('error');
  };

  const cancelGeneration = () => {
    if (progressTimerRef.current) clearInterval(progressTimerRef.current);
    if (loadingTimerRef.current) clearTimeout(loadingTimerRef.current);
    setPage('upload');
  };

  const confirmRegenerate = async () => {
    setRegenerateCount(prev => prev + 1);
    setPage('loading');
    setLoadingSeconds(0);
    setProgress(0);

    loadingTimerRef.current = setTimeout(() => {
      const timer = setInterval(() => {
        setLoadingSeconds(prev => {
          if (prev >= 59) {
            clearInterval(timer);
            setError({ title: '生成超时', message: '图片生成超时，请稍后重试' });
            setPage('error');
            return prev;
          }
          return prev + 1;
        });
      }, 1000);
      loadingTimerRef.current = timer;
    }, 100);

    progressTimerRef.current = setInterval(() => {
      setProgress(prev => {
        if (prev >= 90) return prev;
        return prev + Math.random() * 10;
      });
    }, 500);

    try {
      const response = await fetch('/api/tryon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userImage,
          productImage
        })
      });

      const data = await response.json();

      if (progressTimerRef.current) clearInterval(progressTimerRef.current);
      if (loadingTimerRef.current) clearTimeout(loadingTimerRef.current);

      setProgress(100);

      if (data.success) {
        setCurrentRequestId(data.requestId);
        setResultImageUrl(data.image);
        setPage('result');
      } else {
        handleAPIError(data);
      }
    } catch (err) {
      if (progressTimerRef.current) clearInterval(progressTimerRef.current);
      if (loadingTimerRef.current) clearTimeout(loadingTimerRef.current);

      console.error('API error:', err);
      setError({ title: '网络错误', message: '服务器连接失败，请稍后重试' });
      setPage('error');
    }
  };

  const handleRating = async (rating: number) => {
    setSelectedRating(rating);

    if (currentRequestId) {
      try {
        await fetch('/api/rating', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            requestId: currentRequestId,
            rating
          })
        });
      } catch (err) {
        console.error('Failed to log rating:', err);
      }
    }
  };

  const saveImage = () => {
    if (!resultImageUrl) return;

    const link = document.createElement('a');
    link.href = resultImageUrl;
    link.download = `tryon-${Date.now()}.png`;
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast('图片已开始下载');
  };

  const shareImage = async () => {
    if (!resultImageUrl) return;

    try {
      await navigator.clipboard.writeText(resultImageUrl);
      showToast('链接已复制到剪贴板');
    } catch {
      const textArea = document.createElement('textarea');
      textArea.value = resultImageUrl;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
      showToast('链接已复制到剪贴板');
    }
  };

  const goHome = () => {
    setUserImage(null);
    setProductImage(null);
    setRegenerateCount(0);
    setSelectedRating(0);
    setCurrentRequestId(null);
    setResultImageUrl(null);
    setPage('upload');
  };

  return (
    <>
      {page === 'upload' && (
        <div className="page active upload-page">
          <header className="header">
            <div className="logo">虚拟试衣</div>
            {user ? (
              <div className="user-info">
                <span className="user-name">{user.username}</span>
                <span className="user-credits">积分: {user.credits}</span>
                <button className="logout-btn" onClick={handleLogout}>退出</button>
              </div>
            ) : (
              <a href="/login" className="login-link">登录</a>
            )}
          </header>

          <div className="upload-intro">
            <h1 className="upload-title">查看试穿效果</h1>
            <p className="upload-subtitle">上传本人照片和商品图片，快速查看衣服穿在你身上的大致效果</p>
            <div className="upload-disclaimer">仅供上身效果参考，不代表真实尺码、版型与面料表现</div>
          </div>

          <div className="upload-grid">
            <div className={`upload-card ${userImage ? 'has-image' : ''}`}>
              <div className="upload-card-label">
                <div className="upload-card-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                    <circle cx="12" cy="7" r="4"/>
                  </svg>
                </div>
                <div>
                  <div className="upload-card-title">本人照片</div>
                  <div className="upload-card-hint">推荐：单人正面照</div>
                </div>
              </div>
              <div className="upload-dropzone">
                <svg className="upload-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                  <polyline points="17 8 12 3 7 8"/>
                  <line x1="12" y1="3" x2="12" y2="15"/>
                </svg>
                <p>点击或拖拽上传<span>本人照片</span></p>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,image/bmp"
                  onChange={(e) => e.target.files?.[0] && handleFileChange('user', e.target.files[0])}
                />
              </div>
              <div className="upload-preview" onClick={() => document.getElementById('user-file-input')?.click()}>
                {userImage && <img src={userImage} alt="本人照片预览" />}
                <button className="remove-btn" onClick={(e) => { e.stopPropagation(); removeImage('user'); }}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <line x1="18" y1="6" x2="6" y2="18"/>
                    <line x1="6" y1="6" x2="18" y2="18"/>
                  </svg>
                </button>
                <input
                  id="user-file-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,image/bmp"
                  onChange={(e) => e.target.files?.[0] && handleFileChange('user', e.target.files[0])}
                  style={{ display: 'none' }}
                />
              </div>
              <div className={`upload-status ${userImage ? 'done' : ''}`}>
                {userImage ? (
                  <>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="14" height="14">
                      <polyline points="20 6 9 17 4 12"/>
                    </svg>
                    <span>已上传</span>
                  </>
                ) : (
                  <span>请上传本人照片</span>
                )}
              </div>
            </div>

            <div className={`upload-card ${productImage ? 'has-image' : ''}`}>
              <div className="upload-card-label">
                <div className="upload-card-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/>
                    <line x1="3" y1="6" x2="21" y2="6"/>
                    <path d="M16 10a4 4 0 0 1-8 0"/>
                  </svg>
                </div>
                <div>
                  <div className="upload-card-title">商品图片</div>
                  <div className="upload-card-hint">推荐：清晰的商品图或模特图</div>
                </div>
              </div>
              <div className="upload-dropzone">
                <svg className="upload-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                  <polyline points="17 8 12 3 7 8"/>
                  <line x1="12" y1="3" x2="12" y2="15"/>
                </svg>
                <p>点击或拖拽上传<span>商品图片</span></p>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,image/bmp"
                  onChange={(e) => e.target.files?.[0] && handleFileChange('product', e.target.files[0])}
                />
              </div>
              <div className="upload-preview" onClick={() => document.getElementById('product-file-input')?.click()}>
                {productImage && <img src={productImage} alt="商品图片预览" />}
                <button className="remove-btn" onClick={(e) => { e.stopPropagation(); removeImage('product'); }}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <line x1="18" y1="6" x2="6" y2="18"/>
                    <line x1="6" y1="6" x2="18" y2="18"/>
                  </svg>
                </button>
                <input
                  id="product-file-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,image/bmp"
                  onChange={(e) => e.target.files?.[0] && handleFileChange('product', e.target.files[0])}
                  style={{ display: 'none' }}
                />
              </div>
              <div className={`upload-status ${productImage ? 'done' : ''}`}>
                {productImage ? (
                  <>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="14" height="14">
                      <polyline points="20 6 9 17 4 12"/>
                    </svg>
                    <span>已上传</span>
                  </>
                ) : (
                  <span>请上传商品图片</span>
                )}
              </div>
            </div>
          </div>

          <div className="submit-section">
            <button className="submit-btn" onClick={startGeneration} disabled={!canSubmit}>
              开始试穿
            </button>
            <div className="submit-status">
              已上传：本人图 {userImage ? 1 : 0}/1  商品图 {productImage ? 1 : 0}/1
            </div>
          </div>
        </div>
      )}

      {page === 'loading' && (
        <div className="page active loading-page">
          <div className="loading-animation">
            <div className="loading-circle"></div>
            <div className="loading-circle"></div>
            <div className="loading-circle"></div>
            <div className="loading-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M20.38 3.46L16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/>
              </svg>
            </div>
          </div>
          <h2 className="loading-title">正在生成试穿效果</h2>
          <p className="loading-text">请稍候，预计 30 秒内完成</p>
          <div className="loading-progress">
            <div className="loading-progress-bar" style={{ width: `${progress}%` }}></div>
          </div>
          <div className="loading-time">已等待 {loadingSeconds} 秒</div>
          <button className="cancel-btn" onClick={cancelGeneration}>取消</button>
        </div>
      )}

      {page === 'result' && (
        <div className="page active result-page">
          <header className="header">
            <div className="logo">虚拟试衣</div>
          </header>

          <div className="result-header">
            <h1 className="result-title">试穿效果</h1>
            <p className="result-subtitle">以下效果仅供参考</p>
          </div>

          <div className="result-image-container">
            {resultImageUrl && <img className="result-image" src={resultImageUrl} alt="试穿结果" />}
            <div className="result-badge">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="20 6 9 17 4 12"/>
              </svg>
              AI 生成
            </div>
          </div>

          <div className="result-disclaimer">
            <p>仅供上身效果参考，不代表真实尺码、版型与面料表现</p>
          </div>

          <div className="rating-section">
            <p className="rating-question">这件衣服穿在你身上合理吗？</p>
            <div className="rating-stars">
              {[1, 2, 3, 4, 5].map((rating) => (
                <button
                  key={rating}
                  className={`rating-star ${selectedRating >= rating ? 'active' : ''}`}
                  onClick={() => handleRating(rating)}
                >
                  <svg viewBox="0 0 24 24" fill="currentColor">
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
                  </svg>
                </button>
              ))}
            </div>
            <div className="rating-labels">
              <span>非常不合理</span>
              <span>非常合理</span>
            </div>
          </div>

          <div className="result-actions">
            <button className="action-btn action-btn-secondary" onClick={saveImage}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                <polyline points="7 10 12 15 17 10"/>
                <line x1="12" y1="15" x2="12" y2="3"/>
              </svg>
              保存
            </button>
            <button className="action-btn action-btn-primary" onClick={shareImage}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="18" cy="5" r="3"/>
                <circle cx="6" cy="12" r="3"/>
                <circle cx="18" cy="19" r="3"/>
                <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/>
                <line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>
              </svg>
              分享
            </button>
            <button
              className="action-btn action-btn-regenerate"
              onClick={() => {
                const modal = document.getElementById('regenerateModal');
                if (modal) modal.classList.add('active');
              }}
              disabled={regenerateCount >= 1}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="23 4 23 10 17 10"/>
                <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>
              </svg>
              重新生成
            </button>
          </div>
          <div className="regenerate-count">重新生成 {regenerateCount}/1</div>
        </div>
      )}

      {page === 'error' && (
        <div className="page active error-page">
          <div className="error-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10"/>
              <line x1="12" y1="8" x2="12" y2="12"/>
              <line x1="12" y1="16" x2="12.01" y2="16"/>
            </svg>
          </div>
          <h2 className="error-title">{error.title}</h2>
          <p className="error-message">{error.message}</p>
          <div className="error-actions">
            <button className="error-btn-primary" onClick={() => setPage('upload')}>重新上传</button>
            <button className="error-btn-secondary" onClick={goHome}>返回首页</button>
          </div>
        </div>
      )}

      <div className="modal-overlay" id="regenerateModal">
        <div className="modal">
          <div className="modal-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10"/>
              <line x1="12" y1="8" x2="12" y2="12"/>
              <line x1="12" y1="16" x2="12.01" y2="16"/>
            </svg>
          </div>
          <h3 className="modal-title">图片通过校验</h3>
          <p className="modal-text">生成结果可能不理想。<br/>建议更换更清晰/更完整的图片可以提升效果。</p>
          <div className="modal-actions">
            <button className="modal-btn modal-btn-cancel" onClick={() => {
              const modal = document.getElementById('regenerateModal');
              if (modal) modal.classList.remove('active');
            }}>取消</button>
            <button className="modal-btn modal-btn-confirm" onClick={() => {
              const modal = document.getElementById('regenerateModal');
              if (modal) modal.classList.remove('active');
              confirmRegenerate();
            }}>继续重新生成</button>
          </div>
        </div>
      </div>

      {toast && (
        <div className="toast active">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="20 6 9 17 4 12"/>
          </svg>
          <span>{toast}</span>
        </div>
      )}
    </>
  );
}
