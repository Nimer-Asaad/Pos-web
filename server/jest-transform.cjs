// The server tests run in plain Node, without the React Native parts jest-expo puts in place of fetch and others.
const { transformSync } = require('esbuild');

module.exports = {
  process: (source, file) => ({ code: transformSync(source, { loader: file.endsWith('x') ? 'tsx' : 'ts', format: 'cjs', target: 'node22', sourcefile: file, sourcemap: 'inline' }).code }),
};
