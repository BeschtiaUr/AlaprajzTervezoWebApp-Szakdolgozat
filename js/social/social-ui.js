// Ismerősök és megosztott tervek felületének renderelése és eseményei
Object.assign(SocialManager, {
    // Dashboard UI renderelés (közös munkák + ismerősök + badge-ek)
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

        // Bejövő jelölések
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

        // Elfogadott ismerősök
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

        // Elküldött függőben lévő jelölések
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

    // UI események bekötése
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
});

SocialManager.init();
