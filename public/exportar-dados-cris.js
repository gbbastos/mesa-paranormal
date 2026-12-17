/*
 * Exportar seus dados do crisordemparanormal.com (antes de sair do ar)
 * ---------------------------------------------------------------------
 * Como usar (cada pessoa do grupo faz na própria conta):
 *   1. Abra https://crisordemparanormal.com no computador e faça login com o Google.
 *   2. Aperte F12 (ou Ctrl+Shift+J) e abra a aba "Console".
 *   3. Se o navegador pedir, digite:  allow pasting   e aperte Enter.
 *   4. Cole TODO este arquivo e aperte Enter.
 *   5. Um arquivo "cris-backup-<data>.json" vai ser baixado. Guarde ele.
 *
 * O que ele faz: lê só os SEUS dados (com o seu próprio login) direto do banco
 * do site e salva num arquivo no seu computador. Não envia nada para lugar nenhum.
 * Salva: seu perfil, suas fichas, fichas das campanhas em que você está,
 * campanhas, logs, mesa virtual, tokens e todos os seus homebrews.
 */
(async () => {
  const API_KEY = "AIzaSyADXkE6U5j_hlSRxK3nfqyylmPXgUeGWsQ"; // chave pública do próprio site
  const PROJECT = "cris-ordem-paranormal";
  const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;

  // 1) Pega o login salvo pelo Firebase no navegador
  const user = await new Promise((resolve, reject) => {
    const req = indexedDB.open("firebaseLocalStorageDb");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const tx = req.result.transaction("firebaseLocalStorage", "readonly");
      const all = tx.objectStore("firebaseLocalStorage").getAll();
      all.onsuccess = () => {
        const item = all.result.find((r) => String(r.fbase_key).startsWith("firebase:authUser"));
        item ? resolve(item.value) : reject(new Error("Você não está logado no site."));
      };
    };
  });
  const uid = user.uid;
  console.log(`Exportando dados de ${user.displayName || user.email} (${uid})...`);

  // 2) Renova o token (o salvo pode estar vencido)
  const tok = await fetch(`https://securetoken.googleapis.com/v1/token?key=${API_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(user.stsTokenManager.refreshToken)}`,
  }).then((r) => r.json());
  const H = { Authorization: `Bearer ${tok.id_token || user.stsTokenManager.accessToken}`, "Content-Type": "application/json" };

  // Converte o formato do Firestore REST para JSON normal
  const val = (v) => {
    if (!v) return null;
    if ("stringValue" in v) return v.stringValue;
    if ("integerValue" in v) return Number(v.integerValue);
    if ("doubleValue" in v) return v.doubleValue;
    if ("booleanValue" in v) return v.booleanValue;
    if ("nullValue" in v) return null;
    if ("timestampValue" in v) return v.timestampValue;
    if ("referenceValue" in v) return v.referenceValue;
    if ("geoPointValue" in v) return v.geoPointValue;
    if ("bytesValue" in v) return v.bytesValue;
    if ("arrayValue" in v) return (v.arrayValue.values || []).map(val);
    if ("mapValue" in v) return obj(v.mapValue.fields || {});
    return v;
  };
  const obj = (f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, val(v)]));
  const doc = (d) => ({ _id: d.name.split("/").pop(), ...obj(d.fields || {}) });

  const getDoc = async (col, id) => {
    const r = await fetch(`${BASE}/${col}/${encodeURIComponent(id)}`, { headers: H });
    if (!r.ok) return null;
    return doc(await r.json());
  };
  const query = async (col, field, op, value) => {
    const fv = typeof value === "string" ? { stringValue: value } : value;
    const r = await fetch(`${BASE}:runQuery`, {
      method: "POST",
      headers: H,
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: col }],
          where: { fieldFilter: { field: { fieldPath: field }, op, value: fv } },
        },
      }),
    });
    if (!r.ok) { console.warn(`Não consegui ler ${col}:`, r.status); return []; }
    return (await r.json()).filter((x) => x.document).map((x) => doc(x.document));
  };
  const listSub = async (path) => {
    const r = await fetch(`${BASE}/${path}?pageSize=300`, { headers: H });
    if (!r.ok) return [];
    return ((await r.json()).documents || []).map(doc);
  };

  // 3) Lê tudo
  const out = { exportedAt: new Date().toISOString(), uid, source: "crisordemparanormal.com" };
  out.user = await getDoc("users", uid);
  out.characters = await query("characters", "uid", "EQUAL", uid);
  for (const c of ["homebrewRituals", "homebrewItems", "homebrewPowers", "homebrewCreatures", "userTokens"]) {
    out[c] = await query(c, "uid", "EQUAL", uid);
  }

  // Campanhas: as da lista do usuário + as que ele mestra
  const campIds = new Set([...(out.user?.campaignsId || [])]);
  for (const k of ["uid"]) {
    (await query("campaigns", k, "EQUAL", uid)).forEach((c) => campIds.add(c._id));
  }
  out.campaigns = [];
  for (const id of campIds) {
    const camp = await getDoc("campaigns", id);
    if (!camp) continue;
    camp._characters = await query("characters", "campaignDocId", "EQUAL", id);
    camp._log = (camp.campaignLogId && (await getDoc("campaignLogs", camp.campaignLogId))) || (await getDoc("campaignLogs", id));
    camp._vtt = await getDoc("vtt", id);
    camp._combats = await listSub(`campaigns/${id}/combats`);
    out.campaigns.push(camp);
  }

  // Lista de imagens (para baixar depois, caso o Storage também saia do ar)
  const imgs = new Set();
  JSON.stringify(out, (k, v) => {
    if (typeof v === "string" && v.includes("firebasestorage.googleapis.com")) imgs.add(v);
    return v;
  });
  out.imageUrls = [...imgs];

  // 4) Baixa o arquivo
  const blob = new Blob([JSON.stringify(out, null, 2)], { type: "application/json" });
  const a = Object.assign(document.createElement("a"), {
    href: URL.createObjectURL(blob),
    download: `cris-backup-${new Date().toISOString().slice(0, 10)}.json`,
  });
  a.click();
  console.log(
    `Pronto! ${out.characters.length} fichas, ${out.campaigns.length} campanhas, ` +
      `${["homebrewRituals", "homebrewItems", "homebrewPowers", "homebrewCreatures"].reduce((n, c) => n + out[c].length, 0)} homebrews, ` +
      `${out.imageUrls.length} imagens listadas.`
  );
})().catch((e) => console.error("Erro na exportação:", e));
