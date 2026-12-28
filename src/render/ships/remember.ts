/** Makes something the first time it is asked for and hands out the same thing from then on. */
export function remember<Key, Value>(shelf: Map<Key, Value>, key: Key, make: () => Value): Value {
  const known = shelf.get(key)
  if (known) return known
  const made = make()
  shelf.set(key, made)
  return made
}
