import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { configSchema } from '../../src/config.js';
import { configOf } from '../../src/lib/settings/config.js';

describe('the settings of an environment', () => {
  const settings = configOf(configSchema, 'test');
  const withOrigins = (origins: unknown) =>
    configSchema.safeParse({
      ...settings,
      http: { ...settings.http, origins },
    }).success;

  test('say whose pages may ask: those of any origin, or of each that is named as a browser says it', () => {
    assert.ok(withOrigins('*'));
    assert.ok(
      withOrigins(['https://app.example.com', 'http://localhost:5173']),
    );
    assert.ok(!withOrigins(['https://app.example.com/']));
    assert.ok(!withOrigins(['https://app.example.com/page']));
    assert.ok(!withOrigins(['app.example.com']));
    assert.ok(!withOrigins('https://app.example.com'));
  });
});
