const Module = require('bare-module')
const Pipe = require('bare-pipe')
const url = require('bare-url')
const path = require('bare-path')

const { protocol } = module

// Ending our side once the host ends theirs lets the connection close, and
// the process with it, when the host goes away without closing it.
const ipc = new Pipe(3, { allowHalfOpen: false })

ipc.on('close', () => Bare.exit())

Bare.IPC = ipc

const parentURL = url.pathToFileURL('.')

if (parentURL.pathname[parentURL.pathname.length - 1] !== '/') {
  parentURL.pathname += '/'
}

const entry = Module.resolveSync(path.resolve(Bare.argv[1]), parentURL, { protocol })

Bare.argv[1] = url.fileURLToPath(entry)

Module.loadSync(entry, { protocol })
