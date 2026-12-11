// Firebase konfiguráció
const firebaseConfig = {
  apiKey: "AIzaSyDHaYZpz2GhafrWh9mxac6bBae2t6cWV70",
  authDomain: "alaprajztervezo.firebaseapp.com",
  projectId: "alaprajztervezo",
  storageBucket: "alaprajztervezo.firebasestorage.app",
  messagingSenderId: "1068490270194",
  appId: "1:1068490270194:web:b5468082f3b1355ee6b76b",
  measurementId: "G-L4477L00VP"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();

// DOM elemek
const loginScreen = document.getElementById('login-screen');
const dashboardScreen = document.getElementById('dashboard-screen');
const mainApp = document.getElementById('main-app');
const emailInput = document.getElementById('emailInput');
const passwordInput = document.getElementById('passwordInput');
const registerNameInput = document.getElementById('registerNameInput');
const registerNameGroup = document.getElementById('registerNameGroup');
const authError = document.getElementById('authError');
const loginBtn = document.getElementById('loginBtn');
const registerBtn = document.getElementById('registerBtn');
const tabLoginBtn = document.getElementById('tabLoginBtn');
const tabRegisterBtn = document.getElementById('tabRegisterBtn');
const logoutBtn = document.getElementById('logoutBtn');
const createNewPlanBtn = document.getElementById('createNewPlanBtn');
const dashboardLogoutBtn = document.getElementById('dashboardLogoutBtn');

// Beépített sablonok
const BUILTIN_TEMPLATES = [
    {
        id: 'tpl-studio',
        title: 'Modern Garzonlakás (36 m²)',
        description: 'Egyterű amerikai konyhás nappali hálófülkével és fürdőszobával. Ideális kiindulási alap kisebb lakásokhoz.',
        badge: '1 Szint • Kezdő',
        wallHeight: 135,
        floorPlans: [{
            nodes: [
                { x: 200, y: 140 }, { x: 760, y: 140 },
                { x: 760, y: 540 }, { x: 200, y: 540 },
                { x: 520, y: 140 }, { x: 520, y: 340 },
                { x: 760, y: 340 }
            ],
            walls: [
                { startNode: 0, endNode: 1, thickness: 20 },
                { startNode: 1, endNode: 2, thickness: 20 },
                { startNode: 2, endNode: 3, thickness: 20 },
                { startNode: 3, endNode: 0, thickness: 20 },
                { startNode: 4, endNode: 5, thickness: 14 },
                { startNode: 5, endNode: 6, thickness: 14 }
            ],
            windows: [
                { wallIndex: 0, position: 0.3, length: 80 },
                { wallIndex: 2, position: 0.6, length: 100 }
            ],
            doors: [
                { wallIndex: 3, position: 0.5, length: 50, doorRotation: 0 },
                { wallIndex: 4, position: 0.65, length: 50, doorRotation: 2 }
            ],
            furnitures: [
                { type: 'bed', x: 300, y: 240, angle: 0, size: 100 },
                { type: 'sofa', x: 350, y: 460, angle: 0, size: 110 },
                { type: 'table', x: 620, y: 440, angle: Math.PI / 2, size: 100 }
            ],
            historyStack: []
        }]
    },
    {
        id: 'tpl-family-house',
        title: 'Családi Ház (2 Szintes)',
        description: 'Tágas földszinti nappali-étkező és különálló emeleti hálószobák. Kétszintes topológia.',
        badge: '2 Szint • Haladó',
        wallHeight: 140,
        floorPlans: [
            {
                nodes: [
                    { x: 160, y: 120 }, { x: 840, y: 120 },
                    { x: 840, y: 580 }, { x: 160, y: 580 },
                    { x: 480, y: 120 }, { x: 480, y: 380 },
                    { x: 160, y: 380 }
                ],
                walls: [
                    { startNode: 0, endNode: 1, thickness: 24 },
                    { startNode: 1, endNode: 2, thickness: 24 },
                    { startNode: 2, endNode: 3, thickness: 24 },
                    { startNode: 3, endNode: 0, thickness: 24 },
                    { startNode: 4, endNode: 5, thickness: 16 },
                    { startNode: 5, endNode: 6, thickness: 16 }
                ],
                windows: [
                    { wallIndex: 0, position: 0.75, length: 90 },
                    { wallIndex: 1, position: 0.5, length: 90 },
                    { wallIndex: 2, position: 0.35, length: 100 }
                ],
                doors: [
                    { wallIndex: 2, position: 0.8, length: 55, doorRotation: 1 },
                    { wallIndex: 4, position: 0.5, length: 50, doorRotation: 0 }
                ],
                furnitures: [
                    { type: 'sofa', x: 660, y: 240, angle: 0, size: 120 },
                    { type: 'table', x: 660, y: 440, angle: 0, size: 110 },
                    { type: 'bed', x: 300, y: 240, angle: 0, size: 100 }
                ],
                historyStack: []
            },
            {
                nodes: [
                    { x: 160, y: 120 }, { x: 840, y: 120 },
                    { x: 840, y: 580 }, { x: 160, y: 580 },
                    { x: 500, y: 120 }, { x: 500, y: 580 }
                ],
                walls: [
                    { startNode: 0, endNode: 1, thickness: 24 },
                    { startNode: 1, endNode: 2, thickness: 24 },
                    { startNode: 2, endNode: 3, thickness: 24 },
                    { startNode: 3, endNode: 0, thickness: 24 },
                    { startNode: 4, endNode: 5, thickness: 16 }
                ],
                windows: [
                    { wallIndex: 0, position: 0.25, length: 80 },
                    { wallIndex: 0, position: 0.75, length: 80 }
                ],
                doors: [
                    { wallIndex: 4, position: 0.5, length: 50, doorRotation: 2 }
                ],
                furnitures: [
                    { type: 'bed', x: 320, y: 320, angle: 0, size: 110 },
                    { type: 'bed', x: 680, y: 320, angle: 0, size: 110 }
                ],
                historyStack: []
            }
        ]
    },
    {
        id: 'tpl-office',
        title: 'Közösségi Irodatér és Tárgyaló',
        description: 'Open-office elrendezés leválasztott üvegfalú tárgyalóval és munkaállomásokkal.',
        badge: '1 Szint • Iroda',
        wallHeight: 150,
        floorPlans: [{
            nodes: [
                { x: 140, y: 120 }, { x: 860, y: 120 },
                { x: 860, y: 580 }, { x: 140, y: 580 },
                { x: 600, y: 120 }, { x: 600, y: 360 },
                { x: 860, y: 360 }
            ],
            walls: [
                { startNode: 0, endNode: 1, thickness: 22 },
                { startNode: 1, endNode: 2, thickness: 22 },
                { startNode: 2, endNode: 3, thickness: 22 },
                { startNode: 3, endNode: 0, thickness: 22 },
                { startNode: 4, endNode: 5, thickness: 12 },
                { startNode: 5, endNode: 6, thickness: 12 }
            ],
            windows: [
                { wallIndex: 0, position: 0.25, length: 100 },
                { wallIndex: 0, position: 0.5, length: 100 },
                { wallIndex: 4, position: 0.4, length: 70 }
            ],
            doors: [
                { wallIndex: 3, position: 0.5, length: 60, doorRotation: 0 },
                { wallIndex: 5, position: 0.5, length: 50, doorRotation: 1 }
            ],
            furnitures: [
                { type: 'table', x: 320, y: 260, angle: 0, size: 110 },
                { type: 'table', x: 450, y: 260, angle: 0, size: 110 },
                { type: 'table', x: 730, y: 240, angle: Math.PI / 2, size: 130 },
                { type: 'sofa', x: 360, y: 490, angle: 0, size: 110 }
            ],
            historyStack: []
        }]
    }
];

let cachedUserPlans = [];
const TRASH_RETENTION_DAYS = 30;
let autoCloudSaveTimerId = null;

function stopAutoCloudSaveTimer() {
    if (autoCloudSaveTimerId) {
        clearInterval(autoCloudSaveTimerId);
        autoCloudSaveTimerId = null;
    }
}

function restartAutoCloudSaveTimer() {
    stopAutoCloudSaveTimer();
    const mins = parseInt(AppStore.state.settings.autoCloudSaveMinutes, 10) || 0;
    if (mins <= 0) return;

    autoCloudSaveTimerId = setInterval(() => {
        if (!auth.currentUser) return;
        if (!navigator.onLine) return;
        if (AppStore.state.navigation.activeScreen !== 'editor') return;
        if (AppStore._isLoadingPlan || AppStore._cloudSaveInFlight) return;
        if (!currentPlanId) {
            AppStore.saveToLocalCache();
            return;
        }
        if (AppStore.state.project.isCloudSynced) return;
        saveFloorplan({ silent: true });
    }, mins * 60 * 1000);
}

function switchScreen(screenName) {
    AppStore.setState('navigation', { activeScreen: screenName }, 'ui');
    loginScreen.style.display = screenName === 'login' ? 'flex' : 'none';
    dashboardScreen.style.display = screenName === 'dashboard' ? 'flex' : 'none';
    mainApp.style.display = screenName === 'editor' ? 'flex' : 'none';

    if (screenName !== 'editor') {
        stopAutoCloudSaveTimer();
        if (window.Viewer3D) {
            Viewer3D.onExit3DView();
            if (typeof Viewer3D.clearSceneMemory === 'function') Viewer3D.clearSceneMemory();
        }
    }
    if (screenName === 'dashboard') {
        checkLocalCacheBanner();
    }
    if (screenName === 'editor') {
        if (window.Viewer3D) Viewer3D.resetSessionCamera();
        if (typeof switchViewMode === 'function') switchViewMode('2d');
        if (typeof center2DViewOnPlan === 'function') center2DViewOnPlan();
        if (typeof syncUnitLabelsUI === 'function') syncUnitLabelsUI();
        AppStore.updateCacheStatusUI('Helyi mentés aktív', false);
        restartAutoCloudSaveTimer();
    }
    if (window.RealtimeManager) {
        RealtimeManager.renderLobbyUI();
    }
}

// Helyi cache ellenőrzése és visszaállítása
function checkLocalCacheBanner() {
    const banner = document.getElementById('localCacheRecoveryBanner');
    const details = document.getElementById('localCacheRecoveryDetails');
    if (!banner) return;

    const cached = AppStore.getLocalCache();
    const uid = auth.currentUser ? auth.currentUser.uid : null;
    const belongsToUser = !cached || !cached.userId || !uid || cached.userId === uid;
    const hasFloors = cached && Array.isArray(cached.floorPlans) && cached.floorPlans.some(
        f => (f && Array.isArray(f.walls) && f.walls.length > 0) || (f && Array.isArray(f.furnitures) && f.furnitures.length > 0)
    );

    if (cached && belongsToUser && hasFloors && cached.isCloudSynced !== true) {
        if (details) {
            const title = cached.currentPlanName || 'Névtelen alaprajz';
            const when = cached.savedAtTime ? `mentve: ${cached.savedAtTime}` : 'helyi gyorsítótár';
            details.innerText = `„${title}” (${when}) – adatvesztés nélkül visszaállítható.`;
        }
        banner.style.display = 'flex';
    } else {
        banner.style.display = 'none';
    }
}

const restoreCacheBtn = document.getElementById('restoreCacheBtn');
if (restoreCacheBtn) {
    restoreCacheBtn.addEventListener('click', () => {
        const cached = AppStore.getLocalCache();
        if (!cached) return;

        AppStore.resetEditorSession();
        currentPlanId = cached.currentPlanId || null;
        currentPlanOwnerUid = cached.currentPlanOwnerUid || (auth.currentUser ? auth.currentUser.uid : null);
        currentPlanName = cached.currentPlanName || "Visszaállított terv";
        floorPlans = JSON.parse(JSON.stringify(cached.floorPlans));
        currentFloor = Math.max(0, Math.min(floorPlans.length - 1, cached.currentFloor || 0));
        wallHeight = cached.wallHeight || 135;
        bgOpacity = cached.bgOpacity !== undefined ? cached.bgOpacity : 1.0;

        const active = floorPlans[currentFloor] || floorPlans[0];
        if (active && active.nodes) nodes.push(...JSON.parse(JSON.stringify(active.nodes)));
        if (active && active.walls) walls.push(...JSON.parse(JSON.stringify(active.walls)));
        if (active && active.windows) windows.push(...JSON.parse(JSON.stringify(active.windows)));
        if (active && active.doors) doors.push(...JSON.parse(JSON.stringify(active.doors)));
        if (active && active.furnitures) furnitures.push(...JSON.parse(JSON.stringify(active.furnitures)));
        const hasContent = floorPlans.some(f => (f && f.walls && f.walls.length > 0) || (f && f.furnitures && f.furnitures.length > 0));
        if (hasContent && currentPlanId) AppStore._lastKnownNonEmptyPlanId = currentPlanId;

        syncWallHeightUI();
        switchScreen('editor');
        AppStore.updateCacheStatusUI(`Cache visszaállítva (${cached.savedAtTime || 'helyi'})`, false);
        if (typeof updateFloorIndicator === 'function') updateFloorIndicator();
        if (typeof center2DViewOnPlan === 'function') center2DViewOnPlan();
        else if (typeof draw === 'function') draw();
        if (typeof updateDataBar === 'function') updateDataBar();
        if (typeof notify3DSceneChanged === 'function') notify3DSceneChanged(true);
    });
}

const discardCacheBtn = document.getElementById('discardCacheBtn');
if (discardCacheBtn) {
    discardCacheBtn.addEventListener('click', () => {
        AppStore.clearLocalCache();
        checkLocalCacheBanner();
    });
}

function syncWallHeightUI() {
    const hCm = Math.round((wallHeight || 135) * CM_PER_PX);
    const hInput = document.getElementById('wallHeightInputCm');
    const hSlider = document.getElementById('wallHeightSliderCm');
    if (hInput) hInput.value = hCm;
    if (hSlider) hSlider.value = hCm;
}

// Bejelentkezés / Regisztráció Fülváltás
if (tabLoginBtn && tabRegisterBtn) {
    tabLoginBtn.addEventListener('click', () => {
        tabLoginBtn.classList.add('active');
        tabRegisterBtn.classList.remove('active');
        registerNameGroup.style.display = 'none';
        loginBtn.style.display = 'block';
        registerBtn.style.display = 'none';
        authError.style.display = 'none';
    });

    tabRegisterBtn.addEventListener('click', () => {
        tabRegisterBtn.classList.add('active');
        tabLoginBtn.classList.remove('active');
        registerNameGroup.style.display = 'flex';
        loginBtn.style.display = 'none';
        registerBtn.style.display = 'block';
        authError.style.display = 'none';
    });
}

// Dashboard Oldalsáv Navigáció
const dashNavBtns = document.querySelectorAll('.dash-nav-btn');
const sectionMeta = {
    'my-plans': { title: 'Saját tervek', subtitle: 'Kezeld a felhőbe mentett építészeti alaprajzaidat.', showSearch: true },
    'templates': { title: 'Sablonok', subtitle: 'Indulj előre felépített, szabványos alaprajzi modellekből.', showSearch: false },
    'shared-plans': { title: 'Velem megosztott tervek', subtitle: 'Projektek, amelyekbe ismerőseid meghívtak dolgozni.', showSearch: true },
    'friends': { title: 'Ismerősök és csapat', subtitle: 'Vegyél fel új embereket e-mail cím alapján, hogy egy kattintással meghívhasd őket a terveidbe.', showSearch: false },
    'trash': { title: 'Lomtár', subtitle: 'Átmenetileg törölt tervek visszaállítása vagy végleges megsemmisítése.', showSearch: true },
    'help': { title: 'Súgó és Irányítás', subtitle: 'Billentyűparancsok és tervezési segédlet a 2D/3D szerkesztőhöz.', showSearch: false },
    'settings': { title: 'Beállítások', subtitle: 'Személyre szabhatod a profilodat és a szerkesztő alapértelmezett paramétereit.', showSearch: false }
};

dashNavBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        const targetTab = btn.dataset.tab;
        AppStore.setState('navigation', { activeTab: targetTab }, 'ui');

        dashNavBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        document.querySelectorAll('.dash-tab-content').forEach(sec => {
            sec.style.display = 'none';
        });
        const activeSection = document.getElementById(`tab-${targetTab}`);
        if (activeSection) activeSection.style.display = 'block';

        const meta = sectionMeta[targetTab];
        if (meta) {
            document.getElementById('dashboardSectionTitle').innerText = meta.title;
            document.getElementById('dashboardSectionSubtitle').innerText = meta.subtitle;
            document.getElementById('searchBarContainer').style.display = meta.showSearch ? 'block' : 'none';
        }

        if (targetTab === 'templates') renderTemplates();
        if (targetTab === 'my-plans' || targetTab === 'trash') renderPlanLists();
        if (targetTab === 'shared-plans' && window.SocialManager) SocialManager.renderSharedPlans();
        if (targetTab === 'friends' && window.SocialManager) SocialManager.renderFriendsUI();
        if (targetTab === 'settings') populateSettingsForm();
    });
});

const planSearchInput = document.getElementById('planSearchInput');
if (planSearchInput) {
    planSearchInput.addEventListener('input', (e) => {
        AppStore.setState('navigation', { searchQuery: e.target.value.toLowerCase() }, 'ui');
        renderPlanLists();
        if (window.SocialManager) SocialManager.renderSharedPlans();
    });
}

createNewPlanBtn.addEventListener('click', () => {
    AppStore.resetEditorSession();
    syncWallHeightUI();
    switchScreen('editor');

    const thicknessSlider = document.getElementById('thicknessSlider');
    const thicknessDisplay = document.getElementById('thicknessDisplay');
    const unitFactor = (window.AppStore && typeof AppStore.getUnitFactor === 'function') ? AppStore.getUnitFactor() : CM_PER_PX;
    if (thicknessSlider) thicknessSlider.value = wallThickness;
    if (thicknessDisplay) thicknessDisplay.innerText = Math.round(wallThickness * unitFactor);

    if (typeof updateFloorIndicator === 'function') updateFloorIndicator();
    if (typeof draw === 'function') draw();
    if (typeof updateDataBar === 'function') updateDataBar();
});

dashboardLogoutBtn.addEventListener('click', async () => {
    if (window.RealtimeManager && RealtimeManager.isInLobby()) {
        await RealtimeManager.leaveLobby({ silent: true });
    }
    if (window.SocialManager) {
        await SocialManager.markOfflineBeforeSignOut();
    }
    auth.signOut().then(() => {
        emailInput.value = '';
        passwordInput.value = '';
    });
});

// Auth állapotfigyelő
auth.onAuthStateChanged((user) => {
    if (user) {
        const wasSameUserInEditor = !!(
            AppStore.state.auth.isAuthenticated &&
            AppStore.state.auth.user &&
            AppStore.state.auth.user.uid === user.uid &&
            AppStore.state.navigation.activeScreen === 'editor'
        );

        const resolvedName = user.displayName ? user.displayName : "User";
        AppStore.setState('auth', {
            user: { uid: user.uid, email: user.email },
            userName: resolvedName,
            isAuthenticated: true
        }, 'ui');

        const userNameInputEl = document.getElementById('userNameInput');
        if (userNameInputEl) userNameInputEl.value = resolvedName;

        const userEmailDisplay = document.getElementById('userEmailDisplay');
        if (userEmailDisplay) userEmailDisplay.innerText = user.email;

        const avatarEl = document.getElementById('userAvatarInitials');
        if (avatarEl) avatarEl.innerText = resolvedName.charAt(0).toUpperCase();

        // Token-frissítéskor ne dobjuk ki a szerkesztőből a bejelentkezett felhasználót
        if (wasSameUserInEditor) return;

        switchScreen('dashboard');
        fetchUserPlans(user.uid);
        renderTemplates();

        // Ismerősök, online státusz és megosztott projektek figyelésének indítása
        if (window.SocialManager) {
            SocialManager.onUserAuthenticated(user);
        }

        // Ha meghívó linkkel érkezett (?lobby=...), bejelentkezés után automatikus belépés
        if (window.RealtimeManager) {
            RealtimeManager.init();
            RealtimeManager.onUserAuthenticated(user);
        }
    } else {
        if (window.RealtimeManager && RealtimeManager.isInLobby()) {
            RealtimeManager.leaveLobby({ silent: true });
        }
        if (window.SocialManager) {
            SocialManager.onUserSignedOut();
        }
        cachedUserPlans = [];
        AppStore.setState('auth', { user: null, userName: "User", isAuthenticated: false }, 'ui');
        AppStore.resetEditorSession();
        switchScreen('login');
    }
});

// Login / register / logout
loginBtn.addEventListener('click', () => {
    authError.style.display = 'none';
    auth.signInWithEmailAndPassword(emailInput.value.trim(), passwordInput.value)
        .catch(error => {
            authError.innerText = "Sikertelen belépés: " + error.message;
            authError.style.display = 'block';
        });
});

registerBtn.addEventListener('click', () => {
    authError.style.display = 'none';
    const customName = registerNameInput ? registerNameInput.value.trim() : "";
    auth.createUserWithEmailAndPassword(emailInput.value.trim(), passwordInput.value)
        .then((cred) => {
            if (customName && cred.user) {
                return cred.user.updateProfile({ displayName: customName }).then(() => {
                    userName = customName;
                    const sideName = document.getElementById('userNameInput');
                    if (sideName) sideName.value = customName;
                    const avatarEl = document.getElementById('userAvatarInitials');
                    if (avatarEl) avatarEl.innerText = customName.charAt(0).toUpperCase();
                    if (window.SocialManager) SocialManager.onProfileNameUpdated(customName);
                });
            }
        })
        .catch(error => {
            authError.innerText = "Sikertelen regisztráció: " + error.message;
            authError.style.display = 'block';
        });
});

logoutBtn.addEventListener('click', async () => {
    if (window.RealtimeManager && RealtimeManager.isInLobby()) {
        try {
            await RealtimeManager.flushPendingDragSync();
            await RealtimeManager._commitChain.catch(() => {});
        } catch (e) {}
    }
    if (window.AppStore && AppStore.state.navigation.activeScreen === 'editor') {
        AppStore.saveToLocalCache();
        if (currentPlanId && !AppStore.state.project.isCloudSynced &&
            auth.currentUser && navigator.onLine && typeof saveFloorplan === 'function') {
            await saveFloorplan({ silent: true });
        }
    }
    if (window.RealtimeManager && RealtimeManager.isInLobby()) {
        await RealtimeManager.leaveLobby({ silent: true });
    }
    if (window.SocialManager) {
        await SocialManager.markOfflineBeforeSignOut();
    }
    auth.signOut().then(() => {
        emailInput.value = '';
        passwordInput.value = '';
    });
});
