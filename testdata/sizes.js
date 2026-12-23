// SPDX-License-Identifier: Apache-2.0
// Chrome draws no frame in a test, and without frames no ResizeObserver says anything. This one stands in for it, and
// speaks when a check asks it to: tell() names everything that is watched.
const watched = new Set();
let look;
globalThis.ResizeObserver = class {
  constructor(callback) { look = () => callback([...watched].map((target) => ({ target }))); }
  observe(el) { watched.add(el); }
  unobserve(el) { watched.delete(el); }
};
export const tell = () => look();
