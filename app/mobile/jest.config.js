module.exports = {
  preset: 'jest-expo',
  maxWorkers: 2,
  watchman: false,
  setupFiles: ['<rootDir>/jest.setup.js'],
  moduleNameMapper: {
    '^react-test-renderer$': 'test-renderer',
    '\\.css$': '<rootDir>/test/styleStub.js',
  },
  transformIgnorePatterns: [
    'node_modules/(?!.*(react-native|@react-native|expo|@expo|heroui-native|uniwind|lucide-react-native|standard-navigation|@unimodules|sentry-expo|native-base))',
  ],
};
