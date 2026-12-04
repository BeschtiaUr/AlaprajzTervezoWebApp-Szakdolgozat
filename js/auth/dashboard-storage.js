// Felhasználói beállítások és tervek felhőalapú mentése / betöltése

function populateSettingsForm() {
    const s = AppStore.state.settings;
    const nameInput = document.getElementById('settingsNameInput');
    const thickInput = document.getElementById('settingDefaultThickness');
    const thickVal = document.getElementById('settingThicknessVal');
    const gridInput = document.getElementById('settingGridSize');
    const gridVal = document.getElementById('settingGridVal');
    const unitSelect = document.getElementById('settingUnitSystem');
    const autoSaveSelect = document.getElementById('settingAutoCloudSave');
    const darkModeCheckbox = document.getElementById('settingDarkMode');

    if (nameInput) nameInput.value = AppStore.state.auth.userName || "User";
    if (thickInput) thickInput.value = s.defaultWallThickness;
    if (thickVal) thickVal.innerText = s.defaultWallThickness;
    if (gridInput) gridInput.value = s.gridSize;
    if (gridVal) gridVal.innerText = s.gridSize;
    if (unitSelect) unitSelect.value = s.unitSystem;
    if (autoSaveSelect) autoSaveSelect.value = String(s.autoCloudSaveMinutes !== undefined ? s.autoCloudSaveMinutes : 5);
    if (darkModeCheckbox) darkModeCheckbox.checked = (s.theme === 'dark');
}

const settingDefaultThickness = document.getElementById('settingDefaultThickness');
if (settingDefaultThickness) {
    settingDefaultThickness.addEventListener('input', (e) => {
        document.getElementById('settingThicknessVal').innerText = e.target.value;
    });
}

const settingGridSize = document.getElementById('settingGridSize');
if (settingGridSize) {
    settingGridSize.addEventListener('input', (e) => {
        document.getElementById('settingGridVal').innerText = e.target.value;
    });
}

const saveProfileBtn = document.getElementById('saveProfileBtn');
if (saveProfileBtn) {
    saveProfileBtn.addEventListener('click', () => {
        const newName = document.getElementById('settingsNameInput').value.trim();
        if (newName && auth.currentUser) {
            auth.currentUser.updateProfile({ displayName: newName }).then(() => {
                userName = newName;
                const sideName = document.getElementById('userNameInput');
                if (sideName) sideName.value = newName;
                const avatarEl = document.getElementById('userAvatarInitials');
                if (avatarEl) avatarEl.innerText = newName.charAt(0).toUpperCase();
                if (window.SocialManager) SocialManager.onProfileNameUpdated(newName);

                const fb = document.getElementById('profileSaveFeedback');
                if (fb) {
                    fb.style.display = 'block';
                    setTimeout(() => fb.style.display = 'none', 2500);
                }
            });
        }
    });
}

const settingDarkMode = document.getElementById('settingDarkMode');
if (settingDarkMode) {
    settingDarkMode.addEventListener('change', (e) => {
        AppStore.saveSettings({ theme: e.target.checked ? 'dark' : 'light' });
        if (typeof draw === 'function') draw();
    });
}

const saveEditorSettingsBtn = document.getElementById('saveEditorSettingsBtn');
if (saveEditorSettingsBtn) {
    saveEditorSettingsBtn.addEventListener('click', () => {
        const newThickness = parseInt(document.getElementById('settingDefaultThickness').value, 10);
        const newGrid = parseInt(document.getElementById('settingGridSize').value, 10);
        const newUnit = document.getElementById('settingUnitSystem').value;
        const autoSaveEl = document.getElementById('settingAutoCloudSave');
        const darkEl = document.getElementById('settingDarkMode');
        const newAutoSave = autoSaveEl ? parseInt(autoSaveEl.value, 10) : 5;
        const newTheme = (darkEl && darkEl.checked) ? 'dark' : 'light';

        AppStore.saveSettings({
            defaultWallThickness: newThickness,
            gridSize: newGrid,
            unitSystem: newUnit,
            autoCloudSaveMinutes: Number.isFinite(newAutoSave) ? newAutoSave : 5,
            theme: newTheme
        });

        wallThickness = newThickness;
        restartAutoCloudSaveTimer();
        if (typeof syncUnitLabelsUI === 'function') syncUnitLabelsUI();
        if (typeof draw === 'function') draw();

        const fb = document.getElementById('settingsSaveFeedback');
        if (fb) {
            fb.style.display = 'block';
            setTimeout(() => fb.style.display = 'none', 2500);
        }
    });
}

// Felhő mentés és betöltés (firestore + wallheight + cache szinkron)
function loadSpecificPlan(planID, planData) {
    switchScreen('editor');

    nodes.length = 0;
    walls.length = 0;
    windows.length = 0;
    doors.length = 0;
    furnitures.length = 0;

    if (planData.nodes) nodes.push(...planData.nodes);
    if (planData.walls) walls.push(...planData.walls);
    if (planData.windows) windows.push(...planData.windows);
    if (planData.doors) doors.push(...planData.doors);
    if (planData.furnitures) furnitures.push(...planData.furnitures);

    loadFloorplan(planID);
}

function saveFloorplan(options = {}) {
    const { silent = false } = options;
    const user = auth.currentUser;
    if (!user) return;

    const curFloorPattern = (floorPlans[currentFloor] && floorPlans[currentFloor].floorPattern) || 'smooth';
    floorPlans[currentFloor] = {
        nodes: nodes, walls: walls, windows: windows, doors: doors, furnitures: furnitures, floorPattern: curFloorPattern, historyStack: []
    };

    const nowTime = new Date().toLocaleTimeString('hu-HU');
    const isSharedEditor = !!(currentPlanId && currentPlanOwnerUid && currentPlanOwnerUid !== user.uid);

    if (currentPlanId === null) {
        if (silent) return; // Automatikus mentés nem nyit felugró promptot névtelen tervnél
        const promptedName = prompt("Add meg az új alaprajz nevét:", currentPlanName || "Új alaprajz");
        if (promptedName === null) return; // Mégse gomb
        const planName = promptedName.trim() || "Új alaprajz";
        currentPlanName = planName;
        currentPlanOwnerUid = user.uid;

        const dataToSave = {
            userId: user.uid,
            ownerName: (AppStore.state.auth.userName || user.displayName || "Felhasználó").slice(0, 80),
            planName,
            floorPlans: floorPlans,
            currentFloor: currentFloor,
            wallHeight: wallHeight || 135,
            bgImageData: bgImage ? bgImage.src : null,
            bgOpacity: bgOpacity,
            isDeleted: false,
            sharedWith: [],
            sharedWithInfo: {},
            activeLobbyId: (window.RealtimeManager && RealtimeManager.isInLobby()) ? RealtimeManager.getState().lobbyId : null,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        };

        db.collection("floorplans").add(dataToSave)
            .then((docRef) => {
                currentPlanId = docRef.id;
                AppStore.saveToLocalCache();
                AppStore.markCloudSynced();
                AppStore.updateCacheStatusUI(`Felhőbe mentve (${nowTime})`, true);
                alert("Az új terv sikeresen elmentve a felhőbe!");
            })
            .catch((err) => {
                console.error("Mentési hiba:", err);
                alert("Nem sikerült menteni a tervet a felhőbe.");
            });
    } else if (isSharedEditor) {
        // Megosztott terv mentése meghívott munkatársként (csak a tartalmi mezők módosíthatók)
        const collabPayload = {
            floorPlans: floorPlans,
            currentFloor: currentFloor,
            wallHeight: wallHeight || 135,
            bgImageData: bgImage ? bgImage.src : null,
            bgOpacity: bgOpacity,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        };
        db.collection("floorplans").doc(currentPlanId).update(collabPayload)
            .then(() => {
                AppStore.saveToLocalCache();
                AppStore.markCloudSynced();
                AppStore.updateCacheStatusUI(silent ? `Auto-mentve (${nowTime})` : `Közös terv mentve (${nowTime})`, true);
                if (!silent) alert("A közös terv sikeresen frissítve a felhőben!");
            })
            .catch((err) => {
                console.error("Közös terv mentési hiba:", err);
                if (!silent) alert("Nem sikerült menteni a közös tervet.");
            });
    } else {
        const dataToSave = {
            userId: user.uid,
            ownerName: (AppStore.state.auth.userName || user.displayName || "Felhasználó").slice(0, 80),
            floorPlans: floorPlans,
            currentFloor: currentFloor,
            wallHeight: wallHeight || 135,
            bgImageData: bgImage ? bgImage.src : null,
            bgOpacity: bgOpacity,
            isDeleted: false,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        };
        db.collection("floorplans").doc(currentPlanId).set(dataToSave, { merge: true })
            .then(() => {
                AppStore.saveToLocalCache();
                AppStore.markCloudSynced();
                AppStore.updateCacheStatusUI(silent ? `Auto-mentve (${nowTime})` : `Felhőbe mentve (${nowTime})`, true);
                if (!silent) alert("A terv sikeresen frissítve a felhőben!");
            })
            .catch((err) => {
                console.error("Mentési hiba:", err);
                if (!silent) alert("Nem sikerült frissíteni a tervet a felhőben.");
            });
    }
}

function loadFloorplan(planID) {
    db.collection("floorplans").doc(planID).get()
        .then((doc) => {
            if (doc.exists) {
                const data = doc.data();
                currentPlanOwnerUid = data.userId || null;
                currentPlanName = data.planName || "Mentett terv";
                wallHeight = data.wallHeight || 135;
                syncWallHeightUI();

                if (data.floorPlans) {
                    floorPlans = data.floorPlans;
                    currentFloor = data.currentFloor || 0;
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
                const activeFloor = floorPlans[currentFloor];

                nodes.length = 0; if (activeFloor.nodes) nodes.push(...activeFloor.nodes);
                walls.length = 0; if (activeFloor.walls) walls.push(...activeFloor.walls);
                windows.length = 0; if (activeFloor.windows) windows.push(...activeFloor.windows);
                doors.length = 0; if (activeFloor.doors) doors.push(...activeFloor.doors);
                furnitures.length = 0; if (activeFloor.furnitures) furnitures.push(...activeFloor.furnitures);
                historyStack.length = 0;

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
                        if (typeof draw === "function") draw();
                    };
                    img.src = data.bgImageData;
                }

                AppStore.state.project.isCloudSynced = true;
                AppStore.updateCacheStatusUI('Felhőből betöltve', true);
                if (window.Viewer3D) Viewer3D.needsInitialFocus = true;

                setTimeout(() => {
                    if (typeof updateFloorIndicator === "function") updateFloorIndicator();
                    if (typeof center2DViewOnPlan === "function") center2DViewOnPlan();
                    else if (typeof draw === "function") draw();
                    if (typeof notify3DSceneChanged === "function") notify3DSceneChanged(true);
                    if (typeof updateDataBar === "function") updateDataBar();
                }, 100);
            }
        })
        .catch((error) => console.error("Hiba a betöltés során:", error));
}
