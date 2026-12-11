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

// Háttérkép tömörítése a Firestore 950 KB-os méretkorlátjához
function getCompressedBgImageForCloud(imgObj, maxChars = 750000) {
    if (!imgObj || !imgObj.src) return null;
    if (imgObj.src.length <= maxChars) return imgObj.src;
    try {
        const maxDim = 1600;
        const origW = imgObj.naturalWidth || imgObj.width || 1000;
        const origH = imgObj.naturalHeight || imgObj.height || 700;
        const scale = Math.min(1, maxDim / Math.max(origW, origH));
        const off = document.createElement('canvas');
        off.width = Math.max(1, Math.round(origW * scale));
        off.height = Math.max(1, Math.round(origH * scale));
        const g = off.getContext('2d');
        if (!g) return null;
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, off.width, off.height);
        g.drawImage(imgObj, 0, 0, off.width, off.height);

        const qualities = [0.78, 0.62, 0.45, 0.3];
        for (let i = 0; i < qualities.length; i++) {
            const encoded = off.toDataURL('image/jpeg', qualities[i]);
            if (encoded.length <= maxChars) return encoded;
        }
    } catch (e) {
        console.warn('Háttérkép tömörítése sikertelen:', e);
    }
    return null;
}

// Firestore mentéshez megtisztított floorPlans másolat (historyStack nélkül)
function buildCleanFloorPlansForCloud() {
    const cleanList = (Array.isArray(floorPlans) ? floorPlans : []).map(fl => {
        const safe = fl && typeof fl === 'object' ? fl : {};
        return {
            nodes: JSON.parse(JSON.stringify(Array.isArray(safe.nodes) ? safe.nodes : [])),
            walls: JSON.parse(JSON.stringify(Array.isArray(safe.walls) ? safe.walls : [])),
            windows: JSON.parse(JSON.stringify(Array.isArray(safe.windows) ? safe.windows : [])),
            doors: JSON.parse(JSON.stringify(Array.isArray(safe.doors) ? safe.doors : [])),
            furnitures: JSON.parse(JSON.stringify(Array.isArray(safe.furnitures) ? safe.furnitures : [])),
            floorPattern: (typeof safe.floorPattern === 'string' && safe.floorPattern.length <= 24) ? safe.floorPattern : 'smooth',
            historyStack: []
        };
    });

    while (cleanList.length <= currentFloor) {
        cleanList.push({ nodes: [], walls: [], windows: [], doors: [], furnitures: [], floorPattern: 'smooth', historyStack: [] });
    }

    const curPattern = (cleanList[currentFloor] && cleanList[currentFloor].floorPattern) || 'smooth';
    cleanList[currentFloor] = {
        nodes: JSON.parse(JSON.stringify(nodes)),
        walls: JSON.parse(JSON.stringify(walls)),
        windows: JSON.parse(JSON.stringify(windows)),
        doors: JSON.parse(JSON.stringify(doors)),
        furnitures: JSON.parse(JSON.stringify(furnitures)),
        floorPattern: curPattern,
        historyStack: []
    };

    return cleanList;
}

// Felhő mentés és betöltés
function loadSpecificPlan(planID, planData) {
    AppStore._isLoadingPlan = true;
    AppStore.resetEditorSession();
    currentPlanId = planID;
    currentPlanOwnerUid = (planData && planData.userId) || (auth.currentUser ? auth.currentUser.uid : null);
    currentPlanName = (planData && planData.planName) || currentPlanName || "Mentett terv";
    switchScreen('editor');
    loadFloorplan(planID);
}

function saveFloorplan(options = {}) {
    const { silent = false } = options;
    const user = auth.currentUser;
    if (!user) return Promise.resolve(false);
    if (AppStore._isLoadingPlan) return Promise.resolve(false);
    if (AppStore._cloudSaveInFlight) {
        if (!silent && typeof showEditorToast === 'function') {
            showEditorToast('A mentés már folyamatban van...');
        }
        return Promise.resolve(false);
    }

    const cleanFloors = buildCleanFloorPlansForCloud();
    const hasAnyContent = cleanFloors.some(
        f => (f.walls && f.walls.length > 0) || (f.furnitures && f.furnitures.length > 0)
    );

    // Ne írjon felül üres vászonnal egy korábban nem üres tervet
    if (silent && currentPlanId && !hasAnyContent && AppStore._lastKnownNonEmptyPlanId === currentPlanId) {
        console.warn('Automatikus mentés kihagyva: üres vászon felülírás elleni védelem.');
        return Promise.resolve(false);
    }

    // Aktív szint szinkronizálása tiszta klónként (élő tömbreferencia megosztása nélkül)
    const curHistCopy = [...historyStack];
    floorPlans[currentFloor] = {
        ...JSON.parse(JSON.stringify(cleanFloors[currentFloor])),
        historyStack: curHistCopy
    };

    // Helyi mentés azonnal frissítve a felhőmentés indítása előtt is
    AppStore.saveToLocalCache();
    const saveVersion = AppStore._editVersion;

    const nowTime = new Date().toLocaleTimeString('hu-HU');
    const isSharedEditor = !!(currentPlanId && currentPlanOwnerUid && currentPlanOwnerUid !== user.uid);
    const compressedBg = getCompressedBgImageForCloud(bgImage);

    if (currentPlanId === null) {
        if (silent) return Promise.resolve(false);
        const promptedName = prompt("Add meg az új alaprajz nevét:", currentPlanName || "Új alaprajz");
        if (promptedName === null) return Promise.resolve(false);
        const planName = promptedName.trim() || "Új alaprajz";
        currentPlanName = planName;
        currentPlanOwnerUid = user.uid;

        const collabState = (window.RealtimeManager && RealtimeManager.isInLobby()) ? RealtimeManager.getState() : null;
        const newActiveLobbyId = (collabState && collabState.isHost && !collabState.linkedPlanId) ? collabState.lobbyId : null;

        const dataToSave = {
            userId: user.uid,
            ownerName: (AppStore.state.auth.userName || user.displayName || "Felhasználó").slice(0, 80),
            planName,
            floorPlans: cleanFloors,
            currentFloor: currentFloor,
            wallHeight: wallHeight || 135,
            bgImageData: compressedBg,
            bgOpacity: bgOpacity,
            isDeleted: false,
            sharedWith: [],
            sharedWithInfo: {},
            activeLobbyId: newActiveLobbyId,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        };

        AppStore._cloudSaveInFlight = true;
        return db.collection("floorplans").add(dataToSave)
            .then((docRef) => {
                currentPlanId = docRef.id;
                if (hasAnyContent) AppStore._lastKnownNonEmptyPlanId = docRef.id;
                if (newActiveLobbyId && window.RealtimeManager && RealtimeManager.getState().lobbyId === newActiveLobbyId) {
                    RealtimeManager.setCollabState({ linkedPlanId: docRef.id });
                    db.collection('lobbies').doc(newActiveLobbyId).update({
                        planId: docRef.id,
                        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                    }).catch(() => {});
                }
                const stillCurrent = AppStore.markCloudSynced(saveVersion);
                AppStore.updateCacheStatusUI(stillCurrent ? `Felhőbe mentve (${nowTime})` : `Helyi mentés (${nowTime})`, stillCurrent);
                alert("Az új terv sikeresen elmentve a felhőbe!");
                return true;
            })
            .catch((err) => {
                console.error("Mentési hiba:", err);
                AppStore.updateCacheStatusUI('Felhőmentés sikertelen (helyben mentve)', false);
                alert("Nem sikerült menteni a tervet a felhőbe. A munkád helyben el van mentve a böngészőben.");
                return false;
            })
            .finally(() => {
                AppStore._cloudSaveInFlight = false;
            });
    } else if (isSharedEditor) {
        const linkedLobbyId = (
            window.RealtimeManager &&
            RealtimeManager.isInLobby() &&
            RealtimeManager.getState().linkedPlanId === currentPlanId
        ) ? RealtimeManager.getState().lobbyId : null;

        const collabPayload = {
            floorPlans: cleanFloors,
            currentFloor: currentFloor,
            wallHeight: wallHeight || 135,
            bgImageData: compressedBg,
            bgOpacity: bgOpacity,
            activeLobbyId: linkedLobbyId,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        };
        AppStore._cloudSaveInFlight = true;
        return db.collection("floorplans").doc(currentPlanId).update(collabPayload)
            .then(() => {
                if (hasAnyContent) AppStore._lastKnownNonEmptyPlanId = currentPlanId;
                const stillCurrent = AppStore.markCloudSynced(saveVersion);
                AppStore.updateCacheStatusUI(
                    stillCurrent ? (silent ? `Auto-mentve (${nowTime})` : `Közös terv mentve (${nowTime})`) : `Helyi mentés (${nowTime})`,
                    stillCurrent
                );
                if (!silent) alert("A közös terv sikeresen frissítve a felhőben!");
                return true;
            })
            .catch((err) => {
                console.error("Közös terv mentési hiba:", err);
                AppStore.updateCacheStatusUI('Felhőmentés sikertelen (helyben mentve)', false);
                if (!silent) alert("Nem sikerült menteni a közös tervet. A változtatások helyben megmaradtak.");
                else if (typeof showEditorToast === 'function') showEditorToast('Az automatikus felhőmentés nem sikerült, de helyben mentve van.');
                return false;
            })
            .finally(() => {
                AppStore._cloudSaveInFlight = false;
            });
    } else {
        const linkedLobbyId = (
            window.RealtimeManager &&
            RealtimeManager.isInLobby() &&
            RealtimeManager.getState().linkedPlanId === currentPlanId
        ) ? RealtimeManager.getState().lobbyId : null;

        const dataToSave = {
            userId: user.uid,
            ownerName: (AppStore.state.auth.userName || user.displayName || "Felhasználó").slice(0, 80),
            floorPlans: cleanFloors,
            currentFloor: currentFloor,
            wallHeight: wallHeight || 135,
            bgImageData: compressedBg,
            bgOpacity: bgOpacity,
            isDeleted: false,
            activeLobbyId: linkedLobbyId,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        };
        AppStore._cloudSaveInFlight = true;
        return db.collection("floorplans").doc(currentPlanId).set(dataToSave, { merge: true })
            .then(() => {
                if (hasAnyContent) AppStore._lastKnownNonEmptyPlanId = currentPlanId;
                const stillCurrent = AppStore.markCloudSynced(saveVersion);
                AppStore.updateCacheStatusUI(
                    stillCurrent ? (silent ? `Auto-mentve (${nowTime})` : `Felhőbe mentve (${nowTime})`) : `Helyi mentés (${nowTime})`,
                    stillCurrent
                );
                if (!silent) alert("A terv sikeresen frissítve a felhőben!");
                return true;
            })
            .catch((err) => {
                console.error("Mentési hiba:", err);
                AppStore.updateCacheStatusUI('Felhőmentés sikertelen (helyben mentve)', false);
                if (!silent) alert("Nem sikerült frissíteni a tervet a felhőben. A munkád helyben el van mentve.");
                else if (typeof showEditorToast === 'function') showEditorToast('Az automatikus felhőmentés nem sikerült, de helyben mentve van.');
                return false;
            })
            .finally(() => {
                AppStore._cloudSaveInFlight = false;
            });
    }
}

function loadFloorplan(planID) {
    AppStore._isLoadingPlan = true;
    const loadToken = ++AppStore._loadSeq;
    db.collection("floorplans").doc(planID).get()
        .then((doc) => {
            if (loadToken !== AppStore._loadSeq) return;
            if (doc.exists) {
                const data = doc.data();
                currentPlanId = planID;
                currentPlanOwnerUid = data.userId || null;
                currentPlanName = data.planName || "Mentett terv";
                wallHeight = data.wallHeight || 135;
                syncWallHeightUI();

                const cached = AppStore.getLocalCache();
                const cloudMs = (data.updatedAt && typeof data.updatedAt.toMillis === 'function') ? data.updatedAt.toMillis() : 0;
                const uid = auth.currentUser ? auth.currentUser.uid : null;
                const hasNewerLocal = !!(
                    cached &&
                    cached.currentPlanId === planID &&
                    (!cached.userId || !uid || cached.userId === uid) &&
                    cached.isCloudSynced === false &&
                    Array.isArray(cached.floorPlans) &&
                    cached.savedAt > cloudMs + 2000 &&
                    cached.floorPlans.some(f => (f && f.walls && f.walls.length > 0) || (f && f.furnitures && f.furnitures.length > 0))
                );

                let useLocalCache = false;
                if (hasNewerLocal) {
                    useLocalCache = confirm(
                        `Ehhez a tervhez („${currentPlanName}”) létezik egy frissebb, felhőbe még nem mentett helyi mentés (${cached.savedAtTime || 'helyi'}).\n\n` +
                        `OK = Frissebb helyi munka visszaállítása\nMégse = Korábbi felhőbeli verzió betöltése`
                    );
                }

                if (useLocalCache) {
                    floorPlans = JSON.parse(JSON.stringify(cached.floorPlans));
                    currentFloor = Math.max(0, Math.min(floorPlans.length - 1, cached.currentFloor || 0));
                    wallHeight = cached.wallHeight || wallHeight;
                    syncWallHeightUI();
                } else if (data.floorPlans && Array.isArray(data.floorPlans) && data.floorPlans.length > 0) {
                    floorPlans = JSON.parse(JSON.stringify(data.floorPlans));
                    currentFloor = Math.max(0, Math.min(floorPlans.length - 1, data.currentFloor || 0));
                } else {
                    floorPlans = [{
                        nodes: JSON.parse(JSON.stringify(data.nodes || [])),
                        walls: JSON.parse(JSON.stringify(data.walls || [])),
                        windows: JSON.parse(JSON.stringify(data.windows || [])),
                        doors: JSON.parse(JSON.stringify(data.doors || [])),
                        furnitures: JSON.parse(JSON.stringify(data.furnitures || [])),
                        floorPattern: 'smooth',
                        historyStack: []
                    }];
                    currentFloor = 0;
                }

                const activeFloor = floorPlans[currentFloor] || floorPlans[0];
                nodes.length = 0; if (activeFloor && activeFloor.nodes) nodes.push(...JSON.parse(JSON.stringify(activeFloor.nodes)));
                walls.length = 0; if (activeFloor && activeFloor.walls) walls.push(...JSON.parse(JSON.stringify(activeFloor.walls)));
                windows.length = 0; if (activeFloor && activeFloor.windows) windows.push(...JSON.parse(JSON.stringify(activeFloor.windows)));
                doors.length = 0; if (activeFloor && activeFloor.doors) doors.push(...JSON.parse(JSON.stringify(activeFloor.doors)));
                furnitures.length = 0; if (activeFloor && activeFloor.furnitures) furnitures.push(...JSON.parse(JSON.stringify(activeFloor.furnitures)));
                historyStack.length = 0;
                if (typeof redoStack !== 'undefined' && Array.isArray(redoStack)) redoStack.length = 0;

                const hasContent = floorPlans.some(f => (f && f.walls && f.walls.length > 0) || (f && f.furnitures && f.furnitures.length > 0));
                AppStore._lastKnownNonEmptyPlanId = hasContent ? planID : null;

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
                        if (typeof draw === "function") draw();
                    };
                    img.src = data.bgImageData;
                }

                AppStore._isLoadingPlan = false;
                if (useLocalCache) {
                    AppStore.state.project.isCloudSynced = false;
                    AppStore.updateCacheStatusUI(`Helyi verzió visszaállítva (${cached.savedAtTime || 'helyi'})`, false);
                } else {
                    AppStore.state.project.isCloudSynced = true;
                    AppStore.updateCacheStatusUI('Felhőből betöltve', true);
                }
                if (window.Viewer3D) Viewer3D.needsInitialFocus = true;

                setTimeout(() => {
                    if (loadToken !== AppStore._loadSeq) return;
                    if (typeof updateFloorIndicator === "function") updateFloorIndicator();
                    if (typeof updateFloorPatternUI === "function") updateFloorPatternUI();
                    if (typeof center2DViewOnPlan === "function") center2DViewOnPlan();
                    else if (typeof draw === "function") draw();
                    if (typeof notify3DSceneChanged === "function") notify3DSceneChanged(true);
                    if (typeof updateDataBar === "function") updateDataBar();
                }, 100);
            } else {
                AppStore._isLoadingPlan = false;
            }
        })
        .catch((error) => {
            if (loadToken === AppStore._loadSeq) AppStore._isLoadingPlan = false;
            console.error("Hiba a betöltés során:", error);
        });
}
