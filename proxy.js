/**
 * PROXY SERVER - GPS VIETTEL TRACKING
 * Quan ly xe tai NHANN
 * 
 * Chay: node proxy.js  hoac  start.bat
 */

const http  = require('http');
const https = require('https');
const querystring = require('querystring');

const PORT         = process.env.PORT || 3001;
const VIETTEL_HOST = 'vtracking2.viettel.vn';

const ACCOUNTS = [
    { id: 1, username: 'transin',       password: 'Transin@123',          label: 'Tran Sin' },
    { id: 2, username: 'LG-VTP12345',   password: 'Linhgianglog@vtp1234', label: 'LG-VTP12345' },
    { id: 3, username: 'viettelpost',   password: 'Viettelpost@123',      label: 'Viettelpost' },
    { id: 4, username: 'vtp_quanghuy',  password: 'Viettel@2024',         label: 'Quang Huy' },
    { id: 5, username: 'vtp_toanphat',  password: 'Toanphat2025$!',       label: 'Toan Phat' },
];

function log(msg) {
    const t = new Date().toLocaleTimeString('vi-VN');
    console.log('[' + t + '] ' + msg);
}

function readBody(req) {
    return new Promise((resolve, reject) => {
        let data = '';
        req.on('data', c => data += c);
        req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch(e) { reject(new Error('JSON loi')); } });
        req.on('error', reject);
    });
}

// Goi HTTPS vao Viettel - ho tro ca JSON va form-urlencoded
function httpsCall(method, path, body, extraHeaders, contentType) {
    return new Promise((resolve, reject) => {
        let payload = null;
        const ct = contentType || 'application/json';

        if (method === 'POST' && body) {
            if (ct === 'application/x-www-form-urlencoded') {
                payload = querystring.stringify(body);
            } else {
                payload = JSON.stringify(body);
            }
        }

        const headers = Object.assign({
            'Content-Type':  ct,
            'Accept':        'application/json, text/plain, */*',
            'User-Agent':    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Origin':        'https://vtracking2.viettel.vn',
            'Referer':       'https://vtracking2.viettel.vn/',
            'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8',
            'Cache-Control': 'no-cache',
            'Pragma':        'no-cache',
        }, extraHeaders || {});

        if (payload) headers['Content-Length'] = Buffer.byteLength(payload);

        const opts = {
            hostname: VIETTEL_HOST,
            port: 443,
            path,
            method,
            headers,
            rejectUnauthorized: false,
            timeout: 25000
        };

        const req = https.request(opts, res => {
            const chunks = [];
            res.on('data', c => chunks.push(c));
            res.on('end', () => {
                const raw = Buffer.concat(chunks).toString('utf8');
                let json = null;
                try { json = JSON.parse(raw); } catch(e) {}
                resolve({
                    status: res.statusCode,
                    headers: res.headers,
                    body_raw: raw.substring(0, 800),
                    body_json: json
                });
            });
        });

        req.on('timeout', () => { req.destroy(); reject(new Error('Timeout 25s')); });
        req.on('error', reject);
        if (payload) req.write(payload);
        req.end();
    });
}

// Trich xuat token tu nhieu cau truc response khac nhau
function extractToken(json) {
    if (!json) return null;
    return (
        json.access_token         ||
        json.token                ||
        json.accessToken          ||
        json.id_token             ||
        json.auth_token           ||
        (json.data && (json.data.token || json.data.access_token || json.data.accessToken)) ||
        (json.result && (json.result.token || json.result.access_token)) ||
        (json.response && (json.response.token || json.response.access_token)) ||
        (json.payload && (json.payload.token || json.payload.access_token)) ||
        null
    );
}

// Thu nhieu endpoint login + nhieu format body
async function tryAllLogins(username, password) {
    // Danh sach tat ca cac bien the body co the Viettel dung
    const bodyVariants = [
        // JSON standard
        { ct: 'application/json',                  body: { username, password } },
        { ct: 'application/json',                  body: { username, password, grant_type: 'password' } },
        { ct: 'application/json',                  body: { user: username, pass: password } },
        { ct: 'application/json',                  body: { loginName: username, loginPassword: password } },
        { ct: 'application/json',                  body: { userName: username, passWord: password } },
        { ct: 'application/json',                  body: { account: username, password } },
        // Form-urlencoded (nhieu he thong Oracle ORDS dung kieu nay)
        { ct: 'application/x-www-form-urlencoded', body: { username, password } },
        { ct: 'application/x-www-form-urlencoded', body: { username, password, grant_type: 'password' } },
        { ct: 'application/x-www-form-urlencoded', body: { j_username: username, j_password: password } },
    ];

    // Tat ca endpoint can thu - uu tien endpoint Oracle ORDS va Viettel
    const endpoints = [
        '/ords/dksh_ams/auth/token',
        '/ords/dksh_ams/auth/login',
        '/ords/dksh_ams/auth/signin',
        '/ords/dksh_ams/login',
        '/ords/fapi/token',
        '/ords/fapi/auth/token',
        '/ords/fapi/auth/login',
        '/ords/gps/auth/token',
        '/ords/gps/auth/login',
        '/api/v2/auth/login',
        '/api/v2/auth/token',
        '/api/v1/auth/login',
        '/api/v1/auth/token',
        '/api/auth/login',
        '/api/login',
        '/api/token',
        '/auth/token',
        '/auth/login',
        '/oauth/token',
        '/oauth2/token',
        '/login',
        '/signin',
    ];

    const results = [];

    for (const ep of endpoints) {
        for (const bv of bodyVariants) {
            try {
                const shortBody = JSON.stringify(bv.body).substring(0, 60);
                log(`  Thu: POST ${ep} [${bv.ct.includes('form') ? 'FORM' : 'JSON'}] ${shortBody}`);
                const r = await httpsCall('POST', ep, bv.body, {}, bv.ct);

                const token = extractToken(r.body_json);
                const info = {
                    path: ep,
                    ct: bv.ct.includes('form') ? 'FORM' : 'JSON',
                    bodyKeys: Object.keys(bv.body).join(','),
                    status: r.status,
                    token: token || null,
                    body_preview: r.body_raw.substring(0, 300)
                };
                results.push(info);

                if (token) {
                    log(`  >>> THANH CONG: ${ep} [${bv.ct.includes('form') ? 'FORM' : 'JSON'}] -> token: ${token.substring(0,30)}...`);
                    return { success: true, token, working_path: ep, working_ct: bv.ct, all_results: results };
                } else if (r.status === 200) {
                    // Status 200 nhung khong co token - ghi log de debug
                    log(`  ! HTTP 200 nhung khong co token tai ${ep}: ${r.body_raw.substring(0, 120)}`);
                } else {
                    log(`  x HTTP ${r.status}: ${r.body_raw.substring(0, 80)}`);
                }

                // Neu nhan duoc 404 thi endpoint nay khong ton tai, bo qua tat ca body variant
                if (r.status === 404 || r.status === 405) break;

            } catch(e) {
                log(`  x LOI: ${e.message}`);
                results.push({ path: ep, ct: bv.ct, status: 'error', error: e.message });
                // Neu timeout thi bo qua endpoint nay
                if (e.message.includes('Timeout')) break;
            }
        }
    }
    return { success: false, token: null, all_results: results };
}

// Lay vi tri xe - ho tro nhieu cau truc response
async function getPosition(token, plate) {
    const attempts = [
        // Oracle ORDS endpoints
        { method: 'POST', path: '/ords/dksh_ams/api/gps/getLastGPS',   body: { license_plate: plate } },
        { method: 'POST', path: '/ords/dksh_ams/api/gps/getLastGPS',   body: { licensePlate: plate } },
        { method: 'POST', path: '/ords/dksh_ams/api/gps/getLastGPS',   body: { plate_no: plate } },
        { method: 'POST', path: '/ords/dksh_ams/api/gps/getLastGPS',   body: { bks: plate } },
        { method: 'POST', path: '/ords/dksh_ams/api/gps/last',         body: { license_plate: plate } },
        { method: 'GET',  path: '/ords/dksh_ams/api/gps/last?license_plate=' + encodeURIComponent(plate) },
        { method: 'GET',  path: '/ords/dksh_ams/api/vehicles/' + encodeURIComponent(plate) + '/gps' },
        // API v2
        { method: 'GET',  path: '/api/v2/vehicles/' + encodeURIComponent(plate) + '/position' },
        { method: 'POST', path: '/api/v2/gps/last',                    body: { license_plate: plate } },
        // API v1
        { method: 'GET',  path: '/api/v1/vehicles/' + encodeURIComponent(plate) + '/position' },
        { method: 'GET',  path: '/api/v1/vehicles?license_plate=' + encodeURIComponent(plate) },
        { method: 'POST', path: '/api/v1/vehicles/position',           body: { license_plate: plate } },
        { method: 'POST', path: '/api/v1/gps/last',                    body: { plate } },
        { method: 'GET',  path: '/api/v1/devices?plate=' + encodeURIComponent(plate) },
    ];

    const auth = { 'Authorization': 'Bearer ' + token };

    for (const a of attempts) {
        try {
            const r = await httpsCall(a.method, a.path, a.body || null, auth);
            const d = r.body_json;
            if (!d) continue;

            // Ho tro nhieu cau truc response lon
            const src = d.data || d.result || d.response || d.payload || d.items?.[0] || d;
            const lat = parseFloat(
                src.lat ?? src.latitude ?? src.vĩ_độ ?? src.lat_gps ??
                src.GPS_Lat ?? src.gps_lat ?? src.Lat ?? 0
            );
            const lng = parseFloat(
                src.lng ?? src.lon ?? src.longitude ?? src.kinh_độ ?? src.lng_gps ??
                src.GPS_Lng ?? src.gps_lng ?? src.Lng ?? src.long ?? 0
            );

            if (lat && lng && lat !== 0 && lng !== 0) {
                return {
                    lat, lng,
                    speed:    src.speed    || src.Speed    || src.vận_tốc || 0,
                    status:   src.status   || src.Status   || src.trạng_thái || '',
                    gps_time: src.gps_time || src.gpsTime  || src.time || src.updated_at || ''
                };
            }
        } catch(e) {}
    }
    throw new Error('Khong tim thay toa do cho xe ' + plate);
}

// Lay danh sach xe
async function getVehicles(token) {
    const auth = { 'Authorization': 'Bearer ' + token };
    const paths = [
        '/ords/dksh_ams/api/vehicles',
        '/ords/dksh_ams/api/vehicles?page=1&limit=200',
        '/ords/fapi/api/vehicles',
        '/api/v1/vehicles', '/api/v1/vehicles?page=1&limit=100',
        '/api/v2/vehicles', '/api/vehicles',
        '/api/v1/devices',
    ];
    for (const path of paths) {
        try {
            const r = await httpsCall('GET', path, null, auth);
            if (!r.body_json) continue;
            const items = r.body_json.items ?? r.body_json.data ?? r.body_json.vehicles ?? r.body_json;
            if (Array.isArray(items) && items.length > 0) {
                log('  Lay duoc ' + items.length + ' xe tu ' + path);
                return items;
            }
        } catch(e) {}
    }
    return [];
}

// ==== SEND HELPER ====
function sendJSON(res, status, data) {
    const body = JSON.stringify(data);
    res.writeHead(status, {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    });
    res.end(body);
}

// ==== HTTP HANDLER ====
const server = http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
        res.writeHead(204, { 'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST,GET,OPTIONS','Access-Control-Allow-Headers':'Content-Type,Authorization' });
        return res.end();
    }

    const url = req.url.split('?')[0];

    if (req.method === 'GET' && url === '/health') {
        return sendJSON(res, 200, { status: 'ok', port: PORT, accounts: ACCOUNTS.length });
    }

    if (req.method === 'GET' && url === '/accounts') {
        return sendJSON(res, 200, { accounts: ACCOUNTS.map(a => ({ id: a.id, username: a.username, label: a.label })) });
    }

    if (req.method !== 'POST') return sendJSON(res, 405, { error: 'Method not allowed' });

    let body;
    try { body = await readBody(req); } catch(e) { return sendJSON(res, 400, { error: e.message }); }

    // POST /viettel/login
    if (url === '/viettel/login') {
        let { username, password, accountId } = body;
        if (accountId) {
            const acc = ACCOUNTS.find(a => a.id === parseInt(accountId));
            if (!acc) return sendJSON(res, 400, { error: 'Khong tim thay account ID ' + accountId });
            username = acc.username; password = acc.password;
        }
        if (!username || !password) return sendJSON(res, 400, { error: 'Thieu username/password' });

        log('[LOGIN] Thu dang nhap: ' + username);
        const result = await tryAllLogins(username, password);

        if (result.success) {
            return sendJSON(res, 200, { token: result.token, username, working_path: result.working_path, working_ct: result.working_ct });
        } else {
            log('[LOGIN THAT BAI] Tat ca endpoint deu that bai cho: ' + username);
            // Tra ve 10 ket qua cuoi co status 200 hoac gan nhat
            const top = result.all_results
                .filter(r => r.status !== 'error')
                .sort((a,b) => a.status - b.status)
                .slice(0, 10);
            return sendJSON(res, 401, {
                error: 'Dang nhap that bai. Tat ca endpoint deu khong hoat dong.',
                detail: top.length ? top : result.all_results.slice(0, 10),
                hint: 'Xem log trong CMD de biet HTTP status cua tung endpoint. Co the Viettel da doi endpoint hoac doi mat khau.'
            });
        }
    }

    // POST /viettel/debug-login  -- Thu tat ca accounts, tra ve ket qua chi tiet
    if (url === '/viettel/debug-login') {
        const { accountId } = body;
        const targets = accountId
            ? ACCOUNTS.filter(a => a.id === parseInt(accountId))
            : ACCOUNTS.slice(0, 2);

        const out = [];
        for (const acc of targets) {
            log('[DEBUG] Thu tai khoan: ' + acc.username);
            const result = await tryAllLogins(acc.username, acc.password);
            out.push({
                account: acc.label,
                username: acc.username,
                success: result.success,
                working_path: result.working_path,
                working_ct: result.working_ct,
                // Tra ve nhung ket qua co status 200 truoc
                results: result.all_results
                    .sort((a,b) => {
                        if (a.status === 200) return -1;
                        if (b.status === 200) return 1;
                        return (a.status||999) - (b.status||999);
                    })
                    .slice(0, 15)
            });
        }
        return sendJSON(res, 200, { debug: out });
    }

    // POST /viettel/position
    if (url === '/viettel/position') {
        const { token, license_plate, accountId } = body;
        let useToken = token;
        if (!useToken && accountId) {
            const acc = ACCOUNTS.find(a => a.id === parseInt(accountId));
            if (acc) {
                const r = await tryAllLogins(acc.username, acc.password);
                if (!r.success) return sendJSON(res, 401, { error: 'Dang nhap that bai' });
                useToken = r.token;
            }
        }
        if (!useToken || !license_plate) return sendJSON(res, 400, { error: 'Thieu token hoac license_plate' });
        try {
            const pos = await getPosition(useToken, license_plate);
            return sendJSON(res, 200, pos);
        } catch(e) {
            return sendJSON(res, 404, { error: e.message });
        }
    }

    // POST /viettel/positions-batch
    if (url === '/viettel/positions-batch') {
        const { token, plates, accountId } = body;
        let useToken = token;
        if (!useToken && accountId) {
            const acc = ACCOUNTS.find(a => a.id === parseInt(accountId));
            if (acc) {
                const r = await tryAllLogins(acc.username, acc.password);
                if (!r.success) return sendJSON(res, 401, { error: 'Dang nhap that bai' });
                useToken = r.token;
            }
        }
        if (!useToken || !Array.isArray(plates)) return sendJSON(res, 400, { error: 'Thieu token hoac plates[]' });
        const results = await Promise.allSettled(
            plates.map(p => getPosition(useToken, p).then(pos => ({ bks: p, ...pos })))
        );
        const positions = results.map((r,i) => ({
            bks: plates[i], success: r.status==='fulfilled',
            data: r.status==='fulfilled' ? r.value : null,
            error: r.status==='rejected' ? r.reason.message : null,
        }));
        return sendJSON(res, 200, { positions, successCount: positions.filter(p=>p.success).length, total: plates.length });
    }

    // POST /viettel/probe  -- Goi RAW mot endpoint bat ky, co the truyen custom header va content-type
    if (url === '/viettel/probe') {
        const { method, path, bodyData, contentType, token } = body;
        if (!path) return sendJSON(res, 400, { error: 'Thieu path' });
        log('[PROBE] ' + (method||'GET') + ' ' + path);
        const extraH = {};
        if (token) extraH['Authorization'] = 'Bearer ' + token;
        try {
            const r = await httpsCall(method || 'GET', path, bodyData || null, extraH, contentType || 'application/json');
            return sendJSON(res, 200, {
                status: r.status,
                headers: r.headers,
                body_raw: r.body_raw,
                body_json: r.body_json
            });
        } catch(e) {
            return sendJSON(res, 500, { error: e.message });
        }
    }

    // POST /viettel/vehicles
    if (url === '/viettel/vehicles') {
        const { token, accountId } = body;
        let useToken = token;
        if (!useToken && accountId) {
            const acc = ACCOUNTS.find(a => a.id === parseInt(accountId));
            if (acc) {
                const r = await tryAllLogins(acc.username, acc.password);
                if (!r.success) return sendJSON(res, 401, { error: 'Dang nhap that bai' });
                useToken = r.token;
            }
        }
        if (!useToken) return sendJSON(res, 400, { error: 'Thieu token' });
        try {
            const list = await getVehicles(useToken);
            return sendJSON(res, 200, { vehicles: list, count: list.length });
        } catch(e) {
            return sendJSON(res, 500, { error: e.message });
        }
    }

    // POST /viettel/scan-endpoints  -- Scan nhanh, khong login, xem endpoint nao tra ve gi
    if (url === '/viettel/scan-endpoints') {
        log('[SCAN] Bat dau quet endpoint Viettel...');
        const paths = [
            '/ords/dksh_ams/auth/token',
            '/ords/dksh_ams/auth/login',
            '/ords/fapi/token',
            '/ords/fapi/auth/token',
            '/api/v2/auth/login',
            '/api/v1/auth/login',
            '/api/auth/login',
            '/api/login',
            '/auth/token',
            '/auth/login',
            '/oauth/token',
            '/login',
        ];
        const scanResults = [];
        for (const p of paths) {
            try {
                const r = await httpsCall('POST', p, { username: 'test', password: 'test' }, {});
                scanResults.push({ path: p, status: r.status, preview: r.body_raw.substring(0, 150) });
            } catch(e) {
                scanResults.push({ path: p, status: 'error', preview: e.message });
            }
        }
        // Sap xep: 400/401/403 len dau (co nghia la endpoint ton tai nhung sai pass)
        scanResults.sort((a,b) => {
            const score = s => [400,401,403,422].includes(s) ? 0 : s === 200 ? 1 : s === 404 ? 3 : 2;
            return score(a.status) - score(b.status);
        });
        return sendJSON(res, 200, { results: scanResults, hint: 'Status 400/401/403/422 = endpoint ton tai (sai pass), 404 = khong ton tai' });
    }

    return sendJSON(res, 404, { error: 'Endpoint khong ton tai' });
});

server.listen(PORT, '0.0.0.0', () => {
    console.log('');
    console.log('============================================================');
    console.log('    GPS PROXY SERVER - QUAN LY XE TAI NHANN');
    console.log('============================================================');
    console.log('  Server: http://localhost:' + PORT);
    console.log('  Viettel: https://' + VIETTEL_HOST);
    console.log('  So tai khoan: ' + ACCOUNTS.length);
    console.log('------------------------------------------------------------');
    console.log('  Mo index.html -> Ban do -> Dinh vi xe -> API Tu dong');
    console.log('  Nhan "Kiem tra Proxy" truoc, sau do "Lay vi tri tat ca xe"');
    console.log('  [MUI] Neu loi dang nhap, goi POST /viettel/scan-endpoints');
    console.log('        de tim endpoint nao cua Viettel dang hoat dong.');
    console.log('============================================================');
    console.log('');
});

server.on('error', err => {
    if (err.code === 'EADDRINUSE') {
        console.log('LOI: Cong ' + PORT + ' da bi dung. Tat ung dung khac hoac doi port trong proxy.js');
    } else {
        console.log('LOI server: ' + err.message);
    }
    process.exit(1);
});

process.on('SIGINT', () => {
    console.log('\nDang tat proxy server...');
    server.close(() => process.exit(0));
});
