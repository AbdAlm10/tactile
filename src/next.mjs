import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const withTactile = require('./next.cjs');

export { withTactile };
export default withTactile;
