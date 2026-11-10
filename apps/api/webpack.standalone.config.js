/**
 * Nx-free webpack build for local Windows when WDAC blocks @nx native .node.
 * Emits decorator metadata via SWC (Nest DI).
 *
 * From repo root:
 *   pnpm exec webpack-cli build --config apps/api/webpack.standalone.config.js
 */
const { join } = require('path');
const { IgnorePlugin } = require('webpack');

/** Externalize everything under node_modules (Nest style). */
function nodeExternals({ allowlist = [] } = {}) {
  const allow = allowlist.map((x) =>
    x instanceof RegExp ? x : new RegExp(`^${String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`),
  );
  return function ({ request }, callback) {
    if (!request) return callback();
    // Relative / absolute app imports → bundle
    if (request.startsWith('.') || request.startsWith('/') || /^[A-Za-z]:/.test(request)) {
      return callback();
    }
    if (allow.some((re) => re.test(request))) {
      return callback();
    }
    // Workspace package — keep external so runtime resolves built dist
    return callback(null, `commonjs ${request}`);
  };
}

/** @type {import('webpack').Configuration} */
module.exports = {
  context: __dirname,
  mode: process.env.NODE_ENV === 'production' ? 'production' : 'development',
  target: 'node',
  entry: './src/main.ts',
  output: {
    path: join(__dirname, 'dist'),
    filename: 'main.js',
    clean: true,
    libraryTarget: 'commonjs2',
  },
  resolve: {
    extensions: ['.ts', '.js'],
    alias: {
      'class-transformer/storage': require.resolve(
        'class-transformer/cjs/storage.js',
      ),
      'class-transformer/cjs/storage': require.resolve(
        'class-transformer/cjs/storage.js',
      ),
    },
  },
  module: {
    rules: [
      {
        test: /\.ts$/,
        exclude: /node_modules/,
        use: {
          loader: 'swc-loader',
          options: {
            jsc: {
              parser: {
                syntax: 'typescript',
                decorators: true,
              },
              transform: {
                legacyDecorator: true,
                decoratorMetadata: true,
              },
              target: 'es2021',
              keepClassNames: true,
            },
            module: { type: 'commonjs' },
            sourceMaps: true,
          },
        },
      },
    ],
  },
  externals: [
    nodeExternals({
      // Mirror Nx config: leave these as runtime requires (also covered by nodeExternals)
      allowlist: [],
    }),
  ],
  plugins: [
    // Optional Nest peer deps — same IgnorePlugin pattern Nest scaffolds use
    new IgnorePlugin({
      checkResource(resource) {
        return [
          '@nestjs/microservices',
          '@nestjs/microservices/microservices-module',
          '@nestjs/websockets/socket-module',
          'cache-manager',
          'class-transformer/storage',
        ].includes(resource);
      },
    }),
  ],
  optimization: { minimize: false },
  node: {
    __dirname: false,
    __filename: false,
  },
  ignoreWarnings: [/Critical dependency/, /file-type/],
  stats: 'errors-warnings',
};
