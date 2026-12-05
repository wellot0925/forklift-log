// 질문 사례 저장소.
//  - 운영/미리보기: firebase-admin 으로 Firestore 에 씀 (helperCases, helperCaseOwners, helperUsage)
//  - 로컬 시험: 서버 메모리에만 두고, 같은 내용을 "localPersist" 로 브라우저(가짜 데이터 모드)에 돌려줌
import crypto from "node:crypto"
import { getAdmin } from "./admin.js"

const mem = { cases: new Map(), owners: new Map(), usage: new Map() }

export async function openStore(local) {
  if (local) return memoryStore()
  const admin = await getAdmin()
  if (!admin) throw new Error("firebase-admin 이 준비되지 않음")
  return adminStore(admin)
}

function memoryStore() {
  const ops = []
  return {
    ops,
    newId: () => crypto.randomBytes(10).toString("hex"),
    async getUsage(month) { return mem.usage.get(month) || { questions: 0, photoQuestions: 0, costUsd: 0, tokensIn: 0, tokensOut: 0 } },
    async addUsage(month, add, set = {}) {
      const u = await this.getUsage(month)
      const next = { ...u, ...set }
      for (const [k, v] of Object.entries(add)) next[k] = (next[k] || 0) + v
      next.month = month
      mem.usage.set(month, next)
      ops.push({ op: "set", path: `helperUsage/${month}`, data: next })
    },
    async listCases(model, limit = 300) {
      return [...mem.cases.entries()].map(([id, c]) => ({ id, ...c })).filter(c => c.model === model)
        .sort((a, b) => b.askedAt - a.askedAt).slice(0, limit)
    },
    async getOwner(id) { return mem.owners.get(id) || null },
    async getCase(id) { const c = mem.cases.get(id); return c ? { id, ...c } : null },
    async saveCase(id, c, owner) {
      mem.cases.set(id, c); mem.owners.set(id, owner)
      ops.push({ op: "set", path: `helperCases/${id}`, data: c })
      ops.push({ op: "set", path: `helperCaseOwners/${id}`, data: owner })
    },
    async updateCase(id, data) {
      const c = mem.cases.get(id)
      if (c) mem.cases.set(id, { ...c, ...data })
      ops.push({ op: "update", path: `helperCases/${id}`, data })
    },
    // 로컬 시험용: 브라우저에서 바뀐 값(선임 확인·상태 등)을 서버 메모리에도 맞춤
    async syncFromClient(list) {
      for (const c of list || []) {
        if (!c?.id) continue
        const { id, ...rest } = c
        mem.cases.set(id, { ...(mem.cases.get(id) || {}), ...rest })
      }
    },
  }
}

function adminStore({ db, FieldValue }) {
  return {
    ops: [],
    newId: () => db.collection("helperCases").doc().id,
    async getUsage(month) {
      const s = await db.doc(`helperUsage/${month}`).get()
      return s.exists ? s.data() : { questions: 0, photoQuestions: 0, costUsd: 0, tokensIn: 0, tokensOut: 0 }
    },
    async addUsage(month, add, set = {}) {
      const inc = {}
      for (const [k, v] of Object.entries(add)) inc[k] = FieldValue.increment(v)
      await db.doc(`helperUsage/${month}`).set({ month, ...set, ...inc }, { merge: true })
    },
    async listCases(model, limit = 300) {
      // 복합 색인 없이 되도록: 최근 것부터 받아서 모델은 코드에서 거름
      const q = await db.collection("helperCases").orderBy("askedAt", "desc").limit(limit).get()
      return q.docs.map(d => ({ id: d.id, ...d.data() })).filter(c => c.model === model)
    },
    async getOwner(id) { const s = await db.doc(`helperCaseOwners/${id}`).get(); return s.exists ? s.data() : null },
    async getCase(id) { const s = await db.doc(`helperCases/${id}`).get(); return s.exists ? { id, ...s.data() } : null },
    async saveCase(id, c, owner) {
      const b = db.batch()
      b.set(db.doc(`helperCases/${id}`), c)
      b.set(db.doc(`helperCaseOwners/${id}`), owner)
      await b.commit()
    },
    async updateCase(id, data) { await db.doc(`helperCases/${id}`).update(data) },
    async syncFromClient() {},
  }
}
