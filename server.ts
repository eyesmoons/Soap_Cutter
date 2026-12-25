import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  deleteWeChatSession,
  getRedirectUri,
  getWeChatSession,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  saveWeChatSession,
  sha256Hex,
} from './server/oauthHelpers.ts';

const WECHAT_AUTHORIZE_URL = 'https://open.weixin.qq.com/connect/qrconnect';
const WECHAT_TOKEN_URL = 'https://api.weixin.qq.com/sns/oauth2/access_token';
const WECHAT_USERINFO_URL = 'https://api.weixin.qq.com/sns/userinfo';

const app = express();
// Required behind Nginx TLS termination so Secure SameSite=None cookies persist in iframe
app.set('trust proxy', 1);
app.use(express.json());
app.use(cookieParser());

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

function sanitizeHttpsAvatar(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return '';
  const normalized = rawUrl.trim().replace(/^http:\/\//i, 'https://');
  return normalized.startsWith('https://') ? normalized.slice(0, 500) : '';
}

// 1. Return WeChat Open Platform QR Connect authorization URL
app.get('/api/auth/wechat/url', (_req, res) => {
  const appId = process.env['WECHAT_APP_ID']?.trim();
  const appSecret = process.env['WECHAT_APP_SECRET']?.trim();
  if (!appId || !appSecret) {
    res.status(400).json({
      error: '尚未在 Settings > Secrets 配置 WECHAT_APP_ID 与 WECHAT_APP_SECRET。',
      missingSecrets: true,
      callbackUrl: getRedirectUri('/auth/callback'),
    });
    return;
  }

  const { state, nonce } = createOAuthState();
  res.cookie(STATE_COOKIE_NAME, nonce, {
    ...STATE_COOKIE_BASE,
    maxAge: 10 * 60 * 1000,
  });

  const params = new URLSearchParams({
    appid: appId,
    redirect_uri: getRedirectUri('/auth/callback'),
    response_type: 'code',
    scope: 'snsapi_login',
    state,
  });
  res.json({ url: `${WECHAT_AUTHORIZE_URL}?${params.toString()}#wechat_redirect` });
});

// 2. WeChat OAuth 2.0 callback handler (supports with and without trailing slash)
app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

  res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_BASE);

  if (!code || !consumeOAuthState(state, stateNonce)) {
    res.status(400).type('html').send(renderOAuthCallbackHtml(false, '微信授权校验失败或已过期'));
    return;
  }

  const appId = process.env['WECHAT_APP_ID']?.trim() || '';
  const appSecret = process.env['WECHAT_APP_SECRET']?.trim() || '';

  try {
    const tokenParams = new URLSearchParams({
      appid: appId,
      secret: appSecret,
      code,
      grant_type: 'authorization_code',
    });
    const tokenResp = await fetch(`${WECHAT_TOKEN_URL}?${tokenParams.toString()}`);
    const tokenData = (await tokenResp.json()) as {
      access_token?: string;
      openid?: string;
      errcode?: number;
      errmsg?: string;
    };

    if (!tokenResp.ok || !tokenData.access_token || !tokenData.openid) {
      throw new Error(tokenData.errmsg || 'WeChat token exchange failed');
    }

    // Fetch real WeChat nickname & avatar
    let nickname = '微信好友';
    let avatarUrl = '';
    try {
      const userParams = new URLSearchParams({
        access_token: tokenData.access_token,
        openid: tokenData.openid,
        lang: 'zh_CN',
      });
      const userResp = await fetch(`${WECHAT_USERINFO_URL}?${userParams.toString()}`);
      const userData = (await userResp.json()) as {
        nickname?: string;
        headimgurl?: string;
      };
      if (userResp.ok && userData.nickname) {
        nickname = String(userData.nickname).trim().slice(0, 32) || '微信好友';
        avatarUrl = sanitizeHttpsAvatar(userData.headimgurl);
      }
    } catch {
      // Fallback to default nickname if userinfo endpoint is unreachable
    }

    const sessionId = crypto.randomBytes(32).toString('hex');
    saveWeChatSession(sessionId, tokenData.access_token, {
      nickname,
      avatarUrl,
      openidHash: sha256Hex(tokenData.openid).slice(0, 16),
    });

    res.cookie(SESSION_COOKIE_NAME, sessionId, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.type('html').send(renderOAuthCallbackHtml(true));
  } catch (err) {
    console.error('WeChat OAuth callback error:', err);
    res.status(500).type('html').send(renderOAuthCallbackHtml(false, '微信登录凭证交换失败'));
  }
});

// 3. WeChat connection status endpoint
app.get('/api/auth/wechat/status', (req, res) => {
  const configured = Boolean(
    process.env['WECHAT_APP_ID']?.trim() && process.env['WECHAT_APP_SECRET']?.trim()
  );
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const profile = getWeChatSession(sid);
  res.json({
    configured,
    connected: Boolean(profile),
    profile: profile ?? null,
    callbackUrl: getRedirectUri('/auth/callback'),
  });
});

// 4. Logout WeChat session (strict Origin CSRF validation)
app.post('/api/auth/wechat/logout', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  deleteWeChatSession(sid);
  res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
  res.json({ ok: true });
});

async function startServer() {
  const port = Number(process.env['PORT'] || 3000);
  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve('dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
