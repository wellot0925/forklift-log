// 명판 사진 → 차대번호 읽기. 사진은 읽기에만 쓰고 어디에도 저장하지 않는다.
// ANTHROPIC_API_KEY 가 없으면 "아직 준비 중이에요" 만 돌려준다.
import { requireUser, sendError, readBody, HttpError } from "./_helper/admin.js"
import { helperConfig } from "./_helper/config.js"
import { readPlateWithModel } from "./_helper/claude.js"

export default async function handler(req, res) {
  if (req.method !== "POST") { res.status(405).json({ error: "POST 만 돼요" }); return }
  try {
    // 정비일지는 모든 기사님이 쓰므로 시범 계정 제한 없이 로그인·승인만 확인
    await requireUser(req, { pilotOnly: false })
    if (!helperConfig().hasApiKey) {
      res.status(200).json({ ready: false, message: "아직 준비 중이에요. 차 번호는 직접 적어 주세요." })
      return
    }
    const { image } = readBody(req)
    const b64 = String(image || "").replace(/^data:image\/\w+;base64,/, "")
    if (!b64 || b64.length > 4_000_000) throw new HttpError(400, "사진이 없거나 너무 커요.")
    const r = await readPlateWithModel(b64)
    res.status(200).json({ ready: true, unitNo: r.unitNo })
  } catch (err) {
    sendError(res, err)
  }
}
