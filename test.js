const test = require('brittle')
const { isWindows, isBare } = require('which-runtime')
const { pathToFileURL } = require('url')
const Sidecar = require('bare-sidecar')

test('basic', (t) => {
  t.plan(3)

  const sidecar = new Sidecar(require.resolve('./test/fixtures/echo'))

  sidecar
    .on('exit', () => t.pass('exited'))
    .on('close', () => t.pass('closed'))
    .on('data', (data) => {
      t.is(data.toString(), 'Hello world')
      sidecar.destroy()
    })
    .write('Hello world')
})

test('file: URL entry', (t) => {
  t.plan(1)

  const sidecar = new Sidecar(pathToFileURL(require.resolve('./test/fixtures/echo')))

  sidecar
    .on('data', (data) => {
      t.is(data.toString(), 'Hello world')
      sidecar.destroy()
    })
    .write('Hello world')
})

test('load addon', (t) => {
  t.plan(1)

  const os = require('os')

  const sidecar = new Sidecar(require.resolve('./test/fixtures/addon'))

  sidecar.on('data', (data) => {
    t.is(data.toString(), os.platform() + '-' + os.arch())
    sidecar.destroy()
  })
})

test('kill on destroy', (t) => {
  t.plan(3)

  const sidecar = new Sidecar(require.resolve('./test/fixtures/sleep'))

  sidecar
    .on('exit', (code, status) => {
      t.is(code, null)
      t.is(status, 'SIGTERM')
    })
    .on('close', () => t.pass('closed'))
    .destroy()
})

test('kill with signal', (t) => {
  t.plan(3)

  const sidecar = new Sidecar(require.resolve('./test/fixtures/sleep'))

  sidecar
    .on('exit', (code, status) => {
      t.is(code, null)
      t.is(status, 'SIGKILL')
    })
    .on('close', () => t.pass('closed'))
    .kill('SIGKILL')
})

test('destroy waits for the process to exit', { skip: isWindows }, (t) => {
  t.plan(3)

  const sidecar = new Sidecar(require.resolve('./test/fixtures/ignore-sigterm'))

  let killed = false

  sidecar
    .on('exit', (code, status) => t.is(status, 'SIGKILL'))
    .on('close', () => t.ok(killed, 'closed only once killed'))
    .once('data', () => {
      sidecar.destroy()

      setTimeout(() => {
        killed = true
        t.ok(sidecar.kill('SIGKILL'))
      }, 100)
    })
})

test('slow reader receives all data', (t) => {
  t.plan(1)

  const sidecar = new Sidecar(require.resolve('./test/fixtures/flood'))

  let received = 0

  sidecar
    .on('data', (data) => {
      received += data.length
    })
    .on('end', () => t.is(received, 256 * 4096))
    .pause()

  setTimeout(() => sidecar.resume(), 500)
})

test('data is readable after exit', (t) => {
  t.plan(2)

  const sidecar = new Sidecar(require.resolve('./test/fixtures/end'))

  sidecar
    .on('exit', () => {
      setTimeout(() => {
        sidecar.on('data', (data) => t.is(data.toString(), 'Hello world'))
      }, 100)
    })
    .on('close', () => t.pass('closed'))
})

test('exit with unread data', (t) => {
  t.plan(3)

  const sidecar = new Sidecar(require.resolve('./test/fixtures/exit'))

  sidecar
    .on('error', (err) => t.fail(err.message))
    .on('exit', (code, status) => {
      t.is(code, 3)
      t.is(status, null)
    })
    .on('close', () => t.pass('closed'))
    .write('Hello world')
})

test('exit after ipc destroy while writing', (t) => {
  t.plan(3)

  const sidecar = new Sidecar(require.resolve('./test/fixtures/ipc-destroy-exit'))

  const writes = setInterval(() => sidecar.write('Hello world'), 10)

  sidecar
    .on('error', (err) => t.fail(err.message))
    .on('exit', (code, status) => {
      clearInterval(writes)

      t.is(code, 3)
      t.is(status, null)
    })
    .on('close', () => t.pass('closed'))
})

test('exit on ipc close', (t) => {
  t.plan(3)

  const sidecar = new Sidecar(require.resolve('./test/fixtures/ipc-close'))

  sidecar
    .on('exit', (code, status) => {
      t.is(code, 0)
      t.is(status, null)
    })
    .on('close', () => t.pass('closed'))
})

test('exit on ipc destroy', (t) => {
  t.plan(3)

  const sidecar = new Sidecar(require.resolve('./test/fixtures/ipc-destroy'))

  sidecar
    .on('exit', (code, status) => {
      t.is(code, 0)
      t.is(status, null)
    })
    .on('close', () => t.pass('closed'))
})

test('exit on end', (t) => {
  t.plan(3)

  const sidecar = new Sidecar(require.resolve('./test/fixtures/sleep'))

  sidecar
    .on('exit', (code, status) => {
      t.is(code, 0)
      t.is(status, null)
    })
    .on('close', () => t.pass('closed'))
    .end()
})

test('exit on end with an ipc close listener', (t) => {
  t.plan(3)

  const sidecar = new Sidecar(require.resolve('./test/fixtures/close-listener'))

  sidecar
    .on('exit', (code, status) => {
      t.is(code, 0)
      t.is(status, null)
    })
    .on('close', () => t.pass('closed'))
    .end()
})

test('stdio ignore does not block on large output', (t) => {
  t.plan(3)

  const sidecar = new Sidecar(require.resolve('./test/fixtures/log'), { stdio: 'ignore' })

  t.is(sidecar.stdout, null)

  sidecar
    .on('close', () => t.pass('closed'))
    .on('data', (data) => {
      t.is(data.toString(), 'Hello world')
      sidecar.destroy()
    })
    .write('Hello world')
})

test('stdio is inherited by default', (t) => {
  t.plan(4)

  const sidecar = new Sidecar(require.resolve('./test/fixtures/sleep'))

  t.is(sidecar.stdin, null)
  t.is(sidecar.stdout, null)
  t.is(sidecar.stderr, null)

  sidecar.on('close', () => t.pass('closed')).destroy()
})

test('stdio per stream', (t) => {
  t.plan(4)

  const sidecar = new Sidecar(require.resolve('./test/fixtures/sleep'), {
    stdio: ['ignore', 'pipe']
  })

  t.is(sidecar.stdin, null)
  t.ok(sidecar.stdout)
  t.is(sidecar.stderr, null, 'inherited by default')

  sidecar.on('close', () => t.pass('closed')).destroy()
})

test('uncaught throw', { skip: isWindows }, (t) => {
  t.plan(3)

  const sidecar = new Sidecar(require.resolve('./test/fixtures/throw'))

  sidecar
    .on('exit', (code, status) => {
      t.is(code, null)
      t.is(status, 'SIGABRT')
    })
    .on('close', () => t.pass('closed'))
})

test('detached leads its own process group', { skip: isWindows }, (t) => {
  t.plan(4)

  const kill = isBare ? require('bare-os').kill : process.kill.bind(process)

  const attached = new Sidecar(require.resolve('./test/fixtures/sleep'))
  const detached = new Sidecar(require.resolve('./test/fixtures/sleep'), { detached: true })

  t.exception(() => kill(-attached._process.pid, 0), 'no group led by an attached sidecar')
  t.execution(() => kill(-detached._process.pid, 0), 'a detached sidecar leads a group')

  attached.on('close', () => t.pass('attached closed')).destroy()
  detached.on('close', () => t.pass('detached closed')).destroy()
})

test('versions match the bundled runtime', (t) => {
  t.plan(1)

  const sidecar = new Sidecar(require.resolve('./test/fixtures/version'))

  sidecar.on('data', (data) => {
    t.is(data.toString(), 'v' + Sidecar.versions.bare)
    sidecar.destroy()
  })
})
