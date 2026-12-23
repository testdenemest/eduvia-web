/**
 * EDUVİA Real-Time Firestore Sync Bridge
 * - Admin paneli değişikliklerini (kullanıcılar, roller vb.) ve kullanıcı verilerini
 *   tüm PC ve mobil cihazlar arasında gerçek zamanlı eşitler.
 * - Cihaza özel anahtarlar ("me", UI sekme/görünüm durumları) yerel kalır.
 */
(async function initEduviaSync() {
  const config = window.__EDUVIA_FIREBASE_CONFIG__;
  if (!config || !config.apiKey || !config.projectId) {
    console.info("[EDUVİA Sync] Firebase config bulunamadı; yerel mod aktif.");
    return;
  }

  // Cihaza özel kalması gereken anahtarlar
  const LOCAL_ONLY_KEYS = new Set(["me"]);
  const LOCAL_ONLY_SUFFIXES = ["tabs", "active", "hidden", "folded", "narrow"];
  const COLLECTION = "eduvia_sync";

  function shouldSyncKey(key) {
    if (!key || typeof key !== "string") return false;
    if (LOCAL_ONLY_KEYS.has(key)) return false;
    for (const suffix of LOCAL_ONLY_SUFFIXES) {
      if (key.endsWith(suffix)) return false;
    }
    return /^[a-zA-Z0-9_:-]{1,120}$/.test(key);
  }

  try {
    const { initializeApp } = await import(
      "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js"
    );
    const {
      getFirestore,
      collection,
      doc,
      setDoc,
      deleteDoc,
      onSnapshot,
      serverTimestamp,
    } = await import(
      "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js"
    );

    const app = initializeApp(config);
    const db = getFirestore(app);
    const syncCol = collection(db, COLLECTION);

    const origSetItem = Storage.prototype.setItem;
    const origRemoveItem = Storage.prototype.removeItem;
    let applyingRemote = false;

    // Uzak cihazlardan gelen değişiklikleri anında localStorage + React'a uygula
    onSnapshot(syncCol, (snapshot) => {
      applyingRemote = true;
      try {
        snapshot.docChanges().forEach((change) => {
          const key = change.doc.id;
          if (!shouldSyncKey(key)) return;

          if (change.type === "removed") {
            if (localStorage.getItem(key) !== null) {
              origRemoveItem.call(localStorage, key);
              window.dispatchEvent(new StorageEvent("storage", { key }));
            }
          } else {
            const data = change.doc.data();
            if (data && typeof data.value === "string") {
              if (localStorage.getItem(key) !== data.value) {
                origSetItem.call(localStorage, key, data.value);
                window.dispatchEvent(new StorageEvent("storage", { key }));
              }
            }
          }
        });
      } finally {
        applyingRemote = false;
      }
    });

    // Bu cihazda yapılan değişiklikleri anında Firestore'a yaz
    Storage.prototype.setItem = function (key, value) {
      origSetItem.call(this, key, value);
      if (this === localStorage && !applyingRemote && shouldSyncKey(key)) {
        const strVal = String(value);
        if (strVal.length <= 900000) {
          setDoc(doc(db, COLLECTION, key), {
            value: strVal,
            updatedAt: serverTimestamp(),
          }).catch((err) => console.warn("[EDUVİA Sync] Yazma hatası:", err));
        }
      }
    };

    Storage.prototype.removeItem = function (key) {
      origRemoveItem.call(this, key);
      if (this === localStorage && !applyingRemote && shouldSyncKey(key)) {
        deleteDoc(doc(db, COLLECTION, key)).catch((err) =>
          console.warn("[EDUVİA Sync] Silme hatası:", err)
        );
      }
    };

    console.info("[EDUVİA Sync] Firestore gerçek zamanlı eşitleme aktif.");
  } catch (err) {
    console.warn("[EDUVİA Sync] Başlatılamadı, yerel modda devam ediliyor:", err);
  }
})();
