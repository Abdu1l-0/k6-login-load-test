import http from 'k6/http';
import { check, sleep } from 'k6';
import { SharedArray } from 'k6/data';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';
const LOGIN_PATH = '/api/v1/auth/login';

function parseUsersCsv(csvText) {
  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length === 0) {
    return [];
  }

  const startIndex = lines[0].toLowerCase().startsWith('username,') ? 1 : 0;
  const rows = [];

  for (let i = startIndex; i < lines.length; i++) {
    const parts = lines[i].split(',');
    if (parts.length < 2) {
      continue;
    }
    const username = parts[0].trim();
    const password = parts.slice(1).join(',').trim();
    if (username && password) {
      rows.push({ username, password });
    }
  }

  return rows;
}

const users = new SharedArray('users', function () {
  return parseUsersCsv(open('./users.csv'));
});

export const options = {
  scenarios: {
    login_load_50_vus: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '30s', target: 50 },
        { duration: '270s', target: 50 },
      ],
      gracefulRampDown: '10s',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
    http_req_duration: ['p(95)<1000'],
  },
};

function extractAccessToken(res) {
  if (!res || !res.body) {
    return 'EXTRACTION_FAILED';
  }
  try {
    const token = res.json('data.accessToken');
    if (typeof token === 'string' && token.length > 0) {
      return token;
    }
    return 'EXTRACTION_FAILED';
  } catch (_) {
    return 'EXTRACTION_FAILED';
  }
}

export default function () {
  if (users.length === 0) {
    throw new Error('users.csv contains no valid username,password rows');
  }

  const index = (__VU - 1 + __ITER) % users.length;
  const { username, password } = users[index];

  const payload = JSON.stringify({ username, password });
  const params = {
    headers: {
      'Content-Type': 'application/json',
    },
    tags: {
      endpoint: 'auth_login',
    },
  };

  const res = http.post(`${BASE_URL}${LOGIN_PATH}`, payload, params);
  const authToken = extractAccessToken(res);

  const passed = check(res, {
    'status is 200': (r) => r.status === 200,
    'body contains accessToken': (r) =>
      typeof r.body === 'string' && r.body.includes('accessToken'),
    'token extracted (not EXTRACTION_FAILED)': () => authToken !== 'EXTRACTION_FAILED',
  });

  if (!passed && __ENV.DEBUG_FAILURES === 'true') {
    console.error(
      `VU=${__VU} ITER=${__ITER} user=${username} status=${res.status} authToken=${authToken}`
    );
  }

  sleep(1);
}

export function handleSummary(data) {
  const checksRate = data.metrics.checks && data.metrics.checks.values
    ? data.metrics.checks.values.rate
    : 0;
  const failRate = data.metrics.http_req_failed && data.metrics.http_req_failed.values
    ? data.metrics.http_req_failed.values.rate
    : 0;
  const p95 = data.metrics.http_req_duration && data.metrics.http_req_duration.values
    ? data.metrics.http_req_duration.values['p(95)']
    : 0;

  const html = `<!doctype html>
<html>
<head><meta charset="utf-8"><title>k6 Login Load Report</title></head>
<body>
  <h1>k6 Login Load Report</h1>
  <ul>
    <li>Checks pass rate: ${(checksRate * 100).toFixed(2)}%</li>
    <li>HTTP failed rate: ${(failRate * 100).toFixed(2)}%</li>
    <li>HTTP duration p95: ${Number(p95).toFixed(2)} ms</li>
  </ul>
</body>
</html>`;

  return {
    'login-load-report.html': html,
    'login-load-summary.json': JSON.stringify(data, null, 2),
  };
}
