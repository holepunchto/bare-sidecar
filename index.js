const { spawn } = require('child_process')
const { fileURLToPath } = require('url')
const { Duplex, isEnded, isFinished } = require('bare-stream')
const bare = require('./lib/bare')

module.exports = class Sidecar extends Duplex {
  static versions = Object.freeze(require('./versions.json'))

  constructor(entry, args = [], opts = {}) {
    if (!Array.isArray(args)) {
      opts = args
      args = []
    }

    if (typeof entry !== 'string') entry = fileURLToPath(entry)

    let { stdio = 'inherit' } = opts

    if (typeof stdio === 'string') stdio = [stdio, stdio, stdio]

    stdio = [0, 1, 2].map((i) => stdio[i] || 'inherit')

    const subprocess = spawn(bare, [entry, ...args], {
      detached: opts.detached,
      stdio: [...stdio, 'overlapped']
    })

    super({ eagerOpen: true })

    this._process = subprocess
      .on('exit', this._onexit.bind(this))
      .on('close', this._onclose.bind(this))
      .on('error', this._onerror.bind(this))

    this._ipc = this._process.stdio[3]
      .on('data', this._ondata.bind(this))
      .on('end', this._onend.bind(this))
      .on('error', this._onerror.bind(this))
  }

  get stdin() {
    return this._process.stdin
  }

  get stdout() {
    return this._process.stdout
  }

  get stderr() {
    return this._process.stderr
  }

  kill(signal) {
    return this._process.kill(signal)
  }

  _read() {
    this._ipc.resume()
  }

  _write(chunk, encoding, cb) {
    this._ipc.write(chunk, encoding, (err) => {
      // Writes to an IPC connection that is already destroyed fail too, which
      // either the process closing it or the error destroying it accounts for.
      cb(isClosedByProcess(err) || this._ipc.destroyed ? null : err)
    })
  }

  _final(cb) {
    this._ipc.end()

    cb(null)
  }

  _destroy(err, cb) {
    const { exitCode, signalCode } = this._process

    if (exitCode !== null || signalCode !== null) return cb(err)

    this._process.once('exit', () => cb(err))

    // The process exits on its own once the IPC connection has closed.
    if (!isEnded(this) || !isFinished(this)) this.kill()
  }

  _onexit(code, status) {
    this.emit('exit', code, status)
  }

  _onclose() {
    if (isEnded(this)) return this.destroy()

    // Let any unread data from the process drain before closing.
    this.once('end', () => this.destroy()).push(null)
  }

  _ondata(data) {
    if (this.push(data) === false) this._ipc.pause()
  }

  _onend() {
    this.push(null)
    this.end()
  }

  _onerror(err) {
    if (isClosedByProcess(err)) return

    this.destroy(err)
  }
}

// A process that closes its end of the IPC connection, such as while exiting,
// fails writes with EPIPE or, on Linux with data still unread, resets the
// connection with ECONNRESET. Either way its exit already accounts for it.
function isClosedByProcess(err) {
  return err?.code === 'EPIPE' || err?.code === 'ECONNRESET'
}
