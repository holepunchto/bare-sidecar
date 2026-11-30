const fs = require('fs')

require.asset = require('require-asset')

const bare = require.asset('#bare', __filename)

try {
  fs.accessSync(bare, fs.constants.X_OK)
} catch {
  // If this fails too, spawning the sidecar reports the error.
  try {
    fs.chmodSync(bare, 0o755)
  } catch {}
}

module.exports = bare
