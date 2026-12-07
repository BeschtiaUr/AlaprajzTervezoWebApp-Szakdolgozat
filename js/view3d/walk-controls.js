// Belső séta kamera mód, billentyűzet és egér vezérlés
Object.assign(Viewer3D, {
    resetWalkPosition(skipRender = false) {
        if (!this.camera) return;
        const startFloor = currentFloor || 0;
        const fp = floorPlans[startFloor] || { nodes, walls, windows, doors, furnitures };
        const hPx = wallHeight || 135;
        const floorStep = hPx + this.SLAB_THICKNESS;
        this.walkState.currentWalkFloor = startFloor;
        this.walkState.floorStep = floorStep;
        this.walkState.colliders = this.walkState.collidersByFloor[startFloor] || this.buildWalkColliders(fp);
        const spawn = this.findWalkSpawnPoint(fp);
        const footY = startFloor * floorStep + this.SLAB_THICKNESS;
        this.walkState.currentFootY = footY;
        const eyeY = footY + this.getWalkEyeHeight();

        this.camera.position.set(spawn.x, eyeY, spawn.z);
        this.walkState.yaw = spawn.yaw;
        this.walkState.pitch = -0.04;
        this.camera.rotation.order = 'YXZ';
        this.camera.rotation.set(this.walkState.pitch, this.walkState.yaw, 0);

        this.updateCameraModeUI();
        if (!skipRender && this.renderer && this.scene) {
            this.renderer.render(this.scene, this.camera);
        }
    },

    setCameraMode(mode) {
        if (mode !== 'orbit' && mode !== 'walk') mode = 'orbit';
        if (!this.isInitialized && (viewMode === '3d' || viewMode === 'split')) {
            this.init();
        }

        const prevMode = this.cameraMode;
        this.cameraMode = mode;
        if (typeof AppStore !== 'undefined') {
            AppStore.state.editor.cameraMode = mode;
        }

        this.walkState.keys = {};
        this.walkState.isDraggingLook = false;

        if (mode === 'walk') {
            if (prevMode === 'orbit' && this.camera && this.controls) {
                this._savedOrbitState = {
                    position: this.camera.position.clone(),
                    target: this.controls.target.clone()
                };
            }
            if (this.controls) {
                this.controls.enabled = false;
            }
            // Belső sétában megjelenítjük az összes felsőbb szintet és a plafont (lépcsőház-kivágással)
            this.rebuild3DScene();
            if (this.camera) {
                this.camera.fov = 60;
                this.camera.updateProjectionMatrix();
                this.resetWalkPosition();
            }
            this.walkState.lastFrameTime = performance.now();
        } else {
            this.exitPointerLock();
            if (this.camera) {
                this.camera.rotation.order = 'XYZ';
                this.camera.fov = 45;
                this.camera.updateProjectionMatrix();
            }
            // Külső nézetben visszaállítjuk a felülről nyitott szint-vágást
            this.rebuild3DScene();
            if (this.controls) {
                this.controls.enabled = true;
                if (this._savedOrbitState) {
                    this.camera.position.copy(this._savedOrbitState.position);
                    this.controls.target.copy(this._savedOrbitState.target);
                    this.controls.update();
                } else {
                    this.focusOnBuilding(true);
                }
            }
        }

        this.updateCameraModeUI();
        if (this.renderer && this.scene && this.camera) {
            this.renderer.render(this.scene, this.camera);
        }
    },

    exitPointerLock() {
        if (document.pointerLockElement && document.exitPointerLock) {
            try {
                document.exitPointerLock();
            } catch (e) { /* ignore */ }
        }
        this.walkState.isPointerLocked = false;
    },

    onExit3DView() {
        this.exitPointerLock();
        this.walkState.keys = {};
        this.walkState.isDraggingLook = false;
        this.updateCameraModeUI();
    },

    resetSessionCamera() {
        this._savedOrbitState = null;
        this.needsInitialFocus = true;
        if (this.cameraMode !== 'orbit') {
            this.setCameraMode('orbit');
        } else {
            this.onExit3DView();
        }
    },

    initWalkControls() {
        if (this._walkControlsBound || !this.renderer) return;
        this._walkControlsBound = true;

        const dom = this.renderer.domElement;

        dom.addEventListener('mousedown', (e) => {
            if (this.cameraMode !== 'walk') return;
            if (e.button !== 0) return;
            this.walkState.isDraggingLook = true;
            this.walkState.lastDragX = e.clientX;
            this.walkState.lastDragY = e.clientY;
            this.walkState.downX = e.clientX;
            this.walkState.downY = e.clientY;
            this.walkState.didDrag = false;
        });

        window.addEventListener('mousemove', (e) => {
            if (this.cameraMode !== 'walk') return;
            if (viewMode !== '3d' && viewMode !== 'split') return;

            if (this.walkState.isPointerLocked) {
                const sens = this.walkState.mouseSensitivity;
                this.walkState.yaw -= (e.movementX || 0) * sens;
                this.walkState.pitch -= (e.movementY || 0) * sens;
                this.walkState.pitch = Math.max(-Math.PI * 0.44, Math.min(Math.PI * 0.44, this.walkState.pitch));
            } else if (this.walkState.isDraggingLook) {
                const dx = e.clientX - this.walkState.lastDragX;
                const dy = e.clientY - this.walkState.lastDragY;
                this.walkState.lastDragX = e.clientX;
                this.walkState.lastDragY = e.clientY;

                if (Math.hypot(e.clientX - this.walkState.downX, e.clientY - this.walkState.downY) > 4) {
                    this.walkState.didDrag = true;
                }

                const sens = this.walkState.mouseSensitivity * 1.25;
                this.walkState.yaw -= dx * sens;
                this.walkState.pitch -= dy * sens;
                this.walkState.pitch = Math.max(-Math.PI * 0.44, Math.min(Math.PI * 0.44, this.walkState.pitch));
            }
        });

        window.addEventListener('mouseup', () => {
            if (!this.walkState.isDraggingLook) return;
            this.walkState.isDraggingLook = false;
        });

        // Rövid kattintás a 3D vásznon Belső Séta módban: FPS Pointer Lock aktiválása
        dom.addEventListener('click', () => {
            if (this.cameraMode !== 'walk') return;
            if (viewMode !== '3d' && viewMode !== 'split') return;
            if (this.walkState.didDrag) {
                this.walkState.didDrag = false;
                return;
            }
            if (!this.walkState.isPointerLocked && dom.requestPointerLock) {
                try {
                    dom.requestPointerLock();
                } catch (e) { /* egyes környezetekben opcionális */ }
            }
        });

        document.addEventListener('pointerlockchange', () => {
            const locked = (document.pointerLockElement === dom);
            this.walkState.isPointerLocked = locked;
            if (!locked) {
                this.walkState.isDraggingLook = false;
            }
            this.updateCameraModeUI();
        });

        window.addEventListener('keydown', (e) => {
            if (this.cameraMode !== 'walk') return;
            if (viewMode !== '3d' && viewMode !== 'split') return;
            const activeTag = document.activeElement ? document.activeElement.tagName : '';
            if (['INPUT', 'TEXTAREA', 'SELECT'].includes(activeTag)) return;

            const code = e.code || '';
            const key = (e.key || '').toLowerCase();
            if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].includes(code) ||
                ['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(key)) {
                if (code.startsWith('Arrow') || key.startsWith('arrow')) {
                    e.preventDefault();
                }
                this.walkState.keys[code || key] = true;
                this.walkState.keys[key] = true;
            }
        });

        window.addEventListener('keyup', (e) => {
            const code = e.code || '';
            const key = (e.key || '').toLowerCase();
            delete this.walkState.keys[code];
            delete this.walkState.keys[key];
        });

        window.addEventListener('blur', () => {
            this.walkState.keys = {};
            this.walkState.isDraggingLook = false;
        });
    },

    updateWalkCamera(dt) {
        if (!this.camera) return;
        const ws = this.walkState;
        const k = ws.keys;
        const floorStep = ws.floorStep || ((wallHeight || 135) + this.SLAB_THICKNESS);

        // Billentyűzetes elfordulás (Q/E, laptop érintőpadhoz is kényelmes)
        if (k['KeyQ'] || k['q']) ws.yaw += ws.turnSpeed * dt;
        if (k['KeyE'] || k['e']) ws.yaw -= ws.turnSpeed * dt;

        let moveForward = 0;
        let moveRight = 0;
        if (k['KeyW'] || k['w'] || k['ArrowUp'] || k['arrowup']) moveForward += 1;
        if (k['KeyS'] || k['s'] || k['ArrowDown'] || k['arrowdown']) moveForward -= 1;
        if (k['KeyD'] || k['d'] || k['ArrowRight'] || k['arrowright']) moveRight += 1;
        if (k['KeyA'] || k['a'] || k['ArrowLeft'] || k['arrowleft']) moveRight -= 1;

        if (moveForward !== 0 || moveRight !== 0) {
            const mag = Math.hypot(moveForward, moveRight);
            moveForward /= mag;
            moveRight /= mag;

            const isSprint = !!(k['ShiftLeft'] || k['ShiftRight'] || k['shift']);
            const speed = ws.walkSpeed * (isSprint ? ws.sprintMultiplier : 1) * dt;

            const fwdX = -Math.sin(ws.yaw);
            const fwdZ = -Math.cos(ws.yaw);
            const rightX = Math.cos(ws.yaw);
            const rightZ = -Math.sin(ws.yaw);

            const targetX = this.camera.position.x + (fwdX * moveForward + rightX * moveRight) * speed;
            const targetZ = this.camera.position.z + (fwdZ * moveForward + rightZ * moveRight) * speed;

            // Lépcső ellenőrzése: lépcsőn felfelé/lefelé járva a megfelelő emelet falaihoz ütközünk
            const stairAtTarget = this.findActiveStairAt(targetX, targetZ, ws.currentFootY);
            const collisionFloor = stairAtTarget
                ? (stairAtTarget.progress >= 0.5 ? stairAtTarget.stair.floorIdx + 1 : stairAtTarget.stair.floorIdx)
                : ws.currentWalkFloor;
            const activeColliders = (ws.collidersByFloor && ws.collidersByFloor[collisionFloor])
                ? ws.collidersByFloor[collisionFloor]
                : [];

            const resolved = this.resolveWalkCollision(targetX, targetZ, activeColliders);
            this.camera.position.x = resolved.x;
            this.camera.position.z = resolved.z;
        }

        // Aktuális magasság és szint követése (lépcsőn folyamatos emelkedés/süllyedés)
        const stairNow = this.findActiveStairAt(this.camera.position.x, this.camera.position.z, ws.currentFootY);
        let targetFootY;
        const prevFloor = ws.currentWalkFloor;

        if (stairNow) {
            targetFootY = stairNow.stairY;
            if (stairNow.progress >= 0.65) {
                ws.currentWalkFloor = stairNow.stair.floorIdx + 1;
            } else if (stairNow.progress <= 0.35) {
                ws.currentWalkFloor = stairNow.stair.floorIdx;
            }
        } else {
            targetFootY = ws.currentWalkFloor * floorStep + this.SLAB_THICKNESS;
        }

        if (ws.currentWalkFloor !== prevFloor) {
            ws.colliders = (ws.collidersByFloor && ws.collidersByFloor[ws.currentWalkFloor]) || [];
            this.updateCameraModeUI();
        }

        const smoothFactor = Math.min(1, dt * 16);
        ws.currentFootY += (targetFootY - ws.currentFootY) * smoothFactor;
        if (Math.abs(targetFootY - ws.currentFootY) < 0.05) {
            ws.currentFootY = targetFootY;
        }

        const eyeY = ws.currentFootY + this.getWalkEyeHeight();
        this.camera.position.y = eyeY;
        this.camera.rotation.order = 'YXZ';
        this.camera.rotation.set(ws.pitch, ws.yaw, 0);
    },

    updateCameraModeUI() {
        const orbitBtn = document.getElementById('cameraOrbitBtn');
        const walkBtn = document.getElementById('cameraWalkBtn');
        const container = document.getElementById('three-container');
        const hudOverlay = document.getElementById('walkHudOverlay');
        const crosshair = document.getElementById('walkCrosshair');
        const hintEl = document.getElementById('walkControlsHint');
        const badge3D = document.querySelector('.badge-3d');
        const resetBtn = document.getElementById('reset3DCameraBtn');
        const infoContent = document.getElementById('left3DInfoContent');

        const isWalk = this.cameraMode === 'walk';

        if (orbitBtn) orbitBtn.classList.toggle('active', !isWalk);
        if (walkBtn) walkBtn.classList.toggle('active', isWalk);
        if (container) container.classList.toggle('walk-mode', isWalk);

        if (hudOverlay) {
            hudOverlay.style.display = (isWalk && (viewMode === '3d' || viewMode === 'split')) ? 'flex' : 'none';
        }
        if (crosshair) {
            crosshair.style.opacity = this.walkState.isPointerLocked ? '0.9' : '0.35';
        }
        const walkFloorNum = (this.walkState.currentWalkFloor || 0) + 1;
        if (hintEl) {
            hintEl.innerHTML = this.walkState.isPointerLocked
                ? `<strong>Belső séta · ${walkFloorNum}. emelet</strong> · <kbd>W A S D</kbd> / Nyilak: mozgás · <kbd>Shift</kbd>: futás · <kbd>Esc</kbd>: kurzor feloldása`
                : `<strong>Belső séta · ${walkFloorNum}. emelet</strong> · Kattints a nézetbe vagy húzd az egeret · <kbd>W A S D</kbd>: séta (lépcsőn fel/le)`;
        }
        if (badge3D) {
            badge3D.innerText = isWalk ? `3D belső séta (${walkFloorNum}. emelet)` : '3D külső nézet';
        }
        if (resetBtn) {
            resetBtn.innerText = isWalk ? 'Kezdőpont' : 'Kamera alaphelyzet';
        }
        if (infoContent) {
            if (isWalk) {
                infoContent.innerHTML = `
                    <p><strong>W A S D / Nyilak</strong><span>Séta a helyiségekben</span></p>
                    <p><strong>Kattintás / Húzás</strong><span>Körbenézés (FPS)</span></p>
                    <p><strong>Shift / Esc</strong><span>Futás / kurzor feloldása</span></p>
                `;
            } else {
                infoContent.innerHTML = `
                    <p><strong>Bal gomb + húzás</strong><span>Épület forgatása</span></p>
                    <p><strong>Jobb gomb + húzás</strong><span>Kamera eltolása</span></p>
                    <p><strong>Egérgörgő</strong><span>Közelítés / távolítás</span></p>
                `;
            }
        }
    }
});
