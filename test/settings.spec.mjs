// 设置字段校验单测：node test/settings.spec.mjs
import assert from 'node:assert/strict';
import { SETTABLE_FIELDS, validateField } from '../lib/settings-fields.js';

let passed = 0;
const check = (label, fn) => {
  fn();
  passed += 1;
  console.log(`ok  ${label}`);
};

check('布尔字段只收布尔', () => {
  assert.equal(validateField('proactive', true), true);
  assert.equal(validateField('proactive', false), false);
  assert.equal(validateField('proactive', 'true'), undefined);
});

check('枚举字段只收白名单值', () => {
  assert.equal(validateField('proactiveMode', 'hybrid'), 'hybrid');
  assert.equal(validateField('proactiveMode', 'ask'), 'ask');
  assert.equal(validateField('proactiveMode', 'auto'), 'auto');
  assert.equal(validateField('proactiveMode', 'silent'), undefined);
});

check('整数字段拒绝小数与越界', () => {
  assert.equal(validateField('proactiveMaxTokens', 1200), 1200);
  assert.equal(validateField('proactiveMaxTokens', 1200.5), undefined);
  assert.equal(validateField('proactiveMaxTokens', 100), undefined);
  assert.equal(validateField('proactiveMaxTokens', 9000), undefined);
});

check('浮点字段收小数', () => {
  assert.equal(validateField('proactiveMinConfidence', 0.8), 0.8);
  assert.equal(validateField('proactiveMinConfidence', 0.05), undefined); // 低于 min 0.1
  assert.equal(validateField('proactiveMinConfidence', 1), 1);
  assert.equal(validateField('proactiveMinConfidence', 1.5), undefined);
});

check('字符串字段去空白并按长度截断校验', () => {
  assert.equal(validateField('proactiveModel', '  deepseek-chat  '), 'deepseek-chat');
  assert.equal(validateField('proactiveModel', ''), '');
  assert.equal(validateField('proactiveModel', 42), undefined);
  assert.equal(validateField('proactiveModel', 'x'.repeat(129)), undefined);
});

check('未知字段不通过（防止 Config 以外的写入口子）', () => {
  assert.equal(validateField('proactiveHack', true), undefined);
  assert.equal(validateField('__proto__', 'x'), undefined);
});

check('不要污染原型', () => {
  assert.equal({}.proactive, undefined);
  assert.equal(SETTABLE_FIELDS.__proto__ === Object.prototype, true);
});

console.log(`\n${passed} checks passed`);
