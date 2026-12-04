// Ismerősök (e-mail bejelölés + online jelenlét),
// Projekt megosztás és közös munkák (dashboard)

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

    // Auth életciklus, profil index és online jelenlét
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

    // Ismerősök valós idejű figyelése és műveletek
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
            // Firestore rules szerint permission-denied lehet ha a read feltétel resource.data-t olvas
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
    }
};

window.SocialManager = SocialManager;
