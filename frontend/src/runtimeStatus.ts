// The blocking runtime script has finished. Leave the fail-closed guard in
// chain/config intact; its exception occurs before React can mount a boundary.
if (import.meta.env.VITE_CONTAINER_RUNTIME === '1' && !Reflect.get(globalThis, '__DAO_PUBLIC_CONFIG__')) {
  document.getElementById('runtime-error')!.hidden = false
}
