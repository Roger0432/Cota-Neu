import { useEffect, useState } from 'react'

const storageKey = 'cota-neu:favorites'

function readFavorites(): Set<string> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    return new Set(Array.isArray(saved) ? saved.filter(slug => typeof slug === 'string') : [])
  } catch {
    return new Set()
  }
}

export function useFavorites() {
  const [slugs, setSlugs] = useState(readFavorites)

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify([...slugs]))
    } catch {
      // The favorites remain usable in this view if storage is unavailable.
    }
  }, [slugs])

  function toggle(slug: string) {
    setSlugs(previous => {
      const next = new Set(previous)
      if (!next.delete(slug)) next.add(slug)
      return next
    })
  }

  return { slugs, toggle }
}
