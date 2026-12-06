export function createSerialTaskQueue() {
  let tail = Promise.resolve()

  return (task) => {
    const result = tail.catch(() => undefined).then(task)
    tail = result.catch(() => undefined)
    return result
  }
}

