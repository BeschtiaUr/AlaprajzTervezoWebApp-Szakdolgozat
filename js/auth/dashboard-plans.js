// Főmenü tervlista, lomtár kezelés és beépített sablonok

// Tervek lekérdezése és renderelése (+ 30 napos lomtár lejárat kezelése)
function getTrashAgeDays(plan) {
    const refTs = plan.deletedAt || plan.updatedAt;
    if (!refTs || typeof refTs.toMillis !== 'function') return 0;
    const diffMs = Math.max(0, Date.now() - refTs.toMillis());
    return Math.floor(diffMs / (24 * 60 * 60 * 1000));
}

function fetchUserPlans(userId) {
    const plansList = document.getElementById('saved-plans-list');
    if (plansList) plansList.innerHTML = '<p class="empty-state-text">Tervek betöltése a felhőből...</p>';

    db.collection("floorplans").where("userId", "==", userId).get()
        .then((querySnapshot) => {
            cachedUserPlans = [];
            const expiredTrashIds = [];
            querySnapshot.forEach((doc) => {
                const plan = { id: doc.id, ...doc.data() };
                if (plan.isDeleted === true && getTrashAgeDays(plan) >= TRASH_RETENTION_DAYS) {
                    expiredTrashIds.push(plan.id);
                    return;
                }
                cachedUserPlans.push(plan);
            });

            if (expiredTrashIds.length > 0) {
                expiredTrashIds.forEach(id => {
                    db.collection("floorplans").doc(id).delete().catch(() => {});
                });
            }

            cachedUserPlans.sort((a, b) => {
                const tA = a.updatedAt ? a.updatedAt.toMillis() : 0;
                const tB = b.updatedAt ? b.updatedAt.toMillis() : 0;
                return tB - tA;
            });
            renderPlanLists();
        })
        .catch((error) => console.error("Hiba a tervek betöltésekor:", error));
}

function renderPlanLists() {
    const myPlansContainer = document.getElementById('saved-plans-list');
    const trashContainer = document.getElementById('trash-plans-list');
    const query = AppStore.state.navigation.searchQuery || "";

    const activePlans = cachedUserPlans.filter(p => !p.isDeleted);
    const trashedPlans = cachedUserPlans.filter(p => p.isDeleted === true);

    const myBadge = document.getElementById('myPlansCountBadge');
    const trashBadge = document.getElementById('trashCountBadge');
    if (myBadge) myBadge.innerText = activePlans.length;
    if (trashBadge) trashBadge.innerText = trashedPlans.length;

    if (myPlansContainer) {
        myPlansContainer.innerHTML = '';
        const filteredActive = activePlans.filter(p => (p.planName || 'Névtelen terv').toLowerCase().includes(query));

        if (filteredActive.length === 0) {
            myPlansContainer.innerHTML = `
                <div class="empty-card">
                    <p>Még nincs megjeleníthető saját terved.</p>
                    <small>Kattints a „+ Új üres terv indítása” gombra, vagy válassz a Sablonok közül!</small>
                </div>`;
        } else {
            filteredActive.forEach(plan => {
                myPlansContainer.appendChild(createPlanCard(plan, false));
            });
        }
    }

    if (trashContainer) {
        trashContainer.innerHTML = '';
        const filteredTrash = trashedPlans.filter(p => (p.planName || 'Névtelen terv').toLowerCase().includes(query));

        if (filteredTrash.length === 0) {
            trashContainer.innerHTML = `
                <div class="empty-card">
                    <p>A lomtár jelenleg üres.</p>
                </div>`;
        } else {
            filteredTrash.forEach(plan => {
                trashContainer.appendChild(createPlanCard(plan, true));
            });
        }
    }
}

function renderMiniFloorplanSvg(floors) {
    const f0 = Array.isArray(floors)
        ? floors.find(fl => fl && Array.isArray(fl.walls) && fl.walls.length > 0 && Array.isArray(fl.nodes))
        : null;
    if (!f0) {
        return '<span class="preview-empty-label">Üres alaprajz</span>';
    }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    f0.walls.forEach(w => {
        const n1 = f0.nodes[w.startNode];
        const n2 = f0.nodes[w.endNode];
        if (!n1 || !n2) return;
        if (n1.x < minX) minX = n1.x;
        if (n1.x > maxX) maxX = n1.x;
        if (n1.y < minY) minY = n1.y;
        if (n1.y > maxY) maxY = n1.y;
        if (n2.x < minX) minX = n2.x;
        if (n2.x > maxX) maxX = n2.x;
        if (n2.y < minY) minY = n2.y;
        if (n2.y > maxY) maxY = n2.y;
    });
    if (!Number.isFinite(minX)) {
        return '<span class="preview-empty-label">Alaprajz</span>';
    }
    const pad = 40;
    const spanX = Math.max(80, maxX - minX);
    const spanY = Math.max(80, maxY - minY);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const vbX = cx - spanX / 2 - pad;
    const vbY = cy - spanY / 2 - pad;
    const vbW = spanX + pad * 2;
    const vbH = spanY + pad * 2;
    const lines = f0.walls.map(w => {
        const n1 = f0.nodes[w.startNode];
        const n2 = f0.nodes[w.endNode];
        if (!n1 || !n2) return '';
        const sw = Math.max(8, Math.min(26, w.thickness || 18));
        return `<line x1="${n1.x}" y1="${n1.y}" x2="${n2.x}" y2="${n2.y}" stroke="#2f4154" stroke-width="${sw}" stroke-linecap="round" />`;
    }).join('');

    return `<svg class="mini-plan-svg" viewBox="${vbX} ${vbY} ${vbW} ${vbH}" preserveAspectRatio="xMidYMid meet">${lines}</svg>`;
}

function createPlanCard(plan, isTrashCard) {
    const card = document.createElement('div');
    card.className = 'plan-card';

    const dateText = plan.updatedAt ? new Date(plan.updatedAt.toDate()).toLocaleDateString('hu-HU') : "Ismeretlen dátum";
    const displayName = plan.planName ? plan.planName : `Terv (${dateText})`;
    const floorCount = plan.floorPlans ? plan.floorPlans.length : 1;
    const wallCount = Array.isArray(plan.floorPlans)
        ? plan.floorPlans.reduce((sum, fl) => sum + ((fl && Array.isArray(fl.walls)) ? fl.walls.length : 0), 0)
        : 0;
    const sharedCount = (!isTrashCard && Array.isArray(plan.sharedWith)) ? plan.sharedWith.length : 0;

    let metaLine = `Módosítva: ${dateText}`;
    if (isTrashCard) {
        const ageDays = getTrashAgeDays(plan);
        const daysLeft = Math.max(1, TRASH_RETENTION_DAYS - ageDays);
        const whenStr = ageDays === 0 ? 'ma' : `${ageDays} napja`;
        metaLine = `Törölve: ${whenStr} · Még ${daysLeft} napig visszaállítható`;
    }

    card.innerHTML = `
        <div class="plan-card-preview">
            ${renderMiniFloorplanSvg(plan.floorPlans)}
            ${sharedCount > 0 ? `<span class="plan-shared-pill">Megosztva (${sharedCount})</span>` : ''}
            <span class="floor-pill">${floorCount} szint · ${wallCount} fal</span>
        </div>
        <div class="plan-card-body">
            <h3 class="plan-title"></h3>
            <input type="text" class="plan-rename-input" style="display: none;">
            <p class="plan-date"></p>
        </div>
        <div class="plan-card-actions"></div>
    `;

    const actionsDiv = card.querySelector('.plan-card-actions');
    const titleEl = card.querySelector('.plan-title');
    const renameInput = card.querySelector('.plan-rename-input');
    const dateEl = card.querySelector('.plan-date');
    if (titleEl) titleEl.textContent = displayName;
    if (renameInput) renameInput.value = displayName;
    if (dateEl) dateEl.textContent = metaLine;

    if (!isTrashCard) {
        const openBtn = document.createElement('button');
        openBtn.className = 'card-btn primary';
        openBtn.innerText = 'Szerkesztés';
        openBtn.onclick = () => {
            if (sharedCount > 0 && window.SocialManager) {
                SocialManager.openCollaborativePlan(plan, true);
            } else {
                currentPlanId = plan.id;
                currentPlanOwnerUid = plan.userId || (auth.currentUser ? auth.currentUser.uid : null);
                currentPlanName = displayName;
                loadSpecificPlan(plan.id, plan);
            }
        };

        const shareBtn = document.createElement('button');
        shareBtn.className = 'card-btn secondary';
        shareBtn.innerText = 'Megosztás';
        shareBtn.title = 'Terv megosztása ismerősökkel';
        shareBtn.onclick = () => {
            if (window.SocialManager) SocialManager.openShareModal(plan.id);
        };

        const renameBtn = document.createElement('button');
        renameBtn.className = 'card-btn secondary';
        renameBtn.innerText = 'Átnevezés';
        renameBtn.title = 'Terv átnevezése';
        let isEditing = false;

        renameBtn.onclick = () => {
            if (!isEditing) {
                isEditing = true;
                titleEl.style.display = 'none';
                renameInput.style.display = 'block';
                renameBtn.innerText = 'Mentés';
                renameInput.focus();
            } else {
                const newName = renameInput.value.trim();
                if (newName && newName !== displayName) {
                    db.collection("floorplans").doc(plan.id).update({ planName: newName })
                        .then(() => fetchUserPlans(auth.currentUser.uid));
                } else {
                    isEditing = false;
                    titleEl.style.display = 'block';
                    renameInput.style.display = 'none';
                    renameBtn.innerText = 'Átnevezés';
                }
            }
        };

        renameInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') renameBtn.click();
        });

        const trashBtn = document.createElement('button');
        trashBtn.className = 'card-btn danger';
        trashBtn.innerText = 'Törlés';
        trashBtn.title = 'Lomtárba helyezés';
        trashBtn.onclick = () => {
            db.collection("floorplans").doc(plan.id).update({
                isDeleted: true,
                deletedAt: firebase.firestore.FieldValue.serverTimestamp()
            }).then(() => fetchUserPlans(auth.currentUser.uid));
        };

        actionsDiv.appendChild(openBtn);
        actionsDiv.appendChild(shareBtn);
        actionsDiv.appendChild(renameBtn);
        actionsDiv.appendChild(trashBtn);
    } else {
        const restoreBtn = document.createElement('button');
        restoreBtn.className = 'card-btn primary';
        restoreBtn.innerText = 'Visszaállítás';
        restoreBtn.onclick = () => {
            db.collection("floorplans").doc(plan.id).update({
                isDeleted: false
            }).then(() => fetchUserPlans(auth.currentUser.uid));
        };

        const hardDeleteBtn = document.createElement('button');
        hardDeleteBtn.className = 'card-btn danger';
        hardDeleteBtn.innerText = 'Végleges törlés';
        hardDeleteBtn.onclick = () => {
            if (!AppStore.state.settings.confirmDelete || confirm("Biztosan véglegesen törlöd ezt a tervet? Ez a művelet nem vonható vissza.")) {
                db.collection("floorplans").doc(plan.id).delete()
                    .then(() => {
                        const cached = AppStore.getLocalCache();
                        if (cached && cached.currentPlanId === plan.id) {
                            AppStore.clearLocalCache();
                            if (typeof checkLocalCacheBanner === 'function') checkLocalCacheBanner();
                        }
                        fetchUserPlans(auth.currentUser.uid);
                    });
            }
        };

        actionsDiv.appendChild(restoreBtn);
        actionsDiv.appendChild(hardDeleteBtn);
    }

    return card;
}

const emptyTrashBtn = document.getElementById('emptyTrashBtn');
if (emptyTrashBtn) {
    emptyTrashBtn.addEventListener('click', () => {
        const trashed = cachedUserPlans.filter(p => p.isDeleted === true);
        if (trashed.length === 0) return;
        if (confirm(`Biztosan véglegesen törölni szeretnéd a lomtárban lévő ${trashed.length} db tervet?`)) {
            const deletedIds = trashed.map(p => p.id);
            Promise.all(trashed.map(p => db.collection("floorplans").doc(p.id).delete()))
                .then(() => {
                    const cached = AppStore.getLocalCache();
                    if (cached && deletedIds.includes(cached.currentPlanId)) {
                        AppStore.clearLocalCache();
                        if (typeof checkLocalCacheBanner === 'function') checkLocalCacheBanner();
                    }
                    fetchUserPlans(auth.currentUser.uid);
                });
        }
    });
}

// Sablonok renderelése és betöltése
function renderTemplates() {
    const container = document.getElementById('templates-list');
    if (!container) return;
    container.innerHTML = '';

    BUILTIN_TEMPLATES.forEach(tpl => {
        const card = document.createElement('div');
        card.className = 'plan-card template-card';
        card.innerHTML = `
            <div class="plan-card-preview template-preview">
                ${renderMiniFloorplanSvg(tpl.floorPlans)}
                <span class="floor-pill">${tpl.badge}</span>
            </div>
            <div class="plan-card-body">
                <h3 class="plan-title">${tpl.title}</h3>
                <p class="plan-date">${tpl.description}</p>
            </div>
            <div class="plan-card-actions">
                <button class="card-btn primary" style="width: 100%;">Használat</button>
            </div>
        `;

        card.querySelector('button').onclick = () => {
            AppStore.resetEditorSession();
            currentPlanId = null;
            currentPlanName = tpl.title;
            floorPlans = JSON.parse(JSON.stringify(tpl.floorPlans));
            currentFloor = 0;
            wallHeight = tpl.wallHeight || 135;

            const active = floorPlans[0];
            nodes.push(...JSON.parse(JSON.stringify(active.nodes || [])));
            walls.push(...JSON.parse(JSON.stringify(active.walls || [])));
            windows.push(...JSON.parse(JSON.stringify(active.windows || [])));
            doors.push(...JSON.parse(JSON.stringify(active.doors || [])));
            furnitures.push(...JSON.parse(JSON.stringify(active.furnitures || [])));

            syncWallHeightUI();
            switchScreen('editor');
            AppStore.saveToLocalCache();
            if (typeof updateFloorIndicator === 'function') updateFloorIndicator();
            if (typeof draw === 'function') draw();
            if (typeof updateDataBar === 'function') updateDataBar();
        };

        container.appendChild(card);
    });
}

// Beállítások fül logika
