import { appConfiguration } from './configuration.js';

describe('appConfiguration', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('names FRONTEND_URL when it is missing', () => {
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('PORT', '3001');
    vi.stubEnv('FRONTEND_URL', '');

    expect(() => appConfiguration()).toThrow(/FRONTEND_URL/);
  });

  it('defaults PORT to 3011 when it is not set', () => {
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('PORT', '');
    vi.stubEnv('FRONTEND_URL', 'http://localhost:3010');

    expect(appConfiguration().port).toBe(3011);
  });

  describe('DEMO_LOGIN_ENABLED', () => {
    beforeEach(() => {
      vi.stubEnv('NODE_ENV', 'test');
      vi.stubEnv('PORT', '3001');
      vi.stubEnv('FRONTEND_URL', 'http://localhost:3010');
    });

    it('rejects a value other than true or false, naming the key', () => {
      vi.stubEnv('DEMO_LOGIN_ENABLED', 'yes');

      expect(() => appConfiguration()).toThrow(/DEMO_LOGIN_ENABLED/);
    });

    it('is on only for true', () => {
      vi.stubEnv('DEMO_LOGIN_ENABLED', 'true');

      expect(appConfiguration().demoLoginEnabled).toBe(true);
    });

    it.each(['', 'false'])('is off when set to %j', (value) => {
      vi.stubEnv('DEMO_LOGIN_ENABLED', value);

      expect(appConfiguration().demoLoginEnabled).toBe(false);
    });

    it('is off when unset', () => {
      vi.stubEnv('DEMO_LOGIN_ENABLED', undefined);

      expect(appConfiguration().demoLoginEnabled).toBe(false);
    });
  });
});
