// Valós idejű szerverkapcsolat, link alapú lobbik,
// 2D adatszinkronizáció és ütközés: kezelés

const RealtimeManager = {
    HEARTBEAT_INTERVAL_MS: 15000,
    STALE_PARTICIPANT_MS: 45000,
    LOCK_TTL_MS: 12000,
    LOCK_RENEW_INTERVAL_MS: 4000,
    DRAG_SYNC_THROTTLE_MS: 100,
    CURSOR_BROADCAST_THROTTLE_MS: 75,
    CURSOR_MIN_DELTA_PX: 1.5,
    STALE_CURSOR_MS: 12000,
    AVATAR_COLORS: [
        '#e67e22', '#3498db', '#9b59b6', '#e74c3c',
        '#16a085', '#f39c12', '#2980b9', '#d35400'
    ],

    _unsubLobby: null,
    _unsubParticipants: null,
    _unsubCursors: null,
    _unsubFloors: null,
    _unsubFloorLocks: null,
    _heartbeatTimer: null,
    _staleCheckTimer: null,
    _lockRenewTimer: null,
    _dragSyncTimer: null,
    _pendingDragOp: null,
    _cursorSendTimer: null,
    _pendingCursorPos: null,
    _lastSentCursor: null,
    _remoteCursorAnimMap: {},
    _cursorAnimFrameId: null,
    _isInitialCursorSnapshot: true,
    _commitChain: Promise.resolve(),
    _recentClientOpIds: new Set(),
    _serverFloors: {},
    _preDragSnapshot: null,
    _lockSessionCounter: 0,
    _rawParticipants: [],
    _isInitialized: false,
    _toastTimer: null,
    _lastGuardToastAt: 0,
    _conflictResetTimer: null,

    // Inicializálás és meghívó link feldolgozása
    init() {
        if (this._isInitialized) return;
        this._isInitialized = true;

        this.checkUrlForLobbyInvite();
        this.bindUIEvents();
        this.bindNetworkEvents();
        this.renderLobbyUI();
    },

    getState() {
        return AppStore.state.collaboration;
    },

    setCollabState(partial) {
        AppStore.setState('collaboration', partial, 'ui');
        this.renderLobbyUI();
    },

    isInLobby() {
        const c = this.getState();
        return !!(c && c.lobbyId && c.connectionStatus !== 'disconnected');
    },

    // Közös szerkesztés 2D és Osztott (2D/3D) nézetben is aktív; 3D nézetben élő követés fut
    getCurrentViewMode() {
        if (typeof viewMode !== 'undefined') return viewMode;
        return (AppStore && AppStore.state && AppStore.state.editor && AppStore.state.editor.viewMode) || '2d';
    },

    isCollabEditingAllowed() {
        if (!this.isInLobby()) return true;
        const m = this.getCurrentViewMode();
        return m === '2d' || m === 'split';
    },

    guardCollabEdit(options = {}) {
        if (this.isCollabEditingAllowed()) return true;
        if (!options.silent) {
            const now = Date.now();
            if (now - this._lastGuardToastAt > 2000) {
                this._lastGuardToastAt = now;
                this.showToast('Közös szerkesztéshez válts 2D Tervrajz vagy Osztott (2D/3D) nézetre!');
            }
        }
        return false;
    },

    onViewModeChanged(mode) {
        if (this.isInLobby() && mode === '3d') {
            this.releaseMyLocks();
            this.clearMyCursor();
            if (typeof isDrawing !== 'undefined' && isDrawing) {
                isDrawing = false;
                currentStartNode = null;
            }
        }
        this.updateReadOnlyBanner();
    },

    updateReadOnlyBanner() {
        const banner = document.getElementById('collabReadOnlyBanner');
        if (!banner) return;
        banner.style.display = 'none';
    },

    getLobbyDocRef(lobbyId = null) {
        const id = lobbyId || this.getState().lobbyId;
        if (!id || typeof db === 'undefined') return null;
        return db.collection('lobbies').doc(id);
    },

    getMyUid() {
        return (typeof auth !== 'undefined' && auth.currentUser) ? auth.currentUser.uid : null;
    },

    getMyDisplayName() {
        const user = (typeof auth !== 'undefined') ? auth.currentUser : null;
        const raw = (AppStore.state.auth.userName || (user && (user.displayName || user.email)) || 'Felhasználó').trim();
        return (raw || 'Felhasználó').slice(0, 80);
    },

    generateLobbyCode() {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        const part = (len) => {
            let out = '';
            for (let i = 0; i < len; i++) {
                out += chars.charAt(Math.floor(Math.random() * chars.length));
            }
            return out;
        };
        return `${part(4)}-${part(4)}`;
    },

    generateElementId(prefix = 'el') {
        const rand = Math.random().toString(36).slice(2, 7);
        const ts = Date.now().toString(36).slice(-5);
        return `${prefix}_${ts}${rand}`;
    },

    parseLobbyCode(rawInput) {
        if (!rawInput || typeof rawInput !== 'string') return null;
        const trimmed = rawInput.trim();
        if (!trimmed) return null;

        const paramMatch = trimmed.match(/[?&#]lobby=([A-Za-z0-9_-]{4,32})/i);
        if (paramMatch && paramMatch[1]) {
            return paramMatch[1].toUpperCase();
        }

        try {
            if (/^https?:\/\//i.test(trimmed) || /^file:\/\//i.test(trimmed)) {
                const parsed = new URL(trimmed);
                const q = parsed.searchParams.get('lobby');
                if (q) return q.trim().toUpperCase();
                if (parsed.hash) {
                    const hm = parsed.hash.match(/lobby=([A-Za-z0-9_-]{4,32})/i);
                    if (hm && hm[1]) return hm[1].toUpperCase();
                }
            }
        } catch (e) { /* nem teljes URL */ }

        const cleaned = trimmed.replace(/\s+/g, '').toUpperCase();
        if (/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(cleaned)) return cleaned;
        if (/^[A-Z0-9]{8}$/.test(cleaned)) return `${cleaned.slice(0, 4)}-${cleaned.slice(4)}`;
        if (/^[A-Z0-9_-]{4,32}$/.test(cleaned)) return cleaned;

        return null;
    },

    buildInviteUrl(lobbyId) {
        const base = window.location.href.split('?')[0].split('#')[0];
        return `${base}?lobby=${encodeURIComponent(lobbyId)}`;
    },

    syncUrlLobbyParam(lobbyId) {
        try {
            if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
                const url = new URL(window.location.href);
                if (lobbyId) {
                    url.searchParams.set('lobby', lobbyId);
                } else {
                    url.searchParams.delete('lobby');
                }
                window.history.replaceState({}, '', url.toString());
            } else if (window.location.protocol === 'file:') {
                const targetHash = lobbyId ? `#lobby=${encodeURIComponent(lobbyId)}` : '';
                if (window.location.hash !== targetHash) {
                    window.location.hash = targetHash;
                }
            }
        } catch (e) { /* ignore */ }
    },

    checkUrlForLobbyInvite() {
        let code = null;
        try {
            const params = new URLSearchParams(window.location.search);
            const fromQuery = params.get('lobby');
            if (fromQuery) code = this.parseLobbyCode(fromQuery);
        } catch (e) { /* ignore */ }

        if (!code && window.location.hash) {
            code = this.parseLobbyCode(window.location.hash);
        }

        if (code) {
            this.setCollabState({ pendingJoinLobbyId: code });
        }
        return code;
    },

    hasPendingInvite() {
        return !!this.getState().pendingJoinLobbyId;
    },

    async onUserAuthenticated(user) {
        if (!user) return;
        const pending = this.getState().pendingJoinLobbyId;
        if (pending) {
            this.setCollabState({ pendingJoinLobbyId: null });
            await this.joinLobby(pending, { fromInviteLink: true });
        } else {
            this.renderLobbyUI();
        }
    },

    getParticipantColor(uid) {
        if (!uid) return this.AVATAR_COLORS[0];
        let hash = 0;
        for (let i = 0; i < uid.length; i++) {
            hash = ((hash << 5) - hash) + uid.charCodeAt(i);
            hash |= 0;
        }
        return this.AVATAR_COLORS[Math.abs(hash) % this.AVATAR_COLORS.length];
    },

    getInitials(name) {
        const clean = (name || 'U').trim();
        if (!clean) return 'U';
        const parts = clean.split(/\s+/).filter(Boolean);
        if (parts.length >= 2) {
            return (parts[0][0] + parts[1][0]).toUpperCase();
        }
        return clean.slice(0, 2).toUpperCase();
    },

    escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }
};

window.RealtimeManager = RealtimeManager;
