import { validateEnv } from './env.validation';

const strong = (c: string) => c.repeat(40);

describe('validateEnv', () => {
  it('accepts strong, distinct secrets', () => {
    expect(() =>
      validateEnv({ JWT_SECRET: strong('a'), JWT_REFRESH_SECRET: strong('b') })
    ).not.toThrow();
  });

  it('rejects missing secrets', () => {
    expect(() => validateEnv({})).toThrow(/JWT_SECRET/);
  });

  it('rejects the placeholder values from the example files', () => {
    expect(() =>
      validateEnv({
        JWT_SECRET: 'your-super-secret-jwt-key-change-in-production',
        JWT_REFRESH_SECRET: strong('b'),
      })
    ).toThrow(/JWT_SECRET/);
  });

  it('rejects short secrets and equal access/refresh secrets', () => {
    expect(() =>
      validateEnv({ JWT_SECRET: 'short', JWT_REFRESH_SECRET: strong('b') })
    ).toThrow();
    expect(() =>
      validateEnv({ JWT_SECRET: strong('a'), JWT_REFRESH_SECRET: strong('a') })
    ).toThrow(/JWT_REFRESH_SECRET/);
  });
});
