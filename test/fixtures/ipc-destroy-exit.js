Bare.exitCode = 3

Bare.on('exit', () => {
  const deadline = Date.now() + 500

  while (Date.now() < deadline);
})

Bare.IPC.destroy()
