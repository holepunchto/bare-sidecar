let sent = 0

const timer = setInterval(() => {
  Bare.IPC.write(Buffer.alloc(4096))

  if (++sent === 256) {
    clearInterval(timer)
    Bare.IPC.end()
  }
}, 1)
