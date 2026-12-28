import assert from "node:assert/strict";
import { getCachedSchemaValue } from "../lib/doma-schema-cache.js";

async function main() {
  const store = new Map();
  let setOptions = null;
  const fakeCache = {
    async get(key) {
      return store.get(key);
    },
    async set(key, value, options) {
      store.set(key, value);
      setOptions = options;
    },
    async delete(key) {
      store.delete(key);
    }
  };

  let builds = 0;
  const builder = async () => {
    builds += 1;
    return { responseSelection: "__typename id" };
  };
  const validate = value => typeof value?.responseSelection === "string"
    && value.responseSelection.length > 0;

  const first = await getCachedSchemaValue("test:builder:v1", builder, {
    cache: fakeCache,
    ttl: 3600,
    validate,
    name: "test-schema-selection"
  });
  assert.equal(first.cacheHit, false);
  assert.equal(first.cacheSource, "builder");
  assert.equal(builds, 1);
  assert.equal(setOptions.ttl, 3600);
  assert.deepEqual(setOptions.tags, ["doma-schema"]);
  assert.equal(setOptions.name, "test-schema-selection");

  const second = await getCachedSchemaValue("test:builder:v1", builder, {
    cache: fakeCache,
    ttl: 3600,
    validate
  });
  assert.equal(second.cacheHit, true);
  assert.equal(second.cacheSource, "memory");
  assert.equal(builds, 1);

  store.set("test:runtime:v1", { responseSelection: "__typename cachedField" });
  const runtimeHit = await getCachedSchemaValue("test:runtime:v1", builder, {
    cache: fakeCache,
    validate
  });
  assert.equal(runtimeHit.cacheHit, true);
  assert.equal(runtimeHit.cacheSource, "runtime");
  assert.equal(runtimeHit.value.responseSelection, "__typename cachedField");
  assert.equal(builds, 1);

  store.set("test:invalid:v1", { invalid: true });
  const rebuilt = await getCachedSchemaValue("test:invalid:v1", builder, {
    cache: fakeCache,
    validate
  });
  assert.equal(rebuilt.cacheHit, false);
  assert.equal(rebuilt.value.responseSelection, "__typename id");
  assert.equal(builds, 2);
  assert.equal(store.get("test:invalid:v1").responseSelection, "__typename id");

  const noCache = {
    async get() { throw new Error("cache read unavailable"); },
    async set() { throw new Error("cache write unavailable"); }
  };
  const fallback = await getCachedSchemaValue("test:fallback:v1", async () => ({
    responseSelection: "__typename fallback"
  }), { cache: noCache, validate });
  assert.equal(fallback.cacheHit, false);
  assert.equal(fallback.value.responseSelection, "__typename fallback");

  console.log("DomainScope Doma schema cache tests passed.");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
