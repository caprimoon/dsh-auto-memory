// 纯函数冒烟测试：node test/proactive.spec.mjs
import assert from 'node:assert/strict';
import { proactiveDecision, proactiveName, proactiveParse } from '../lib/proactive.js';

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

console.log(`\n${passed} checks passed`);
