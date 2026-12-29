'use strict';

// 每个空窗都只能放一段。枚举三个段头，独立检查相邻段头距离是否一致。
function* cases() {
  const width = 15;
  const widths = [15, 16, 17, 18, 19];
  for (const a of widths) {
    for (const b of widths) {
      for (const c of widths) {
        for (let x = 1; x <= 6; x++) {
          for (let y = 1; y <= 6; y++) {
            const second = 1 + a + x;
            const third = second + b + y;
            const blocks = [
              [1 + a, second - 1],
              [second + b, third - 1],
              [third + c, 512],
            ];
            const pairs = [];
            for (let i = 1; i <= 1 + a - width; i++) {
              for (let j = second; j <= second + b - width; j++) {
                for (let k = third; k <= third + c - width; k++) {
                  if (j - i === k - j) pairs.push([i, j - i - width]);
                }
              }
            }
            const projected = second + (second - 1);
            const baseline = projected >= third && projected + width <= third + c;
            yield { blocks, pairs, baseline };
          }
        }
      }
    }
  }
}

// 用逐通道占用表标出每个段头能否容纳完整一段，再逐项尝试设置。
function general(input) {
  const { count, width, oldWidth, oldStart, oldGap, lockStart, lockGap, blocks } = input;
  const occupied = new Uint8Array(513);
  for (const [lo, hi] of blocks) {
    for (let channel = lo; channel <= hi; channel++) occupied[channel] = 1;
  }
  const fits = new Uint8Array(511);
  for (let head = 1; head <= 510; head++) {
    let channel = head;
    while (channel < head + width && channel <= 512 && !occupied[channel]) channel++;
    if (channel === head + width) fits[head] = 1;
  }

  const fixedGap = lockGap ?? (count === 1 ? oldGap : null);
  const plans = [];
  for (let start = 1; start <= 510; start++) {
    if (!fits[start] || (lockStart != null && start !== lockStart)) continue;
    for (let gap = 0; gap <= 150; gap++) {
      if (fixedGap != null && gap !== fixedGap) continue;
      let head = start;
      let previous = oldStart;
      let changed = 0;
      let maxShift = 0;
      let totalShift = 0;
      for (let i = 0; i < count; i++) {
        if (!fits[head]) break;
        const shift = Math.abs(head - previous);
        if (shift) changed++;
        maxShift = Math.max(maxShift, shift);
        totalShift += shift;
        if (i === count - 1) {
          plans.push({ start, gap, changed, maxShift, totalShift, end: head + width - 1 });
        }
        head += width + gap;
        previous += oldWidth + oldGap;
      }
    }
  }
  return plans;
}

module.exports = { cases, general };

if (require.main === module) {
  const assert = require('node:assert/strict');
  const base = {
    count: 3, width: 15, oldWidth: 15, oldStart: 1, oldGap: 2,
    lockStart: null, lockGap: null, blocks: [],
  };
  const seen = new Set();
  let feasible = 0;
  let baselineHits = 0;
  let totalPairs = 0;
  for (const { blocks, pairs, baseline } of cases()) {
    seen.add(JSON.stringify(blocks));
    const enumerated = general({ ...base, blocks }).map(p => [p.start, p.gap]);
    assert.deepEqual(enumerated, pairs);
    assert.equal(baseline, pairs.some(([start, gap]) => start === 1 && gap === blocks[0][1] - 15));
    if (pairs.length) feasible++;
    if (baseline) baselineHits++;
    totalPairs += pairs.length;
  }
  assert.equal(seen.size, 4500);

  const single = { ...base, count: 1, lockStart: 498, oldStart: 498 };
  assert.deepEqual(general(single), [
    { start: 498, gap: 2, changed: 0, maxShift: 0, totalShift: 0, end: 512 },
  ]);
  assert.equal(general({ ...single, lockGap: 0 })[0].gap, 0);
  assert.deepEqual(general({ ...single, lockStart: 499 }), []);
  assert.deepEqual(general({ ...single, blocks: [[512, 512]] }), []);
  const resize = { ...base, width: 18, oldStart: 4, oldGap: 0, lockStart: 1, lockGap: 0 };
  assert.deepEqual(general({ ...resize, blocks: [[55, 512]] }), [
    { start: 1, gap: 0, changed: 2, maxShift: 3, totalShift: 6, end: 54 },
  ]);
  assert.deepEqual(general({ ...resize, blocks: [[54, 54]] }), []);
  assert.deepEqual(general({ ...base, count: 34 }).map(p => [p.start, p.gap, p.end]),
    [[1, 0, 510], [2, 0, 511], [3, 0, 512]]);
  console.log({ cases: seen.size, feasible, baselineHits, missed: feasible - baselineHits, totalPairs });
}
