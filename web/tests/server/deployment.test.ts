import assert from "node:assert/strict";
import test from "node:test";
import { databaseUrl } from "../../src/db/url";

test("hosted database links lose only the setting the driver can't use", () => {
  const base = "postgresql://app:p%40ss@db.example.test/skillstudio";
  assert.equal(databaseUrl(`${base}?sslmode=verify-full&channel_binding=require`), `${base}?sslmode=verify-full`);
  assert.equal(databaseUrl(`${base}?channel_binding=require&sslmode=verify-full`), `${base}?sslmode=verify-full`);
  assert.equal(databaseUrl(`${base}?channel_binding=require`), base);
  assert.equal(databaseUrl(base), base);
});
