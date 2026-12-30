import { fetch, Body } from '@tauri-apps/api/http';

// edge.microsoft.com/translate/auth now returns 404, so we use the token
// embedded in the public www.bing.com/translator page instead.
const UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

let cached = null; // { key, token, ig, host, expiresAt }

async function getToken(force = false) {
    if (!force && cached && Date.now() < cached.expiresAt) {
        return cached;
    }
    const res = await fetch('https://www.bing.com/translator', {
        method: 'GET',
        headers: { 'User-Agent': UA },
        responseType: 2,
    });
    if (!res.ok) {
        throw `Get Token Failed\nHttp Status: ${res.status}`;
    }
    const html = res.data;
    const m = html.match(/params_AbusePreventionHelper\s*=\s*\[(\d+),"([^"]+)",(\d+)/);
    if (!m) {
        throw 'Get Token Failed';
    }
    const ig = (html.match(/IG:"([A-F0-9]+)"/) || [])[1] || '1';
    // Redirects (e.g. cn.bing.com) must keep using the host that issued the token.
    const host = (res.url && new URL(res.url).origin) || 'https://www.bing.com';
    // Refresh a minute before the server-side expiry.
    const ttl = Math.max(Number(m[3]) - 60000, 60000);
    cached = { key: m[1], token: m[2], ig, host, expiresAt: Date.now() + ttl };
    return cached;
}

async function request(text, from, to, auth) {
    return fetch(`${auth.host}/ttranslatev3?isVertical=1&IG=${auth.ig}&IID=translator.5023`, {
        method: 'POST',
        headers: {
            'User-Agent': UA,
            Referer: `${auth.host}/translator`,
        },
        body: Body.form({
            fromLang: from === '' ? 'auto-detect' : from,
            to: to,
            text: text,
            token: auth.token,
            key: auth.key,
        }),
    });
}

export async function translate(text, from, to) {
    let auth = await getToken();
    let res = await request(text, from, to, auth);

    // Expired/invalid token comes back as {"statusCode":205} or a non-array body.
    if (res.ok && !Array.isArray(res.data)) {
        auth = await getToken(true);
        res = await request(text, from, to, auth);
    }

    if (res.ok) {
        const result = res.data;
        if (Array.isArray(result) && result[0] && result[0].translations) {
            return result[0].translations[0].text.trim();
        } else {
            throw JSON.stringify(result);
        }
    } else {
        throw `Http Request Error\nHttp Status: ${res.status}\n${JSON.stringify(res.data)}`;
    }
}

export * from './Config';
export * from './info';
