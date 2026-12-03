// ============================================================================
// 12. HÉT: ISMERŐSÖK (E-MAIL BEJELÖLÉS + ONLINE JELENLÉT),
//          PROJEKT MEGOSZTÁS ÉS KÖZÖS MUNKÁK (DASHBOARD)
// ============================================================================

const SocialManager = {
    PRESENCE_HEARTBEAT_MS: 30000,
    ONLINE_THRESHOLD_MS: 95000,

    _isInitialized: false,
    _activeUid: null,
    _unsubFriendships: null,
    _unsubSharedPlans: null,
    _friendPresenceUnsubs: {},
    _presenceHeartbeatTimer: null,
    _presenceUiRefreshTimer: null,
    _activeSharePlanId: null,
    _feedbackTimer: null,
    _shareFeedbackTimer: null,

    init() {
        if (this._isInitialized) return;
        this._isInitialized = true;
        this.bindUIEvents();
    },

    getState() {
        return AppStore.state.social;
    },

    setSocialState(partial) {
        AppStore.setState('social', partial, 'ui');
    },

    getMyUid() {
        return (typeof auth !== 'undefined' && auth.currentUser) ? auth.currentUser.uid : null;
    },

    getMyEmail() {
        const user = (typeof auth !== 'undefined') ? auth.currentUser : null;
        return user && user.email ? user.email.trim().toLowerCase() : '';
    },

    getMyDisplayName() {
        const user = (typeof auth !== 'undefined') ? auth.currentUser : null;
        const raw = (AppStore.state.auth.userName || (user && (user.displayName || user.email)) || 'Felhasználó').trim();
        return (raw || 'Felhasználó').slice(0, 80);
    },

    getColorForUid(uid) {
        if (window.RealtimeManager && typeof RealtimeManager.getParticipantColor === 'function') {
            return RealtimeManager.getParticipantColor(uid);
        }
        const palette = ['#e67e22', '#3498db', '#9b59b6', '#e74c3c', '#16a085', '#f39c12', '#2980b9', '#d35400'];
        let hash = 0;
        const str = String(uid || 'u');
        for (let i = 0; i < str.length; i++) {
            hash = ((hash << 5) - hash) + str.charCodeAt(i);
            hash |= 0;
        }
        return palette[Math.abs(hash) % palette.length];
    },

    getInitials(name) {
        if (window.RealtimeManager && typeof RealtimeManager.getInitials === 'function') {
            return RealtimeManager.getInitials(name);
        }
        const clean = (name || 'U').trim();
        const parts = clean.split(/\s+/).filter(Boolean);
        if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
        return clean.slice(0, 2).toUpperCase();
    },

    escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    },

    makePairId(uid1, uid2) {
        return [String(uid1), String(uid2)].sort().join('_');
    },

    // ------------------------------------------------------------------------
    // 1. AUTH ÉLETCIKLUS, PROFIL INDEX ÉS ONLINE JELENLÉT
    // ------------------------------------------------------------------------
    async onUserAuthenticated(user) {
        this.init();
        if (!user || typeof db === 'undefined') return;

        if (this._activeUid && this._activeUid !== user.uid) {
            this.cleanupSubscriptions();
        }
        this._activeUid = user.uid;

        await this.syncMyDirectoryProfile(user, true);
        this.startPresenceHeartbeat();
        this.subscribeFriendships(user.uid);
        this.subscribeSharedPlans(user.uid);
    },

    async markOfflineBeforeSignOut() {
        const user = (typeof auth !== 'undefined') ? auth.currentUser : null;
        if (!user || typeof db === 'undefined') return;
        try {
            await this.writePresenceProfile(user, false);
        } catch (e) { /* ignore */ }
    },

    onUserSignedOut() {
        this.cleanupSubscriptions();
        this._activeUid = null;
        this._activeSharePlanId = null;
        this.closeShareModal();
        this.setSocialState({
            friends: [],
            incomingRequests: [],
            outgoingRequests: [],
            sharedPlans: [],
            friendPresence: {}
        });
        this.updateNavBadges();
    },

    async onProfileNameUpdated(newName) {
        const user = (typeof auth !== 'undefined') ? auth.currentUser : null;
        if (!user || typeof db === 'undefined') return;
        await this.syncMyDirectoryProfile(user, true, newName);
    },

    async writePresenceProfile(user, isOnline, explicitName = null) {
        if (!user || typeof db === 'undefined') return;
        const displayName = (explicitName || this.getMyDisplayName() || 'Felhasználó').trim().slice(0, 80);
        const color = this.getColorForUid(user.uid);

        await db.collection('users').doc(user.uid).set({
            uid: user.uid,
            displayName,
            color,
            isOnline: !!isOnline,
            lastSeen: firebase.firestore.FieldValue.serverTimestamp(),
            lastSeenClientMs: Date.now(),
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
    },

    async syncMyDirectoryProfile(user, isOnline = true, explicitName = null) {
        if (!user || typeof db === 'undefined') return;
        const displayName = (explicitName || this.getMyDisplayName() || 'Felhasználó').trim().slice(0, 80);
        const color = this.getColorForUid(user.uid);
        const emailLower = user.email ? user.email.trim().toLowerCase() : '';

        const ops = [this.writePresenceProfile(user, isOnline, displayName)];
        if (emailLower) {
            ops.push(
                db.collection('emailIndex').doc(emailLower).set({
                    uid: user.uid,
                    displayName,
                    email: emailLower,
                    color,
                    updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                })
            );
        }

        try {
            await Promise.all(ops);
        } catch (err) {
            console.warn('Felhasználói profil / emailIndex szinkron hiba:', err);
        }
    },

    startPresenceHeartbeat() {
        this.stopPresenceHeartbeat();
        this._presenceHeartbeatTimer = setInterval(() => {
            const user = (typeof auth !== 'undefined') ? auth.currentUser : null;
            if (!user || !navigator.onLine) return;
            this.writePresenceProfile(user, true).catch(() => {});
        }, this.PRESENCE_HEARTBEAT_MS);

        this._presenceUiRefreshTimer = setInterval(() => {
            if (AppStore.state.navigation.activeTab === 'friends') {
                this.renderFriendsUI();
            }
            if (this._activeSharePlanId) {
                this.renderShareModalContent();
            }
        }, 30000);
    },

    stopPresenceHeartbeat() {
        if (this._presenceHeartbeatTimer) {
            clearInterval(this._presenceHeartbeatTimer);
            this._presenceHeartbeatTimer = null;
        }
        if (this._presenceUiRefreshTimer) {
            clearInterval(this._presenceUiRefreshTimer);
            this._presenceUiRefreshTimer = null;
        }
    },

    cleanupSubscriptions() {
        this.stopPresenceHeartbeat();
        if (this._unsubFriendships) {
            this._unsubFriendships();
            this._unsubFriendships = null;
        }
        if (this._unsubSharedPlans) {
            this._unsubSharedPlans();
            this._unsubSharedPlans = null;
        }
        Object.keys(this._friendPresenceUnsubs).forEach(uid => {
            if (this._friendPresenceUnsubs[uid]) this._friendPresenceUnsubs[uid]();
            delete this._friendPresenceUnsubs[uid];
        });
    },

    // ------------------------------------------------------------------------
    // 2. ISMERŐSÖK VALÓS IDEJŰ FIGYELÉSE ÉS MŰVELETEK
    // ------------------------------------------------------------------------
    subscribeFriendships(myUid) {
        if (this._unsubFriendships) this._unsubFriendships();

        this._unsubFriendships = db.collection('friendships')
            .where('users', 'array-contains', myUid)
            .onSnapshot(
                (querySnap) => {
                    const friends = [];
                    const incomingRequests = [];
                    const outgoingRequests = [];

                    querySnap.forEach(doc => {
                        const data = doc.data();
                        if (!data || !Array.isArray(data.users)) return;
                        const otherUid = data.users.find(u => u !== myUid);
                        if (!otherUid) return;

                        const profile = (data.userProfiles && data.userProfiles[otherUid]) ? data.userProfiles[otherUid] : {};
                        const entry = {
                            pairId: doc.id,
                            uid: otherUid,
                            name: profile.name || 'Felhasználó',
                            email: profile.email || '',
                            color: profile.color || this.getColorForUid(otherUid),
                            status: data.status,
                            requesterUid: data.requesterUid,
                            recipientUid: data.recipientUid,
                            createdAtMs: data.createdAt && typeof data.createdAt.toMillis === 'function' ? data.createdAt.toMillis() : 0
                        };

                        if (data.status === 'accepted') {
                            friends.push(entry);
                        } else if (data.status === 'pending') {
                            if (data.recipientUid === myUid) {
                                incomingRequests.push(entry);
                            } else {
                                outgoingRequests.push(entry);
                            }
                        }
                    });

                    friends.sort((a, b) => a.name.localeCompare(b.name, 'hu'));
                    incomingRequests.sort((a, b) => b.createdAtMs - a.createdAtMs);
                    outgoingRequests.sort((a, b) => b.createdAtMs - a.createdAtMs);

                    this.setSocialState({ friends, incomingRequests, outgoingRequests });
                    this.syncFriendPresenceListeners(friends.map(f => f.uid));
                    this.updateNavBadges();
                    this.renderFriendsUI();
                    if (this._activeSharePlanId) {
                        this.renderShareModalContent();
                    }
                },
                (err) => {
                    console.warn('Ismerősök figyelési hiba:', err);
                }
            );
    },

    syncFriendPresenceListeners(friendUids) {
        const desiredSet = new Set(friendUids);

        // Eltávolított ismerősök leiratkoztatása
        Object.keys(this._friendPresenceUnsubs).forEach(uid => {
            if (!desiredSet.has(uid)) {
                if (this._friendPresenceUnsubs[uid]) this._friendPresenceUnsubs[uid]();
                delete this._friendPresenceUnsubs[uid];
                const nextPresence = { ...this.getState().friendPresence };
                delete nextPresence[uid];
                this.setSocialState({ friendPresence: nextPresence });
            }
        });

        // Új ismerősök online állapotának figyelése
        friendUids.forEach(uid => {
            if (this._friendPresenceUnsubs[uid]) return;
            this._friendPresenceUnsubs[uid] = db.collection('users').doc(uid).onSnapshot(
                (snap) => {
                    const data = snap.exists ? snap.data() : null;
                    const lastMs = data && data.lastSeen && typeof data.lastSeen.toMillis === 'function'
                        ? data.lastSeen.toMillis()
                        : (data && data.lastSeenClientMs ? data.lastSeenClientMs : 0);

                    const nextPresence = {
                        ...this.getState().friendPresence,
                        [uid]: data ? {
                            isOnline: !!data.isOnline,
                            lastSeenMs: lastMs,
                            displayName: data.displayName || null,
                            color: data.color || null
                        } : { isOnline: false, lastSeenMs: 0, displayName: null, color: null }
                    };

                    this.setSocialState({ friendPresence: nextPresence });
                    this.renderFriendsUI();
                    if (this._activeSharePlanId) {
                        this.renderShareModalContent();
                    }
                },
                () => { /* ignore */ }
            );
        });
    },

    getFriendPresenceInfo(uid) {
        const p = (this.getState().friendPresence || {})[uid];
        if (!p) return { online: false, label: 'Offline' };

        const now = Date.now();
        const ageMs = p.lastSeenMs ? Math.max(0, now - p.lastSeenMs) : Infinity;

        if (p.isOnline && ageMs <= this.ONLINE_THRESHOLD_MS) {
            return { online: true, label: 'Online' };
        }

        if (!p.lastSeenMs) {
            return { online: false, label: 'Offline' };
        }

        const mins = Math.floor(ageMs / 60000);
        if (mins < 2) return { online: false, label: 'Utoljára aktív: épp most' };
        if (mins < 60) return { online: false, label: `Utoljára aktív: ${mins} perce` };
        const hours = Math.floor(mins / 60);
        if (hours < 24) return { online: false, label: `Utoljára aktív: ${hours} órája` };
        const days = Math.floor(hours / 24);
        return { online: false, label: `Utoljára aktív: ${days} napja` };
    },

    showFriendFeedback(message, isError = false) {
        const el = document.getElementById('friendActionFeedback');
        if (!el) return;
        el.innerText = message;
        el.className = `friend-feedback-msg ${isError ? 'error' : 'success'}`;
        el.style.display = 'block';
        if (this._feedbackTimer) clearTimeout(this._feedbackTimer);
        this._feedbackTimer = setTimeout(() => {
            el.style.display = 'none';
        }, 4500);
    },

    async sendFriendRequestByEmail(rawEmail) {
        const myUid = this.getMyUid();
        const myEmail = this.getMyEmail();
        if (!myUid || typeof db === 'undefined') return;

        const targetEmail = String(rawEmail || '').trim().toLowerCase();
        if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
            this.showFriendFeedback('Adj meg egy érvényes e-mail címet!', true);
            return;
        }
        if (targetEmail === myEmail) {
            this.showFriendFeedback('Saját magadat nem jelölheted be ismerősnek.', true);
            return;
        }

        const addBtn = document.getElementById('addFriendBtn');
        if (addBtn) addBtn.disabled = true;

        try {
            const indexDoc = await db.collection('emailIndex').doc(targetEmail).get();
            if (!indexDoc.exists) {
                this.showFriendFeedback('Nem található regisztrált felhasználó ezzel az e-mail címmel (a másik félnek legalább egyszer be kell jelentkeznie).', true);
                return;
            }

            const targetData = indexDoc.data();
            const targetUid = targetData.uid;
            if (!targetUid || targetUid === myUid) {
                this.showFriendFeedback('Érvénytelen célfelhasználó.', true);
                return;
            }

            const pairId = this.makePairId(myUid, targetUid);
            const pairRef = db.collection('friendships').doc(pairId);

            // Először megnézzük a helyi (valós idejű) állapotban, mert nem-létező doksi get-je
            // Firestore rules szerint permission-denied lehet ha a read feltétel resource.data-t olvas!
            const existingFriend = this.getState().friends.find(f => f.uid === targetUid);
            if (existingFriend) {
                this.showFriendFeedback(`${existingFriend.name} már az ismerősöd.`, true);
                return;
            }
            const existingOutgoing = this.getState().outgoingRequests.find(r => r.uid === targetUid);
            if (existingOutgoing) {
                this.showFriendFeedback('Már küldtél ismerősnek jelölést ennek a felhasználónak.', true);
                return;
            }
            const existingIncoming = this.getState().incomingRequests.find(r => r.uid === targetUid);
            if (existingIncoming) {
                await this.acceptFriendRequest(existingIncoming.pairId, existingIncoming.name);
                const emailInput = document.getElementById('friendEmailInput');
                if (emailInput) emailInput.value = '';
                return;
            }

            const sortedUsers = [myUid, targetUid].sort();
            const myName = this.getMyDisplayName();
            const myColor = this.getColorForUid(myUid);

            await pairRef.set({
                users: sortedUsers,
                requesterUid: myUid,
                recipientUid: targetUid,
                status: 'pending',
                userProfiles: {
                    [myUid]: {
                        name: myName,
                        email: myEmail,
                        color: myColor
                    },
                    [targetUid]: {
                        name: (targetData.displayName || targetEmail).slice(0, 80),
                        email: targetEmail,
                        color: targetData.color || this.getColorForUid(targetUid)
                    }
                },
                createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                updatedAt: firebase.firestore.FieldValue.serverTimestamp()
            });

            const emailInput = document.getElementById('friendEmailInput');
            if (emailInput) emailInput.value = '';

            this.showFriendFeedback(`Ismerősnek jelölés elküldve: ${targetData.displayName || targetEmail}`);
            if (window.RealtimeManager) {
                RealtimeManager.showToast(`Ismerősnek jelölés elküldve (${targetData.displayName || targetEmail}).`);
            }
        } catch (err) {
            console.error('Hiba az ismerős bejelölésekor:', err);
            const msg = err && err.code === 'permission-denied'
                ? 'Nincs jogosultság a művelethez (ellenőrizd a Firestore szabályok telepítését).'
                : `Nem sikerült elküldeni a jelölést${err && err.message ? ' (' + err.message + ')' : ''}.`;
            this.showFriendFeedback(msg, true);
        } finally {
            if (addBtn) addBtn.disabled = false;
        }
    },

    async acceptFriendRequest(pairId, displayName) {
        if (!pairId || typeof db === 'undefined') return;
        try {
            await db.collection('friendships').doc(pairId).update({
                status: 'accepted',
                updatedAt: firebase.firestore.FieldValue.serverTimestamp()
            });
            this.showFriendFeedback(`${displayName || 'A felhasználó'} mostantól az ismerősöd!`);
            if (window.RealtimeManager) {
                RealtimeManager.showToast(`Elfogadtad ${displayName || 'az ismerős'} jelölését.`);
            }
        } catch (err) {
            console.error('Ismerős elfogadási hiba:', err);
            this.showFriendFeedback('Nem sikerült elfogadni az ismerősnek jelölést.', true);
        }
    },

    async deleteFriendship(pairId, successMsg) {
        if (!pairId || typeof db === 'undefined') return;
        try {
            await db.collection('friendships').doc(pairId).delete();
            if (successMsg) this.showFriendFeedback(successMsg);
            if (window.RealtimeManager && successMsg) {
                RealtimeManager.showToast(successMsg);
            }
        } catch (err) {
            console.error('Ismerős törlési hiba:', err);
            this.showFriendFeedback('Nem sikerült végrehajtani a műveletet.', true);
        }
    },

    // ------------------------------------------------------------------------
    // 3. KÖZÖS MUNKÁK (VELÜNK MEGOSZTOTT TERVEK) VALÓS IDEJŰ FIGYELÉSE
    // ------------------------------------------------------------------------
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

    // ------------------------------------------------------------------------
    // 4. PROJEKT MEGOSZTÁS MODÁL (SAJÁT TERVEK -> MEGOSZTÁS)
    // ------------------------------------------------------------------------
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
            await db.collection('floorplans').doc(planId).update({
                ownerName,
                sharedWith: nextShared,
                sharedWithInfo: nextInfo,
                updatedAt: firebase.firestore.FieldValue.serverTimestamp()
            });

            plan.ownerName = ownerName;
            plan.sharedWith = nextShared;
            plan.sharedWithInfo = nextInfo;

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
                sharedWithInfo: nextInfo,
                updatedAt: firebase.firestore.FieldValue.serverTimestamp()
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

    // ------------------------------------------------------------------------
    // 5. KÖZÖS / MEGOSZTOTT TERV MEGNYITÁSA ÉS AUTOMATIKUS ÉLŐ LOBBI CSATLAKOZÁS
    // ------------------------------------------------------------------------
    applyPlanDocumentToEditor(planId, data) {
        AppStore.resetEditorSession();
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

        bgImage = null;
        bgOpacity = data.bgOpacity !== undefined ? data.bgOpacity : 1.0;
        const opacitySlider = document.getElementById('opacitySlider');
        const opacityDisplay = document.getElementById('opacityDisplay');
        if (opacitySlider) opacitySlider.value = bgOpacity;
        if (opacityDisplay) opacityDisplay.innerText = bgOpacity.toFixed(2);

        if (data.bgImageData) {
            const img = new Image();
            img.onload = () => {
                bgImage = img;
                if (typeof draw === 'function') draw();
            };
            img.src = data.bgImageData;
        }

        if (typeof switchScreen === 'function') switchScreen('editor');
        AppStore.updateCacheStatusUI('Közös terv betöltve', true);
        if (window.Viewer3D) Viewer3D.needsInitialFocus = true;
        if (typeof updateFloorIndicator === 'function') updateFloorIndicator();
        if (typeof center2DViewOnPlan === 'function') center2DViewOnPlan();
        else if (typeof draw === 'function') draw();
        if (typeof updateDataBar === 'function') updateDataBar();
        if (typeof notify3DSceneChanged === 'function') notify3DSceneChanged(true);
    },

    async openCollaborativePlan(plan, isOwner = false) {
        if (!plan || !plan.id || typeof db === 'undefined') return;

        try {
            const freshSnap = await db.collection('floorplans').doc(plan.id).get();
            if (!freshSnap.exists) {
                if (window.RealtimeManager) RealtimeManager.showToast('Ez a terv már nem érhető el.');
                return;
            }
            const freshData = { id: freshSnap.id, ...freshSnap.data() };
            if (freshData.isDeleted === true) {
                if (window.RealtimeManager) RealtimeManager.showToast('A tulajdonos törölte ezt a tervet.');
                return;
            }

            // 1. Ha már fut egy élő lobbi a terven, csatlakozunk hozzá!
            if (freshData.activeLobbyId && window.RealtimeManager) {
                try {
                    const lobbyDoc = await db.collection('lobbies').doc(freshData.activeLobbyId).get();
                    if (lobbyDoc.exists && lobbyDoc.data().status === 'active') {
                        const joined = await RealtimeManager.joinLobby(freshData.activeLobbyId, {
                            linkedPlanId: freshData.id,
                            linkedPlanOwnerUid: freshData.userId
                        });
                        if (joined) return;
                    }
                } catch (e) {
                    console.warn('Meglévő aktív lobbi ellenőrzése sikertelen, újat indítunk:', e);
                }
            }

            // 2. Ha még nincs élő lobbi, betöltjük a tervet és elindítunk hozzá egy közös munkamenetet!
            this.applyPlanDocumentToEditor(freshData.id, freshData);

            if (window.RealtimeManager) {
                const newLobbyId = await RealtimeManager.createLobby({
                    linkedPlanId: freshData.id,
                    silentToast: true
                });
                if (newLobbyId) {
                    db.collection('floorplans').doc(freshData.id).update({
                        activeLobbyId: newLobbyId,
                        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                    }).catch((err) => {
                        console.warn('activeLobbyId mentése sikertelen:', err);
                    });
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
    },

    // ------------------------------------------------------------------------
    // 6. DASHBOARD UI RENDERELÉS (KÖZÖS MUNKÁK + ISMERŐSÖK + BADGE-EK)
    // ------------------------------------------------------------------------
    updateNavBadges() {
        const s = this.getState();
        const sharedBadge = document.getElementById('sharedPlansCountBadge');
        if (sharedBadge) {
            sharedBadge.innerText = (s.sharedPlans || []).length;
        }

        const friendsBadge = document.getElementById('friendsCountBadge');
        if (friendsBadge) {
            const pendingCount = (s.incomingRequests || []).length;
            const friendCount = (s.friends || []).length;
            if (pendingCount > 0) {
                friendsBadge.innerText = `${friendCount} (+${pendingCount})`;
                friendsBadge.classList.add('has-alert');
                friendsBadge.title = `${pendingCount} bejövő ismerősnek jelölés`;
            } else {
                friendsBadge.innerText = friendCount;
                friendsBadge.classList.remove('has-alert');
                friendsBadge.title = `${friendCount} ismerős`;
            }
        }
    },

    renderSharedPlans() {
        const container = document.getElementById('shared-plans-list');
        if (!container) return;

        const query = (AppStore.state.navigation.searchQuery || '').toLowerCase();
        const plans = this.getState().sharedPlans || [];
        const filtered = plans.filter(p => {
            const title = (p.planName || 'Névtelen terv').toLowerCase();
            const owner = (p.ownerName || '').toLowerCase();
            return title.includes(query) || owner.includes(query);
        });

        container.innerHTML = '';

        if (filtered.length === 0) {
            container.innerHTML = `
                <div class="empty-card">
                    <p>${plans.length === 0 ? 'Jelenleg nincs veled megosztott alaprajz.' : 'Nincs a keresésnek megfelelő közös munka.'}</p>
                    <small>Ha egy ismerősöd megoszt veled egy tervet a „Saját tervek” menüből, az azonnal megjelenik itt.</small>
                </div>`;
            return;
        }

        filtered.forEach(plan => {
            const card = document.createElement('div');
            card.className = 'plan-card';

            const dateText = plan.updatedAt && typeof plan.updatedAt.toDate === 'function'
                ? new Date(plan.updatedAt.toDate()).toLocaleDateString('hu-HU')
                : 'Ismeretlen dátum';
            const displayName = plan.planName || `Közös terv (${dateText})`;
            const ownerName = plan.ownerName || 'Ismerős';
            const floorCount = Array.isArray(plan.floorPlans) ? plan.floorPlans.length : 1;
            const wallCount = (plan.floorPlans && plan.floorPlans[0] && plan.floorPlans[0].walls) ? plan.floorPlans[0].walls.length : 0;
            const svgMarkup = (typeof renderMiniFloorplanSvg === 'function')
                ? renderMiniFloorplanSvg(plan.floorPlans)
                : '<span class="preview-empty-label">Alaprajz</span>';

            card.innerHTML = `
                <div class="plan-card-preview">
                    ${svgMarkup}
                    ${plan.activeLobbyId ? '<span class="plan-live-pill">Élő munkamenet</span>' : '<span class="plan-shared-pill">Közös munka</span>'}
                    <span class="floor-pill">${floorCount} szint · ${wallCount} fal</span>
                </div>
                <div class="plan-card-body">
                    <h3 class="plan-title">${this.escapeHtml(displayName)}</h3>
                    <p class="plan-owner-meta">Tulajdonos: ${this.escapeHtml(ownerName)}</p>
                    <p class="plan-date">Módosítva: ${this.escapeHtml(dateText)}</p>
                </div>
                <div class="plan-card-actions"></div>
            `;

            const actionsDiv = card.querySelector('.plan-card-actions');

            const joinBtn = document.createElement('button');
            joinBtn.className = 'card-btn primary';
            joinBtn.innerText = 'Csatlakozás a szerkesztéshez';
            joinBtn.onclick = () => this.openCollaborativePlan(plan, false);

            const leaveBtn = document.createElement('button');
            leaveBtn.className = 'card-btn danger';
            leaveBtn.innerText = 'Kilépés';
            leaveBtn.title = 'Eltávolítás a közös munkáim közül';
            leaveBtn.onclick = () => this.leaveSharedPlan(plan);

            actionsDiv.appendChild(joinBtn);
            actionsDiv.appendChild(leaveBtn);

            container.appendChild(card);
        });
    },

    renderFriendsUI() {
        const s = this.getState();

        // 1. Bejövő jelölések
        const incomingSec = document.getElementById('incomingRequestsSection');
        const incomingList = document.getElementById('incoming-requests-list');
        if (incomingSec && incomingList) {
            const incoming = s.incomingRequests || [];
            if (incoming.length === 0) {
                incomingSec.style.display = 'none';
                incomingList.innerHTML = '';
            } else {
                incomingSec.style.display = 'block';
                incomingList.innerHTML = '';
                incoming.forEach(req => {
                    const card = document.createElement('div');
                    card.className = 'friend-card';
                    card.innerHTML = `
                        <div class="friend-avatar-wrap">
                            <div class="friend-avatar" style="background-color: ${req.color};">${this.escapeHtml(this.getInitials(req.name))}</div>
                        </div>
                        <div class="friend-info">
                            <span class="friend-name">${this.escapeHtml(req.name)}</span>
                            <span class="friend-meta">${this.escapeHtml(req.email)}</span>
                            <span class="friend-presence-text">Ismerősnek jelölt téged</span>
                        </div>
                        <div class="friend-card-actions"></div>
                    `;
                    const actions = card.querySelector('.friend-card-actions');

                    const acceptBtn = document.createElement('button');
                    acceptBtn.className = 'card-btn primary';
                    acceptBtn.innerText = 'Elfogadás';
                    acceptBtn.onclick = () => this.acceptFriendRequest(req.pairId, req.name);

                    const declineBtn = document.createElement('button');
                    declineBtn.className = 'card-btn danger';
                    declineBtn.innerText = 'Elutasítás';
                    declineBtn.onclick = () => this.deleteFriendship(req.pairId, 'Jelölés elutasítva.');

                    actions.appendChild(acceptBtn);
                    actions.appendChild(declineBtn);
                    incomingList.appendChild(card);
                });
            }
        }

        // 2. Elfogadott ismerősök
        const friendsList = document.getElementById('friends-list');
        if (friendsList) {
            const friends = s.friends || [];
            friendsList.innerHTML = '';
            if (friends.length === 0) {
                friendsList.innerHTML = `
                    <div class="empty-card">
                        <p>Még nincsenek ismerőseid.</p>
                        <small>Add meg egy munkatársad e-mail címét fent, hogy bejelöld, majd egy kattintással meghívhasd a terveidbe!</small>
                    </div>`;
            } else {
                friends.forEach(friend => {
                    const presence = this.getFriendPresenceInfo(friend.uid);
                    const liveProfile = (s.friendPresence || {})[friend.uid];
                    const name = (liveProfile && liveProfile.displayName) || friend.name;
                    const color = (liveProfile && liveProfile.color) || friend.color;

                    const card = document.createElement('div');
                    card.className = 'friend-card';
                    card.innerHTML = `
                        <div class="friend-avatar-wrap">
                            <div class="friend-avatar" style="background-color: ${color};">${this.escapeHtml(this.getInitials(name))}</div>
                            <span class="friend-status-dot ${presence.online ? 'online' : ''}" title="${this.escapeHtml(presence.label)}"></span>
                        </div>
                        <div class="friend-info">
                            <span class="friend-name">${this.escapeHtml(name)}</span>
                            <span class="friend-meta">${this.escapeHtml(friend.email)}</span>
                            <span class="friend-presence-text ${presence.online ? 'online' : ''}">${this.escapeHtml(presence.label)}</span>
                        </div>
                        <div class="friend-card-actions"></div>
                    `;

                    const actions = card.querySelector('.friend-card-actions');
                    const removeBtn = document.createElement('button');
                    removeBtn.className = 'card-btn danger';
                    removeBtn.innerText = 'Eltávolítás';
                    removeBtn.onclick = () => {
                        if (confirm(`Biztosan eltávolítod ${name} felhasználót az ismerőseid közül?`)) {
                            this.deleteFriendship(friend.pairId, `${name} eltávolítva az ismerősök közül.`);
                        }
                    };
                    actions.appendChild(removeBtn);
                    friendsList.appendChild(card);
                });
            }
        }

        // 3. Elküldött függőben lévő jelölések
        const outgoingSec = document.getElementById('outgoingRequestsSection');
        const outgoingList = document.getElementById('outgoing-requests-list');
        if (outgoingSec && outgoingList) {
            const outgoing = s.outgoingRequests || [];
            if (outgoing.length === 0) {
                outgoingSec.style.display = 'none';
                outgoingList.innerHTML = '';
            } else {
                outgoingSec.style.display = 'block';
                outgoingList.innerHTML = '';
                outgoing.forEach(req => {
                    const card = document.createElement('div');
                    card.className = 'friend-card';
                    card.innerHTML = `
                        <div class="friend-avatar-wrap">
                            <div class="friend-avatar" style="background-color: ${req.color};">${this.escapeHtml(this.getInitials(req.name))}</div>
                        </div>
                        <div class="friend-info">
                            <span class="friend-name">${this.escapeHtml(req.name)}</span>
                            <span class="friend-meta">${this.escapeHtml(req.email)}</span>
                            <span class="friend-presence-text">Elfogadásra vár...</span>
                        </div>
                        <div class="friend-card-actions"></div>
                    `;

                    const actions = card.querySelector('.friend-card-actions');
                    const cancelBtn = document.createElement('button');
                    cancelBtn.className = 'card-btn secondary';
                    cancelBtn.innerText = 'Visszavonás';
                    cancelBtn.onclick = () => this.deleteFriendship(req.pairId, 'Ismerősnek jelölés visszavonva.');

                    actions.appendChild(cancelBtn);
                    outgoingList.appendChild(card);
                });
            }
        }
    },

    // ------------------------------------------------------------------------
    // 7. UI ESEMÉNYEK BEKÖTÉSE
    // ------------------------------------------------------------------------
    bindUIEvents() {
        const addFriendBtn = document.getElementById('addFriendBtn');
        const friendEmailInput = document.getElementById('friendEmailInput');
        if (addFriendBtn && friendEmailInput) {
            addFriendBtn.addEventListener('click', () => {
                this.sendFriendRequestByEmail(friendEmailInput.value);
            });
            friendEmailInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    this.sendFriendRequestByEmail(friendEmailInput.value);
                }
            });
        }

        const shareModal = document.getElementById('sharePlanModal');
        const closeShareModalBtn = document.getElementById('closeShareModalBtn');
        const shareModalDoneBtn = document.getElementById('shareModalDoneBtn');
        if (closeShareModalBtn) closeShareModalBtn.addEventListener('click', () => this.closeShareModal());
        if (shareModalDoneBtn) shareModalDoneBtn.addEventListener('click', () => this.closeShareModal());
        if (shareModal) {
            shareModal.addEventListener('click', (e) => {
                if (e.target === shareModal) this.closeShareModal();
            });
        }

        window.addEventListener('beforeunload', () => {
            const user = (typeof auth !== 'undefined') ? auth.currentUser : null;
            if (user && typeof db !== 'undefined') {
                this.writePresenceProfile(user, false).catch(() => {});
            }
        });
    }
};

window.SocialManager = SocialManager;
SocialManager.init();
