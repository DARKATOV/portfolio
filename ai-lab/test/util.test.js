import { test } from "node:test";
import assert from "node:assert/strict";
import { TimeoutError, fetchWithTimeout, getFetch, intVar, listVar, sha256Hex, todayUTC } from "../src/util.js";

test("sha256Hex: vector conocido", async () => {
  assert.equal(await sha256Hex("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});

test("fetchWithTimeout aborta la señal y rechaza con TimeoutError", async () => {
  let seenSignal;
  const hanging = (_url, init) => {
    seenSignal = init.signal;
    return new Promise(() => {});
  };
  await assert.rejects(fetchWithTimeout(hanging, "https://example.test", {}, 20), TimeoutError);
  assert.equal(seenSignal.aborted, true);
});

test("getFetch usa env.__FETCH__ solo si es una función", () => {
  const fake = () => {};
  assert.equal(getFetch({ __FETCH__: fake }), fake);
  assert.equal(typeof getFetch({}), "function");
  assert.notEqual(getFetch({ __FETCH__: "no" }), "no");
});

test("intVar/listVar/todayUTC", () => {
  assert.equal(intVar({ X: "7" }, "X", 1), 7);
  assert.equal(intVar({ X: "abc" }, "X", 1), 1);
  assert.equal(intVar({}, "X", 3), 3);
  assert.deepEqual(listVar({ L: " a, b ,,c " }, "L"), ["a", "b", "c"]);
  assert.deepEqual(listVar({ L: "" }, "L"), []);
  assert.equal(todayUTC(new Date("2026-11-28T23:59:59Z")), "2026-11-28");
});
