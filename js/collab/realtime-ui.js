// Lobbi modál, hálózati események és UI renderelés
Object.assign(RealtimeManager, {
    // Hálózati események, vágólap és UI kezelés
    bindNetworkEvents() {
        window.addEventListener('online', () => {
            if (this.getState().lobbyId) {
                this.setCollabState({ connectionStatus: 'connecting' });
                this.sendHeartbeat();
            }
        });

        window.addEventListener('offline', () => {
            if (this.getState().lobbyId) {
                this.setCollabState({ connectionStatus: 'reconnecting' });
            }
        });

        window.addEventListener('blur', () => {
            if (this.getState().myActiveLock) {
                this.releaseMyLocks();
            }
            if (this.isInLobby()) {
                this.clearMyCursor();
            }
        });

        window.addEventListener('beforeunload', () => {
            const c = this.getState();
            const user = (typeof auth !== 'undefined') ? auth.currentUser : null;
            if (c.lobbyId && user && typeof db !== 'undefined') {
                if (c.myActiveLock) {
                    this.releaseLockOnServer(c.myActiveLock.floorIdx, c.myActiveLock.lockKey);
                }
                db.collection('lobbies').doc(c.lobbyId).collection('cursors').doc(user.uid).set({
                    uid: user.uid,
                    name: this.getMyDisplayName().slice(0, 80),
                    color: this.getParticipantColor(user.uid),
                    x: 0,
                    y: 0,
                    floorIndex: Math.max(0, Math.min(20, parseInt(currentFloor, 10) || 0)),
                    active: false,
                    updatedAtMs: Date.now()
                }).catch(() => {});
                db.collection('lobbies').doc(c.lobbyId).collection('participants').doc(user.uid).set({
                    isOnline: false,
                    lastSeenClientMs: Date.now()
                }, { merge: true }).catch(() => {});
            }
        });
    },

    bindUIEvents() {
        const lobbyBtn = document.getElementById('lobbyBtn');
        const lobbyAvatarsBar = document.getElementById('lobbyAvatarsBar');
        const dashJoinLobbyBtn = document.getElementById('dashboardJoinLobbyBtn');
        const closeLobbyModalBtn = document.getElementById('closeLobbyModalBtn');
        const lobbyModal = document.getElementById('lobbyModal');
        const createLobbyBtn = document.getElementById('createLobbyBtn');
        const joinLobbyBtn = document.getElementById('joinLobbyBtn');
        const joinLobbyInput = document.getElementById('joinLobbyInput');
        const copyInviteLinkBtn = document.getElementById('copyInviteLinkBtn');
        const leaveLobbyBtn = document.getElementById('leaveLobbyBtn');
        const closeLobbyForAllBtn = document.getElementById('closeLobbyForAllBtn');
        const switchTo2DFromBannerBtn = document.getElementById('switchTo2DFromBannerBtn');

        if (lobbyBtn) lobbyBtn.addEventListener('click', () => this.openLobbyModal());
        if (lobbyAvatarsBar) lobbyAvatarsBar.addEventListener('click', () => this.openLobbyModal());
        if (dashJoinLobbyBtn) dashJoinLobbyBtn.addEventListener('click', () => this.openLobbyModal());
        if (closeLobbyModalBtn) closeLobbyModalBtn.addEventListener('click', () => this.closeLobbyModal());

        if (switchTo2DFromBannerBtn) {
            switchTo2DFromBannerBtn.addEventListener('click', () => {
                if (typeof switchViewMode === 'function') switchViewMode('2d');
            });
        }

        if (lobbyModal) {
            lobbyModal.addEventListener('click', (e) => {
                if (e.target === lobbyModal) this.closeLobbyModal();
            });
        }

        if (createLobbyBtn) {
            createLobbyBtn.addEventListener('click', () => this.createLobby());
        }

        if (joinLobbyBtn && joinLobbyInput) {
            joinLobbyBtn.addEventListener('click', () => {
                this.joinLobby(joinLobbyInput.value);
            });
            joinLobbyInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    this.joinLobby(joinLobbyInput.value);
                }
            });
        }

        if (copyInviteLinkBtn) {
            copyInviteLinkBtn.addEventListener('click', () => this.copyInviteLink());
        }

        if (leaveLobbyBtn) {
            leaveLobbyBtn.addEventListener('click', () => this.leaveLobby({ closeForAll: false }));
        }

        if (closeLobbyForAllBtn) {
            closeLobbyForAllBtn.addEventListener('click', () => {
                if (confirm('Biztosan lezárod a lobbit minden résztvevő számára?')) {
                    this.leaveLobby({ closeForAll: true });
                }
            });
        }
    },

    openLobbyModal() {
        const modal = document.getElementById('lobbyModal');
        if (!modal) return;
        this.setCollabState({ lastError: null });
        modal.style.display = 'flex';
        this.renderLobbyUI();
    },

    closeLobbyModal() {
        const modal = document.getElementById('lobbyModal');
        if (modal) modal.style.display = 'none';
    },

    async copyInviteLink() {
        const url = this.getState().inviteUrl;
        if (!url) return;

        let copied = false;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            try {
                await navigator.clipboard.writeText(url);
                copied = true;
            } catch (e) { /* fallback */ }
        }
        if (!copied) {
            const input = document.getElementById('lobbyInviteUrlInput');
            if (input) {
                input.select();
                input.setSelectionRange(0, url.length);
                try {
                    copied = document.execCommand('copy');
                } catch (e) { /* ignore */ }
            }
        }

        const btn = document.getElementById('copyInviteLinkBtn');
        if (btn) {
            const orig = btn.innerText;
            btn.innerText = copied ? 'Másolva!' : 'Jelöld ki és másold';
            setTimeout(() => { btn.innerText = orig; }, 1800);
        }
        if (copied) {
            this.showToast('Meghívó link vágólapra másolva!');
        }
    },

    showToast(message) {
        const toast = document.getElementById('lobbyToast');
        if (!toast) return;
        toast.innerText = message;
        toast.classList.add('visible');
        if (this._toastTimer) clearTimeout(this._toastTimer);
        this._toastTimer = setTimeout(() => {
            toast.classList.remove('visible');
        }, 3600);
    },

    formatFirestoreError(err, fallbackMsg) {
        const code = err && err.code ? err.code : '';
        if (code === 'permission-denied') {
            return 'Nincs írási/olvasási jogosultság a „lobbies” Firestore kollekcióhoz (beleértve a floors, floorLocks, cursors és participants alkollekciókat). Engedélyezd a Firestore szabályokban!';
        }
        if (code === 'unavailable' || !navigator.onLine) {
            return 'A szerver jelenleg nem elérhető. Ellenőrizd az internetkapcsolatot!';
        }
        return `${fallbackMsg}${err && err.message ? ' (' + err.message + ')' : ''}`;
    },

    renderLobbyUI() {
        const c = this.getState();
        const inLobby = !!c.lobbyId;
        const activeScreen = AppStore.state.navigation.activeScreen;

        // Bejelentkezési képernyő meghívó értesítője
        const loginBanner = document.getElementById('loginLobbyInviteBanner');
        if (loginBanner) {
            if (c.pendingJoinLobbyId) {
                loginBanner.style.display = 'block';
                loginBanner.innerHTML = `Meghívó link észlelve (<strong>${this.escapeHtml(c.pendingJoinLobbyId)}</strong>)<br><small>Jelentkezz be a közös szerkesztői lobbihoz való csatlakozáshoz!</small>`;
            } else {
                loginBanner.style.display = 'none';
            }
        }

        // Felső sáv: Lobbi gomb, élő szinkron jelző és csatlakozott avatarok
        const lobbyBtn = document.getElementById('lobbyBtn');
        if (lobbyBtn) {
            if (inLobby) {
                const count = Math.max(1, c.participants.length);
                lobbyBtn.innerText = `Lobbi (${count})`;
                lobbyBtn.classList.add('connected');
                lobbyBtn.title = `Aktív lobbi: ${c.lobbyId} • Élő 2D szinkronizáció`;
            } else {
                lobbyBtn.innerText = 'Közös Lobbi';
                lobbyBtn.classList.remove('connected');
                lobbyBtn.title = 'Közös szerkesztői lobbi létrehozása vagy csatlakozás linkkel';
            }
        }

        const syncBadge = document.getElementById('collabSyncBadge');
        if (syncBadge) {
            if (inLobby) {
                syncBadge.style.display = 'inline-flex';
                const floorRev = (c.floorRevisions || {})[currentFloor || 0] || 1;
                const mode = this.getCurrentViewMode();
                const modePrefix = mode === '3d' ? '3D Élő' : (mode === 'split' ? '2D/3D Élő' : '2D Élő');
                if (c.syncStatus === 'conflict') {
                    syncBadge.className = 'collab-sync-badge conflict';
                    syncBadge.innerText = 'Konfliktus védve';
                } else if (c.syncStatus === 'syncing') {
                    syncBadge.className = 'collab-sync-badge syncing';
                    syncBadge.innerText = 'Szinkron...';
                } else {
                    syncBadge.className = 'collab-sync-badge synced';
                    syncBadge.innerText = `${modePrefix} (rev #${floorRev})`;
                }
            } else {
                syncBadge.style.display = 'none';
            }
        }

        const avatarsBar = document.getElementById('lobbyAvatarsBar');
        if (avatarsBar) {
            if (inLobby && c.participants.length > 0) {
                avatarsBar.style.display = 'flex';
                avatarsBar.innerHTML = c.participants.slice(0, 5).map(p => {
                    const safeName = this.escapeHtml(p.name);
                    const safeInit = this.escapeHtml(p.initials);
                    return `
                    <span class="lobby-avatar-pill" style="background-color: ${p.color};" title="${safeName}${p.isHost ? ' (Host)' : ''}${p.isMe ? ' (Te)' : ''}">
                        ${safeInit}
                    </span>`;
                }).join('') + (c.participants.length > 5 ? `<span class="lobby-avatar-pill more">+${c.participants.length - 5}</span>` : '');
            } else {
                avatarsBar.style.display = 'none';
                avatarsBar.innerHTML = '';
            }
        }

        this.updateReadOnlyBanner();

        // Lobbi Modális ablak tartalma
        const connBadge = document.getElementById('lobbyConnStatusBadge');
        if (connBadge) {
            connBadge.className = `lobby-conn-badge status-${c.connectionStatus}`;
            const statusLabels = {
                disconnected: 'Nincs aktív valós idejű kapcsolat',
                connecting: 'Csatlakozás a valós idejű szerverhez...',
                connected: `Valós idejű szerverkapcsolat aktív${c.serverLatencyMs ? ' (' + c.serverLatencyMs + ' ms)' : ''}`,
                reconnecting: 'Újracsatlakozás a szerverhez...',
                error: 'Szerverkapcsolati hiba'
            };
            connBadge.innerText = statusLabels[c.connectionStatus] || statusLabels.disconnected;
        }

        const errorBox = document.getElementById('lobbyErrorMsg');
        if (errorBox) {
            if (c.lastError) {
                errorBox.innerText = c.lastError;
                errorBox.style.display = 'block';
            } else {
                errorBox.style.display = 'none';
            }
        }

        const setupSection = document.getElementById('lobbySetupSection');
        const activeSection = document.getElementById('lobbyActiveSection');
        const createCard = document.getElementById('lobbyCreateCard');

        if (setupSection) setupSection.style.display = inLobby ? 'none' : 'flex';
        if (activeSection) activeSection.style.display = inLobby ? 'flex' : 'none';
        if (createCard) {
            createCard.style.display = (activeScreen === 'editor') ? 'flex' : 'none';
        }

        if (inLobby) {
            const codeEl = document.getElementById('lobbyActiveCodeDisplay');
            const roleEl = document.getElementById('lobbyRoleBadge');
            const planEl = document.getElementById('lobbyPlanTitleDisplay');
            const inviteInput = document.getElementById('lobbyInviteUrlInput');
            const partCountEl = document.getElementById('lobbyParticipantCount');
            const partListEl = document.getElementById('lobbyParticipantsList');
            const closeAllBtn = document.getElementById('closeLobbyForAllBtn');
            const syncSummaryEl = document.getElementById('lobbySyncSummary');

            if (codeEl) codeEl.innerText = c.lobbyId;
            if (roleEl) roleEl.innerText = c.isHost ? 'Host' : 'Résztvevő';
            if (planEl) planEl.innerText = c.lobbyPlanName || currentPlanName || 'Közös alaprajz';
            if (inviteInput) inviteInput.value = c.inviteUrl || '';
            if (partCountEl) partCountEl.innerText = c.participants.length;
            if (closeAllBtn) closeAllBtn.style.display = c.isHost ? 'inline-block' : 'none';

            if (syncSummaryEl) {
                const floorRev = (c.floorRevisions || {})[currentFloor || 0] || 1;
                const lockCount = Object.keys((c.activeLocks || {})[currentFloor || 0] || {}).length;
                syncSummaryEl.innerText = `2D adatszinkron aktív • Szint revízió: #${floorRev} • Aktív zárolások: ${lockCount} • Védett ütközések: ${c.conflictCount || 0}`;
            }

            if (partListEl) {
                if (c.participants.length === 0) {
                    partListEl.innerHTML = '<p class="lobby-empty-note">Csatlakozás folyamatban...</p>';
                } else {
                    partListEl.innerHTML = c.participants.map(p => {
                        const safeName = this.escapeHtml(p.name);
                        const safeInit = this.escapeHtml(p.initials);
                        return `
                        <div class="lobby-participant-item">
                            <span class="lobby-avatar-pill" style="background-color: ${p.color};">${safeInit}</span>
                            <div class="lobby-participant-meta">
                                <strong>${safeName}${p.isMe ? ' (Te)' : ''}</strong>
                                <small>${p.isHost ? 'Lobbi létrehozója' : 'Csatlakozott szerkesztő'}</small>
                            </div>
                            <span class="lobby-online-dot" title="Online">Online</span>
                        </div>`;
                    }).join('');
                }
            }
        }
    }
});

RealtimeManager.init();
