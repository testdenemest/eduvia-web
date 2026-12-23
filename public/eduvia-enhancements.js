/**
 * EDUVİA Enhancements:
 * 1. Öğrenci Giriş (Okul, İsim, Okul No, Şifre) & Hesap Oluşturma (Gmail, İsim, Soyisim, Okul, Okul No, Şifre, Şifre Tekrarı)
 * 2. Admin Logları (Kim ne zaman girdi/çıktı, ne yaptı)
 * 3. Öğretmen Ödev / Etkinlik Modülü (Öğretmen verir, öğrenci işaretler)
 * 4. Sadece Admin PDF Yükleme & Uygulama İçi PDF Görüntüleyici
 */
(function () {
  const LOGS_KEY = "eduvia_logs";
  const HW_KEY = "eduvia_homeworks";
  const PDFS_KEY = "eduvia_shared_pdfs";

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeJSON(key, val) {
    localStorage.setItem(key, JSON.stringify(val));
    window.dispatchEvent(new StorageEvent("storage", { key }));
  }

  function getMe() {
    return readJSON("me", null);
  }

  function addLog(action, detail) {
    const me = getMe();
    const logs = readJSON(LOGS_KEY, []);
    logs.unshift({
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      time: new Date().toLocaleString("tr-TR"),
      user: me ? me.name : "Sistem",
      role: me ? me.role : "-",
      school: me && me.school ? me.school : "-",
      action,
      detail: detail || "",
    });
    if (logs.length > 300) logs.length = 300;
    writeJSON(LOGS_KEY, logs);
  }

  // Track login / logout automatically
  let lastMeId = getMe()?.id || null;
  setInterval(() => {
    const cur = getMe();
    const curId = cur?.id || null;
    if (curId !== lastMeId) {
      if (lastMeId && !curId) {
        // Logged out
        const logs = readJSON(LOGS_KEY, []);
        logs.unshift({
          id: Date.now().toString(36),
          time: new Date().toLocaleString("tr-TR"),
          user: lastMeId,
          role: "-",
          school: "-",
          action: "Çıkış Yapıldı",
          detail: "Kullanıcı oturumu kapattı",
        });
        writeJSON(LOGS_KEY, logs);
      } else if (curId) {
        addLog("Giriş Yapıldı", `${cur.name} (${cur.role}) oturum açtı`);
      }
      lastMeId = curId;
      renderFloatingBar();
    }
  }, 800);

  // Inject styles for clean dark-purple EDUVİA modals & bar
  const style = document.createElement("style");
  style.textContent = `
    #eduvia-ext-bar {
      position: fixed;
      bottom: 16px;
      right: 16px;
      z-index: 9998;
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .eduvia-ext-btn {
      background: #7c4dff;
      color: #fff;
      border: none;
      border-radius: 10px;
      padding: 9px 14px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      box-shadow: 0 4px 14px rgba(124, 77, 255, 0.35);
      transition: transform 0.15s, background 0.15s;
    }
    .eduvia-ext-btn:hover { background: #6b3ef0; transform: translateY(-1px); }
    .eduvia-ext-btn.secondary {
      background: #1b1b24;
      border: 1px solid rgba(255,255,255,0.14);
      box-shadow: 0 4px 14px rgba(0,0,0,0.4);
    }
    .eduvia-modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(0,0,0,0.72);
      backdrop-filter: blur(4px);
      z-index: 9999;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
    }
    .eduvia-modal {
      background: #171720;
      color: #f4f4f6;
      border: 1px solid rgba(255,255,255,0.12);
      border-radius: 16px;
      width: 100%;
      max-width: 680px;
      max-height: 88vh;
      overflow-y: auto;
      padding: 22px;
      box-shadow: 0 20px 50px rgba(0,0,0,0.6);
      font-family: system-ui, -apple-system, sans-serif;
    }
    .eduvia-modal h2 { margin: 0 0 12px; font-size: 18px; font-weight: 700; }
    .eduvia-input {
      width: 100%;
      box-sizing: border-box;
      background: #111116;
      color: #fff;
      border: 1px solid rgba(255,255,255,0.14);
      border-radius: 8px;
      padding: 9px 12px;
      font-size: 13px;
      margin-bottom: 10px;
    }
    .eduvia-row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    @media (max-width: 540px) { .eduvia-row { grid-template-columns: 1fr; } }
    .eduvia-card {
      background: #111116;
      border: 1px solid rgba(255,255,255,0.08);
      border-radius: 10px;
      padding: 12px;
      margin-bottom: 8px;
    }
  `;
  document.head.appendChild(style);

  function closeModal() {
    const el = document.getElementById("eduvia-ext-modal");
    if (el) el.remove();
  }

  function openModal(htmlBuilder) {
    closeModal();
    const backdrop = document.createElement("div");
    backdrop.id = "eduvia-ext-modal";
    backdrop.className = "eduvia-modal-backdrop";
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeModal();
    });
    const modal = document.createElement("div");
    modal.className = "eduvia-modal";
    backdrop.appendChild(modal);
    document.body.appendChild(backdrop);
    htmlBuilder(modal);
  }

  // 1. Hesap Oluştur Modal (Öğrenci Kayıt)
  function openRegisterModal() {
    openModal((modal) => {
      modal.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <h2>Öğrenci Hesabı Oluştur</h2>
          <button class="eduvia-ext-btn secondary" id="reg-close">Kapat</button>
        </div>
        <div class="eduvia-row">
          <input class="eduvia-input" id="reg-name" placeholder="İsim *" />
          <input class="eduvia-input" id="reg-surname" placeholder="Soyisim *" />
        </div>
        <input class="eduvia-input" id="reg-gmail" type="email" placeholder="Gmail adresi (ornek@gmail.com) *" />
        <div class="eduvia-row">
          <input class="eduvia-input" id="reg-school" placeholder="Okul Adı *" />
          <input class="eduvia-input" id="reg-no" placeholder="Okul Numarası *" />
        </div>
        <div class="eduvia-row">
          <input class="eduvia-input" id="reg-pass" type="password" placeholder="Şifre *" />
          <input class="eduvia-input" id="reg-pass2" type="password" placeholder="Şifre Tekrarı *" />
        </div>
        <div id="reg-err" style="color:#f87171;font-size:12px;margin-bottom:8px;"></div>
        <button class="eduvia-ext-btn" id="reg-submit" style="width:100%;">Hesap Oluştur</button>
      `;
      modal.querySelector("#reg-close").onclick = closeModal;
      modal.querySelector("#reg-submit").onclick = () => {
        const name = modal.querySelector("#reg-name").value.trim();
        const surname = modal.querySelector("#reg-surname").value.trim();
        const gmail = modal.querySelector("#reg-gmail").value.trim();
        const school = modal.querySelector("#reg-school").value.trim();
        const no = modal.querySelector("#reg-no").value.trim();
        const pass = modal.querySelector("#reg-pass").value;
        const pass2 = modal.querySelector("#reg-pass2").value;
        const err = modal.querySelector("#reg-err");

        if (!name || !surname || !gmail || !school || !no || !pass) {
          err.textContent = "Lütfen tüm zorunlu alanları doldurun.";
          return;
        }
        if (!gmail.toLowerCase().includes("@")) {
          err.textContent = "Geçerli bir Gmail adresi girin.";
          return;
        }
        if (pass !== pass2) {
          err.textContent = "Şifreler eşleşmiyor!";
          return;
        }
        const users = readJSON("users", []);
        const fullName = `${name} ${surname}`;
        if (users.some((u) => u.secret === no && u.school === school)) {
          err.textContent = "Bu okul ve okul numarası zaten kayıtlı.";
          return;
        }
        const newUser = {
          id: "s_" + Date.now().toString(36),
          name: fullName,
          secret: pass,
          schoolNo: no,
          school,
          gmail,
          role: "student",
        };
        users.push(newUser);
        writeJSON("users", users);
        addLog("Yeni Öğrenci Kaydı", `${fullName} (${school} - No: ${no})`);
        closeModal();
        alert("Hesabınız oluşturuldu! Artık İsim Soyisim ve Şifrenizle giriş yapabilirsiniz.");
      };
    });
  }

  // 2. Ödevler / Etkinlikler Modal
  function openHomeworkModal() {
    const me = getMe();
    if (!me) return;
    const canCreate = me.role === "admin" || me.role === "teacher";

    openModal((modal) => {
      function render() {
        const list = readJSON(HW_KEY, []);
        modal.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
            <h2>Ödevler & Etkinlikler</h2>
            <button class="eduvia-ext-btn secondary" id="hw-close">Kapat</button>
          </div>
          ${
            canCreate
              ? `<div class="eduvia-card" style="margin-bottom:14px;">
                  <div style="font-weight:600;margin-bottom:8px;font-size:13px;">Yeni Ödev / Etkinlik Ver</div>
                  <div class="eduvia-row">
                    <input class="eduvia-input" id="hw-title" placeholder="Ödev Başlığı (ör. Türev Testi)" />
                    <input class="eduvia-input" id="hw-subject" placeholder="Ders (ör. Matematik)" />
                  </div>
                  <input class="eduvia-input" id="hw-desc" placeholder="Açıklama / Sayfa aralığı" />
                  <button class="eduvia-ext-btn" id="hw-add">Ödevi Yayınla</button>
                </div>`
              : ""
          }
          <div id="hw-list">
            ${
              list.length === 0
                ? `<div style="opacity:0.65;font-size:13px;">Henüz verilmiş bir ödev veya etkinlik yok.</div>`
                : list
                    .map((hw) => {
                      const doneBy = hw.doneBy || [];
                      const isDone = doneBy.includes(me.id);
                      return `
                        <div class="eduvia-card" style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
                          <div>
                            <div style="font-weight:600;font-size:14px;">${hw.title} <span style="opacity:0.6;font-size:12px;">(${hw.subject || "Genel"})</span></div>
                            <div style="font-size:12px;opacity:0.75;margin-top:2px;">${hw.desc || ""} · Veren: ${hw.author}</div>
                            <div style="font-size:11px;opacity:0.55;margin-top:2px;">Tamamlayan: ${doneBy.length} öğrenci</div>
                          </div>
                          <button class="eduvia-ext-btn ${isDone ? "" : "secondary"}" data-hw-toggle="${hw.id}">
                            ${isDone ? "Yaptım ✓" : "Yapıldı İşaretle"}
                          </button>
                        </div>
                      `;
                    })
                    .join("")
            }
          </div>
        `;
        modal.querySelector("#hw-close").onclick = closeModal;
        if (canCreate) {
          modal.querySelector("#hw-add").onclick = () => {
            const title = modal.querySelector("#hw-title").value.trim();
            const subject = modal.querySelector("#hw-subject").value.trim();
            const desc = modal.querySelector("#hw-desc").value.trim();
            if (!title) return;
            const current = readJSON(HW_KEY, []);
            current.unshift({
              id: "hw_" + Date.now().toString(36),
              title,
              subject,
              desc,
              author: me.name,
              createdAt: new Date().toLocaleString("tr-TR"),
              doneBy: [],
            });
            writeJSON(HW_KEY, current);
            addLog("Ödev Verildi", `${title} (${subject || "Genel"})`);
            render();
          };
        }
        modal.querySelectorAll("[data-hw-toggle]").forEach((btn) => {
          btn.onclick = () => {
            const id = btn.getAttribute("data-hw-toggle");
            const current = readJSON(HW_KEY, []);
            const item = current.find((x) => x.id === id);
            if (!item) return;
            item.doneBy = item.doneBy || [];
            const idx = item.doneBy.indexOf(me.id);
            if (idx >= 0) {
              item.doneBy.splice(idx, 1);
            } else {
              item.doneBy.push(me.id);
              addLog("Ödev Tamamlandı", `${item.title}`);
            }
            writeJSON(HW_KEY, current);
            render();
          };
        });
      }
      render();
    });
  }

  // 3. Admin Logları Modal
  function openLogsModal() {
    const me = getMe();
    if (!me || me.role !== "admin") return;
    openModal((modal) => {
      const logs = readJSON(LOGS_KEY, []);
      modal.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <h2>Admin Güvenlik & İşlem Logları</h2>
          <button class="eduvia-ext-btn secondary" id="log-close">Kapat</button>
        </div>
        ${
          logs.length === 0
            ? `<div style="opacity:0.65;font-size:13px;">Henüz kayıtlı log yok.</div>`
            : logs
                .map(
                  (l) => `
                  <div class="eduvia-card" style="font-size:12px;">
                    <div style="display:flex;justify-content:space-between;">
                      <strong>${l.action}</strong>
                      <span style="opacity:0.6;">${l.time}</span>
                    </div>
                    <div style="opacity:0.8;margin-top:3px;">${l.user} (${l.role}) · Okul: ${l.school}</div>
                    ${l.detail ? `<div style="opacity:0.6;margin-top:2px;">${l.detail}</div>` : ""}
                  </div>
                `
                )
                .join("")
        }
      `;
      modal.querySelector("#log-close").onclick = closeModal;
    });
  }

  // 4. PDF Kitaplar (Sadece Admin Yükler, Herkes Uygulama İçinden Açar)
  function openPdfsModal() {
    const me = getMe();
    if (!me) return;
    const isAdmin = me.role === "admin";
    openModal((modal) => {
      function render(activePdfUrl, activePdfTitle) {
        const pdfs = readJSON(PDFS_KEY, []);
        modal.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
            <h2>PDF Kitaplar</h2>
            <button class="eduvia-ext-btn secondary" id="pdf-close">Kapat</button>
          </div>
          ${
            isAdmin
              ? `<div class="eduvia-card" style="margin-bottom:12px;">
                  <div style="font-weight:600;margin-bottom:6px;font-size:13px;">PDF Ekle (Sadece Admin)</div>
                  <input class="eduvia-input" id="pdf-title" placeholder="Kitap / PDF Adı" />
                  <input class="eduvia-input" id="pdf-url" placeholder="PDF Bağlantısı (https://...)" />
                  <button class="eduvia-ext-btn" id="pdf-add">Kitabı Ekle</button>
                </div>`
              : `<div style="font-size:12px;opacity:0.65;margin-bottom:10px;">PDF yükleme yetkisi yalnızca Admin'e aittir.</div>`
          }
          ${
            activePdfUrl
              ? `<div class="eduvia-card" style="margin-bottom:12px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                    <strong>${activePdfTitle}</strong>
                    <button class="eduvia-ext-btn secondary" id="pdf-back">Listeye Dön</button>
                  </div>
                  <iframe src="${activePdfUrl}" style="width:100%;height:55vh;border:none;border-radius:8px;background:#fff;"></iframe>
                </div>`
              : pdfs.length === 0
              ? `<div style="opacity:0.65;font-size:13px;">Henüz eklenmiş PDF kitap yok.</div>`
              : pdfs
                  .map(
                    (p) => `
                    <div class="eduvia-card" style="display:flex;justify-content:space-between;align-items:center;">
                      <div>
                        <div style="font-weight:600;font-size:14px;">${p.title}</div>
                        <div style="font-size:11px;opacity:0.6;">Ekleyen: ${p.author}</div>
                      </div>
                      <button class="eduvia-ext-btn" data-open-pdf="${p.id}">Aç</button>
                    </div>
                  `
                  )
                  .join("")
          }
        `;
        modal.querySelector("#pdf-close").onclick = closeModal;
        const backBtn = modal.querySelector("#pdf-back");
        if (backBtn) backBtn.onclick = () => render(null, null);

        if (isAdmin && modal.querySelector("#pdf-add")) {
          modal.querySelector("#pdf-add").onclick = () => {
            const title = modal.querySelector("#pdf-title").value.trim();
            const url = modal.querySelector("#pdf-url").value.trim();
            if (!title || !url) return;
            const current = readJSON(PDFS_KEY, []);
            current.unshift({
              id: "pdf_" + Date.now().toString(36),
              title,
              url,
              author: me.name,
            });
            writeJSON(PDFS_KEY, current);
            addLog("PDF Eklendi", title);
            render(null, null);
          };
        }

        modal.querySelectorAll("[data-open-pdf]").forEach((btn) => {
          btn.onclick = () => {
            const id = btn.getAttribute("data-open-pdf");
            const item = readJSON(PDFS_KEY, []).find((x) => x.id === id);
            if (item) render(item.url, item.title);
          };
        });
      }
      render(null, null);
    });
  }

  let deferredInstallPrompt = null;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    renderFloatingBar();
  });

  function handleInstallClick() {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      deferredInstallPrompt.userChoice.finally(() => {
        deferredInstallPrompt = null;
        renderFloatingBar();
      });
      return;
    }
    openModal((modal) => {
      modal.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <h2>Uygulamayı İndir / Kur</h2>
          <button class="eduvia-ext-btn secondary" id="inst-close">Kapat</button>
        </div>
        <div class="eduvia-card" style="font-size:13px;line-height:1.6;">
          <div><strong>Bilgisayar (Chrome / Edge):</strong> Sağ üstte adres çubuğundaki <em>"Yükle"</em> simgesine veya <strong>⋮ → Kaydet ve paylaş → EDUVİA'yı yükle</strong> menüsüne tıklayın.</div>
          <div style="margin-top:8px;"><strong>Android (Chrome):</strong> Sağ üstte <strong>⋮ → Uygulamayı yükle / Ana ekrana ekle</strong> seçeneğine dokunun.</div>
          <div style="margin-top:8px;"><strong>iPhone / iPad (Safari):</strong> Alt menüden <strong>Paylaş</strong> simgesine dokunup <strong>Ana Ekrana Ekle</strong>'yi seçin.</div>
        </div>
      `;
      modal.querySelector("#inst-close").onclick = closeModal;
    });
  }

  function renderFloatingBar() {
    let bar = document.getElementById("eduvia-ext-bar");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "eduvia-ext-bar";
      document.body.appendChild(bar);
    }
    const me = getMe();
    if (!me) {
      bar.innerHTML = `
        <button class="eduvia-ext-btn" id="btn-open-reg">Öğrenci Hesabı Oluştur</button>
        <button class="eduvia-ext-btn secondary" id="btn-install-app">Uygulamayı İndir</button>
      `;
      bar.querySelector("#btn-open-reg").onclick = openRegisterModal;
      bar.querySelector("#btn-install-app").onclick = handleInstallClick;
      return;
    }

    bar.innerHTML = `
      <button class="eduvia-ext-btn" id="btn-open-hw">Ödevler & Etkinlikler</button>
      <button class="eduvia-ext-btn secondary" id="btn-open-pdfs">PDF Kitaplar</button>
      ${me.role === "admin" ? `<button class="eduvia-ext-btn secondary" id="btn-open-logs">Admin Logları</button>` : ""}
      <button class="eduvia-ext-btn secondary" id="btn-install-app">Uygulamayı İndir</button>
    `;
    bar.querySelector("#btn-open-hw").onclick = openHomeworkModal;
    bar.querySelector("#btn-open-pdfs").onclick = openPdfsModal;
    const logsBtn = bar.querySelector("#btn-open-logs");
    if (logsBtn) logsBtn.onclick = openLogsModal;
    bar.querySelector("#btn-install-app").onclick = handleInstallClick;
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", renderFloatingBar);
  } else {
    renderFloatingBar();
  }
})();
