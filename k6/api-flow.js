import http from 'k6/http';
import { check, fail } from 'k6';
import exec from 'k6/execution';
import { Counter, Rate, Trend } from 'k6/metrics';

const BASE_URL = (__ENV.BASE_URL || 'http://backend:8080').replace(/\/$/, '');
const DURATION = __ENV.LOADTEST_DURATION || '30s';
const DURATION_MS = parseDurationMs(DURATION);
const MODE = __ENV.LOADTEST_MODE || 'main';
if (!['all', 'api-only', 'login-only', 'main', 'signup-only'].includes(MODE)) {
  throw new Error(`Unsupported K6_MODE: ${MODE}. Use all, api-only, login-only, main, or signup-only.`);
}
const PRELOADED_FIXTURE_FILE = __ENV.LOADTEST_FIXTURE_FILE || '';
const PRELOADED_FIXTURE_DATA = PRELOADED_FIXTURE_FILE
  ? JSON.parse(open(PRELOADED_FIXTURE_FILE))
  : null;
const FIXTURE_COUNT = Number(
  PRELOADED_FIXTURE_DATA?.fixtures?.length || __ENV.LOADTEST_FIXTURE_COUNT || 20,
);
const SIGNUP_RATE = Math.max(1, Math.floor(Number(__ENV.LOADTEST_SIGNUP_RATE || 1)));
const INTERLEAVED_SIGNUPS_PER_5_MINUTES = Math.max(
  0,
  Math.floor(Number(__ENV.LOADTEST_INTERLEAVED_SIGNUPS_PER_5_MINUTES || 0)),
);
const INCLUDE_S3 = MODE === 'main'
  || (__ENV.LOADTEST_INCLUDE_S3 || 'false').toLowerCase() === 'true';
if (MODE === 'api-only' && INCLUDE_S3) {
  throw new Error('The weighted api-only scenario excludes S3 APIs. Set K6_INCLUDE_S3=false.');
}
const MAX_VUS = Math.max(MODE === 'signup-only' ? 1 : 2, Number(__ENV.LOADTEST_MAX_VUS || 100));
const WRITE_RATE = 24;
const READ_RATE = 16;
const WRITE_MAX_VUS = Math.max(1, Math.floor(MAX_VUS * WRITE_RATE / (WRITE_RATE + READ_RATE)));
const HAS_INTERLEAVED_SIGNUP = ['all', 'api-only', 'main'].includes(MODE)
  && INTERLEAVED_SIGNUPS_PER_5_MINUTES > 0;
const INTERLEAVED_SIGNUP_VUS = HAS_INTERLEAVED_SIGNUP ? 1 : 0;
const READ_MAX_VUS = Math.max(1, MAX_VUS - WRITE_MAX_VUS - INTERLEAVED_SIGNUP_VUS);
const PASSWORD = 'Load!test123';
const PIXEL_PNG = open('/scripts/assets/pixel.png', 'b');
const loadRequests = new Counter('load_http_reqs');
const loadWriteRequests = new Counter('load_write_http_reqs');
const loadReadRequests = new Counter('load_read_http_reqs');
const loadRequestFailed = new Rate('load_http_req_failed');
const loadRequestDuration = new Trend('load_http_req_duration');
const loadWindowStart = new Trend('load_window_start_epoch_ms');
const loadWindowEnd = new Trend('load_window_end_epoch_ms');
const RESPONSE_STATUS_CLASSES = ['transport', '2xx', '3xx', '4xx', '5xx'];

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

function recordLoadResponse(response, operation) {
  loadRequests.add(1);
  if (exec.scenario.name === 'writes' || exec.scenario.name === 'login' || exec.scenario.name === 'signup') {
    loadWriteRequests.add(1);
  } else if (exec.scenario.name === 'reads') {
    loadReadRequests.add(1);
  }
  const failed = response.status === 0 || response.status >= 400;
  const duration = Number(response.timings?.duration ?? 0);
  loadRequestFailed.add(failed);
  loadRequestDuration.add(duration);
  const metric = apiMetrics[operation || 'unknown'];
  metric.requests.add(1);
  const statusClass = response.status === 0
    ? 'transport'
    : `${Math.floor(response.status / 100)}xx`;
  metric.status[RESPONSE_STATUS_CLASSES.includes(statusClass) ? statusClass : 'transport'].add(1);
  if (failed) {
    metric.failures.add(1);
  }
  metric.duration.add(duration);
}

function markLoadWindow() {
  if (exec.scenario.iterationInTest === 0) {
    const startTime = exec.scenario.startTime;
    loadWindowStart.add(startTime);
    loadWindowEnd.add(startTime + DURATION_MS);
  }
}

const API_ONLY_WRITE_RATES = {
  'post-create': 6,
  'post-update': 15.5,
  'post-delete': 0.5,
  'friend-apply': 1,
  'friend-accept': 0.05,
  'friend-reject': 0.05,
  'friend-cancel': 0.4,
  'friend-delete': 0.5,
};
const PRESELECTED_WRITE_OPERATIONS = [
  'post-delete',
  'friend-apply',
  'friend-accept',
  'friend-reject',
  'friend-cancel',
  'friend-delete',
];

const writeOperations = MODE === 'api-only' ? Object.keys(API_ONLY_WRITE_RATES) : MODE === 'main' ? [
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

if (INCLUDE_S3 && MODE !== 'main' && MODE !== 'api-only') {
  writeOperations.push('image-upload', 'image-delete');
}

const readOperations = MODE === 'api-only' ? [
  'post-list',
  'post-list',
  'post-get',
  'post-get',
  'friend-applying-list',
  'friend-applying-list',
  'friend-relation-list',
  'friend-relation-list',
  'friend-relation-list',
  'friend-relation-list',
  'friend-relation-list',
  'friend-relation-one',
  'friend-relation-one',
  'friend-relation-one',
  'friend-relation-one',
  'friend-relation-one',
] : MODE === 'main' ? [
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

const apiMetrics = Object.fromEntries(
  [...new Set([
    ...writeOperations,
    ...readOperations,
    'member-signup',
    'signup-login',
    'unknown',
  ])]
    .map((operation) => {
      const metricSuffix = operation.replace(/[^a-zA-Z0-9_]/g, '_');
      return [operation, {
        requests: new Counter(`load_api_${metricSuffix}_requests`),
        failures: new Counter(`load_api_${metricSuffix}_failures`),
        duration: new Trend(`load_api_${metricSuffix}_duration`),
        status: Object.fromEntries(RESPONSE_STATUS_CLASSES.map((statusClass) => [
          statusClass,
          new Counter(`load_api_${metricSuffix}_status_${statusClass}`),
        ])),
      }];
    }),
);

const DELETE_RATE_PERCENT_OF_TOTAL = 4;
const deleteOperations = new Set([
  'member-delete',
  'post-delete',
  'friend-cancel',
  'friend-delete',
  'image-delete',
]);

function buildLegacyWriteSchedule(operations) {
  const deletes = operations.filter((operation) => deleteOperations.has(operation));
  const otherWrites = operations.filter((operation) => !deleteOperations.has(operation));
  const deleteRpsPerOperation = (WRITE_RATE + READ_RATE) * DELETE_RATE_PERCENT_OF_TOTAL / 100;
  const otherRpsPerOperation = (WRITE_RATE - deletes.length * deleteRpsPerOperation)
    / otherWrites.length;

  if (!deletes.length || !otherWrites.length || otherRpsPerOperation <= 0) {
    throw new Error('The write mix must include delete and non-delete operations.');
  }

  let cycleSeconds = 1;
  let deleteCountPerOperation;
  let otherCountPerOperation;
  while (cycleSeconds <= 3600) {
    const deleteCount = deleteRpsPerOperation * cycleSeconds;
    const otherCount = otherRpsPerOperation * cycleSeconds;
    const roundedDeleteCount = Math.round(deleteCount);
    const roundedOtherCount = Math.round(otherCount);
    if (Math.abs(deleteCount - roundedDeleteCount) < 1e-9
      && Math.abs(otherCount - roundedOtherCount) < 1e-9) {
      deleteCountPerOperation = roundedDeleteCount;
      otherCountPerOperation = roundedOtherCount;
      break;
    }
    cycleSeconds += 1;
  }

  if (deleteCountPerOperation === undefined) {
    throw new Error('Could not build an exact write mix schedule.');
  }

  const countsPerCycle = Object.fromEntries(operations.map((operation) => [
    operation,
    deleteOperations.has(operation) ? deleteCountPerOperation : otherCountPerOperation,
  ]));
  const scheduleLength = Object.values(countsPerCycle)
    .reduce((total, count) => total + count, 0);
  const currentWeights = operations.map(() => 0);
  const emittedCounts = Object.fromEntries(operations.map((operation) => [operation, 0]));
  const entries = [];

  for (let slot = 0; slot < scheduleLength; slot += 1) {
    let selectedIndex = 0;
    let selectedWeight = Number.NEGATIVE_INFINITY;
    operations.forEach((operation, index) => {
      currentWeights[index] += countsPerCycle[operation];
      if (currentWeights[index] > selectedWeight) {
        selectedWeight = currentWeights[index];
        selectedIndex = index;
      }
    });

    currentWeights[selectedIndex] -= scheduleLength;
    const operation = operations[selectedIndex];
    entries.push({
      operation,
      fixtureOffset: emittedCounts[operation],
    });
    emittedCounts[operation] += 1;
  }

  return { entries, countsPerCycle, cycleSeconds };
}

function buildWeightedWriteSchedule(rates) {
  const operations = Object.keys(rates);
  const totalRate = operations.reduce((total, operation) => total + rates[operation], 0);
  if (Math.abs(totalRate - WRITE_RATE) > 1e-9) {
    throw new Error(`API-only write rates must total ${WRITE_RATE} RPS, got ${totalRate}.`);
  }

  let cycleSeconds = 1;
  let countsPerCycle;
  while (cycleSeconds <= 3600) {
    const counts = Object.fromEntries(operations.map((operation) => [
      operation,
      rates[operation] * cycleSeconds,
    ]));
    if (Object.values(counts).every((count) => Math.abs(count - Math.round(count)) < 1e-9)) {
      countsPerCycle = Object.fromEntries(
        Object.entries(counts).map(([operation, count]) => [operation, Math.round(count)]),
      );
      break;
    }
    cycleSeconds += 1;
  }

  if (!countsPerCycle) {
    throw new Error('Could not build an exact weighted write schedule.');
  }

  const scheduleLength = Object.values(countsPerCycle).reduce((total, count) => total + count, 0);
  const currentWeights = operations.map(() => 0);
  const emittedCounts = Object.fromEntries(operations.map((operation) => [operation, 0]));
  const entries = [];

  for (let slot = 0; slot < scheduleLength; slot += 1) {
    let selectedIndex = 0;
    let selectedWeight = Number.NEGATIVE_INFINITY;
    operations.forEach((operation, index) => {
      currentWeights[index] += countsPerCycle[operation];
      if (currentWeights[index] > selectedWeight) {
        selectedWeight = currentWeights[index];
        selectedIndex = index;
      }
    });
    currentWeights[selectedIndex] -= scheduleLength;
    const operation = operations[selectedIndex];
    entries.push({ operation, fixtureOffset: emittedCounts[operation] });
    emittedCounts[operation] += 1;
  }

  return { entries, countsPerCycle, cycleSeconds };
}

const writeSchedule = MODE === 'api-only'
  ? buildWeightedWriteSchedule(API_ONLY_WRITE_RATES)
  : buildLegacyWriteSchedule(writeOperations);

function minimumFixtureCountForDuration() {
  const plannedWriteIterations = Math.ceil((DURATION_MS / 1000) * WRITE_RATE);
  const fullCycles = Math.floor(plannedWriteIterations / writeSchedule.entries.length);
  const remainingIterations = plannedWriteIterations % writeSchedule.entries.length;
  const requiredCounts = Object.fromEntries(writeOperations.map((operation) => [
    operation,
    fullCycles * writeSchedule.countsPerCycle[operation],
  ]));

  for (let index = 0; index < remainingIterations; index += 1) {
    requiredCounts[writeSchedule.entries[index].operation] += 1;
  }

  return Math.max(...Object.values(requiredCounts)) + 1;
}

function plannedWriteOperationCounts() {
  const plannedIterations = Math.ceil((DURATION_MS / 1000) * WRITE_RATE);
  const fullCycles = Math.floor(plannedIterations / writeSchedule.entries.length);
  const remainingIterations = plannedIterations % writeSchedule.entries.length;
  const counts = Object.fromEntries(writeOperations.map((operation) => [
    operation,
    fullCycles * writeSchedule.countsPerCycle[operation],
  ]));

  for (let index = 0; index < remainingIterations; index += 1) {
    counts[writeSchedule.entries[index].operation] += 1;
  }
  return counts;
}

function responseJson(response) {
  try {
    return response.json();
  } catch {
    return null;
  }
}

function eligibleCandidate(operation, fixture, responses) {
  const response = responses[0];
  if (response.status !== 200) {
    return false;
  }
  const body = responseJson(response);
  if (operation === 'post-delete') {
    return Boolean(body);
  }
  if (operation === 'friend-apply') {
    if (!Array.isArray(body)
      || responses[1]?.status !== 200
      || responses[2]?.status !== 200) {
      return false;
    }
    const targetIncoming = responseJson(responses[1]);
    const relationBody = responseJson(responses[2]);
    if (!Array.isArray(targetIncoming) || !Array.isArray(relationBody?.friends)) {
      return false;
    }
    const targetHasOwnerRequest = targetIncoming.some(
      (request) => Number(request.senderId) === Number(fixture.owner.id),
    );
    const ownerHasTargetRequest = body.some(
      (request) => Number(request.senderId) === Number(fixture.applyTarget.id),
    );
    const alreadyFriends = relationBody.friends.some(
      (friend) => Number(friend.friendId) === Number(fixture.applyTarget.id),
    );
    return !targetHasOwnerRequest && !ownerHasTargetRequest && !alreadyFriends;
  }
  if (operation === 'friend-delete') {
    return Array.isArray(body?.friends)
      && body.friends.some((friend) => Number(friend.friendId) === Number(fixture.friendDeleteTarget.id));
  }
  if (operation === 'friend-accept' || operation === 'friend-reject' || operation === 'friend-cancel') {
    if (!Array.isArray(body) || responses[1]?.status !== 200) {
      return false;
    }
    const relationBody = responseJson(responses[1]);
    const alreadyFriends = Array.isArray(relationBody?.friends)
      && relationBody.friends.some((friend) => Number(friend.friendId) === Number(fixture.owner.id));
    if (alreadyFriends) {
      return false;
    }
  }
  if (!Array.isArray(body)) {
    return false;
  }
  if (operation === 'friend-accept') {
    return body.some((request) => Number(request.requestId) === Number(fixture.acceptRequestId)
      && Number(request.senderId) === Number(fixture.owner.id));
  }
  if (operation === 'friend-reject') {
    return body.some((request) => Number(request.requestId) === Number(fixture.rejectRequestId)
      && Number(request.senderId) === Number(fixture.owner.id));
  }
  if (operation === 'friend-cancel') {
    return body.some((request) => Number(request.senderId) === Number(fixture.owner.id));
  }
  return false;
}

function eligibilityRequest(path, token, operation) {
  const headers = { Accept: 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return {
    method: 'GET',
    url: `${BASE_URL}${path}`,
    params: {
      headers,
      timeout: '15s',
      tags: { phase: 'setup', operation: `setup-eligible-${operation}` },
    },
  };
}

function eligibleCandidateRequests(operation, fixture) {
  if (operation === 'post-delete') {
    return [eligibilityRequest(`/posts/${fixture.deletePostId}`, null, operation)];
  }
  if (operation === 'friend-delete') {
    return [eligibilityRequest('/friend-relation', fixture.ownerTokens.accessToken, operation)];
  }
  if (operation === 'friend-apply') {
    return [
      eligibilityRequest('/friend-requests', fixture.ownerTokens.accessToken, operation),
      eligibilityRequest('/friend-requests', fixture.applyTokens.accessToken, operation),
      eligibilityRequest('/friend-relation', fixture.ownerTokens.accessToken, operation),
    ];
  }

  const token = operation === 'friend-accept'
    ? fixture.acceptTokens.accessToken
    : operation === 'friend-reject'
      ? fixture.rejectTokens.accessToken
      : fixture.cancelTokens.accessToken;
  return [
    eligibilityRequest('/friend-requests', token, operation),
    eligibilityRequest('/friend-relation', token, operation),
  ];
}

function findEligibleFixtures(fixtures, operation, requiredCount) {
  const eligible = [];
  for (let start = 0; start < fixtures.length && eligible.length < requiredCount; start += 10) {
    const batch = fixtures.slice(start, start + 10);
    const requestGroups = batch.map((fixture) => eligibleCandidateRequests(operation, fixture));
    const responses = http.batch(requestGroups.flat());
    let responseIndex = 0;
    requestGroups.forEach((requests, index) => {
      const fixtureResponses = responses.slice(responseIndex, responseIndex + requests.length);
      responseIndex += requests.length;
      if (eligible.length < requiredCount
        && eligibleCandidate(operation, batch[index], fixtureResponses)) {
        eligible.push(batch[index]);
      }
    });
  }

  if (eligible.length < requiredCount) {
    fail(
      `Not enough valid fixtures for ${operation}. Need ${requiredCount}, found ${eligible.length}. `
      + 'Refresh fixture state or lower this operation rate before running the load.',
    );
  }
  return eligible;
}

function buildWritePools(fixtures) {
  if (MODE !== 'api-only') {
    return {};
  }
  const counts = plannedWriteOperationCounts();
  const pools = {};
  for (const operation of [
    'post-delete',
    'friend-apply',
    'friend-accept',
    'friend-reject',
    'friend-cancel',
    'friend-delete',
  ]) {
    pools[operation] = findEligibleFixtures(fixtures, operation, counts[operation] || 0);
  }
  return pools;
}

function loadPreselectedWritePools(fixtures, poolIndices) {
  const snapshotCreatedAt = Date.parse(PRELOADED_FIXTURE_DATA.writePoolsGeneratedAt || '');
  if (!Number.isFinite(snapshotCreatedAt)
    || Date.now() - snapshotCreatedAt > 30 * 60 * 1000
    || snapshotCreatedAt > Date.now() + 60_000) {
    fail('Preselected fixture pools are missing or stale. Refresh the read-only DB snapshot.');
  }
  const fixtureByIndex = new Map(
    fixtures.map((fixture) => [Number(fixture.fixtureIndex), fixture]),
  );
  const plannedCounts = plannedWriteOperationCounts();
  const pools = {};
  for (const operation of PRESELECTED_WRITE_OPERATIONS) {
    const requiredCount = plannedCounts[operation] || 0;
    const indices = poolIndices[operation];
    if (!Array.isArray(indices) || indices.length < requiredCount) {
      fail(
        `Preselected pool for ${operation} is too small. Need ${requiredCount}, `
        + `found ${Array.isArray(indices) ? indices.length : 0}. Refresh the DB snapshot.`,
      );
    }
    pools[operation] = indices.slice(0, requiredCount).map((fixtureIndex) => {
      const fixture = fixtureByIndex.get(Number(fixtureIndex));
      if (!fixture) {
        fail(`Preselected fixture ${fixtureIndex} for ${operation} is missing.`);
      }
      return fixture;
    });
  }
  return pools;
}

function uniqueFixturesFromPools(writePools, operations) {
  const unique = new Map();
  operations.forEach((operation) => {
    (writePools[operation] || []).forEach((fixture) => {
      unique.set(Number(fixture.fixtureIndex), fixture);
    });
  });
  return [...unique.values()];
}

function writeOperationMix() {
  return writeOperations.map((operation) => {
    const requestsPerSecond = writeSchedule.countsPerCycle[operation] / writeSchedule.cycleSeconds;
    return {
      operation,
      requestsPerSecond: Number(requestsPerSecond.toFixed(3)),
      totalRequestSharePercent: Number(
        (requestsPerSecond / (WRITE_RATE + READ_RATE) * 100).toFixed(2),
      ),
    };
  });
}

function readOperationMix() {
  const operationCounts = {};
  readOperations.forEach((operation) => {
    operationCounts[operation] = (operationCounts[operation] || 0) + 1;
  });
  return Object.entries(operationCounts).map(([operation, count]) => {
    const requestsPerSecond = READ_RATE * count / readOperations.length;
    return {
      operation,
      requestsPerSecond: Number(requestsPerSecond.toFixed(3)),
      totalRequestSharePercent: Number(
        (requestsPerSecond / (WRITE_RATE + READ_RATE) * 100).toFixed(2),
      ),
    };
  });
}

const apiScenarios = {
    ...(HAS_INTERLEAVED_SIGNUP ? {
      signup: {
        executor: 'constant-arrival-rate',
        rate: INTERLEAVED_SIGNUPS_PER_5_MINUTES,
        timeUnit: '5m',
        duration: DURATION,
        preAllocatedVUs: INTERLEAVED_SIGNUP_VUS,
        maxVUs: INTERLEAVED_SIGNUP_VUS,
        gracefulStop: '5s',
        exec: 'interleavedSignupFlow',
      },
    } : {}),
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
  setupTimeout: '90m',
  batch: 10,
  batchPerHost: 10,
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
    recordLoadResponse(response, options.operation || method);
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
  return loginTokensFromResponse(response, user);
}

function loginTokensFromResponse(response, user) {
  const data = response.json().data;
  const setCookie = response.headers['Set-Cookie'] || response.headers['set-cookie'] || '';
  const refreshToken = response.cookies?.refreshToken?.[0]?.value
    || setCookie.match(/(?:^|,\s*)refreshToken=([^;]+)/)?.[1];
  const accessToken = data?.token?.accessToken || data?.accessToken;

  if (!accessToken || !refreshToken) {
    fail(`Login response did not contain access and refresh tokens for ${user.email}`);
  }

  return { accessToken, refreshToken };
}

function authenticationRequest(entry, usingRefreshToken) {
  const headers = { Accept: 'application/json' };
  const requestOptions = {
    method: 'POST',
    url: usingRefreshToken ? `${BASE_URL}/users/token/refresh` : `${BASE_URL}/users/login`,
    params: {
      headers,
      timeout: '30s',
      tags: {
        phase: 'setup',
        operation: usingRefreshToken ? 'setup-token-refresh' : 'setup-login',
      },
    },
  };
  if (usingRefreshToken) {
    headers.Cookie = `refreshToken=${entry.user.refreshToken}`;
  } else {
    headers['Content-Type'] = 'application/json';
    requestOptions.body = JSON.stringify({ email: entry.user.email, password: PASSWORD });
  }
  return requestOptions;
}

function storeAuthenticationTokens(response, entry) {
  const passed = check(
    response,
    { 'setup authentication status': (res) => res.status === 200 },
    { phase: 'setup', operation: 'setup-authentication' },
  );
  if (!passed) {
    fail(`Authentication for ${entry.user.email} returned ${response.status}`);
  }
  const tokens = loginTokensFromResponse(response, entry.user);
  entry.user.refreshToken = tokens.refreshToken;
  entry.fixture[entry.tokenField] = tokens;
}

function authenticateUsersInBatches(loginEntries) {
  const batchSize = 10;
  let preferRefreshTokens = true;
  let warnedExpiredRefreshTokens = false;
  for (let start = 0; start < loginEntries.length; start += batchSize) {
    const entries = loginEntries.slice(start, start + batchSize);
    const usingRefreshTokens = entries.map(
      (entry) => preferRefreshTokens && Boolean(entry.user.refreshToken),
    );
    const responses = http.batch(entries.map((entry, index) => (
      authenticationRequest(entry, usingRefreshTokens[index])
    )));
    const expiredEntries = [];
    let refreshAttemptCount = 0;
    responses.forEach((response, index) => {
      const entry = entries[index];
      if (usingRefreshTokens[index]) {
        refreshAttemptCount += 1;
        if (response.status === 401) {
          expiredEntries.push(entry);
          return;
        }
      }
      storeAuthenticationTokens(response, entry);
    });

    if (expiredEntries.length > 0) {
      if (!warnedExpiredRefreshTokens) {
        console.warn('Some fixture refresh tokens were stale. Setup is falling back to password login.');
        warnedExpiredRefreshTokens = true;
      }
      if (expiredEntries.length >= Math.ceil(refreshAttemptCount / 2)) {
        preferRefreshTokens = false;
      }
      const fallbackResponses = http.batch(
        expiredEntries.map((entry) => authenticationRequest(entry, false)),
      );
      fallbackResponses.forEach((response, index) => {
        storeAuthenticationTokens(response, expiredEntries[index]);
      });
    }
  }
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
    recordLoadResponse(response, operation);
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

  if (MODE !== 'login-only' && MODE !== 'signup-only'
    && !(MODE === 'api-only' && PRELOADED_FIXTURE_DATA?.writePools)) {
    const requiredFixtureCount = minimumFixtureCountForDuration();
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

  if (PRELOADED_FIXTURE_DATA) {
    if (!Array.isArray(PRELOADED_FIXTURE_DATA.fixtures) || PRELOADED_FIXTURE_DATA.fixtures.length === 0) {
      fail('K6_FIXTURE_FILE must contain a non-empty fixtures array');
    }
    if (INCLUDE_S3) {
      fail('Preloaded fixtures do not include S3 images. Set K6_INCLUDE_S3=false and use api-only mode.');
    }

    const fixtures = PRELOADED_FIXTURE_DATA.fixtures;
    if (MODE === 'api-only' && PRELOADED_FIXTURE_DATA.writePools) {
      const writePools = loadPreselectedWritePools(
        fixtures,
        PRELOADED_FIXTURE_DATA.writePools,
      );
      const ownerFixtures = uniqueFixturesFromPools(
        writePools,
        ['friend-apply', 'friend-cancel', 'friend-delete'],
      );
      const loginEntries = [
        ...ownerFixtures.map((fixture) => ({
          fixture,
          user: fixture.owner,
          tokenField: 'ownerTokens',
        })),
        ...writePools['friend-apply'].map((fixture) => ({
          fixture,
          user: fixture.applyTarget,
          tokenField: 'applyTokens',
        })),
        ...writePools['friend-accept'].map((fixture) => ({
          fixture,
          user: fixture.acceptTarget,
          tokenField: 'acceptTokens',
        })),
        ...writePools['friend-reject'].map((fixture) => ({
          fixture,
          user: fixture.rejectTarget,
          tokenField: 'rejectTokens',
        })),
      ];
      console.log(
        `Using ${fixtures.length} preselected fixture groups and ${loginEntries.length} `
        + 'authenticated identities for the 15-minute load.',
      );
      authenticateUsersInBatches(loginEntries);
      return { runId, fixtureRunId: PRELOADED_FIXTURE_DATA.runId, fixtures, writePools };
    }

    const loginEntries = [];
    fixtures.forEach((fixture) => {
      loginEntries.push(
        { fixture, user: fixture.owner, tokenField: 'ownerTokens' },
        { fixture, user: fixture.applyTarget, tokenField: 'applyTokens' },
        { fixture, user: fixture.acceptTarget, tokenField: 'acceptTokens' },
        { fixture, user: fixture.rejectTarget, tokenField: 'rejectTokens' },
        { fixture, user: fixture.cancelTarget, tokenField: 'cancelTokens' },
        { fixture, user: fixture.listTarget, tokenField: 'listTokens' },
      );
    });
    authenticateUsersInBatches(loginEntries);
    fixtures.forEach((fixture) => {
      fixture.refreshTokens = fixture.ownerTokens;
    });

    const writePools = buildWritePools(fixtures);
    return { runId, fixtureRunId: PRELOADED_FIXTURE_DATA.runId, fixtures, writePools };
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
    const applyTokens = login(applyTarget);
    const acceptTokens = login(acceptTarget);
    const rejectTokens = login(rejectTarget);
    const cancelTokens = login(cancelTarget);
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
      refreshUser,
      ownerTokens,
      applyTokens,
      acceptTokens,
      rejectTokens,
      cancelTokens,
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

  // Refresh access tokens after fixture seeding so long setup work does not age load tokens.
  for (const fixture of fixtures) {
    fixture.ownerTokens = login(fixture.owner);
    fixture.acceptTokens = login(fixture.acceptTarget);
    fixture.rejectTokens = login(fixture.rejectTarget);
    fixture.cancelTokens = login(fixture.cancelTarget);
    fixture.listTokens = login(fixture.listTarget);
    fixture.refreshTokens = login(fixture.refreshUser);
  }

  return { runId, fixtures, writePools: buildWritePools(fixtures) };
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

export function interleavedSignupFlow(data) {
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

  check(signupResponse, {
    'signup returns a user ID': (res) => {
      try {
        return Number.isFinite(res.json().userId);
      } catch {
        return false;
      }
    },
  }, { phase: 'load', operation: 'member-signup' });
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
  const cycleIndex = Math.floor(iteration / writeSchedule.entries.length);
  const scheduleEntry = writeSchedule.entries[iteration % writeSchedule.entries.length];
  const operation = scheduleEntry.operation;
  const fixtureIndex = cycleIndex * writeSchedule.countsPerCycle[operation]
    + scheduleEntry.fixtureOffset;
  const fixturePool = data.writePools?.[operation];
  const fixture = fixturePool
    ? fixturePool[fixtureIndex]
    : data.fixtures[fixtureIndex % data.fixtures.length];

  if (!fixture) {
    fail(`Write fixture ${fixtureIndex} is missing for ${operation}`);
  }

  switch (operation) {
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
  let fixture = data.fixtures[fixtureIndex];
  if (['friend-applying-list', 'friend-relation-list', 'friend-relation-one']
    .includes(readOperations[operationIndex])) {
    const authenticatedFriendFixtures = data.writePools?.['friend-apply'];
    if (authenticatedFriendFixtures?.length) {
      fixture = authenticatedFriendFixtures[fixtureIndex % authenticatedFriendFixtures.length];
    }
  }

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
        token: fixture.applyTokens.accessToken,
      });
      check(applyingList, {
        'friend request list returns an array': (res) => Array.isArray(res.json()),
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
  const apiRequests = Object.keys(apiMetrics).sort().map((api) => {
    const metricSuffix = api.replace(/[^a-zA-Z0-9_]/g, '_');
    const count = data.metrics[`load_api_${metricSuffix}_requests`]?.values?.count ?? 0;
    const failures = data.metrics[`load_api_${metricSuffix}_failures`]?.values?.count ?? 0;
    const duration = data.metrics[`load_api_${metricSuffix}_duration`]?.values || {};
    if (count === 0) {
      return null;
    }
    return {
      api,
      requests: count,
      failures,
      failureRate: count > 0 ? failures / count : 0,
      responseStatusClasses: Object.fromEntries(RESPONSE_STATUS_CLASSES.map((statusClass) => [
        statusClass,
        data.metrics[`load_api_${metricSuffix}_status_${statusClass}`]?.values?.count ?? 0,
      ])),
      requestDurationMs: {
        avg: duration.avg ?? null,
        p95: duration['p(95)'] ?? null,
        max: duration.max ?? null,
      },
    };
  }).filter(Boolean);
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
    apiRequests,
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
        : {
        mode: MODE,
        focus: MODE === 'main' ? 'posts, friends, and images' : 'all configured APIs',
        writesPerSecond: WRITE_RATE,
        readsPerSecond: READ_RATE,
        totalRequestsPerSecond: WRITE_RATE + READ_RATE,
        interleavedSignupsPer5Minutes: HAS_INTERLEAVED_SIGNUP
          ? INTERLEAVED_SIGNUPS_PER_5_MINUTES
          : 0,
        expectedInterleavedSignupCount: HAS_INTERLEAVED_SIGNUP
          ? (DURATION_MS / 300_000) * INTERLEAVED_SIGNUPS_PER_5_MINUTES
          : 0,
        expectedTotalRequestsPerSecond: WRITE_RATE + READ_RATE
          + (HAS_INTERLEAVED_SIGNUP
            ? INTERLEAVED_SIGNUPS_PER_5_MINUTES / 300
            : 0),
        writeOperationMix: writeOperationMix(),
        readOperationMix: readOperationMix(),
        duration: DURATION,
        fixtureCount: FIXTURE_COUNT,
        fixtureUsersCreatedDuringSetup: PRELOADED_FIXTURE_DATA ? 0 : FIXTURE_COUNT * 10,
        fixtureUsersReused: PRELOADED_FIXTURE_DATA ? FIXTURE_COUNT * 10 : 0,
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
