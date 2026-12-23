import http from 'k6/http';
import { check, fail } from 'k6';
import exec from 'k6/execution';
import { Counter, Rate, Trend } from 'k6/metrics';

const BASE_URL = (__ENV.BASE_URL || 'http://backend:8080').replace(/\/$/, '');
const DURATION = __ENV.LOADTEST_DURATION || '30s';
const DURATION_MS = parseDurationMs(DURATION);
const MODE = __ENV.LOADTEST_MODE || 'main';
if (!['all', 'api-only', 'login-only', 'main', 'read-vus', 'signup-only'].includes(MODE)) {
  throw new Error(`Unsupported K6_MODE: ${MODE}. Use all, api-only, login-only, main, read-vus, or signup-only.`);
}
const FIXTURE_COUNT = Number(__ENV.LOADTEST_FIXTURE_COUNT || 20);
const SIGNUP_RATE = Math.max(1, Math.floor(Number(__ENV.LOADTEST_SIGNUP_RATE || 1)));
const INCLUDE_S3 = MODE === 'main'
  || (__ENV.LOADTEST_INCLUDE_S3 || 'false').toLowerCase() === 'true';
const MAX_VUS = Math.max(MODE === 'signup-only' ? 1 : 2, Number(__ENV.LOADTEST_MAX_VUS || 100));
const WRITE_RATE = 6;
const READ_RATE = 4;
const WRITE_MAX_VUS = Math.max(1, Math.floor(MAX_VUS * WRITE_RATE / (WRITE_RATE + READ_RATE)));
const READ_MAX_VUS = Math.max(1, MAX_VUS - WRITE_MAX_VUS);
const PASSWORD = 'Load!test123';
const PIXEL_PNG = open('/scripts/assets/pixel.png', 'b');
const loadRequests = new Counter('load_http_reqs');
const loadWriteRequests = new Counter('load_write_http_reqs');
const loadReadRequests = new Counter('load_read_http_reqs');
const loadRequestFailed = new Rate('load_http_req_failed');
const loadRequestDuration = new Trend('load_http_req_duration');
const loadWindowStart = new Trend('load_window_start_epoch_ms');
const loadWindowEnd = new Trend('load_window_end_epoch_ms');

function parseDurationMs(value) {
  const units = { ms: 1, s: 1000, m: 60_000, h: 3_600_000 };
  const pattern = /(\d+(?:\.\d+)?)(ms|s|m|h)/g;
  let match;
  let parsed = '';
  let milliseconds = 0;

  while ((match = pattern.exec(value)) !== null) {
    parsed += match[0];
    milliseconds += Number(match[1]) * units[match[2]];
  }

  if (parsed !== value || milliseconds <= 0) {
    throw new Error(`Unsupported K6_DURATION value: ${value}`);
  }
  return milliseconds;
}

function recordLoadResponse(response) {
  loadRequests.add(1);
  if (exec.scenario.name === 'writes' || exec.scenario.name === 'login' || exec.scenario.name === 'signup') {
    loadWriteRequests.add(1);
  } else if (exec.scenario.name === 'reads') {
    loadReadRequests.add(1);
  }
  loadRequestFailed.add(response.status === 0 || response.status >= 400);
  loadRequestDuration.add(Number(response.timings?.duration ?? 0));
}

function markLoadWindow() {
  if (exec.scenario.iterationInTest === 0) {
    const startTime = exec.scenario.startTime;
    loadWindowStart.add(startTime);
    loadWindowEnd.add(startTime + DURATION_MS);
  }
}

const writeOperations = MODE === 'main' ? [
  'post-create',
  'post-update',
  'post-delete',
  'friend-apply',
  'friend-accept',
  'friend-reject',
  'friend-cancel',
  'friend-delete',
  'image-upload',
  'image-delete',
] : [
  'member-create',
  'member-update',
  'member-delete',
  'token-refresh',
  'post-create',
  'post-update',
  'post-delete',
  'friend-apply',
  'friend-accept',
  'friend-reject',
  'friend-cancel',
  'friend-delete',
];

if (MODE === 'all') {
  writeOperations.splice(3, 0, 'login');
}

if (INCLUDE_S3 && MODE !== 'main') {
  writeOperations.push('image-upload', 'image-delete');
}

const readOperations = MODE === 'main' ? [
  'post-list',
  'post-get',
  'friend-applying-list',
  'friend-relation-list',
  'friend-relation-one',
] : [
  'member-get',
  'post-list',
  'post-get',
  'auth-check',
  'friend-applying-list',
  'friend-relation-list',
  'friend-relation-one',
];

const apiScenarios = {
    writes: {
      executor: 'constant-arrival-rate',
      rate: WRITE_RATE,
      timeUnit: '1s',
      duration: DURATION,
      preAllocatedVUs: Math.min(10, WRITE_MAX_VUS),
      maxVUs: WRITE_MAX_VUS,
      gracefulStop: '5s',
      exec: 'writeFlow',
    },
    reads: {
      executor: 'constant-arrival-rate',
      rate: READ_RATE,
      timeUnit: '1s',
      duration: DURATION,
      preAllocatedVUs: Math.min(10, READ_MAX_VUS),
      maxVUs: READ_MAX_VUS,
      gracefulStop: '5s',
      exec: 'readFlow',
    },
};

export const options = {
  scenarios: MODE === 'login-only'
    ? {
      login: {
        executor: 'constant-arrival-rate',
        rate: 10,
        timeUnit: '1s',
        duration: DURATION,
        preAllocatedVUs: Math.min(10, MAX_VUS),
        maxVUs: MAX_VUS,
        gracefulStop: '5s',
        exec: 'loginFlow',
      },
    }
    : MODE === 'signup-only'
      ? {
        signup: {
          executor: 'constant-arrival-rate',
          rate: SIGNUP_RATE,
          timeUnit: '1s',
          duration: DURATION,
          preAllocatedVUs: Math.min(10, MAX_VUS),
          maxVUs: MAX_VUS,
          gracefulStop: '5s',
          exec: 'signupFlow',
        },
      }
      : MODE === 'read-vus'
        ? {
          reads: {
            executor: 'constant-vus',
            vus: MAX_VUS,
            duration: DURATION,
            gracefulStop: '5s',
            exec: 'readFlow',
          },
        }
        : apiScenarios,
  thresholds: {
    'http_req_failed{phase:load}': ['rate<0.01'],
    dropped_iterations: ['count==0'],
    checks: ['rate>0.99'],
  },
};

function request(method, path, options = {}) {
  const headers = { Accept: 'application/json' };
  let body;

  if (options.json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.json);
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options.cookie) {
    headers.Cookie = options.cookie;
  }

  const response = http.request(method, `${BASE_URL}${path}`, body, {
    headers,
    timeout: '15s',
    tags: {
      phase: options.phase || 'setup',
      operation: options.operation || 'setup',
    },
  });
  if (options.phase === 'load') {
    recordLoadResponse(response);
  }

  const expected = options.expected || [200];
  const passed = check(
    response,
    { [`${options.operation || 'request'} status`]: (res) => expected.includes(res.status) },
    { phase: options.phase || 'setup', operation: options.operation || 'setup' },
  );

  if (!passed && (options.phase || 'setup') === 'setup') {
    fail(`${options.operation || method} ${path} returned ${response.status}: ${response.body}`);
  }
  return response;
}

function registerUser(runId, fixtureIndex, role) {
  const email = `load-${runId}-${fixtureIndex}-${role}@example.com`;
  const roleCode = {
    owner: 'ow',
    delete: 'dl',
    apply: 'ap',
    accept: 'ac',
    reject: 'rj',
    cancel: 'cn',
    friend: 'fr',
    friendDelete: 'fd',
    list: 'li',
    refresh: 'rf',
    login: 'lg',
  }[role];
  const nickname = `${runId.slice(-4)}${String(fixtureIndex).padStart(2, '0')}${roleCode}`;
  const response = request('POST', '/users/members', {
    operation: 'setup-member-create',
    expected: [201],
    json: {
      email,
      password: PASSWORD,
      nickname,
      profile_imageUrl: null,
    },
  });

  return { id: response.json().userId, email, nickname };
}

function login(user) {
  const response = request('POST', '/users/login', {
    operation: 'setup-login',
    expected: [200],
    json: { email: user.email, password: PASSWORD },
  });
  const data = response.json().data;
  const setCookie = response.headers['Set-Cookie'] || response.headers['set-cookie'] || '';
  const refreshToken = response.cookies?.refreshToken?.[0]?.value
    || setCookie.match(/(?:^|,\s*)refreshToken=([^;]+)/)?.[1];

  if (!data?.token?.accessToken || !refreshToken) {
    fail(`Login response did not contain access and refresh tokens for ${user.email}`);
  }

  return { accessToken: data.token.accessToken, refreshToken };
}

function createPost(userId, fixtureIndex, label) {
  const response = request('POST', '/posts', {
    operation: 'setup-post-create',
    expected: [201],
    json: {
      userId,
      title: `k6 ${label} ${fixtureIndex}`,
      summary: `k6 fixture ${label}`,
      content: `Disposable k6 fixture post for ${label} ${fixtureIndex}`,
    },
  });

  return response.json().postId;
}

function createFriendRequest(receiverId, token) {
  request('POST', `/friend-requests/${receiverId}`, {
    operation: 'setup-friend-apply',
    expected: [201],
    token,
  });
}

function getIncomingRequestId(token) {
  const response = request('GET', '/friend-requests', {
    operation: 'setup-friend-applying-list',
    expected: [200],
    token,
  });
  const requests = response.json();
  if (!Array.isArray(requests) || requests.length === 0) {
    fail('Expected a seeded incoming friend request');
  }
  return requests[0].requestId;
}

function uploadImage(postId, phase, operation) {
  const file = http.file(PIXEL_PNG, 'pixel.png', 'image/png');
  const response = http.post(
    `${BASE_URL}/posts/${postId}/images`,
    { files: file },
    {
      timeout: '30s',
      tags: { phase, operation },
    },
  );
  if (phase === 'load') {
    recordLoadResponse(response);
  }
  const expected = [201];
  const passed = check(response, {
    [`${operation} status`]: (res) => expected.includes(res.status),
  }, { phase, operation });

  const imageResponsePassed = check(response, {
    [`${operation} response contains an image ID`]: (res) => {
      try {
        const images = res.json();
        return Array.isArray(images)
          && images.length > 0
          && Number.isFinite(images[0]?.imageId);
      } catch {
        return false;
      }
    },
  }, { phase, operation });

  if ((!passed || !imageResponsePassed) && phase === 'setup') {
    fail(`Image upload returned ${response.status}: ${response.body}`);
  }
  return response;
}

export function setup() {
  if (MODE !== 'signup-only' && (!Number.isInteger(FIXTURE_COUNT) || FIXTURE_COUNT < 1)) {
    fail('K6_FIXTURE_COUNT must be a positive integer');
  }

  if (MODE !== 'login-only' && MODE !== 'signup-only' && MODE !== 'read-vus') {
    const requiredFixtureCount = Math.ceil(
      (DURATION_MS / 1000 * WRITE_RATE) / writeOperations.length,
    );
    if (FIXTURE_COUNT < requiredFixtureCount) {
      fail(
        `K6_FIXTURE_COUNT must be at least ${requiredFixtureCount} for this mode and duration.`,
      );
    }
  }

  const runId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  const fixtures = [];

  if (MODE === 'signup-only') {
    return { runId };
  }

  if (MODE === 'login-only') {
    const loginUsers = [];
    for (let i = 0; i < FIXTURE_COUNT; i += 1) {
      loginUsers.push(registerUser(runId, i, 'login'));
    }
    return { runId, loginUsers };
  }

  for (let i = 0; i < FIXTURE_COUNT; i += 1) {
    const owner = registerUser(runId, i, 'owner');
    const disposable = registerUser(runId, i, 'delete');
    const applyTarget = registerUser(runId, i, 'apply');
    const acceptTarget = registerUser(runId, i, 'accept');
    const rejectTarget = registerUser(runId, i, 'reject');
    const cancelTarget = registerUser(runId, i, 'cancel');
    const friendTarget = registerUser(runId, i, 'friend');
    const friendDeleteTarget = registerUser(runId, i, 'friendDelete');
    const listTarget = registerUser(runId, i, 'list');
    const refreshUser = registerUser(runId, i, 'refresh');

    const ownerTokens = login(owner);
    const acceptTokens = login(acceptTarget);
    const rejectTokens = login(rejectTarget);
    const friendTokens = login(friendTarget);
    const friendDeleteTokens = login(friendDeleteTarget);
    const listTokens = login(listTarget);
    const refreshTokens = login(refreshUser);

    const updatePostId = createPost(owner.id, i, 'update');
    const deletePostId = createPost(owner.id, i, 'delete');
    const imagePostId = createPost(owner.id, i, 'image');

    createFriendRequest(acceptTarget.id, ownerTokens.accessToken);
    createFriendRequest(rejectTarget.id, ownerTokens.accessToken);
    createFriendRequest(cancelTarget.id, ownerTokens.accessToken);
    createFriendRequest(friendTarget.id, ownerTokens.accessToken);
    createFriendRequest(friendDeleteTarget.id, ownerTokens.accessToken);
    createFriendRequest(listTarget.id, ownerTokens.accessToken);

    const acceptRequestId = getIncomingRequestId(acceptTokens.accessToken);
    const rejectRequestId = getIncomingRequestId(rejectTokens.accessToken);
    const friendRequestId = getIncomingRequestId(friendTokens.accessToken);
    const friendDeleteRequestId = getIncomingRequestId(friendDeleteTokens.accessToken);
    const listRequestId = getIncomingRequestId(listTokens.accessToken);

    request('POST', `/friend-requests/${friendRequestId}/permission`, {
      operation: 'setup-friend-accept',
      expected: [200],
      token: friendTokens.accessToken,
    });
    request('POST', `/friend-requests/${friendDeleteRequestId}/permission`, {
      operation: 'setup-friend-delete-seed',
      expected: [200],
      token: friendDeleteTokens.accessToken,
    });

    let imageId;
    if (INCLUDE_S3) {
      const imageResponse = uploadImage(imagePostId, 'setup', 'setup-image-upload');
      imageId = imageResponse.json()[0]?.imageId;
      if (!imageId) {
        fail(`Image upload did not return an imageId for fixture ${i}`);
      }
    }

    fixtures.push({
      owner,
      disposable,
      applyTarget,
      acceptTarget,
      rejectTarget,
      cancelTarget,
      friendTarget,
      friendDeleteTarget,
      listTarget,
      ownerTokens,
      acceptTokens,
      rejectTokens,
      friendDeleteTokens,
      listTokens,
      refreshTokens,
      acceptRequestId,
      rejectRequestId,
      listRequestId,
      updatePostId,
      deletePostId,
      imagePostId,
      imageId,
    });
  }

  return { runId, fixtures };
}

export function loginFlow(data) {
  markLoadWindow();
  const iteration = exec.scenario.iterationInTest;
  const user = data.loginUsers[iteration % data.loginUsers.length];

  loadRequest('POST', '/users/login', {
    operation: 'login',
    expected: [200],
    json: { email: user.email, password: PASSWORD },
  });
}

export function signupFlow(data) {
  markLoadWindow();
  const iteration = exec.scenario.iterationInTest;
  const email = `load-${data.runId}-${iteration}-signup@example.com`;
  const nickname = `su${data.runId.slice(-4)}${String(iteration).padStart(4, '0')}`;
  const signupResponse = loadRequest('POST', '/users/members', {
    operation: 'member-signup',
    expected: [201],
    json: {
      email,
      password: PASSWORD,
      nickname,
      profile_imageUrl: null,
    },
  });

  const signupPassed = check(signupResponse, {
    'signup returns a user ID': (res) => {
      try {
        return Number.isFinite(res.json().userId);
      } catch {
        return false;
      }
    },
  }, { phase: 'load', operation: 'member-signup' });

  if (!signupPassed) {
    return;
  }

  const loginResponse = loadRequest('POST', '/users/login', {
    operation: 'signup-login',
    expected: [200],
    json: { email, password: PASSWORD },
  });
  check(loginResponse, {
    'signup login returns an access JWT': (res) => {
      try {
        return typeof res.json().data?.token?.accessToken === 'string'
          && res.json().data.token.accessToken.length > 0;
      } catch {
        return false;
      }
    },
  }, { phase: 'load', operation: 'signup-login' });
}

function loadRequest(method, path, options = {}) {
  return request(method, path, {
    ...options,
    phase: 'load',
  });
}

function loadImageUpload(postId) {
  return uploadImage(postId, 'load', 'image-upload');
}

export function writeFlow(data) {
  markLoadWindow();
  const iteration = exec.scenario.iterationInTest;
  const operationIndex = iteration % writeOperations.length;
  const fixtureIndex = Math.floor(iteration / writeOperations.length);
  const fixture = data.fixtures[fixtureIndex];

  if (!fixture) {
    fail(`Write fixture ${fixtureIndex} is missing; increase K6_FIXTURE_COUNT`);
  }

  switch (writeOperations[operationIndex]) {
    case 'member-create':
      loadRequest('POST', '/users/members', {
        operation: 'member-create',
        expected: [201],
        json: {
          email: `load-${data.runId}-created-${iteration}@example.com`,
          password: PASSWORD,
          nickname: `l${data.runId.slice(-4)}${String(iteration).padStart(4, '0')}`,
          profile_imageUrl: null,
        },
      });
      break;
    case 'member-update':
      loadRequest('PUT', `/users/members/${fixture.owner.id}`, {
        operation: 'member-update',
        expected: [200],
        json: {
          nickname: `u${data.runId.slice(-4)}${String(fixtureIndex).padStart(2, '0')}`,
          profile_image_url: null,
        },
      });
      break;
    case 'member-delete':
      loadRequest('DELETE', `/users/members/${fixture.disposable.id}`, {
        operation: 'member-delete',
        expected: [200],
      });
      break;
    case 'login':
      loadRequest('POST', '/users/login', {
        operation: 'login',
        expected: [200],
        json: { email: fixture.applyTarget.email, password: PASSWORD },
      });
      break;
    case 'token-refresh':
      loadRequest('POST', '/users/token/refresh', {
        operation: 'token-refresh',
        expected: [200],
        cookie: `refreshToken=${fixture.refreshTokens.refreshToken}`,
      });
      break;
    case 'post-create': {
      const createdPost = loadRequest('POST', '/posts', {
        operation: 'post-create',
        expected: [201],
        json: {
          userId: fixture.owner.id,
          title: `k6 created ${data.runId}-${iteration}`,
          summary: 'k6 load scenario',
          content: `Generated by k6 iteration ${iteration}`,
        },
      });
      check(createdPost, {
        'post creation returns a post ID': (res) => Number.isFinite(res.json().postId),
      });
      break;
    }
    case 'post-update':
      loadRequest('PUT', `/posts/${fixture.updatePostId}`, {
        operation: 'post-update',
        expected: [200],
        json: {
          userId: fixture.owner.id,
          title: `k6 updated ${data.runId}-${iteration}`,
          summary: 'updated by k6',
          content: `Updated by k6 iteration ${iteration}`,
        },
      });
      break;
    case 'post-delete':
      loadRequest('DELETE', `/posts/${fixture.deletePostId}`, {
        operation: 'post-delete',
        expected: [200],
      });
      break;
    case 'friend-apply':
      loadRequest('POST', `/friend-requests/${fixture.applyTarget.id}`, {
        operation: 'friend-apply',
        expected: [201],
        token: fixture.ownerTokens.accessToken,
      });
      break;
    case 'friend-accept':
      loadRequest('POST', `/friend-requests/${fixture.acceptRequestId}/permission`, {
        operation: 'friend-accept',
        expected: [200],
        token: fixture.acceptTokens.accessToken,
      });
      break;
    case 'friend-reject':
      loadRequest('POST', `/friend-requests/${fixture.rejectRequestId}/rejection`, {
        operation: 'friend-reject',
        expected: [200],
        token: fixture.rejectTokens.accessToken,
      });
      break;
    case 'friend-cancel':
      loadRequest('DELETE', `/friend-requests/${fixture.cancelTarget.id}`, {
        operation: 'friend-cancel',
        expected: [204],
        token: fixture.ownerTokens.accessToken,
      });
      break;
    case 'friend-delete':
      loadRequest('DELETE', `/friend-relation/${fixture.friendDeleteTarget.id}`, {
        operation: 'friend-delete',
        expected: [200],
        token: fixture.ownerTokens.accessToken,
      });
      break;
    case 'image-upload':
      loadImageUpload(fixture.imagePostId);
      break;
    case 'image-delete':
      loadRequest('DELETE', `/posts/${fixture.imagePostId}/images/${fixture.imageId}`, {
        operation: 'image-delete',
        expected: [204],
      });
      break;
    default:
      fail(`Unsupported write operation: ${writeOperations[operationIndex]}`);
  }
}

export function readFlow(data) {
  markLoadWindow();
  const iteration = exec.scenario.iterationInTest;
  const operationIndex = iteration % readOperations.length;
  const fixtureIndex = Math.floor(iteration / readOperations.length) % data.fixtures.length;
  const fixture = data.fixtures[fixtureIndex];

  switch (readOperations[operationIndex]) {
    case 'member-get':
      loadRequest('GET', `/users/members/${fixture.owner.id}`, {
        operation: 'member-get',
        expected: [200],
      });
      break;
    case 'post-list':
      loadRequest('GET', '/posts?page=0&size=5', {
        operation: 'post-list',
        expected: [200],
      });
      break;
    case 'post-get':
      loadRequest('GET', `/posts/${fixture.updatePostId}`, {
        operation: 'post-get',
        expected: [200],
      });
      break;
    case 'auth-check':
      loadRequest('GET', '/auth/check', {
        operation: 'auth-check',
        expected: [200],
        token: fixture.ownerTokens.accessToken,
      });
      break;
    case 'friend-applying-list': {
      const applyingList = loadRequest('GET', '/friend-requests', {
        operation: 'friend-applying-list',
        expected: [200],
        token: fixture.listTokens?.accessToken || fixture.acceptTokens.accessToken,
      });
      check(applyingList, {
        'friend request list returns an array': (res) => Array.isArray(res.json()),
        'friend request list contains the seeded pending request': (res) => {
          const body = res.json();
          return Array.isArray(body)
            && (fixture.listRequestId === undefined
              || body.some((item) => item.requestId === fixture.listRequestId));
        },
      });
      break;
    }
    case 'friend-relation-list': {
      const relationList = loadRequest('GET', '/friend-relation', {
        operation: 'friend-relation-list',
        expected: [200],
        token: fixture.ownerTokens.accessToken,
      });
      check(relationList, {
        'friend relation list includes its seeded friend': (res) => {
          const body = res.json();
          return body?.ownerId === fixture.owner.id
            && Array.isArray(body.friends)
            && body.friends.some((friend) => friend.friendId === fixture.friendTarget.id);
        },
      });
      break;
    }
    case 'friend-relation-one': {
      const friend = loadRequest(
        'GET',
        `/friend-relation/${encodeURIComponent(fixture.friendTarget.nickname)}`,
        {
          operation: 'friend-relation-one',
          expected: [200],
          token: fixture.ownerTokens.accessToken,
        },
      );
      check(friend, {
        'single friend lookup returns the requested friend': (res) => {
          const body = res.json();
          return body?.friendId === fixture.friendTarget.id
            && body.nickName === fixture.friendTarget.nickname;
        },
      });
      break;
    }
    default:
      fail(`Unsupported read operation: ${readOperations[operationIndex]}`);
  }
}

export function handleSummary(data) {
  const startValues = data.metrics.load_window_start_epoch_ms?.values;
  const endValues = data.metrics.load_window_end_epoch_ms?.values;
  const loadStartEpochMs = startValues?.min;
  const loadEndEpochMs = endValues?.max;

  if (!Number.isFinite(loadStartEpochMs) || !Number.isFinite(loadEndEpochMs)) {
    const noWindow = {
      error: 'The load scenarios did not emit a measurement window.',
      runDurationMs: data.state?.testRunDurationMs ?? null,
    };
    return {
      stdout: `${JSON.stringify(noWindow, null, 2)}\n`,
      '/results/latest.json': JSON.stringify(noWindow, null, 2),
    };
  }

  const startMs = Math.floor(loadStartEpochMs);
  const endMs = Math.ceil(loadEndEpochMs);
  const grafanaFrom = startMs - 15_000;
  const grafanaTo = endMs + 15_000;
  const runId = `load-${startMs}`;
  const grafanaUrl = `http://localhost:3001/d/board-api-load/board-api-load?from=${grafanaFrom}&to=${grafanaTo}&timezone=browser`;
  const grafanaUseUrl = `http://localhost:3001/d/board-api-use/board-api-use?from=${grafanaFrom}&to=${grafanaTo}&timezone=browser`;
  const durationSeconds = (endMs - startMs) / 1000;
  const writeRequestCount = data.metrics.load_write_http_reqs?.values?.count ?? 0;
  const readRequestCount = data.metrics.load_read_http_reqs?.values?.count ?? 0;
  const loadMetrics = {
    requests: {
      total: data.metrics.load_http_reqs?.values?.count ?? 0,
      observedRps: durationSeconds > 0
        ? (data.metrics.load_http_reqs?.values?.count ?? 0) / durationSeconds
        : null,
    },
    writes: {
      total: writeRequestCount,
      observedRps: durationSeconds > 0 ? writeRequestCount / durationSeconds : null,
    },
    reads: {
      total: readRequestCount,
      observedRps: durationSeconds > 0 ? readRequestCount / durationSeconds : null,
    },
    failedRequestRate: data.metrics.load_http_req_failed?.values?.rate ?? null,
    requestDurationMs: data.metrics.load_http_req_duration?.values ?? null,
    droppedIterations: data.metrics.dropped_iterations?.values?.count ?? 0,
  };
  const report = {
    runId,
    scenario: MODE === 'login-only'
      ? {
        mode: MODE,
        loginRequestsPerSecond: 10,
        duration: DURATION,
        maxVUs: MAX_VUS,
      }
      : MODE === 'signup-only'
        ? {
          mode: MODE,
          focus: 'member signup and login JWT issuance',
          signupsPerSecond: SIGNUP_RATE,
          duration: DURATION,
          maxVUs: MAX_VUS,
        }
        : MODE === 'read-vus'
          ? {
            mode: MODE,
            focus: 'read-only APIs with fixed concurrent VUs',
            vus: MAX_VUS,
            duration: DURATION,
          }
        : {
        mode: MODE,
        focus: MODE === 'main' ? 'posts, friends, and images' : 'all configured APIs',
        writesPerSecond: WRITE_RATE,
        readsPerSecond: READ_RATE,
        totalRequestsPerSecond: WRITE_RATE + READ_RATE,
        duration: DURATION,
        maxVUs: MAX_VUS,
      },
    loadWindow: {
      startEpochMs: startMs,
      startUtc: new Date(startMs).toISOString(),
      endEpochMs: endMs,
      endUtc: new Date(endMs).toISOString(),
      grafanaFromEpochMs: grafanaFrom,
      grafanaToEpochMs: grafanaTo,
      grafanaUrl,
      grafanaUseUrl,
    },
    metrics: loadMetrics,
  };

  const reportJson = JSON.stringify(report, null, 2);
  return {
    stdout: [
      `Load window (UTC): ${report.loadWindow.startUtc} — ${report.loadWindow.endUtc}`,
      `Grafana: ${grafanaUrl}`,
      `Grafana USE: ${grafanaUseUrl}`,
      `Load metrics: ${JSON.stringify(loadMetrics)}`,
      `Saved: /results/${runId}.json and /results/latest.json`,
      '',
    ].join('\n'),
    [`/results/${runId}.json`]: reportJson,
    '/results/latest.json': reportJson,
  };
}
