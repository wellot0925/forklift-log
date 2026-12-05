// 지침서 목차(책 목록·장 이름) 한 번만 받아 두기
import { useEffect, useState } from 'react'
import { fetchToc } from '../../helper/api.js'

let cached = null
let pending = null

export function useToc(model = 'D35S-7') {
  const [toc, setToc] = useState(cached)
  const [err, setErr] = useState('')
  useEffect(() => {
    if (cached) return
    pending = pending || fetchToc(model)
    pending.then(t => { cached = t; setToc(t) }).catch(e => { pending = null; setErr(e.message) })
  }, [model])
  return { toc, err }
}
