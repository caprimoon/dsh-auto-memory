// 纯函数冒烟测试：node test/proactive.spec.mjs
import assert from 'node:assert/strict';
import { looksLikeCodeDetail, proactiveDecision, proactiveName, proactiveParse } from '../lib/proactive.js';

let passed = 0;
const check = (label, fn) => {
  fn();
  passed += 1;
  console.log(`ok  ${label}`);
};

const options = { proactiveMinConfidence: 0.8 };

check('不值得记 → skip', () => {
  assert.equal(proactiveDecision('hybrid', { remember: false }, options), 'skip');
  assert.equal(proactiveDecision('hybrid', null, options), 'skip');
});

check('ask 模式永不静默', () => {
  assert.equal(proactiveDecision('ask', { remember: true, type: 'user', confidence: 1 }, options), 'ask');
});

check('auto 模式全静默', () => {
  assert.equal(proactiveDecision('auto', { remember: true, type: 'feedback', confidence: 0.1 }, options), 'write');
});

check('hybrid：高置信 user → 静默写', () => {
  assert.equal(proactiveDecision('hybrid', { remember: true, type: 'user', confidence: 0.93 }, options), 'write');
});

check('hybrid：feedback 一律询问', () => {
  assert.equal(proactiveDecision('hybrid', { remember: true, type: 'feedback', confidence: 0.99 }, options), 'ask');
});

check('hybrid：低置信 project → 询问', () => {
  assert.equal(proactiveDecision('hybrid', { remember: true, type: 'project', confidence: 0.3 }, options), 'ask');
});

check('阈值可调', () => {
  assert.equal(
    proactiveDecision('hybrid', { remember: true, type: 'project', confidence: 0.5 }, { proactiveMinConfidence: 0.4 }),
    'write',
  );
});

check('JSON 解析容错（代码块/前后废话）', () => {
  const parsed = proactiveParse('```json\n{"remember":true,"name":"a-b","type":"user"}\n```');
  assert.equal(parsed.name, 'a-b');
  assert.equal(proactiveParse('nothing'), null);
});

check('name 归一化', () => {
  assert.equal(proactiveName('Weekly Report / HR 系统'), 'weekly-report-hr');
  assert.equal(proactiveName('---'), '');
});

check('代码细节：常量 + 路径 → 拦下', () => {
  assert.equal(
    looksLikeCodeDetail("dhzc-device-web: keep UNIT_ID as '10000', login path /hope/login/oauth2/token", 0.6),
    true,
  );
});

check('代码细节：只有路径且低置信 → 拦下', () => {
  assert.equal(looksLikeCodeDetail('登录流程改到 /hope/login/oauth2/token', 0.5), true);
});

check('长久规则不拦', () => {
  assert.equal(looksLikeCodeDetail('以后日报都按周一到周五算工作日', 0.95), false);
  assert.equal(looksLikeCodeDetail('from now on always use pnpm', 0.9), false);
});

check('普通偏好不拦', () => {
  assert.equal(looksLikeCodeDetail('用户偏好中文回答', 0.9), false);
  assert.equal(looksLikeCodeDetail('', 0.9), false);
});

console.log(`\n${passed} checks passed`);
