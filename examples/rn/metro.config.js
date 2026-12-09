const { getDefaultConfig } = require('expo/metro-config');
const { withTactile } = require('tactile-dev/metro');

module.exports = withTactile(getDefaultConfig(__dirname));
