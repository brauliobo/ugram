export default function createInstanceRegistry() {
  let instance;
  let resolveReady;
  const ready = new Promise((resolve) => {
    resolveReady = resolve;
  });

  return {
    get: () => instance === undefined ? ready : Promise.resolve(instance),
    peek: () => instance,
    set(value) {
      instance = value;
      resolveReady(value);
    }
  };
}
