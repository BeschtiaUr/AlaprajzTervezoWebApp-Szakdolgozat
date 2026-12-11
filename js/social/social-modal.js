// Megosztott tervek figyelése, megosztás modál és közös terv megnyitása
Object.assign(SocialManager, {
    // Közös munkák (velünk megosztott tervek) valós idejű figyelése
    subscribeSharedPlans(myUid) {
        if (this._unsubSharedPlans) this._unsubSharedPlans();

        this._unsubSharedPlans = db.collection('floorplans')
            .where('sharedWith', 'array-contains', myUid)
            .onSnapshot(
                (querySnap) => {
                    const list = [];
                    querySnap.forEach(doc => {
                        const data = doc.data();
                        if (!data || data.isDeleted === true) return;
                        list.push({ id: doc.id, ...data });
                    });
                    list.sort((a, b) => {
                        const tA = a.updatedAt && typeof a.updatedAt.toMillis === 'function' ? a.updatedAt.toMillis() : 0;
                        const tB = b.updatedAt && typeof b.updatedAt.toMillis === 'function' ? b.updatedAt.toMillis() : 0;
                        return tB - tA;
                    });
                    this.setSocialState({ sharedPlans: list });
                    this.updateNavBadges();
                    this.renderSharedPlans();
                },
                (err) => {
                    console.warn('Megosztott tervek figyelési hiba:', err);
                }
            );
    },

    // Projekt megosztás modál (saját tervek -> megosztás)
    openShareModal(planId) {
        const plan = (typeof cachedUserPlans !== 'undefined')
            ? cachedUserPlans.find(p => p.id === planId)
            : null;
        if (!plan) return;

        this._activeSharePlanId = planId;
        const modal = document.getElementById('sharePlanModal');
        const titleEl = document.getElementById('shareModalPlanName');
        const fbEl = document.getElementById('shareModalFeedback');
        if (fbEl) fbEl.style.display = 'none';
        if (titleEl) titleEl.innerText = plan.planName || 'Mentett terv';
        if (modal) modal.style.display = 'flex';

        this.renderShareModalContent();
    },

    closeShareModal() {
        this._activeSharePlanId = null;
        const modal = document.getElementById('sharePlanModal');
        if (modal) modal.style.display = 'none';
    },

    showShareModalFeedback(msg, isError = false) {
        const el = document.getElementById('shareModalFeedback');
        if (!el) return;
        el.innerText = msg;
        el.className = `share-modal-feedback ${isError ? 'error' : 'success'}`;
        el.style.display = 'block';
        if (this._shareFeedbackTimer) clearTimeout(this._shareFeedbackTimer);
        this._shareFeedbackTimer = setTimeout(() => {
            el.style.display = 'none';
        }, 3500);
    },

    renderShareModalContent() {
        const planId = this._activeSharePlanId;
        if (!planId) return;

        const plan = (typeof cachedUserPlans !== 'undefined')
            ? cachedUserPlans.find(p => p.id === planId)
            : null;
        if (!plan) {
            this.closeShareModal();
            return;
        }

        const sharedWith = Array.isArray(plan.sharedWith) ? plan.sharedWith : [];
        const sharedWithInfo = (plan.sharedWithInfo && typeof plan.sharedWithInfo === 'object') ? plan.sharedWithInfo : {};
        const friends = this.getState().friends || [];

        const friendsListEl = document.getElementById('shareFriendsList');
        if (friendsListEl) {
            if (friends.length === 0) {
                friendsListEl.innerHTML = `
                    <div class="lobby-participant-item" style="justify-content: space-between;">
                        <p class="lobby-empty-note">Még nincsenek elfogadott ismerőseid. Jelölj be valakit e-mail cím alapján az Ismerősök fülön!</p>
                        <button type="button" id="goToFriendsFromShareBtn" class="card-btn primary share-action-btn">Ismerősök</button>
                    </div>`;
                const goBtn = document.getElementById('goToFriendsFromShareBtn');
                if (goBtn) {
                    goBtn.onclick = () => {
                        this.closeShareModal();
                        const friendsNav = document.querySelector('.dash-nav-btn[data-tab="friends"]');
                        if (friendsNav) friendsNav.click();
                    };
                }
            } else {
                friendsListEl.innerHTML = '';
                friends.forEach(friend => {
                    const isShared = sharedWith.includes(friend.uid);
                    const presence = this.getFriendPresenceInfo(friend.uid);
                    const liveProfile = (this.getState().friendPresence || {})[friend.uid];
                    const name = (liveProfile && liveProfile.displayName) || friend.name;
                    const color = (liveProfile && liveProfile.color) || friend.color;

                    const row = document.createElement('div');
                    row.className = 'lobby-participant-item';
                    row.innerHTML = `
                        <span class="lobby-avatar-pill" style="background-color: ${color};">${this.escapeHtml(this.getInitials(name))}</span>
                        <div class="lobby-participant-meta">
                            <strong>${this.escapeHtml(name)}</strong>
                            <small>${this.escapeHtml(friend.email)} · ${this.escapeHtml(presence.label)}</small>
                        </div>
                    `;

                    const actionBtn = document.createElement('button');
                    actionBtn.type = 'button';
                    actionBtn.className = isShared ? 'card-btn danger share-action-btn' : 'card-btn primary share-action-btn';
                    actionBtn.innerText = isShared ? 'Megosztva (Visszavon)' : 'Meghívás';
                    actionBtn.onclick = () => {
                        if (isShared) {
                            this.revokeShare(planId, friend.uid, name);
                        } else {
                            this.sharePlanWithFriend(planId, { ...friend, name, color });
                        }
                    };

                    row.appendChild(actionBtn);
                    friendsListEl.appendChild(row);
                });
            }
        }

        const currentBox = document.getElementById('shareCurrentMembersBox');
        const currentCount = document.getElementById('shareCurrentCount');
        const currentList = document.getElementById('shareCurrentMembersList');
        if (currentBox && currentCount && currentList) {
            currentCount.innerText = sharedWith.length;
            if (sharedWith.length === 0) {
                currentBox.style.display = 'none';
                currentList.innerHTML = '';
            } else {
                currentBox.style.display = 'flex';
                currentList.innerHTML = '';
                sharedWith.forEach(uid => {
                    const info = sharedWithInfo[uid] || {};
                    const friendMatch = friends.find(f => f.uid === uid);
                    const name = (friendMatch && friendMatch.name) || info.name || 'Meghívott munkatárs';
                    const email = (friendMatch && friendMatch.email) || info.email || '';
                    const color = (friendMatch && friendMatch.color) || info.color || this.getColorForUid(uid);

                    const row = document.createElement('div');
                    row.className = 'lobby-participant-item';
                    row.innerHTML = `
                        <span class="lobby-avatar-pill" style="background-color: ${color};">${this.escapeHtml(this.getInitials(name))}</span>
                        <div class="lobby-participant-meta">
                            <strong>${this.escapeHtml(name)}</strong>
                            <small>${email ? this.escapeHtml(email) + ' · ' : ''}Szerkesztési jogosultság</small>
                        </div>
                    `;

                    const removeBtn = document.createElement('button');
                    removeBtn.type = 'button';
                    removeBtn.className = 'card-btn danger share-action-btn';
                    removeBtn.innerText = 'Eltávolítás';
                    removeBtn.onclick = () => this.revokeShare(planId, uid, name);

                    row.appendChild(removeBtn);
                    currentList.appendChild(row);
                });
            }
        }
    },

    async sharePlanWithFriend(planId, friend) {
        if (!planId || !friend || !friend.uid || typeof db === 'undefined') return;
        const plan = (typeof cachedUserPlans !== 'undefined')
            ? cachedUserPlans.find(p => p.id === planId)
            : null;
        if (!plan) return;

        const prevShared = Array.isArray(plan.sharedWith) ? [...plan.sharedWith] : [];
        if (prevShared.includes(friend.uid)) return;
        if (prevShared.length >= 30) {
            this.showShareModalFeedback('Legfeljebb 30 munkatárssal osztható meg egy terv.', true);
            return;
        }

        const nextShared = [...prevShared, friend.uid];
        const nextInfo = {
            ...(plan.sharedWithInfo && typeof plan.sharedWithInfo === 'object' ? plan.sharedWithInfo : {}),
            [friend.uid]: {
                name: (friend.name || 'Munkatárs').slice(0, 80),
                email: (friend.email || '').slice(0, 120),
                color: friend.color || this.getColorForUid(friend.uid),
                sharedAtMs: Date.now()
            }
        };

        try {
            const ownerName = this.getMyDisplayName();
            const updatePayload = {
                ownerName,
                sharedWith: nextShared,
                sharedWithInfo: nextInfo
            };

            let staleLobbyId = null;
            let staleLobbyHostUid = null;
            const planSnap = await db.collection('floorplans').doc(planId).get().catch(() => null);
            const currentActiveLobbyId = (planSnap && planSnap.exists)
                ? planSnap.data().activeLobbyId
                : plan.activeLobbyId;

            if (currentActiveLobbyId && window.RealtimeManager && typeof RealtimeManager.checkLobbyJoinableForPlan === 'function') {
                const check = await RealtimeManager.checkLobbyJoinableForPlan(currentActiveLobbyId, { id: planId });
                if (!check.joinable) {
                    updatePayload.activeLobbyId = null;
                    staleLobbyId = currentActiveLobbyId;
                    staleLobbyHostUid = (check.lobbyData && check.lobbyData.status === 'active') ? check.lobbyData.hostUid : null;
                }
            }

            await db.collection('floorplans').doc(planId).update(updatePayload);

            plan.ownerName = ownerName;
            plan.sharedWith = nextShared;
            plan.sharedWithInfo = nextInfo;
            if ('activeLobbyId' in updatePayload) plan.activeLobbyId = null;

            if (staleLobbyId && staleLobbyHostUid === this.getMyUid()) {
                db.collection('lobbies').doc(staleLobbyId).update({
                    status: 'closed',
                    updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                }).catch(() => {});
            }

            if (typeof renderPlanLists === 'function') renderPlanLists();
            this.renderShareModalContent();
            this.showShareModalFeedback(`Terv megosztva: ${friend.name}`);
            if (window.RealtimeManager) {
                RealtimeManager.showToast(`„${plan.planName || 'Terv'}” megosztva ${friend.name} részére.`);
            }
        } catch (err) {
            console.error('Projekt megosztási hiba:', err);
            this.showShareModalFeedback('Nem sikerült megosztani a tervet.', true);
        }
    },

    async revokeShare(planId, targetUid, displayName) {
        if (!planId || !targetUid || typeof db === 'undefined') return;
        const plan = (typeof cachedUserPlans !== 'undefined')
            ? cachedUserPlans.find(p => p.id === planId)
            : null;
        if (!plan) return;

        const nextShared = (Array.isArray(plan.sharedWith) ? plan.sharedWith : []).filter(id => id !== targetUid);
        const nextInfo = { ...(plan.sharedWithInfo && typeof plan.sharedWithInfo === 'object' ? plan.sharedWithInfo : {}) };
        delete nextInfo[targetUid];

        try {
            await db.collection('floorplans').doc(planId).update({
                sharedWith: nextShared,
                sharedWithInfo: nextInfo
            });

            plan.sharedWith = nextShared;
            plan.sharedWithInfo = nextInfo;

            if (typeof renderPlanLists === 'function') renderPlanLists();
            this.renderShareModalContent();
            this.showShareModalFeedback(`Hozzáférés visszavonva: ${displayName || 'Munkatárs'}`);
        } catch (err) {
            console.error('Megosztás visszavonási hiba:', err);
            this.showShareModalFeedback('Nem sikerült visszavonni a hozzáférést.', true);
        }
    },

    async leaveSharedPlan(plan) {
        const myUid = this.getMyUid();
        if (!plan || !plan.id || !myUid || typeof db === 'undefined') return;
        if (!confirm(`Biztosan eltávolítod a(z) „${plan.planName || 'Névtelen terv'}” közös munkát a listádból?`)) {
            return;
        }

        const nextShared = (Array.isArray(plan.sharedWith) ? plan.sharedWith : []).filter(id => id !== myUid);
        const nextInfo = { ...(plan.sharedWithInfo && typeof plan.sharedWithInfo === 'object' ? plan.sharedWithInfo : {}) };
        delete nextInfo[myUid];

        try {
            await db.collection('floorplans').doc(plan.id).update({
                sharedWith: nextShared,
                sharedWithInfo: nextInfo,
                updatedAt: firebase.firestore.FieldValue.serverTimestamp()
            });
            if (window.RealtimeManager) {
                RealtimeManager.showToast('Kiléptél a megosztott tervből.');
            }
        } catch (err) {
            console.error('Kilépés a közös tervből hiba:', err);
            alert('Nem sikerült kilépni a megosztott tervből.');
        }
    },

    // Közös / megosztott terv megnyitása és automatikus élő lobbi csatlakozás
    applyPlanDocumentToEditor(planId, data, options = {}) {
        AppStore._isLoadingPlan = true;
        let loadToken = 0;
        try {
            AppStore.resetEditorSession();
            loadToken = AppStore._loadSeq;
            currentPlanId = planId;
            currentPlanOwnerUid = data.userId || null;
            currentPlanName = data.planName || 'Közös terv';
            wallHeight = data.wallHeight || 135;

            if (typeof syncWallHeightUI === 'function') syncWallHeightUI();

            if (data.floorPlans && Array.isArray(data.floorPlans) && data.floorPlans.length > 0) {
                floorPlans = JSON.parse(JSON.stringify(data.floorPlans));
                currentFloor = Math.max(0, Math.min(floorPlans.length - 1, data.currentFloor || 0));
            } else {
                floorPlans = [{
                    nodes: data.nodes || [],
                    walls: data.walls || [],
                    windows: data.windows || [],
                    doors: data.doors || [],
                    furnitures: data.furnitures || [],
                    floorPattern: 'smooth',
                    historyStack: []
                }];
                currentFloor = 0;
            }

            const active = floorPlans[currentFloor] || floorPlans[0];
            if (active.nodes) nodes.push(...JSON.parse(JSON.stringify(active.nodes)));
            if (active.walls) walls.push(...JSON.parse(JSON.stringify(active.walls)));
            if (active.windows) windows.push(...JSON.parse(JSON.stringify(active.windows)));
            if (active.doors) doors.push(...JSON.parse(JSON.stringify(active.doors)));
            if (active.furnitures) furnitures.push(...JSON.parse(JSON.stringify(active.furnitures)));

            const hasContent = floorPlans.some(f => (f && f.walls && f.walls.length > 0) || (f && f.furnitures && f.furnitures.length > 0));
            AppStore._lastKnownNonEmptyPlanId = (hasContent && planId) ? planId : null;

            bgImage = null;
            bgOpacity = data.bgOpacity !== undefined ? data.bgOpacity : 1.0;
            const opacitySlider = document.getElementById('opacitySlider');
            const opacityDisplay = document.getElementById('opacityDisplay');
            if (opacitySlider) opacitySlider.value = bgOpacity;
            if (opacityDisplay) opacityDisplay.innerText = bgOpacity.toFixed(2);

            if (data.bgImageData) {
                const img = new Image();
                img.onload = () => {
                    if (loadToken !== AppStore._loadSeq) return;
                    bgImage = img;
                    if (typeof draw === 'function') draw();
                };
                img.src = data.bgImageData;
            }
        } finally {
            AppStore._isLoadingPlan = false;
        }

        if (typeof switchScreen === 'function') switchScreen('editor');
        if (options.fromLocalCache) {
            AppStore.state.project.isCloudSynced = false;
            AppStore.updateCacheStatusUI(`Helyi verzió visszaállítva (${options.savedAtTime || 'helyi'})`, false);
        } else {
            AppStore.state.project.isCloudSynced = true;
            AppStore.updateCacheStatusUI('Közös terv betöltve', true);
        }
        if (window.Viewer3D) Viewer3D.needsInitialFocus = true;
        if (typeof updateFloorIndicator === 'function') updateFloorIndicator();
        if (typeof updateFloorPatternUI === 'function') updateFloorPatternUI();
        if (typeof center2DViewOnPlan === 'function') center2DViewOnPlan();
        else if (typeof draw === 'function') draw();
        if (typeof updateDataBar === 'function') updateDataBar();
        if (typeof notify3DSceneChanged === 'function') notify3DSceneChanged(true);
    },

    async openCollaborativePlan(plan, isOwner = false) {
        if (!plan || !plan.id || typeof db === 'undefined') return;
        const openToken = ++AppStore._loadSeq;

        try {
            const freshSnap = await db.collection('floorplans').doc(plan.id).get();
            if (openToken !== AppStore._loadSeq) return;
            if (!freshSnap.exists) {
                if (window.RealtimeManager) RealtimeManager.showToast('Ez a terv már nem érhető el.');
                return;
            }
            const freshData = { id: freshSnap.id, ...freshSnap.data() };
            if (freshData.isDeleted === true) {
                if (window.RealtimeManager) RealtimeManager.showToast('A tulajdonos törölte ezt a tervet.');
                return;
            }

            // Csak akkor csatlakozunk, ha a lobbi él és van benne más online szerkesztő
            if (freshData.activeLobbyId && window.RealtimeManager) {
                const check = await RealtimeManager.checkLobbyJoinableForPlan(freshData.activeLobbyId, freshData);
                if (openToken !== AppStore._loadSeq) return;
                if (check.joinable) {
                    const joined = await RealtimeManager.joinLobby(freshData.activeLobbyId, {
                        linkedPlanId: freshData.id,
                        linkedPlanOwnerUid: freshData.userId
                    });
                    if (joined) return;
                } else {
                    db.collection('floorplans').doc(freshData.id).update({
                        activeLobbyId: null
                    }).catch(() => {});
                    if (check.lobbyData && check.lobbyData.status === 'active' && check.lobbyData.hostUid === this.getMyUid()) {
                        db.collection('lobbies').doc(freshData.activeLobbyId).update({
                            status: 'closed',
                            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                        }).catch(() => {});
                    }
                }
            }

            // Ellenőrizzük, van-e frissebb, felhőbe még nem mentett helyi verzió ehhez a tervhez
            let dataToLoad = freshData;
            let fromLocalCache = false;
            const cached = window.AppStore ? AppStore.getLocalCache() : null;
            const cloudMs = (freshData.updatedAt && typeof freshData.updatedAt.toMillis === 'function') ? freshData.updatedAt.toMillis() : 0;
            const uid = this.getMyUid();
            const hasNewerLocal = !!(
                cached &&
                cached.currentPlanId === freshData.id &&
                (!cached.userId || !uid || cached.userId === uid) &&
                cached.isCloudSynced === false &&
                Array.isArray(cached.floorPlans) &&
                cached.savedAt > cloudMs + 2000 &&
                cached.floorPlans.some(f => (f && f.walls && f.walls.length > 0) || (f && f.furnitures && f.furnitures.length > 0))
            );
            if (hasNewerLocal) {
                const restoreLocal = confirm(
                    `Ehhez a tervhez („${freshData.planName || 'Közös terv'}”) létezik egy frissebb, felhőbe még nem mentett helyi mentés (${cached.savedAtTime || 'helyi'}).\n\n` +
                    `OK = Frissebb helyi munka visszaállítása\nMégse = Korábbi felhőbeli verzió betöltése`
                );
                if (restoreLocal) {
                    dataToLoad = {
                        ...freshData,
                        floorPlans: cached.floorPlans,
                        currentFloor: cached.currentFloor || 0,
                        wallHeight: cached.wallHeight || freshData.wallHeight || 135
                    };
                    fromLocalCache = true;
                }
            }

            this.applyPlanDocumentToEditor(freshData.id, dataToLoad, {
                fromLocalCache,
                savedAtTime: cached ? cached.savedAtTime : ''
            });

            if (window.RealtimeManager) {
                const newLobbyId = await RealtimeManager.createLobby({
                    linkedPlanId: freshData.id,
                    silentToast: true
                });
                if (newLobbyId) {
                    RealtimeManager.showToast(
                        isOwner
                            ? `Megosztott terv megnyitva – élő közös lobbi aktív (${newLobbyId})`
                            : `Csatlakoztál a közös tervhez – élő munkamenet elindítva (${newLobbyId})`
                    );
                }
            }
        } catch (err) {
            console.error('Közös terv megnyitási hiba:', err);
            if (window.RealtimeManager) {
                RealtimeManager.showToast('Nem sikerült megnyitni a megosztott tervet.');
            }
        }
    }
});
