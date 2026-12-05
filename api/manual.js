// 지침서 보기용: 쪽 그림 / 쪽 글 / 목차. 로그인·시범 계정 확인 후에만 준다.
// 지금은 노트북 manual-helper 폴더에서 읽음(로컬 시험). 운영에는 아직 자료가 없어 "아직 안 올라감" 안내.
import { requireUser, sendError, HttpError } from "./_helper/admin.js"
import { loadManual, readPageImage } from "./_helper/manual.js"
import { cleanPageText, pageTopic, shortChapter } from "./_helper/select.js"

export default async function handler(req, res) {
  try {
    await requireUser(req)
    const { model = "D35S-7", kind = "toc", book, page } = req.query || {}
    if (kind === "img") {
      const buf = await readPageImage(model, String(book), page)
      res.setHeader("Content-Type", "image/webp")
      res.setHeader("Cache-Control", "private, max-age=86400")
      res.status(200).send(buf)
      return
    }
    const manual = await loadManual(model)
    if (kind === "text") {
      const p = manual.pages.get(`${book}:${Number(page)}`)
      if (!p) throw new HttpError(404, "그 쪽이 없어요.")
      res.status(200).json({ book: p.book, page: p.page, chapter: shortChapter(p.chapter), topic: pageTopic(p), kind: p.kind, text: cleanPageText(p.text) })
      return
    }
    // 목차: 책 목록 + 책갈피(장·절) + 쪽별 장 이름
    const books = manual.index.books.map(b => ({
      book: b.book, title: b.title, pages: b.pages,
      toc: b.toc.filter(t => t.level >= 2).map(t => ({ level: t.level, title: String(t.title).replace(/\r/g, " ").replace(/^D45S-7\s*/, ""), page: t.page })),
      chapters: manual.index.pages.filter(p => p.book === b.book).map(p => shortChapter(p.chapter)),
    }))
    res.setHeader("Cache-Control", "private, max-age=3600")
    res.status(200).json({ model, books })
  } catch (err) {
    sendError(res, err)
  }
}
