// ============================================================================
// 9–10. HÉT: THREE.JS 3D MOTOR – NYÍLÁSZÁRÓK, 3D BÚTOROK, OSZTOTT NÉZET ÉS KAMERA MÓDOK
// ============================================================================

const Viewer3D = {
    WORLD_ORIGIN_X: 500,
    WORLD_ORIGIN_Y: 350,
    SLAB_THICKNESS: 4,

    scene: null,
    camera: null,
    renderer: null,
    controls: null,
    buildingGroup: null,
    materials: null,
    resizeObserver: null,
    isInitialized: false,
    needsInitialFocus: true,
    animationFrameId: null,
    _rebuildPending: false,
    _lastBounds: null,

    // 10. HÉT: 3D Kamera módok ('orbit' = Külső Nézet | 'walk' = Belső Séta)
    cameraMode: 'orbit',
    _savedOrbitState: null,
    _walkControlsBound: false,
    _lastFloorRendered: 0,
    _wallMaterialCache: {},
    _wallTextureCache: {},
    _floorTextureCache: {},
    walkState: {
        yaw: 0,
        pitch: 0,
        keys: {},
        isPointerLocked: false,
        isDraggingLook: false,
        lastDragX: 0,
        lastDragY: 0,
        downX: 0,
        downY: 0,
        didDrag: false,
        playerRadius: 10,    // 20 cm ütközési sugár (könnyedén befér az ajtókon)
        walkSpeed: 120,      // ~2.4 m/s (1 px = 2 cm)
        sprintMultiplier: 1.8,
        turnSpeed: 1.9,      // Q/E billentyűvel forgás (rad/s)
        mouseSensitivity: 0.0024,
        colliders: [],
        collidersByFloor: {},
        stairsZones: [],
        currentWalkFloor: 0,
        currentFootY: 4,
        floorStep: 139,
        maxWalkFloor: 0,
        lastFrameTime: 0
    },

    // ------------------------------------------------------------------------
    // 1. INICIALIZÁLÁS ÉS ANYAGKÖNYVTÁR
    // ------------------------------------------------------------------------
    initMaterials() {
        if (this.materials) return;

        const std = (color, roughness = 0.65, metalness = 0.05, extra = {}) => {
            const mat = new THREE.MeshStandardMaterial({
                color,
                roughness,
                metalness,
                ...extra
            });
            mat.userData.shared = true;
            return mat;
        };

        const line = (color, opacity = 0.45) => {
            const mat = new THREE.LineBasicMaterial({
                color,
                transparent: opacity < 1,
                opacity
            });
            mat.userData.shared = true;
            return mat;
        };

        this.materials = {
            // Falak és födémek
            wallActive: std(0xf8f9fa, 0.65, 0.04),
            wallInactive: std(0xe2e8f0, 0.72, 0.04),
            wallSelected: std(0xfef3c7, 0.55, 0.05),
            wallEdge: line(0x94a3b8, 0.45),
            wallEdgeSelected: line(0xf39c12, 0.95),
            basePlate: std(0xf4f0e4, 0.88, 0.02),
            floorSlab: std(0xcbd5e1, 0.82, 0.03),

            // Nyílászárók
            windowFrame: std(0xffffff, 0.38, 0.05),
            windowFrameSelected: std(0xfde68a, 0.4, 0.05),
            windowSill: std(0xd6d3d1, 0.55, 0.05),
            windowGlass: std(0x87ceeb, 0.08, 0.18, {
                transparent: true,
                opacity: 0.34,
                side: THREE.DoubleSide,
                depthWrite: false
            }),
            doorFrame: std(0x6f4728, 0.65, 0.04),
            doorLeaf: std(0xc48a54, 0.52, 0.04),
            doorPanel: std(0xaa703c, 0.6, 0.04),
            doorThreshold: std(0x8d6e63, 0.7, 0.05),
            doorHandle: std(0xd4af37, 0.22, 0.88),
            selectionHighlight: line(0xf39c12, 1.0),

            // Bútor anyagok (4 kategória harmonizálva a 2D színpalettával)
            sofaMain: std(0xd9483b, 0.82, 0.02),
            sofaTrim: std(0xb53226, 0.85, 0.02),
            armchairMain: std(0xe67e22, 0.82, 0.02),
            armchairTrim: std(0xc4600c, 0.85, 0.02),

            woodDark: std(0x5c4033, 0.65, 0.05),
            woodMedium: std(0x8e6e53, 0.6, 0.05),
            woodOak: std(0xd2b48c, 0.55, 0.04),
            woodWalnut: std(0xa07855, 0.58, 0.05),
            woodLight: std(0xc89d7c, 0.58, 0.04),
            woodHoney: std(0xdba829, 0.52, 0.05),

            tableTopWhite: std(0xecf0f1, 0.42, 0.05),
            counterTop: std(0xbdc3c7, 0.4, 0.08),
            cabinetBody: std(0xe5e7eb, 0.5, 0.04),
            steel: std(0x95a5a6, 0.3, 0.62),
            chrome: std(0xe2e8f0, 0.16, 0.88),
            stoveBody: std(0xdfe6e9, 0.35, 0.25),
            fridgeBody: std(0xf5f6fa, 0.28, 0.22),
            darkMetal: std(0x2d3436, 0.42, 0.35),
            screenBlack: std(0x111827, 0.14, 0.22),
            chairFabric: std(0x353b48, 0.78, 0.05),

            bedDuvet: std(0xf1c40f, 0.82, 0.02),
            bedSheet: std(0xffffff, 0.85, 0.01),
            lampShade: std(0xfff8dc, 0.6, 0.02, { emissive: 0x3b2f12, emissiveIntensity: 0.45 }),

            porcelain: std(0xffffff, 0.16, 0.06),
            bathWater: std(0xdff9fb, 0.12, 0.08),

            terracotta: std(0xc06c47, 0.8, 0.02),
            soil: std(0x3e2723, 0.95, 0.01),
            foliageLight: std(0x2ecc71, 0.75, 0.02),
            foliageDark: std(0x27ae60, 0.8, 0.02),

            // Új bútorok és lépcső anyagok
            rugBase: std(0xdfd3c3, 0.92, 0.01),
            rugBorder: std(0xa88f74, 0.9, 0.01),
            stairTread: std(0xc99c6b, 0.62, 0.04),
            stairStringer: std(0x5c4033, 0.68, 0.05),
            cooktopGlass: std(0x141b24, 0.12, 0.25),
            cooktopRing: std(0xd9483b, 0.35, 0.2, { emissive: 0x3a0d0a, emissiveIntensity: 0.4 }),
            bookRed: std(0xc0392b, 0.75, 0.02),
            bookBlue: std(0x2980b9, 0.75, 0.02),
            bookGreen: std(0x27ae60, 0.75, 0.02),
            bookGold: std(0xd4a017, 0.72, 0.04),
            bookPurple: std(0x7d3c98, 0.75, 0.02),
            ceilingSlab: std(0xf1f5f9, 0.85, 0.02),

            // Kültéri elemek anyagai (fák, bokrok, hinta, homokozó, pad, kerítés, grill)
            treeTrunk: std(0x6b4423, 0.88, 0.02),
            leafDark: std(0x2d6a3e, 0.82, 0.02),
            leafMid: std(0x448a42, 0.78, 0.02),
            leafLight: std(0x63ab4f, 0.76, 0.02),
            pineDark: std(0x1f5138, 0.85, 0.02),
            pineMid: std(0x2d6a4f, 0.82, 0.02),
            swingWood: std(0x8c5832, 0.72, 0.03),
            swingSeat: std(0xd96b43, 0.55, 0.05),
            fenceWood: std(0x9c734e, 0.78, 0.02),
            sandboxWood: std(0xa67549, 0.74, 0.02),
            pondRim: std(0x94999e, 0.84, 0.04),
            emberGlow: std(0xff5a1f, 0.4, 0.05, { emissive: 0xd9380f, emissiveIntensity: 0.7 })
        };
    },

    // Procedurális faltextúra-generátor (CanvasTexture, offline, cache-elt)
    createWallProceduralTexture(textureType) {
        if (!textureType || textureType === 'smooth') return null;
        if (this._wallTextureCache[textureType]) return this._wallTextureCache[textureType];
        if (typeof document === 'undefined') return null;

        const size = 256;
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const g = c.getContext('2d');
        if (!g) return null;

        // Fehér alap, amit a MeshStandardMaterial.color színez át élethűen
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, size, size);

        if (textureType === 'brick') {
            const rows = 8;
            const cols = 4;
            const rowH = size / rows;
            const colW = size / cols;
            // Fuga háttér (sötétebb szürke)
            g.fillStyle = '#b8b8b8';
            g.fillRect(0, 0, size, size);
            for (let r = 0; r < rows; r++) {
                const offset = (r % 2 === 1) ? colW / 2 : 0;
                for (let col = -1; col <= cols; col++) {
                    const bx = col * colW + offset + 3;
                    const by = r * rowH + 3;
                    const shade = 235 + ((r * 17 + col * 31) % 20);
                    g.fillStyle = `rgb(${shade}, ${shade - 4}, ${shade - 6})`;
                    g.fillRect(bx, by, colW - 6, rowH - 6);
                }
            }
        } else if (textureType === 'concrete') {
            g.fillStyle = '#eceff1';
            g.fillRect(0, 0, size, size);
            // Finom beton szemcsézettség (determinisztikus minta)
            for (let i = 0; i < 600; i++) {
                const px = (i * 73) % size;
                const py = (i * 137) % size;
                const v = 212 + (i % 34);
                g.fillStyle = `rgb(${v},${v},${v})`;
                g.fillRect(px, py, 3, 3);
            }
            // Zsalutábla osztásvonalak és kötőlyukak
            g.strokeStyle = 'rgba(100, 110, 120, 0.25)';
            g.lineWidth = 2;
            g.strokeRect(1, 1, size - 2, size / 2 - 2);
            g.strokeRect(1, size / 2 + 1, size - 2, size / 2 - 2);
            g.fillStyle = 'rgba(90, 100, 110, 0.35)';
            [[48, 64], [208, 64], [48, 192], [208, 192]].forEach(([hx, hy]) => {
                g.beginPath();
                g.arc(hx, hy, 4, 0, Math.PI * 2);
                g.fill();
            });
        } else if (textureType === 'wood') {
            const planks = 6;
            const pw = size / planks;
            for (let p = 0; p < planks; p++) {
                const shade = 232 + ((p * 19) % 20);
                g.fillStyle = `rgb(${shade}, ${shade - 5}, ${shade - 10})`;
                g.fillRect(p * pw, 0, pw, size);
                // Fa erezet csíkok
                g.strokeStyle = 'rgba(110, 85, 60, 0.14)';
                g.lineWidth = 1.5;
                for (let k = 0; k < 5; k++) {
                    const gx = p * pw + (k + 0.5) * (pw / 5);
                    g.beginPath();
                    g.moveTo(gx, 0);
                    g.bezierCurveTo(gx + 3, size * 0.33, gx - 3, size * 0.66, gx, size);
                    g.stroke();
                }
                // Léc elválasztó nut
                g.fillStyle = 'rgba(70, 50, 35, 0.32)';
                g.fillRect(p * pw, 0, 2, size);
            }
        } else if (textureType === 'tile') {
            const grid = 4;
            const step = size / grid;
            g.fillStyle = '#c5ccd4';
            g.fillRect(0, 0, size, size);
            for (let r = 0; r < grid; r++) {
                for (let col = 0; col < grid; col++) {
                    g.fillStyle = '#ffffff';
                    g.fillRect(col * step + 3, r * step + 3, step - 6, step - 6);
                    g.fillStyle = 'rgba(255, 255, 255, 0.6)';
                    g.fillRect(col * step + 5, r * step + 5, step - 10, 4);
                }
            }
        } else if (textureType === 'wallpaper') {
            const stripes = 8;
            const sw = size / stripes;
            for (let s = 0; s < stripes; s++) {
                g.fillStyle = s % 2 === 0 ? '#ffffff' : '#e6ebf0';
                g.fillRect(s * sw, 0, sw, size);
            }
        }

        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(2, 2);
        this._wallTextureCache[textureType] = tex;
        return tex;
    },

    getWallMaterial(colorHex, textureType, isActiveFloor, isSelected) {
        if (isSelected) return this.materials.wallSelected;

        const cleanColor = (typeof colorHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(colorHex))
            ? colorHex.toLowerCase()
            : '#f8f9fa';
        const cleanTex = (typeof textureType === 'string' && textureType) ? textureType : 'smooth';

        if (cleanColor === '#f8f9fa' && cleanTex === 'smooth') {
            return isActiveFloor ? this.materials.wallActive : this.materials.wallInactive;
        }

        const cacheKey = `${cleanColor}|${cleanTex}|${isActiveFloor ? '1' : '0'}`;
        if (this._wallMaterialCache[cacheKey]) {
            return this._wallMaterialCache[cacheKey];
        }

        const map = this.createWallProceduralTexture(cleanTex);
        const roughnessMap = {
            smooth: 0.65,
            brick: 0.86,
            concrete: 0.84,
            wood: 0.62,
            tile: 0.25,
            wallpaper: 0.78
        };

        const baseColor = new THREE.Color(cleanColor);
        if (!isActiveFloor) {
            baseColor.lerp(new THREE.Color(0xcbd5e1), 0.18);
        }

        const mat = new THREE.MeshStandardMaterial({
            color: baseColor,
            map: map || null,
            roughness: roughnessMap[cleanTex] !== undefined ? roughnessMap[cleanTex] : 0.65,
            metalness: cleanTex === 'tile' ? 0.12 : 0.04
        });
        mat.userData.shared = true;
        this._wallMaterialCache[cacheKey] = mat;
        return mat;
    },

    // Procedurális 3D padló- és kültéri talajtextúra-generátor (256x256 csempézhető CanvasTexture)
    createFloorProceduralTexture(patternType) {
        if (!patternType || patternType === 'smooth') return null;
        if (this._floorTextureCache[patternType]) return this._floorTextureCache[patternType];
        if (typeof document === 'undefined') return null;

        const size = 256;
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const g = c.getContext('2d');
        if (!g) return null;

        if (patternType === 'parquet') {
            g.fillStyle = '#c89b68';
            g.fillRect(0, 0, size, size);
            const rows = 8;
            const rowH = size / rows;
            for (let r = 0; r < rows; r++) {
                const off = (r % 2) * (size / 2);
                for (let col = -1; col <= 2; col++) {
                    const bx = col * (size / 2) + off;
                    const by = r * rowH;
                    const shade = ((r * 19 + col * 37) % 18) - 9;
                    g.fillStyle = `rgb(${198 + shade}, ${152 + Math.round(shade * 0.8)}, ${100 + Math.round(shade * 0.6)})`;
                    g.fillRect(bx + 1, by + 1, size / 2 - 2, rowH - 2);
                    // Finom fa erezet
                    g.strokeStyle = 'rgba(92, 58, 28, 0.14)';
                    g.lineWidth = 1;
                    for (let k = 1; k <= 3; k++) {
                        const gy = by + (k * rowH) / 4;
                        g.beginPath();
                        g.moveTo(bx + 2, gy);
                        g.bezierCurveTo(bx + size * 0.16, gy + 2, bx + size * 0.34, gy - 2, bx + size / 2 - 2, gy);
                        g.stroke();
                    }
                }
            }
        } else if (patternType === 'herringbone') {
            g.fillStyle = '#ba8d5b';
            g.fillRect(0, 0, size, size);
            const step = 32;
            g.lineWidth = 2;
            for (let py = -step; py < size + step; py += step) {
                for (let px = -step; px < size + step; px += step * 2) {
                    const shade = ((px + py) % 64 === 0) ? 10 : -8;
                    g.fillStyle = `rgb(${188 + shade}, ${141 + shade}, ${91 + shade})`;
                    g.beginPath();
                    g.moveTo(px, py);
                    g.lineTo(px + step, py + step);
                    g.lineTo(px + step, py + step * 2);
                    g.lineTo(px, py + step);
                    g.closePath();
                    g.fill();
                    g.strokeStyle = 'rgba(85, 52, 24, 0.35)';
                    g.stroke();

                    g.fillStyle = `rgb(${176 - shade}, ${130 - shade}, ${82 - shade})`;
                    g.beginPath();
                    g.moveTo(px + step, py + step);
                    g.lineTo(px + step * 2, py);
                    g.lineTo(px + step * 2, py + step);
                    g.lineTo(px + step, py + step * 2);
                    g.closePath();
                    g.fill();
                    g.stroke();
                }
            }
        } else if (patternType === 'tile') {
            const grid = 4;
            const step = size / grid;
            g.fillStyle = '#b6c0cb';
            g.fillRect(0, 0, size, size);
            for (let r = 0; r < grid; r++) {
                for (let col = 0; col < grid; col++) {
                    const shade = ((r * 7 + col * 11) % 8) - 4;
                    g.fillStyle = `rgb(${236 + shade}, ${240 + shade}, ${244 + shade})`;
                    g.fillRect(col * step + 3, r * step + 3, step - 6, step - 6);
                }
            }
        } else if (patternType === 'checker') {
            const grid = 4;
            const step = size / grid;
            for (let r = 0; r < grid; r++) {
                for (let col = 0; col < grid; col++) {
                    g.fillStyle = (r + col) % 2 === 0 ? '#f1f5f9' : '#334155';
                    g.fillRect(col * step, r * step, step, step);
                    g.strokeStyle = 'rgba(148, 163, 184, 0.25)';
                    g.lineWidth = 1;
                    g.strokeRect(col * step + 0.5, r * step + 0.5, step - 1, step - 1);
                }
            }
        } else if (patternType === 'marble') {
            g.fillStyle = '#f3f4f6';
            g.fillRect(0, 0, size, size);
            for (let i = 0; i < 9; i++) {
                g.strokeStyle = i % 2 === 0 ? 'rgba(148, 163, 184, 0.34)' : 'rgba(100, 116, 139, 0.18)';
                g.lineWidth = 1.2 + (i % 3) * 0.8;
                const sx = (i * 41) % size;
                g.beginPath();
                g.moveTo(sx, 0);
                g.bezierCurveTo(sx + 38, size * 0.3, sx - 44, size * 0.65, sx + 22, size);
                g.stroke();
            }
            g.strokeStyle = 'rgba(180, 188, 196, 0.4)';
            g.lineWidth = 2;
            g.strokeRect(1, 1, size - 2, size - 2);
        } else if (patternType === 'concrete') {
            g.fillStyle = '#c2c8cf';
            g.fillRect(0, 0, size, size);
            for (let i = 0; i < 900; i++) {
                const px = (i * 73) % size;
                const py = (i * 137) % size;
                const v = 172 + (i % 46);
                g.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
                g.fillRect(px, py, 3, 3);
            }
            g.strokeStyle = 'rgba(85, 95, 105, 0.28)';
            g.lineWidth = 2;
            g.strokeRect(1, 1, size - 2, size - 2);
        } else if (patternType === 'paving') {
            g.fillStyle = '#7c756d';
            g.fillRect(0, 0, size, size);
            const rows = 8, cols = 4;
            const rh = size / rows, cw = size / cols;
            for (let r = 0; r < rows; r++) {
                const off = (r % 2) * (cw / 2);
                for (let col = -1; col <= cols; col++) {
                    const shade = ((r * 23 + col * 17) % 28) - 14;
                    g.fillStyle = `rgb(${176 + shade}, ${166 + shade}, ${155 + shade})`;
                    g.fillRect(col * cw + off + 2, r * rh + 2, cw - 4, rh - 4);
                }
            }
        } else if (patternType === 'grass') {
            g.fillStyle = '#5e9643';
            g.fillRect(0, 0, size, size);
            // Természetes fűfoltok és fűszálak
            for (let i = 0; i < 1100; i++) {
                const px = (i * 53 + (i % 7) * 19) % size;
                const py = (i * 97 + (i % 5) * 29) % size;
                const gVal = 120 + (i % 58);
                g.fillStyle = `rgb(${68 + (i % 34)}, ${gVal}, ${48 + (i % 24)})`;
                g.fillRect(px, py, 2, 5 + (i % 4));
            }
        } else if (patternType === 'soil') {
            g.fillStyle = '#6f4d30';
            g.fillRect(0, 0, size, size);
            for (let i = 0; i < 950; i++) {
                const px = (i * 67) % size;
                const py = (i * 113) % size;
                const d = (i % 38) - 19;
                g.fillStyle = `rgb(${108 + d}, ${74 + Math.round(d * 0.7)}, ${46 + Math.round(d * 0.5)})`;
                g.beginPath();
                g.arc(px, py, 1.5 + (i % 4), 0, Math.PI * 2);
                g.fill();
            }
        } else if (patternType === 'gravel') {
            g.fillStyle = '#99958d';
            g.fillRect(0, 0, size, size);
            for (let i = 0; i < 750; i++) {
                const px = (i * 47 + (i % 11) * 13) % size;
                const py = (i * 89 + (i % 9) * 17) % size;
                const v = 115 + (i % 95);
                g.fillStyle = `rgb(${v}, ${v - 2}, ${v - 7})`;
                g.beginPath();
                g.ellipse(px, py, 3 + (i % 4), 2 + (i % 3), (i % 6) * 0.5, 0, Math.PI * 2);
                g.fill();
            }
        } else if (patternType === 'sand') {
            g.fillStyle = '#e0c584';
            g.fillRect(0, 0, size, size);
            // Finom homokhullámok és szemcsék
            g.strokeStyle = 'rgba(186, 149, 76, 0.22)';
            g.lineWidth = 4;
            for (let ry = 16; ry < size; ry += 32) {
                g.beginPath();
                g.moveTo(0, ry);
                g.bezierCurveTo(size * 0.33, ry - 8, size * 0.66, ry + 8, size, ry);
                g.stroke();
            }
            for (let i = 0; i < 1000; i++) {
                const px = (i * 61) % size;
                const py = (i * 127) % size;
                const v = (i % 26) - 13;
                g.fillStyle = `rgb(${224 + v}, ${196 + v}, ${130 + v})`;
                g.fillRect(px, py, 2, 2);
            }
        } else if (patternType === 'water') {
            g.fillStyle = '#3ca1d6';
            g.fillRect(0, 0, size, size);
            g.strokeStyle = 'rgba(215, 245, 255, 0.38)';
            g.lineWidth = 2.5;
            for (let ry = 14; ry < size; ry += 28) {
                g.beginPath();
                g.moveTo(0, ry);
                g.bezierCurveTo(size * 0.25, ry - 10, size * 0.5, ry + 10, size * 0.75, ry - 6);
                g.bezierCurveTo(size * 0.88, ry - 2, size * 0.94, ry + 4, size, ry);
                g.stroke();
            }
            for (let i = 0; i < 40; i++) {
                g.fillStyle = 'rgba(255, 255, 255, 0.16)';
                g.beginPath();
                g.ellipse((i * 59) % size, (i * 83) % size, 12 + (i % 10), 4, 0.2, 0, Math.PI * 2);
                g.fill();
            }
        }

        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        this._floorTextureCache[patternType] = tex;
        return tex;
    },

    createTiledFloorMaterial(patternType, worldW, worldD) {
        if (!patternType || patternType === 'smooth') return this.materials.basePlate;
        const baseTex = this.createFloorProceduralTexture(patternType);
        const tileSizes = {
            parquet: 90,
            herringbone: 85,
            tile: 80,
            checker: 80,
            marble: 110,
            concrete: 110,
            paving: 75,
            grass: 95,
            soil: 85,
            gravel: 75,
            sand: 90,
            water: 100
        };
        const roughnessMap = {
            parquet: 0.52,
            herringbone: 0.52,
            tile: 0.26,
            checker: 0.3,
            marble: 0.22,
            concrete: 0.84,
            paving: 0.86,
            grass: 0.94,
            soil: 0.95,
            gravel: 0.92,
            sand: 0.93,
            water: 0.12
        };

        let map = null;
        if (baseTex && typeof baseTex.clone === 'function') {
            map = baseTex.clone();
            map.needsUpdate = true;
            const tileSz = tileSizes[patternType] || 90;
            map.repeat.set(Math.max(0.5, worldW / tileSz), Math.max(0.5, worldD / tileSz));
        }

        const mat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            map: map || null,
            roughness: roughnessMap[patternType] !== undefined ? roughnessMap[patternType] : 0.8,
            metalness: patternType === 'water' ? 0.18 : (patternType === 'tile' || patternType === 'marble' ? 0.08 : 0.02)
        });
        mat.userData.shared = false;
        mat.userData.disposeMap = !!map;
        return mat;
    },

    init() {
        const container = document.getElementById('three-container');
        if (!container || typeof THREE === 'undefined') return;
        if (this.isInitialized) return;

        this.initMaterials();

        const width = container.clientWidth || 800;
        const height = container.clientHeight || 600;

        // 1. Színtér
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0xdbe4eb);
        this.scene.fog = new THREE.FogExp2(0xdbe4eb, 0.00022);

        // 2. Perspektivikus kamera
        this.camera = new THREE.PerspectiveCamera(45, width / height, 1, 10000);
        this.camera.position.set(0, 560, 680);

        // 3. WebGL Renderelő
        this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
        this.renderer.setSize(width, height);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

        container.innerHTML = '';
        container.appendChild(this.renderer.domElement);

        // 4. OrbitControls
        if (THREE.OrbitControls) {
            this.controls = new THREE.OrbitControls(this.camera, this.renderer.domElement);
            this.controls.enableDamping = true;
            this.controls.dampingFactor = 0.08;
            this.controls.maxPolarAngle = Math.PI / 2 - 0.02;
            this.controls.minDistance = 80;
            this.controls.maxDistance = 4200;
            this.controls.target.set(0, 50, 0);
        }

        // 5. Hárompontos építészeti megvilágítás
        const hemiLight = new THREE.HemisphereLight(0xffffff, 0x8d99ae, 0.68);
        hemiLight.position.set(0, 1200, 0);
        this.scene.add(hemiLight);

        const dirLight = new THREE.DirectionalLight(0xfffcf2, 0.85);
        dirLight.position.set(500, 950, 600);
        dirLight.castShadow = true;
        dirLight.shadow.mapSize.width = 2048;
        dirLight.shadow.mapSize.height = 2048;
        dirLight.shadow.camera.near = 100;
        dirLight.shadow.camera.far = 3200;
        dirLight.shadow.bias = -0.0005;
        const d = 1050;
        dirLight.shadow.camera.left = -d;
        dirLight.shadow.camera.right = d;
        dirLight.shadow.camera.top = d;
        dirLight.shadow.camera.bottom = -d;
        this.scene.add(dirLight);

        // Lágy ellenfény, hogy az árnyékos falak és bútorok részletei is jól látszódjanak
        const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.32);
        fillLight.position.set(-450, 500, -500);
        this.scene.add(fillLight);

        // 6. Talajsík és építészeti rács
        const groundGeo = new THREE.PlaneGeometry(5000, 5000);
        const groundMat = new THREE.MeshStandardMaterial({ color: 0xe5e9ec, roughness: 0.92 });
        const groundMesh = new THREE.Mesh(groundGeo, groundMat);
        groundMesh.rotation.x = -Math.PI / 2;
        groundMesh.position.y = -1;
        groundMesh.receiveShadow = true;
        this.scene.add(groundMesh);

        const gridHelper = new THREE.GridHelper(2400, 120, 0x44A194, 0xb8c4cc);
        gridHelper.position.y = 0;
        this.scene.add(gridHelper);

        // 7. Fő épületcsoport
        this.buildingGroup = new THREE.Group();
        this.scene.add(this.buildingGroup);

        // Automatikus átméretezés követése (ablakméret és osztott sáv húzása esetén is)
        window.addEventListener('resize', () => this.onResize());
        if (typeof ResizeObserver !== 'undefined') {
            this.resizeObserver = new ResizeObserver(() => this.onResize());
            this.resizeObserver.observe(container);
        }

        this.isInitialized = true;
        this.initWalkControls();
        this.updateCameraModeUI();
        this.animate();
    },

    onResize() {
        const container = document.getElementById('three-container');
        if (!container || !this.renderer || !this.camera) return;
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (w < 10 || h < 10) return;

        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(w, h);
    },

    focusOnBuilding(resetAngle = true) {
        if (!this.camera || !this.controls) return;

        if (this._lastBounds && this._lastBounds.hasContent) {
            const b = this._lastBounds;
            const cx = (b.minX + b.maxX) / 2 - this.WORLD_ORIGIN_X;
            const cz = (b.minY + b.maxY) / 2 - this.WORLD_ORIGIN_Y;
            const spanX = Math.max(260, b.maxX - b.minX);
            const spanZ = Math.max(260, b.maxY - b.minY);
            const span = Math.sqrt(spanX * spanX + spanZ * spanZ);
            const dist = Math.max(520, Math.min(1800, span * 1.05));
            const targetY = Math.max(45, (b.totalHeight || 135) * 0.35);

            this.controls.target.set(cx, targetY, cz);
            if (resetAngle) {
                this.camera.position.set(cx + dist * 0.25, targetY + dist * 0.72, cz + dist * 0.85);
            }
        } else {
            this.controls.target.set(0, 50, 0);
            if (resetAngle) {
                this.camera.position.set(0, 560, 680);
            }
        }
        this.controls.update();
    },

    resetCamera() {
        if (this.cameraMode === 'walk') {
            this.resetWalkPosition();
        } else {
            this.focusOnBuilding(true);
        }
    },

    // ------------------------------------------------------------------------
    // 1/B. 10. HÉT: KÜLSŐ NÉZET (ORBIT) ÉS BELSŐ SÉTA (FPS WALKTHROUGH) KAMERA
    // ------------------------------------------------------------------------
    getActiveFloorElevation() {
        const hPx = wallHeight || 135;
        const floorStep = hPx + this.SLAB_THICKNESS;
        const activeIdx = showAllFloors3D ? (currentFloor || 0) : 0;
        return activeIdx * floorStep + this.SLAB_THICKNESS;
    },

    getWalkEyeHeight() {
        const hPx = wallHeight || 135;
        // 84 px = 168 cm emberi szemmagasság (alacsonyabb falaknál arányosan lejjebb)
        return Math.min(84, Math.max(36, hPx * 0.62));
    },

    buildWalkColliders(fp) {
        const colliders = [];
        if (!fp || !fp.walls || !fp.nodes) {
            return colliders;
        }

        fp.walls.forEach((wall, wallIndex) => {
            const n1 = fp.nodes[wall.startNode];
            const n2 = fp.nodes[wall.endNode];
            if (!n1 || !n2) return;

            const dx = n2.x - n1.x;
            const dy = n2.y - n1.y;
            const length = Math.sqrt(dx * dx + dy * dy);
            if (length < 1) return;

            const thickness = wall.thickness || 20;
            const endMargin = Math.min(thickness * 0.5, length * 0.08);

            // Ajtónyílások kivonása: ajtókon szabadon át lehet sétálni, ablakokon és falakon nem
            let solidRuns = [[0, length]];
            if (fp.doors) {
                fp.doors.forEach(door => {
                    if (door.wallIndex !== wallIndex) return;
                    const rawW = door.length || 50;
                    const centerS = (door.position !== undefined ? door.position : 0.5) * length;
                    const xStart = Math.max(endMargin, centerS - rawW / 2);
                    const xEnd = Math.min(length - endMargin, centerS + rawW / 2);
                    if (xEnd - xStart < 4) return;
                    solidRuns = this.subtractVerticalInterval(solidRuns, xStart, xEnd);
                });
            }

            const ux = dx / length;
            const uz = dy / length;
            const nx = -uz;
            const nz = ux;
            const ht = thickness / 2;

            solidRuns.forEach(([s0, s1]) => {
                const segLen = s1 - s0;
                if (segLen < 1) return;
                const sMid = (s0 + s1) / 2;
                const cx = n1.x + ux * sMid - this.WORLD_ORIGIN_X;
                const cz = n1.y + uz * sMid - this.WORLD_ORIGIN_Y;
                colliders.push({
                    cx,
                    cz,
                    ux,
                    uz,
                    nx,
                    nz,
                    hl: segLen / 2,
                    ht
                });
            });
        });

        return colliders;
    },

    buildAllWalkNavigationData(renderedFloors, floorStep) {
        const collidersByFloor = {};
        const stairsZones = [];
        let maxFloor = 0;

        renderedFloors.forEach(({ fp, idx }) => {
            if (!fp) return;
            maxFloor = Math.max(maxFloor, idx);
            collidersByFloor[idx] = this.buildWalkColliders(fp);

            if (fp.furnitures && fp.furnitures.length > 0) {
                fp.furnitures.forEach(f => {
                    const isStair = (typeof isStairType === 'function') ? isStairType(f && f.type) : (f && f.type === 'stairs');
                    if (!f || !isStair) return;
                    const geom = (typeof computeParametricStairGeometry === 'function')
                        ? computeParametricStairGeometry(f)
                        : null;
                    if (!geom) return;
                    const angle = f.angle || 0;
                    const ux = Math.cos(angle);
                    const uz = Math.sin(angle);
                    const fx = -Math.sin(angle);
                    const fz = Math.cos(angle);
                    const baseY = idx * floorStep + this.SLAB_THICKNESS;
                    const topY = (idx + 1) * floorStep + this.SLAB_THICKNESS;
                    stairsZones.push({
                        floorIdx: idx,
                        type: f.type,
                        cx: f.x - this.WORLD_ORIGIN_X,
                        cz: f.y - this.WORLD_ORIGIN_Y,
                        ux,
                        uz,
                        fx,
                        fz,
                        bounds: geom.bounds,
                        flights: geom.flights || [],
                        landings: geom.landings || [],
                        baseY,
                        topY
                    });
                });
            }
        });

        this.walkState.collidersByFloor = collidersByFloor;
        this.walkState.colliders = collidersByFloor[this.walkState.currentWalkFloor] || collidersByFloor[currentFloor] || [];
        this.walkState.stairsZones = stairsZones;
        this.walkState.floorStep = floorStep;
        this.walkState.maxWalkFloor = maxFloor;
    },

    findActiveStairAt(px, pz, footY) {
        const zones = this.walkState.stairsZones || [];
        let bestMatch = null;
        let bestDiff = Infinity;

        const pointNearPoly = (lx, lz, poly, margin) => {
            if (!poly || poly.length < 3) return false;
            if (typeof pointInPolygon2D === 'function' && pointInPolygon2D(lx, lz, poly)) return true;
            const mSq = margin * margin;
            for (let k = 0; k < poly.length; k++) {
                const a = poly[k];
                const b = poly[(k + 1) % poly.length];
                const abx = b.x - a.x, abz = b.y - a.y;
                const lenSq = abx * abx + abz * abz || 1;
                const t = Math.max(0, Math.min(1, ((lx - a.x) * abx + (lz - a.y) * abz) / lenSq));
                const dx = lx - (a.x + t * abx);
                const dz = lz - (a.y + t * abz);
                if (dx * dx + dz * dz <= mSq) return true;
            }
            return false;
        };

        for (let i = 0; i < zones.length; i++) {
            const s = zones[i];
            if (footY < s.baseY - 28 || footY > s.topY + 28) continue;
            const rx = px - s.cx;
            const rz = pz - s.cz;
            const localX = rx * s.ux + rz * s.uz;
            const localZ = rx * s.fx + rz * s.fz;

            // Gyors durva AABB szűrés a lépcső teljes befoglalójára
            const b = s.bounds;
            if (b && (localX < b.minX - 18 || localX > b.maxX + 18 || localZ < b.minY - 18 || localZ > b.maxY + 18)) {
                continue;
            }

            // 1. Tetszőleges szögű emelkedő karok vizsgálata
            const flights = s.flights || [];
            for (let j = 0; j < flights.length; j++) {
                const fl = flights[j];
                const relX = localX - fl.startX;
                const relZ = localZ - fl.startY;
                const along = relX * fl.ux + relZ * fl.uy;
                const across = relX * fl.px + relZ * fl.py;
                if (along < -10 || along > fl.length + 10 || Math.abs(across) > fl.width / 2 + 6) {
                    continue;
                }
                const t = Math.max(0, Math.min(1, along / Math.max(1, fl.length)));
                const progress = fl.fStart + t * (fl.fEnd - fl.fStart);
                const stairY = s.baseY + progress * (s.topY - s.baseY);
                const diff = Math.abs(footY - stairY);

                // Csak az aktuális magasságunkhoz közeli lépcsőszakaszra léphetünk rá
                if (diff <= 48 && diff < bestDiff) {
                    bestDiff = diff;
                    bestMatch = { stair: s, flight: fl, progress, stairY, localX, localZ };
                }
            }

            // 2. Törésponti konvex pihenők vizsgálata
            const landings = s.landings || [];
            for (let j = 0; j < landings.length; j++) {
                const la = landings[j];
                if (localX < la.minX - 8 || localX > la.maxX + 8 ||
                    localZ < la.minY - 8 || localZ > la.maxY + 8) {
                    continue;
                }
                if (!pointNearPoly(localX, localZ, la.poly, 7)) continue;

                const progress = la.fHeight;
                const stairY = s.baseY + progress * (s.topY - s.baseY);
                const diff = Math.abs(footY - stairY);
                if (diff <= 48 && diff < bestDiff) {
                    bestDiff = diff;
                    bestMatch = { stair: s, landing: la, progress, stairY, localX, localZ };
                }
            }
        }
        return bestMatch;
    },

    isPointCollidingWithWalls(px, pz, radius, collidersOverride = null) {
        const colliders = collidersOverride || this.walkState.colliders || [];
        const rSq = radius * radius;
        for (let i = 0; i < colliders.length; i++) {
            const c = colliders[i];
            const rx = px - c.cx;
            const rz = pz - c.cz;
            const localU = rx * c.ux + rz * c.uz;
            const localN = rx * c.nx + rz * c.nz;
            const clampedU = Math.max(-c.hl, Math.min(c.hl, localU));
            const clampedN = Math.max(-c.ht, Math.min(c.ht, localN));
            const du = localU - clampedU;
            const dn = localN - clampedN;
            if (du * du + dn * dn < rSq) {
                return true;
            }
        }
        return false;
    },

    isPointInsideFurniture(px, pz, fp, margin = 8) {
        if (!fp || !fp.furnitures) return false;
        for (let i = 0; i < fp.furnitures.length; i++) {
            const f = fp.furnitures[i];
            if (f.type === 'rug') continue; // Szőnyegen szabadon lehet állni/sétálni
            const dims = (typeof getFurnitureDimensions === 'function')
                ? getFurnitureDimensions(f)
                : { w: f.w || 50, h: f.h || 50 };
            const fx = f.x - this.WORLD_ORIGIN_X;
            const fz = f.y - this.WORLD_ORIGIN_Y;
            const rad = Math.max(dims.w, dims.h) / 2 + margin;
            const dx = px - fx;
            const dz = pz - fz;
            if (dx * dx + dz * dz < rad * rad) return true;
        }
        return false;
    },

    resolveWalkCollision(px, pz, collidersOverride = null) {
        const colliders = collidersOverride || this.walkState.colliders || [];
        const radius = this.walkState.playerRadius;
        const rSq = radius * radius;
        let x = px;
        let z = pz;

        // 3 iterációs OBB-vs-kör csúszó ütközéskezelés (falak mentén simán elcsúszik)
        for (let pass = 0; pass < 3; pass++) {
            let moved = false;
            for (let i = 0; i < colliders.length; i++) {
                const c = colliders[i];
                const rx = x - c.cx;
                const rz = z - c.cz;
                const localU = rx * c.ux + rz * c.uz;
                const localN = rx * c.nx + rz * c.nz;

                const clampedU = Math.max(-c.hl, Math.min(c.hl, localU));
                const clampedN = Math.max(-c.ht, Math.min(c.ht, localN));
                const du = localU - clampedU;
                const dn = localN - clampedN;
                const distSq = du * du + dn * dn;

                if (distSq < rSq) {
                    moved = true;
                    if (distSq > 1e-6) {
                        const dist = Math.sqrt(distSq);
                        const push = radius - dist;
                        const pushU = (du / dist) * push;
                        const pushN = (dn / dist) * push;
                        x += pushU * c.ux + pushN * c.nx;
                        z += pushU * c.uz + pushN * c.nz;
                    } else {
                        // A játékos középpontja a falon belülre került -> a legsekélyebb irányba kinyomjuk
                        const penU = c.hl - Math.abs(localU) + radius;
                        const penN = c.ht - Math.abs(localN) + radius;
                        if (penN <= penU) {
                            const sign = localN >= 0 ? 1 : -1;
                            x += sign * penN * c.nx;
                            z += sign * penN * c.nz;
                        } else {
                            const sign = localU >= 0 ? 1 : -1;
                            x += sign * penU * c.ux;
                            z += sign * penU * c.uz;
                        }
                    }
                }
            }
            if (!moved) break;
        }

        return { x, z };
    },

    findWalkSpawnPoint(fp) {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        let hasNodes = false;

        if (fp && fp.nodes && fp.nodes.length > 0) {
            fp.nodes.forEach(n => {
                hasNodes = true;
                if (n.x < minX) minX = n.x;
                if (n.x > maxX) maxX = n.x;
                if (n.y < minY) minY = n.y;
                if (n.y > maxY) maxY = n.y;
            });
        }

        if (!hasNodes || maxX - minX < 20 || maxY - minY < 20) {
            return { x: 0, z: 120, yaw: 0 };
        }

        const wMinX = minX - this.WORLD_ORIGIN_X;
        const wMaxX = maxX - this.WORLD_ORIGIN_X;
        const wMinZ = minY - this.WORLD_ORIGIN_Y;
        const wMaxZ = maxY - this.WORLD_ORIGIN_Y;
        const cx = (wMinX + wMaxX) / 2;
        const cz = (wMinZ + wMaxZ) / 2;

        // Jelölt pontok az épület belsejében (elkerülve pl. a középen futó válaszfalat és bútorokat)
        const candidates = [
            [cx, cz],
            [wMinX + (wMaxX - wMinX) * 0.28, cz],
            [wMinX + (wMaxX - wMinX) * 0.72, cz],
            [cx, wMinZ + (wMaxZ - wMinZ) * 0.28],
            [cx, wMinZ + (wMaxZ - wMinZ) * 0.72]
        ];
        for (let gy = 1; gy <= 5; gy++) {
            for (let gx = 1; gx <= 5; gx++) {
                candidates.push([
                    wMinX + (wMaxX - wMinX) * (gx / 6),
                    wMinZ + (wMaxZ - wMinZ) * (gy / 6)
                ]);
            }
        }

        const safeWallRadius = this.walkState.playerRadius + 8;
        let chosen = null;

        // 1. kör: se falba, se bútorba ne ütközzön
        for (let i = 0; i < candidates.length; i++) {
            const [tx, tz] = candidates[i];
            if (!this.isPointCollidingWithWalls(tx, tz, safeWallRadius) &&
                !this.isPointInsideFurniture(tx, tz, fp, 6)) {
                chosen = { x: tx, z: tz };
                break;
            }
        }
        // 2. kör: legalább falba ne ütközzön
        if (!chosen) {
            for (let i = 0; i < candidates.length; i++) {
                const [tx, tz] = candidates[i];
                if (!this.isPointCollidingWithWalls(tx, tz, this.walkState.playerRadius + 2)) {
                    chosen = { x: tx, z: tz };
                    break;
                }
            }
        }
        if (!chosen) {
            chosen = { x: cx, z: wMaxZ + 90 };
        }

        // Nézzünk a tér közepe felé (vagy előre -Z irányba, ha pont a középpontban vagyunk)
        const lookDx = cx - chosen.x;
        const lookDz = cz - chosen.z;
        const yaw = (Math.hypot(lookDx, lookDz) > 15) ? Math.atan2(-lookDx, -lookDz) : 0;

        return { x: chosen.x, z: chosen.z, yaw };
    },

    resetWalkPosition() {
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
        if (this.renderer && this.scene) {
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
            // Belső sétában megjelenítjük az összes felsőbb szintet és a plafont (lépcsőház-kivágással!)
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

        // Billentyűzetes elfordulás (Q/E – kényelmes laptop érintőpadon is)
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
    },

    // ------------------------------------------------------------------------
    // 2. MEMÓRIABIZTOS TAKARÍTÁS ÉS THROTTLE-ÖLT ÚJRAÉPÍTÉS
    // ------------------------------------------------------------------------
    disposeObject3D(obj) {
        if (!obj) return;
        if (obj.children) {
            while (obj.children.length > 0) {
                const child = obj.children[0];
                this.disposeObject3D(child);
                obj.remove(child);
            }
        }
        if (obj.geometry) {
            obj.geometry.dispose();
        }
        if (obj.material) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach(m => {
                if (m && !(m.userData && m.userData.shared)) {
                    if (m.map && m.userData && m.userData.disposeMap && typeof m.map.dispose === 'function') {
                        m.map.dispose();
                    }
                    m.dispose();
                }
            });
        }
    },

    scheduleRebuild() {
        if (this._rebuildPending) return;
        this._rebuildPending = true;
        requestAnimationFrame(() => {
            this._rebuildPending = false;
            if (viewMode === '3d' || viewMode === 'split') {
                this.rebuild3DScene();
            }
        });
    },

    // ------------------------------------------------------------------------
    // 3. GEOMETRIAI SEGÉDFÜGGVÉNYEK
    // ------------------------------------------------------------------------
    addBoxBottom(parent, w, h, d, material, x = 0, bottomY = 0, z = 0, castShadow = true, receiveShadow = true) {
        if (w <= 0.05 || h <= 0.05 || d <= 0.05) return null;
        const geo = new THREE.BoxGeometry(w, h, d);
        const mesh = new THREE.Mesh(geo, material);
        mesh.position.set(x, bottomY + h / 2, z);
        mesh.castShadow = castShadow;
        mesh.receiveShadow = receiveShadow;
        parent.add(mesh);
        return mesh;
    },

    addCylBottom(parent, rTop, rBot, h, segs, material, x = 0, bottomY = 0, z = 0, castShadow = true, receiveShadow = true) {
        if (h <= 0.05) return null;
        const geo = new THREE.CylinderGeometry(rTop, rBot, h, segs);
        const mesh = new THREE.Mesh(geo, material);
        mesh.position.set(x, bottomY + h / 2, z);
        mesh.castShadow = castShadow;
        mesh.receiveShadow = receiveShadow;
        parent.add(mesh);
        return mesh;
    },

    // 1D függőleges intervallum kivonása (Boolean különbség fal-kivágásokhoz)
    subtractVerticalInterval(intervals, cutBot, cutTop) {
        const result = [];
        for (let i = 0; i < intervals.length; i++) {
            const [a, b] = intervals[i];
            if (cutTop <= a || cutBot >= b) {
                result.push([a, b]);
            } else {
                if (cutBot > a + 0.4) result.push([a, cutBot]);
                if (cutTop < b - 0.4) result.push([cutTop, b]);
            }
        }
        return result;
    },

    // 2D téglalap-kivonás (födémlemezből lépcsőház-nyílások pontos kivágásához)
    subtractRects2D(rects, hole) {
        const result = [];
        for (let i = 0; i < rects.length; i++) {
            const r = rects[i];
            if (hole.x1 <= r.x0 + 0.5 || hole.x0 >= r.x1 - 0.5 ||
                hole.y1 <= r.y0 + 0.5 || hole.y0 >= r.y1 - 0.5) {
                result.push(r);
                continue;
            }
            const ix0 = Math.max(r.x0, hole.x0);
            const ix1 = Math.min(r.x1, hole.x1);
            const iy0 = Math.max(r.y0, hole.y0);
            const iy1 = Math.min(r.y1, hole.y1);

            if (ix0 - r.x0 > 1) result.push({ x0: r.x0, x1: ix0, y0: r.y0, y1: r.y1 });
            if (r.x1 - ix1 > 1) result.push({ x0: ix1, x1: r.x1, y0: r.y0, y1: r.y1 });
            if (iy0 - r.y0 > 1) result.push({ x0: ix0, x1: ix1, y0: r.y0, y1: iy0 });
            if (r.y1 - iy1 > 1) result.push({ x0: ix0, x1: ix1, y0: iy1, y1: r.y1 });
        }
        return result;
    },

    // Ellenőrzi, hogy egy pultra helyezhető elem (csap / főzőlap) egy konyhapult felett van-e
    findSupportingCountertop(item, fp) {
        if (!item || !fp || !Array.isArray(fp.furnitures)) return null;
        for (let i = 0; i < fp.furnitures.length; i++) {
            const c = fp.furnitures[i];
            if (!c || c.type !== 'kitchen_counter') continue;
            const dims = (typeof getFurnitureDimensions === 'function')
                ? getFurnitureDimensions(c)
                : { w: c.w || 100, h: c.h || 30 };
            const dx = item.x - c.x;
            const dy = item.y - c.y;
            const ang = -(c.angle || 0);
            const lx = dx * Math.cos(ang) - dy * Math.sin(ang);
            const ly = dx * Math.sin(ang) + dy * Math.cos(ang);
            if (Math.abs(lx) <= dims.w / 2 + 6 && Math.abs(ly) <= dims.h / 2 + 6) {
                return c;
            }
        }
        return null;
    },

    // ------------------------------------------------------------------------
    // 4. 3D ABLAK ÉS AJTÓ PARAMETRIKUS MODELLEK
    // ------------------------------------------------------------------------
    createWindow3D(w, winH, wallT, isSelected) {
        const group = new THREE.Group();
        const frameMat = isSelected ? this.materials.windowFrameSelected : this.materials.windowFrame;
        const frameThick = Math.min(4.2, w * 0.14, winH * 0.14);
        const frameDepth = wallT + 2.6;

        // Külső ablaktok (alsó, felső, bal, jobb keretlécek)
        this.addBoxBottom(group, w, frameThick, frameDepth, frameMat, 0, 0, 0, true, true);
        this.addBoxBottom(group, w, frameThick, frameDepth, frameMat, 0, winH - frameThick, 0, true, true);
        const innerH = Math.max(2, winH - 2 * frameThick);
        this.addBoxBottom(group, frameThick, innerH, frameDepth, frameMat, -w / 2 + frameThick / 2, frameThick, 0, true, true);
        this.addBoxBottom(group, frameThick, innerH, frameDepth, frameMat, w / 2 - frameThick / 2, frameThick, 0, true, true);

        // Belső-külső ablakpárkány
        const sillH = 3.2;
        this.addBoxBottom(group, w + 6, sillH, wallT + 8, this.materials.windowSill, 0, -sillH * 0.55, 0, true, true);

        // Osztóbordák (mullions) az ablak szélességétől függően
        const innerW = Math.max(2, w - 2 * frameThick);
        const mullionW = 2.6;
        const mullionD = Math.max(4, wallT * 0.45);
        if (w >= 105) {
            this.addBoxBottom(group, mullionW, innerH, mullionD, frameMat, -innerW / 6, frameThick, 0, true, false);
            this.addBoxBottom(group, mullionW, innerH, mullionD, frameMat, innerW / 6, frameThick, 0, true, false);
        } else if (w >= 46) {
            this.addBoxBottom(group, mullionW, innerH, mullionD, frameMat, 0, frameThick, 0, true, false);
        }

        // Átlátszó üvegtábla (nem vet sötét árnyékot, hogy bejöjjön a fény!)
        const glassGeo = new THREE.PlaneGeometry(innerW, innerH);
        const glassMesh = new THREE.Mesh(glassGeo, this.materials.windowGlass);
        glassMesh.position.set(0, frameThick + innerH / 2, 0);
        glassMesh.castShadow = false;
        glassMesh.receiveShadow = false;
        group.add(glassMesh);

        // Kijelölés kontúr
        if (isSelected) {
            const tmpBox = new THREE.BoxGeometry(w + 2, winH + 2, frameDepth + 2);
            const selGeo = new THREE.EdgesGeometry(tmpBox);
            tmpBox.dispose();
            const selLines = new THREE.LineSegments(selGeo, this.materials.selectionHighlight);
            selLines.position.set(0, winH / 2, 0);
            group.add(selLines);
        }

        return group;
    },

    createDoor3D(w, doorH, wallT, doorRotation, isSelected) {
        const group = new THREE.Group();
        const frameThick = Math.min(3.8, w * 0.12);
        const frameDepth = wallT + 3.2;
        const innerW = Math.max(8, w - 2 * frameThick);
        const innerH = Math.max(15, doorH - frameThick);

        // Ajtótok (bal, jobb, felső) és küszöb
        this.addBoxBottom(group, frameThick, doorH, frameDepth, this.materials.doorFrame, -w / 2 + frameThick / 2, 0, 0, true, true);
        this.addBoxBottom(group, frameThick, doorH, frameDepth, this.materials.doorFrame, w / 2 - frameThick / 2, 0, 0, true, true);
        this.addBoxBottom(group, w + 2, frameThick, frameDepth, this.materials.doorFrame, 0, doorH - frameThick, 0, true, true);
        this.addBoxBottom(group, innerW, 1.2, wallT + 2, this.materials.doorThreshold, 0, 0, 0, false, true);

        // Nyitásirány 100%-ban megegyezik a 2D drawDoor logikával (doorRotation: 0..3)
        const rot = doorRotation || 0;
        const isFlipped = (rot === 1 || rot === 3);
        const isMirrored = (rot === 2 || rot === 3);

        const swingContainer = new THREE.Group();
        if (isFlipped) {
            swingContainer.rotation.y = Math.PI;
        }
        group.add(swingContainer);

        const leafThickness = 3.2;
        const hingeZ = -wallT / 2 + leafThickness / 2;
        const hingeX = isMirrored ? (innerW / 2) : (-innerW / 2);
        const dirSign = isMirrored ? -1 : 1; // Ajtólap iránya a zsanértól zárt állapotban

        const hingePivot = new THREE.Group();
        hingePivot.position.set(hingeX, 0, hingeZ);
        // Nyitott szög (~48°), hogy látszódjon a nyitásirány és be is lehessen látni a helyiségbe
        hingePivot.rotation.y = dirSign * (Math.PI * 0.27);
        swingContainer.add(hingePivot);

        // Ajtólap fő test
        const leafMat = isSelected ? this.materials.windowFrameSelected : this.materials.doorLeaf;
        const leafCenterX = dirSign * (innerW / 2);
        this.addBoxBottom(hingePivot, innerW, innerH - 0.8, leafThickness, leafMat, leafCenterX, 0.8, 0, true, true);

        // Dekoratív kazettás betétek az ajtólap két oldalán
        const insetW = innerW * 0.64;
        const lowerPanelH = innerH * 0.32;
        const upperPanelH = innerH * 0.36;
        if (insetW > 6) {
            this.addBoxBottom(hingePivot, insetW, lowerPanelH, leafThickness + 0.8, this.materials.doorPanel, leafCenterX, innerH * 0.1, 0, false, true);
            this.addBoxBottom(hingePivot, insetW, upperPanelH, leafThickness + 0.8, this.materials.doorPanel, leafCenterX, innerH * 0.5, 0, false, true);
        }

        // Kilincs mindkét oldalon (szabvány ~105 cm = 52 px magasságban)
        const handleX = dirSign * (innerW - 6.5);
        const handleY = Math.min(52, innerH * 0.48);
        [-1, 1].forEach(side => {
            const zPlate = side * (leafThickness / 2 + 0.4);
            // Kilincs rozetta
            this.addBoxBottom(hingePivot, 2.4, 7, 0.8, this.materials.doorHandle, handleX, handleY - 3.5, zPlate, false, false);
            // Kilincs nyak
            this.addBoxBottom(hingePivot, 1.4, 1.4, 3.2, this.materials.doorHandle, handleX, handleY - 0.7, side * (leafThickness / 2 + 2.0), false, false);
            // Kilincs fogantyú (befelé mutat)
            this.addBoxBottom(hingePivot, 6.5, 1.3, 1.3, this.materials.doorHandle, handleX - dirSign * 2.5, handleY - 0.65, side * (leafThickness / 2 + 3.4), false, false);
        });

        // Kijelölés kontúr
        if (isSelected) {
            const tmpBox = new THREE.BoxGeometry(w + 3, doorH + 2, frameDepth + 3);
            const selGeo = new THREE.EdgesGeometry(tmpBox);
            tmpBox.dispose();
            const selLines = new THREE.LineSegments(selGeo, this.materials.selectionHighlight);
            selLines.position.set(0, doorH / 2, 0);
            group.add(selLines);
        }

        return group;
    },

    // ------------------------------------------------------------------------
    // 5. FAL FELHÚZÁSA VALÓS IDEJŰ NYÍLÁSZÁRÓ-KIVÁGÁSOKKAL
    // ------------------------------------------------------------------------
    buildWallWithOpenings(fp, wall, wallIndex, floorElevation, hPx, isCurrentActiveFloor) {
        const n1 = fp.nodes[wall.startNode];
        const n2 = fp.nodes[wall.endNode];
        if (!n1 || !n2) return;

        const dx = n2.x - n1.x;
        const dy = n2.y - n1.y;
        const length = Math.sqrt(dx * dx + dy * dy);
        if (length < 1) return;

        const thickness = wall.thickness || 20;
        const midX = (n1.x + n2.x) / 2 - this.WORLD_ORIGIN_X;
        const midZ = (n1.y + n2.y) / 2 - this.WORLD_ORIGIN_Y;
        const angle = Math.atan2(dy, dx);

        const multiWallSelected = Array.isArray(selectedWallIndices) && selectedWallIndices.includes(wallIndex);
        const isWallSelected = isCurrentActiveFloor && (
            multiWallSelected ||
            (selectedElement && selectedElement.type === 'wall' && selectedElement.index === wallIndex)
        );

        // Fal két oldalának független színe és textúrája (BoxGeometry face 4 = +Z = A oldal, face 5 = -Z = B oldal)
        const styleA = (typeof getWallSideStyle === 'function')
            ? getWallSideStyle(wall, 'A')
            : { color: wall.color || '#f8f9fa', texture: wall.texture || 'smooth' };
        const styleB = (typeof getWallSideStyle === 'function')
            ? getWallSideStyle(wall, 'B')
            : { color: wall.color || '#f8f9fa', texture: wall.texture || 'smooth' };

        const matA = this.getWallMaterial(styleA.color, styleA.texture, isCurrentActiveFloor, false);
        const matB = this.getWallMaterial(styleB.color, styleB.texture, isCurrentActiveFloor, false);
        const matCap = isCurrentActiveFloor ? this.materials.wallActive : this.materials.wallInactive;
        const wallMat = (matA === matB) ? matA : [matCap, matCap, matCap, matCap, matA, matB];

        const wallGroup = new THREE.Group();
        wallGroup.position.set(midX, floorElevation, midZ);
        wallGroup.rotation.y = -angle;

        // Szabványos nyílásmagasságok (1 px = 2 cm; ajtó: 210 cm, ablak: 90..210 cm)
        const doorTopY = Math.max(18, Math.min(105, hPx * 0.84));
        const winSillY = Math.min(45, hPx * 0.30);
        const winHeadY = Math.max(winSillY + 12, Math.min(105, hPx * 0.84));
        const endMargin = Math.min(thickness * 0.5, length * 0.08);

        const openings = [];

        // Ablakok összegyűjtése ehhez a falhoz
        if (fp.windows) {
            fp.windows.forEach((win, winIdx) => {
                if (win.wallIndex !== wallIndex) return;
                const rawW = win.length || 60;
                const centerS = (win.position !== undefined ? win.position : 0.5) * length;
                const xStart = Math.max(endMargin, centerS - rawW / 2);
                const xEnd = Math.min(length - endMargin, centerS + rawW / 2);
                if (xEnd - xStart < 4) return;
                openings.push({
                    kind: 'window',
                    index: winIdx,
                    data: win,
                    xStart,
                    xEnd,
                    centerS: (xStart + xEnd) / 2,
                    width: xEnd - xStart,
                    yBot: winSillY,
                    yTop: winHeadY
                });
            });
        }

        // Ajtók összegyűjtése ehhez a falhoz
        if (fp.doors) {
            fp.doors.forEach((door, doorIdx) => {
                if (door.wallIndex !== wallIndex) return;
                const rawW = door.length || 50;
                const centerS = (door.position !== undefined ? door.position : 0.5) * length;
                const xStart = Math.max(endMargin, centerS - rawW / 2);
                const xEnd = Math.min(length - endMargin, centerS + rawW / 2);
                if (xEnd - xStart < 4) return;
                openings.push({
                    kind: 'door',
                    index: doorIdx,
                    data: door,
                    xStart,
                    xEnd,
                    centerS: (xStart + xEnd) / 2,
                    width: xEnd - xStart,
                    yBot: 0,
                    yTop: doorTopY
                });
            });
        }

        // Vízszintes felosztási pontok gyűjtése és rendezése (1D Sweep CSG)
        const rawSplits = [0, length];
        openings.forEach(op => {
            rawSplits.push(op.xStart, op.xEnd);
        });
        rawSplits.sort((a, b) => a - b);

        const splits = [];
        rawSplits.forEach(x => {
            if (splits.length === 0 || x - splits[splits.length - 1] > 0.5) {
                splits.push(x);
            }
        });

        const bottomEdgeRuns = [];

        // Tömör falszakaszok, parapetek és szemöldökgerendák generálása
        for (let i = 0; i < splits.length - 1; i++) {
            const x0 = splits[i];
            const x1 = splits[i + 1];
            const stripW = x1 - x0;
            if (stripW < 0.5) continue;

            const stripMid = (x0 + x1) / 2;
            let solidYIntervals = [[0, hPx]];

            openings.forEach(op => {
                if (op.xStart <= stripMid && op.xEnd >= stripMid) {
                    solidYIntervals = this.subtractVerticalInterval(solidYIntervals, op.yBot, op.yTop);
                }
            });

            let touchesFloor = false;
            solidYIntervals.forEach(([y0, y1]) => {
                const segH = y1 - y0;
                if (segH < 0.5) return;
                if (y0 <= 0.5) touchesFloor = true;

                this.addBoxBottom(
                    wallGroup,
                    stripW,
                    segH,
                    thickness,
                    wallMat,
                    stripMid - length / 2,
                    y0,
                    0,
                    true,
                    true
                );
            });

            if (touchesFloor) {
                if (bottomEdgeRuns.length > 0 && Math.abs(bottomEdgeRuns[bottomEdgeRuns.length - 1][1] - x0) < 0.6) {
                    bottomEdgeRuns[bottomEdgeRuns.length - 1][1] = x1;
                } else {
                    bottomEdgeRuns.push([x0, x1]);
                }
            }
        }

        // Tiszta külső CAD kontúrvonalak (belső szegmens-varratok nélkül!)
        const halfL = length / 2;
        const halfT = thickness / 2;
        const edgeCoords = [];
        const pushSeg = (ax, ay, az, bx, by, bz) => {
            edgeCoords.push(ax, ay, az, bx, by, bz);
        };

        // Felső élek és végzárók
        pushSeg(-halfL, hPx, -halfT, halfL, hPx, -halfT);
        pushSeg(-halfL, hPx, halfT, halfL, hPx, halfT);
        pushSeg(-halfL, hPx, -halfT, -halfL, hPx, halfT);
        pushSeg(halfL, hPx, -halfT, halfL, hPx, halfT);

        // Függőleges végélek
        pushSeg(-halfL, 0, -halfT, -halfL, hPx, -halfT);
        pushSeg(-halfL, 0, halfT, -halfL, hPx, halfT);
        pushSeg(halfL, 0, -halfT, halfL, hPx, -halfT);
        pushSeg(halfL, 0, halfT, halfL, hPx, halfT);

        // Alsó élek (csak ott, ahol nincs ajtónyílás)
        bottomEdgeRuns.forEach(([rx0, rx1]) => {
            pushSeg(rx0 - halfL, 0, -halfT, rx1 - halfL, 0, -halfT);
            pushSeg(rx0 - halfL, 0, halfT, rx1 - halfL, 0, halfT);
        });

        const outlineGeo = new THREE.BufferGeometry();
        outlineGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgeCoords, 3));
        const outlineMat = isWallSelected ? this.materials.wallEdgeSelected : this.materials.wallEdge;
        wallGroup.add(new THREE.LineSegments(outlineGeo, outlineMat));

        // 3D Ablak és Ajtó modellek beillesztése a kivágott nyílásokba
        openings.forEach(op => {
            const isOpSelected = isCurrentActiveFloor &&
                selectedElement &&
                selectedElement.type === op.kind &&
                selectedElement.index === op.index;

            if (op.kind === 'window') {
                const winMesh = this.createWindow3D(op.width, op.yTop - op.yBot, thickness, isOpSelected);
                winMesh.position.set(op.centerS - halfL, op.yBot, 0);
                wallGroup.add(winMesh);
            } else if (op.kind === 'door') {
                const doorMesh = this.createDoor3D(
                    op.width,
                    op.yTop,
                    thickness,
                    op.data.doorRotation || 0,
                    isOpSelected
                );
                doorMesh.position.set(op.centerS - halfL, 0, 0);
                wallGroup.add(doorMesh);
            }
        });

        this.buildingGroup.add(wallGroup);
    },

    // ------------------------------------------------------------------------
    // 6. TÉRBEI BÚTORMODELLEK (MIND A 4 KATEGÓRIA + LÉPCSŐ, PULT-RÁTÉTEK, POLC, SZŐNYEG)
    // ------------------------------------------------------------------------
    createFurniture3D(f, floorElevation, isSelected, fp = null, floorStep = 139) {
        const dims = (typeof getFurnitureDimensions === 'function')
            ? getFurnitureDimensions(f)
            : { w: f.w || 50, h: f.h || 50 };

        const w = Math.max(8, dims.w);
        const d = Math.max(8, dims.h); // 2D 'h' a 3D Z-mélység (előre/hátra)
        const hw = w / 2;
        const hd = d / 2;
        const M = this.materials;

        const group = new THREE.Group();
        group.position.set(
            f.x - this.WORLD_ORIGIN_X,
            floorElevation,
            f.y - this.WORLD_ORIGIN_Y
        );
        group.rotation.y = -(f.angle || 0);

        let approxHeight = 35;

        switch (f.type) {
            // ================= 1. NAPPALI =================
            case 'sofa': {
                approxHeight = 44;
                const legH = 4;
                const baseH = 12;
                const seatH = 8;
                const backD = d * 0.26;
                const armW = Math.min(w * 0.16, 15);
                const innerW = Math.max(10, w - 2 * armW);

                // 4 fa láb
                [[-hw + 4, -hd + 4], [hw - 4, -hd + 4], [-hw + 4, hd - 4], [hw - 4, hd - 4]].forEach(([lx, lz]) => {
                    this.addBoxBottom(group, 3, legH, 3, M.woodDark, lx, 0, lz);
                });
                // Alsó keret
                this.addBoxBottom(group, w, baseH, d, M.sofaTrim, 0, legH, 0);
                // Háttámla (-Z oldalon, a 2D rajzzal megegyezően)
                this.addBoxBottom(group, w, 28, backD, M.sofaTrim, 0, legH + baseH, -hd + backD / 2);
                // Bal és jobb karfa
                this.addBoxBottom(group, armW, 17, d - backD, M.sofaTrim, -hw + armW / 2, legH + baseH, backD / 2);
                this.addBoxBottom(group, armW, 17, d - backD, M.sofaTrim, hw - armW / 2, legH + baseH, backD / 2);
                // Ülőpárnák (2 vagy 3 részre osztva)
                const numCushions = w >= 85 ? 3 : 2;
                const cushW = (innerW - (numCushions + 1) * 1.2) / numCushions;
                for (let c = 0; c < numCushions; c++) {
                    const cx = -innerW / 2 + 1.2 + cushW / 2 + c * (cushW + 1.2);
                    this.addBoxBottom(group, cushW, seatH, d - backD - 2, M.sofaMain, cx, legH + baseH, backD / 2 + 0.5);
                    this.addBoxBottom(group, cushW, 16, 5, M.sofaMain, cx, legH + baseH + seatH - 1, -hd + backD + 2.5);
                }
                break;
            }

            case 'armchair': {
                approxHeight = 42;
                const legH = 4;
                const baseH = 11;
                const backD = d * 0.26;
                const armW = w * 0.2;
                const innerW = Math.max(6, w - 2 * armW);

                [[-hw + 3.5, -hd + 3.5], [hw - 3.5, -hd + 3.5], [-hw + 3.5, hd - 3.5], [hw - 3.5, hd - 3.5]].forEach(([lx, lz]) => {
                    this.addBoxBottom(group, 2.8, legH, 2.8, M.woodDark, lx, 0, lz);
                });
                this.addBoxBottom(group, w, baseH, d, M.armchairTrim, 0, legH, 0);
                this.addBoxBottom(group, w, 27, backD, M.armchairTrim, 0, legH + baseH, -hd + backD / 2);
                this.addBoxBottom(group, armW, 16, d - backD, M.armchairTrim, -hw + armW / 2, legH + baseH, backD / 2);
                this.addBoxBottom(group, armW, 16, d - backD, M.armchairTrim, hw - armW / 2, legH + baseH, backD / 2);
                this.addBoxBottom(group, innerW - 1.5, 8, d - backD - 2, M.armchairMain, 0, legH + baseH, backD / 2 + 0.5);
                this.addBoxBottom(group, innerW - 2, 16, 4.5, M.armchairMain, 0, legH + baseH + 7, -hd + backD + 2.4);
                break;
            }

            case 'tv_unit': {
                approxHeight = 62;
                const legH = 4;
                const cabH = 22;
                // Szekrény lábak
                [[-hw + 4, -hd + 3], [hw - 4, -hd + 3], [-hw + 4, hd - 3], [hw - 4, hd - 3]].forEach(([lx, lz]) => {
                    this.addBoxBottom(group, 2.5, legH, 2.5, M.darkMetal, lx, 0, lz);
                });
                // TV szekrény korpusz
                this.addBoxBottom(group, w, cabH, d, M.woodMedium, 0, legH, 0);
                // Sötét középső polcmélyedés + fiók fogantyúk (+Z front)
                this.addBoxBottom(group, w * 0.34, cabH * 0.45, 1.5, M.darkMetal, 0, legH + cabH * 0.45, hd - 0.5, false, false);
                this.addBoxBottom(group, w * 0.14, 1.2, 1.2, M.chrome, -w * 0.34, legH + cabH * 0.55, hd + 0.5, false, false);
                this.addBoxBottom(group, w * 0.14, 1.2, 1.2, M.chrome, w * 0.34, legH + cabH * 0.55, hd + 0.5, false, false);

                // TV talp és állvány
                const tvBaseY = legH + cabH;
                const tvW = w * 0.78;
                const tvH = Math.min(36, tvW * 0.54);
                this.addBoxBottom(group, tvW * 0.34, 1.8, d * 0.45, M.darkMetal, 0, tvBaseY, -d * 0.08);
                this.addBoxBottom(group, 4, 6, 2.5, M.darkMetal, 0, tvBaseY + 1.8, -d * 0.08);
                // TV kijelző
                this.addBoxBottom(group, tvW, tvH, 2.6, M.darkMetal, 0, tvBaseY + 6.5, -d * 0.08);
                this.addBoxBottom(group, tvW - 3, tvH - 3, 0.8, M.screenBlack, 0, tvBaseY + 8, -d * 0.08 + 1.2, false, false);
                approxHeight = tvBaseY + 6.5 + tvH;
                break;
            }

            case 'coffee_table': {
                approxHeight = 22;
                const topH = 3;
                const legH = 19;
                const legThick = 2.8;
                const lx = hw - legThick;
                const lz = hd - legThick;
                [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([x, z]) => {
                    this.addBoxBottom(group, legThick, legH, legThick, M.woodDark, x, 0, z);
                });
                // Alsó polc
                this.addBoxBottom(group, w - 6, 1.8, d - 6, M.woodLight, 0, 6, 0);
                // Asztallap
                this.addBoxBottom(group, w, topH, d, M.woodOak, 0, legH, 0);
                break;
            }

            case 'bookshelf': {
                approxHeight = 98;
                const totalH = 96;
                const sideT = 2.4;
                const backT = 1.6;
                const shelfCount = 5;
                // Oldallapok, hátlap, felső és alsó lap
                this.addBoxBottom(group, sideT, totalH, d, M.woodWalnut, -hw + sideT / 2, 0, 0);
                this.addBoxBottom(group, sideT, totalH, d, M.woodWalnut, hw - sideT / 2, 0, 0);
                this.addBoxBottom(group, w - sideT * 2, totalH, backT, M.woodDark, 0, 0, -hd + backT / 2);
                this.addBoxBottom(group, w, 2.5, d, M.woodWalnut, 0, 0, 0);
                this.addBoxBottom(group, w, 2.5, d, M.woodWalnut, 0, totalH - 2.5, 0);

                const innerW = Math.max(6, w - sideT * 2 - 1);
                const bookMats = [M.bookRed, M.bookBlue, M.bookGreen, M.bookGold, M.bookPurple, M.woodOak];
                const shelfSpan = (totalH - 5) / shelfCount;

                for (let s = 0; s < shelfCount; s++) {
                    const shelfY = 2.5 + s * shelfSpan;
                    if (s > 0) {
                        this.addBoxBottom(group, innerW + 1, 2, d - backT, M.woodWalnut, 0, shelfY, backT / 2);
                    }
                    // Színes 3D könyvsor minden polcra
                    const bookBaseY = shelfY + (s > 0 ? 2 : 0);
                    const numBooks = Math.max(3, Math.floor(innerW / 5.5));
                    const bw = Math.min(4.2, (innerW - 4) / numBooks);
                    for (let b = 0; b < numBooks; b++) {
                        // Egy-két kis szünet, hogy természetes legyen a polc
                        if ((s * 7 + b * 3) % 9 === 0) continue;
                        const bh = Math.min(shelfSpan - 4.5, 10 + ((s * 5 + b * 7) % 6));
                        const bd = Math.max(6, d * 0.68);
                        const bx = -innerW / 2 + 2 + (b + 0.5) * ((innerW - 4) / numBooks);
                        const mat = bookMats[(s * 3 + b) % bookMats.length];
                        this.addBoxBottom(group, bw * 0.86, bh, bd, mat, bx, bookBaseY, 1);
                    }
                }
                break;
            }

            case 'rug': {
                approxHeight = 2.4;
                // Padló- és talajzónák fölött biztonságos távolságban, hogy ne Z-fightoljon!
                this.addBoxBottom(group, w, 0.9, d, M.rugBase, 0, 1.05, 0, false, true);
                const borderT = Math.min(5, w * 0.06, d * 0.08);
                this.addBoxBottom(group, w - borderT * 2, 0.25, borderT, M.rugBorder, 0, 1.96, -hd + borderT * 1.5, false, true);
                this.addBoxBottom(group, w - borderT * 2, 0.25, borderT, M.rugBorder, 0, 1.96, hd - borderT * 1.5, false, true);
                this.addBoxBottom(group, borderT, 0.25, d - borderT * 2, M.rugBorder, -hw + borderT * 1.5, 1.96, 0, false, true);
                this.addBoxBottom(group, borderT, 0.25, d - borderT * 2, M.rugBorder, hw - borderT * 1.5, 1.96, 0, false, true);
                break;
            }

            // ================= 2. KONYHA =================
            case 'table': {
                approxHeight = 38;
                const legH = 35;
                const topH = 3.2;
                const legThick = 3.4;
                const lx = hw - legThick;
                const lz = hd - legThick;
                // 4 fa láb és káva
                [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([x, z]) => {
                    this.addBoxBottom(group, legThick, legH, legThick, M.woodOak, x, 0, z);
                });
                this.addBoxBottom(group, w - 6, 4, d - 6, M.woodOak, 0, legH - 4, 0);
                // Asztallap
                this.addBoxBottom(group, w, topH, d, M.tableTopWhite, 0, legH, 0);
                break;
            }

            case 'kitchen_counter': {
                // Tiszta, különálló konyhapult (45 px = 90 cm magas), amire szabadon rátehető a csap és főzőlap
                approxHeight = 45;
                const plinthH = 5;
                const cabH = 37;
                const topH = 3;
                this.addBoxBottom(group, w - 2, plinthH, d - 3, M.darkMetal, 0, 0, -0.5);
                this.addBoxBottom(group, w, cabH, d - 1, M.cabinetBody, 0, plinthH, -0.5);
                const topY = plinthH + cabH;
                this.addBoxBottom(group, w + 1, topH, d + 1, M.counterTop, 0, topY, 0);
                const doorsCount = Math.max(2, Math.round(w / 32));
                const doorSpan = w / doorsCount;
                for (let i = 0; i < doorsCount; i++) {
                    const dxPos = -hw + doorSpan * (i + 0.5);
                    this.addBoxBottom(group, doorSpan * 0.45, 1.2, 1.2, M.steel, dxPos, plinthH + cabH - 6, hd, false, false);
                }
                break;
            }

            case 'kitchen_sink': {
                // Mosogató + króm csaptelep: konyhapulton pontosan a munkalapra (45 px) ül!
                const onCounter = !!this.findSupportingCountertop(f, fp);
                const mountY = 45;
                if (!onCounter) {
                    // Ha nincs alatta külön konyhapult, saját mosogatószekrény-alapot kap
                    this.addBoxBottom(group, w, 5, d - 2, M.darkMetal, 0, 0, -0.5);
                    this.addBoxBottom(group, w + 1, 37, d, M.cabinetBody, 0, 5, 0);
                    this.addBoxBottom(group, w + 2, 3, d + 1, M.counterTop, 0, 42, 0);
                }
                // Rozsdamentes perem és csepegtető
                this.addBoxBottom(group, w, 1.2, d, M.steel, 0, mountY, 0, false, true);
                // Süllyesztett mosogatómedence
                const bowlW = w * 0.62;
                const bowlD = d * 0.72;
                const bowlX = -hw + 2 + bowlW / 2;
                this.addBoxBottom(group, bowlW, 0.9, bowlD, M.darkMetal, bowlX, mountY + 0.8, 0.5, false, false);
                // Króm csaptelep (-Z hátsó szélről ível be a medence fölé)
                const faucetZ = -hd + 3;
                this.addCylBottom(group, 1.2, 1.5, 11.5, 12, M.chrome, bowlX, mountY + 1.0, faucetZ);
                this.addBoxBottom(group, 1.6, 1.6, 7.5, M.chrome, bowlX, mountY + 11.5, faucetZ + 3.2);
                this.addCylBottom(group, 0.8, 0.8, 2.5, 8, M.chrome, bowlX, mountY + 9.5, faucetZ + 6.5);
                approxHeight = mountY + 13;
                break;
            }

            case 'cooktop': {
                // Beépíthető indukciós főzőlap: konyhapulton pontosan a munkalapra (45 px) ül!
                const onCounter = !!this.findSupportingCountertop(f, fp);
                const mountY = 45;
                if (!onCounter) {
                    this.addBoxBottom(group, w, 5, d - 2, M.darkMetal, 0, 0, -0.5);
                    this.addBoxBottom(group, w + 1, 37, d, M.cabinetBody, 0, 5, 0);
                    this.addBoxBottom(group, w + 2, 3, d + 1, M.counterTop, 0, 42, 0);
                }
                // Üvegkerámia lap + acél keret
                this.addBoxBottom(group, w, 1.1, d, M.steel, 0, mountY, 0, false, true);
                this.addBoxBottom(group, w - 1.4, 1.2, d - 1.4, M.cooktopGlass, 0, mountY + 0.3, 0, false, true);
                // 4 főzőzóna
                const r1 = Math.min(w, d) * 0.16;
                const r2 = Math.min(w, d) * 0.125;
                [
                    [-0.46, -0.42, r1],
                    [ 0.46, -0.42, r2],
                    [-0.46,  0.34, r2],
                    [ 0.46,  0.34, r1]
                ].forEach(([ox, oz, br]) => {
                    this.addCylBottom(group, br, br, 0.4, 16, M.cooktopRing, ox * hw, mountY + 1.4, oz * hd, false, false);
                });
                approxHeight = mountY + 3;
                break;
            }

            case 'stairs':
            case 'stairs_l_right':
            case 'stairs_l_left':
            case 'stairs_u': {
                // Parametrikus 3D lépcső tetszőleges számú és tetszőleges szögű töréssel
                const totalRise = Math.max(40, floorStep || 139);
                const geom = (typeof computeParametricStairGeometry === 'function')
                    ? computeParametricStairGeometry(f)
                    : null;
                const railH = 42;

                if (geom) {
                    const treadThick = 2.2;

                    // 1. Törésponti pihenők (hézagmentes, Z-fighting nélküli rétegezés: alsó tartólap + felső járófelület)
                    geom.landings.forEach(la => {
                        if (!la.poly || la.poly.length < 3) return;
                        const landY = la.fHeight * totalRise;
                        const deckThick = 6;
                        const baseThick = Math.max(1, deckThick - treadThick - 0.05);

                        const shape = new THREE.Shape();
                        shape.moveTo(la.poly[0].x, -la.poly[0].y);
                        for (let pi = 1; pi < la.poly.length; pi++) {
                            shape.lineTo(la.poly[pi].x, -la.poly[pi].y);
                        }
                        shape.closePath();

                        // Alsó tartólap: [landY - 6.0, landY - 2.25] – nem fedi át a felső járófelületet!
                        const deckGeo = new THREE.ExtrudeGeometry(shape, { depth: baseThick, bevelEnabled: false });
                        const deckMesh = new THREE.Mesh(deckGeo, M.stairStringer);
                        deckMesh.rotation.x = -Math.PI / 2;
                        deckMesh.position.y = Math.max(0.05, landY - deckThick);
                        deckMesh.castShadow = true;
                        deckMesh.receiveShadow = true;
                        group.add(deckMesh);

                        // Felső járófelület: [landY - 2.2, landY] – külön réteg, nincs közös oldalfal vagy fedlap
                        const treadGeo = new THREE.ExtrudeGeometry(shape, { depth: treadThick, bevelEnabled: false });
                        const treadMesh = new THREE.Mesh(treadGeo, M.stairTread);
                        treadMesh.rotation.x = -Math.PI / 2;
                        treadMesh.position.y = Math.max(0.1, landY - treadThick);
                        treadMesh.castShadow = true;
                        treadMesh.receiveShadow = true;
                        group.add(treadMesh);

                        // Tartóoszlopok a pihenő sarkai alatt (tisztán a tartólap aljáig)
                        const postH = Math.max(2, landY - deckThick - 0.08);
                        la.poly.forEach(pt => {
                            const ix = pt.x + (la.cx - pt.x) * 0.14;
                            const iz = pt.y + (la.cy - pt.y) * 0.14;
                            this.addBoxBottom(group, 3.6, postH, 3.6, M.stairStringer, ix, 0.05, iz);
                        });
                    });

                    // 2. Tetszőleges szögű és méretű emelkedő lépcsőkarok + kétoldali korlátok
                    geom.flights.forEach(fl => {
                        const yStart = fl.fStart * totalRise;
                        const yEnd = fl.fEnd * totalRise;
                        const riseSpan = Math.max(8, yEnd - yStart);
                        const L = fl.length;
                        const W = fl.width;

                        const flightGroup = new THREE.Group();
                        flightGroup.position.set(fl.midX, 0, fl.midY);
                        flightGroup.rotation.y = -fl.dirAngle;

                        const stepCount = Math.max(4, Math.round(riseSpan / 10));
                        const stepRise = riseSpan / stepCount;
                        const stepRun = L / stepCount;
                        const stepTreadH = Math.min(treadThick, stepRise * 0.45);
                        const riserH = Math.max(0.5, stepRise - stepTreadH - 0.05);
                        const nosing = Math.min(1.0, stepRun * 0.18);

                        for (let si = 0; si < stepCount; si++) {
                            const botY = yStart + si * stepRise;
                            const topY = botY + stepRise;
                            const xCenter = -L / 2 + ((si + 0.5) / stepCount) * L;
                            // Alsó fok-tartó: tisztán a járólap alatt ér véget és nem lóg át a szomszéd fokba
                            this.addBoxBottom(
                                flightGroup,
                                Math.max(1, stepRun - 0.12),
                                riserH,
                                Math.max(4, W - 2.2),
                                M.stairStringer,
                                xCenter,
                                botY + 0.03,
                                0
                            );
                            // Felső járólap: csak előre (-X) lóg túl kissé orrként, hátul (+X) tisztán zár
                            this.addBoxBottom(
                                flightGroup,
                                Math.max(1, stepRun + nosing - 0.08),
                                stepTreadH,
                                W,
                                M.stairTread,
                                xCenter - nosing * 0.5,
                                topY - stepTreadH,
                                0
                            );
                        }

                        // Két oldalsó korlát a kar mentén
                        const postCount = Math.max(2, Math.round(stepCount / 3));
                        const slopeLen = Math.hypot(L, riseSpan);
                        const slopeAngle = Math.atan2(riseSpan, L);
                        const zOff = Math.max(2, W / 2 - 1.5);
                        const endInset = Math.min(1.4, L * 0.06);

                        [-zOff, zOff].forEach(rz => {
                            for (let p = 0; p <= postCount; p++) {
                                const frac = p / postCount;
                                const px = (-L / 2 + endInset) + frac * Math.max(1, L - endInset * 2);
                                const py = yStart + frac * riseSpan;
                                this.addBoxBottom(flightGroup, 2.2, railH - 0.4, 2.2, M.stairStringer, px, py + 0.2, rz);
                            }
                            const railGeo = new THREE.BoxGeometry(slopeLen, 2.6, 2.6);
                            const railMesh = new THREE.Mesh(railGeo, M.stairTread);
                            railMesh.position.set(0, (yStart + yEnd) / 2 + railH, rz);
                            railMesh.rotation.z = slopeAngle;
                            railMesh.castShadow = true;
                            railMesh.receiveShadow = true;
                            flightGroup.add(railMesh);
                        });

                        group.add(flightGroup);
                    });
                }

                approxHeight = totalRise + railH;
                break;
            }

            case 'stove': {
                approxHeight = 46;
                const bodyH = 44;
                this.addBoxBottom(group, w, bodyH, d, M.stoveBody, 0, 0, 0);
                // Sütő üvegajtó és fogantyú (+Z front)
                this.addBoxBottom(group, w * 0.78, bodyH * 0.52, 1.4, M.screenBlack, 0, 8, hd + 0.2, false, false);
                this.addBoxBottom(group, w * 0.66, 1.5, 2.2, M.chrome, 0, 8 + bodyH * 0.52 + 2.5, hd + 1.1, false, false);
                // Vezérlőgombok (+Z előlapra forgatva)
                for (let k = -1.5; k <= 1.5; k += 1) {
                    const knob = this.addCylBottom(group, 1.3, 1.3, 1.4, 10, M.darkMetal, k * (w * 0.18), bodyH - 5.2, hd + 0.6, false, false);
                    if (knob) knob.rotation.x = Math.PI / 2;
                }
                // 4 főzőlap a tetején (2D pozíciókhoz illesztve)
                const burnerR = Math.min(w, d) * 0.15;
                [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]].forEach(([ox, oz]) => {
                    this.addCylBottom(group, burnerR, burnerR, 1.4, 16, M.darkMetal, ox * hw, bodyH, oz * hd, false, true);
                });
                break;
            }

            case 'fridge': {
                approxHeight = 96;
                const totalH = 95;
                // Fő hűtőtest
                this.addBoxBottom(group, w, totalH, d * 0.84, M.fridgeBody, 0, 0, -d * 0.08);
                // Alsó fagyasztó ajtó és felső hűtőajtó (+Z front, 2D vonalnak megfelelően)
                const doorD = d * 0.16;
                const doorZ = hd - doorD / 2;
                this.addBoxBottom(group, w - 0.8, totalH * 0.34, doorD, M.fridgeBody, 0, 1, doorZ);
                this.addBoxBottom(group, w - 0.8, totalH * 0.63, doorD, M.fridgeBody, 0, totalH * 0.36, doorZ);
                // Ajtórés vonal
                this.addBoxBottom(group, w - 1, 1.2, doorD * 0.8, M.steel, 0, totalH * 0.348, doorZ, false, false);
                // Függőleges acél fogantyúk
                const handleX = -hw + 4.5;
                this.addBoxBottom(group, 1.6, 16, 2.4, M.chrome, handleX, totalH * 0.44, hd + 1.1);
                this.addBoxBottom(group, 1.6, 12, 2.4, M.chrome, handleX, totalH * 0.16, hd + 1.1);
                break;
            }

            // ================= 3. HÁLÓSZOBA =================
            case 'bed': {
                approxHeight = 52;
                const legH = 5;
                const frameH = 11;
                const mattH = 11;
                const headH = 52;
                const headD = Math.min(8, d * 0.1);

                // Ágylábak
                [[-hw + 4, -hd + 4], [hw - 4, -hd + 4], [-hw + 4, hd - 4], [hw - 4, hd - 4]].forEach(([lx, lz]) => {
                    this.addBoxBottom(group, 3.5, legH, 3.5, M.woodDark, lx, 0, lz);
                });
                // Fa ágykeret és fejtámla (-Z oldalon, a 2D párnák oldalán)
                this.addBoxBottom(group, w, frameH, d, M.woodMedium, 0, legH, 0);
                this.addBoxBottom(group, w + 2, headH, headD, M.woodDark, 0, 0, -hd + headD / 2);

                // Fehér matrac
                const mattY = legH + frameH;
                this.addBoxBottom(group, w - 4, mattH, d - headD - 3, M.bedSheet, 0, mattY, headD / 2);

                // Sárga takaró a matrac alsó ~68%-án (+Z rész, 2D-hez illesztve)
                const duvetD = (d - headD - 3) * 0.68;
                const duvetZ = hd - 1.5 - duvetD / 2;
                this.addBoxBottom(group, w - 2.2, mattH * 0.65, duvetD, M.bedDuvet, 0, mattY + mattH * 0.45, duvetZ);

                // Két fehér párna a fejtámlánál (-Z)
                const pillowW = w * 0.38;
                const pillowD = d * 0.18;
                const pillowZ = -hd + headD + pillowD / 2 + 2;
                this.addBoxBottom(group, pillowW, 6.5, pillowD, M.bedSheet, -w * 0.22, mattY + mattH, pillowZ);
                this.addBoxBottom(group, pillowW, 6.5, pillowD, M.bedSheet, w * 0.22, mattY + mattH, pillowZ);
                break;
            }

            case 'wardrobe': {
                approxHeight = 106;
                const totalH = 104;
                const plinthH = 4;
                // Lábazat és fő szekrénytest
                this.addBoxBottom(group, w - 1, plinthH, d - 2, M.woodDark, 0, 0, -0.5);
                this.addBoxBottom(group, w, totalH - plinthH - 2, d, M.woodWalnut, 0, plinthH, 0);
                // Felső párkányléc
                this.addBoxBottom(group, w + 2, 2.5, d + 2, M.woodDark, 0, totalH - 2, 0);
                // Középső ajtórés és két fogantyú (+Z front)
                this.addBoxBottom(group, 1.2, totalH - plinthH - 4, 0.8, M.woodDark, 0, plinthH + 1, hd + 0.2, false, false);
                this.addBoxBottom(group, 1.5, 16, 2.0, M.chrome, -4, totalH * 0.46, hd + 1.0);
                this.addBoxBottom(group, 1.5, 16, 2.0, M.chrome, 4, totalH * 0.46, hd + 1.0);
                break;
            }

            case 'nightstand': {
                approxHeight = 44;
                const legH = 3;
                const cabH = 24;
                // Lábak és korpusz
                [[-hw + 2.5, -hd + 2.5], [hw - 2.5, -hd + 2.5], [-hw + 2.5, hd - 2.5], [hw - 2.5, hd - 2.5]].forEach(([lx, lz]) => {
                    this.addBoxBottom(group, 2, legH, 2, M.woodDark, lx, 0, lz);
                });
                this.addBoxBottom(group, w, cabH, d, M.woodLight, 0, legH, 0);
                // 2 fiók előlap és gombok (+Z előlapra forgatva)
                this.addBoxBottom(group, w - 3, 0.8, 0.8, M.woodDark, 0, legH + cabH / 2, hd + 0.2, false, false);
                const knob1 = this.addCylBottom(group, 1.2, 1.2, 1.6, 10, M.chrome, 0, legH + cabH * 0.25 - 0.8, hd + 0.7, false, false);
                const knob2 = this.addCylBottom(group, 1.2, 1.2, 1.6, 10, M.chrome, 0, legH + cabH * 0.75 - 0.8, hd + 0.7, false, false);
                if (knob1) knob1.rotation.x = Math.PI / 2;
                if (knob2) knob2.rotation.x = Math.PI / 2;
                // Kis éjjeli lámpa a tetején
                const lampBaseY = legH + cabH;
                const lampR = Math.min(w, d) * 0.22;
                this.addCylBottom(group, lampR * 0.55, lampR * 0.75, 4, 14, M.woodDark, 0, lampBaseY, 0);
                this.addCylBottom(group, 0.8, 0.8, 6, 10, M.chrome, 0, lampBaseY + 4, 0);
                this.addCylBottom(group, lampR * 0.7, lampR * 1.15, 9, 16, M.lampShade, 0, lampBaseY + 8, 0);
                break;
            }

            // ================= 4. EGYÉB =================
            case 'bathtub': {
                approxHeight = 32;
                const tubH = 29;
                const rim = Math.min(4.5, w * 0.08, d * 0.14);
                const floorH = 6;
                const wallH = tubH - floorH;

                // Valóban üreges fürdőkád (alsó test + 4 peremfal + víztükör/belső fény)
                this.addBoxBottom(group, w, floorH, d, M.porcelain, 0, 0, 0);
                this.addBoxBottom(group, w, wallH, rim, M.porcelain, 0, floorH, -hd + rim / 2);
                this.addBoxBottom(group, w, wallH, rim, M.porcelain, 0, floorH, hd - rim / 2);
                this.addBoxBottom(group, rim, wallH, d - 2 * rim, M.porcelain, -hw + rim / 2, floorH, 0);
                this.addBoxBottom(group, rim, wallH, d - 2 * rim, M.porcelain, hw - rim / 2, floorH, 0);
                // Világoskék belső medencefenék
                this.addBoxBottom(group, w - 2 * rim - 0.5, 1, d - 2 * rim - 0.5, M.bathWater, 0, floorH, 0, false, true);
                // Króm csaptelep a kád egyik végén
                this.addCylBottom(group, 1.3, 1.5, 7, 10, M.chrome, -hw + rim / 2, tubH, 0);
                this.addBoxBottom(group, 6.5, 1.6, 1.6, M.chrome, -hw + rim / 2 + 3, tubH + 5.5, 0);
                break;
            }

            case 'toilet': {
                approxHeight = 40;
                const tankD = d * 0.32;
                const tankH = 38;
                const bowlH = 20;
                const bowlR = Math.min(w * 0.44, (d - tankD) * 0.52);

                // Tartály (-Z oldalon, 2D-hez igazítva)
                this.addBoxBottom(group, w, tankH, tankD, M.porcelain, 0, 0, -hd + tankD / 2);
                this.addCylBottom(group, 2, 2, 1.2, 12, M.chrome, 0, tankH, -hd + tankD / 2, false, false);

                // Porcelán csésze és talp (+Z)
                const bowlZ = -hd + tankD + bowlR * 0.85;
                this.addCylBottom(group, bowlR * 0.72, bowlR * 0.58, bowlH * 0.65, 18, M.porcelain, 0, 0, bowlZ);
                this.addCylBottom(group, bowlR, bowlR * 0.78, bowlH * 0.35, 20, M.porcelain, 0, bowlH * 0.65, bowlZ);
                // WC ülőke perem
                this.addCylBottom(group, bowlR * 0.96, bowlR * 0.96, 1.8, 20, M.tableTopWhite, 0, bowlH, bowlZ);
                break;
            }

            case 'desk': {
                approxHeight = 56;
                const deskH = 37;
                const topH = 2.8;
                const drawerW = Math.min(18, w * 0.28);

                // Fiókos konténer a jobb oldalon, lábak a bal oldalon
                this.addBoxBottom(group, drawerW, deskH, d - 2, M.woodMedium, hw - drawerW / 2 - 1, 0, 0);
                this.addBoxBottom(group, 2.8, deskH, 2.8, M.darkMetal, -hw + 3, 0, -hd + 3);
                this.addBoxBottom(group, 2.8, deskH, 2.8, M.darkMetal, -hw + 3, 0, hd - 3);
                // Asztallap
                this.addBoxBottom(group, w, topH, d, M.woodHoney, 0, deskH, 0);

                // Monitor + billentyűzet az asztalon
                const surfaceY = deskH + topH;
                const monW = Math.min(28, w * 0.45);
                this.addBoxBottom(group, 8, 1.2, 6, M.darkMetal, -w * 0.08, surfaceY, -hd + 6);
                this.addBoxBottom(group, 2.2, 7, 1.8, M.darkMetal, -w * 0.08, surfaceY + 1.2, -hd + 5);
                this.addBoxBottom(group, monW, 16, 1.6, M.screenBlack, -w * 0.08, surfaceY + 6.5, -hd + 5.5);
                this.addBoxBottom(group, monW * 0.65, 1.0, 5.5, M.darkMetal, -w * 0.08, surfaceY, 3, false, true);

                // Forgószék (+Z oldalon, a 2D rajzzal megegyezően: z = hd + 8)
                const chairZ = hd + 9;
                const chairR = Math.min(w, d) * 0.28;
                this.addCylBottom(group, chairR * 0.85, chairR * 0.95, 2, 12, M.darkMetal, 0, 0, chairZ);
                this.addCylBottom(group, 1.8, 1.8, 19, 10, M.chrome, 0, 2, chairZ);
                this.addBoxBottom(group, chairR * 2, 3.5, chairR * 1.9, M.chairFabric, 0, 21, chairZ);
                this.addBoxBottom(group, chairR * 1.9, 19, 3, M.chairFabric, 0, 24, chairZ + chairR * 0.85);
                break;
            }

            case 'plant': {
                approxHeight = 56;
                const r = Math.min(hw, hd);
                const potH = Math.max(12, Math.min(22, r * 1.45));
                // Terrakotta cserép és föld
                this.addCylBottom(group, r * 0.82, r * 0.56, potH, 16, M.terracotta, 0, 0, 0);
                this.addCylBottom(group, r * 0.74, r * 0.74, 1.2, 14, M.soil, 0, potH - 0.6, 0, false, true);
                // Törzs
                const stemH = potH * 0.95;
                this.addCylBottom(group, r * 0.14, r * 0.2, stemH, 10, M.woodDark, 0, potH, 0);
                // Többrétegű lombozat (gömbökből összeállított természetes bokor)
                const canopyBaseY = potH + stemH * 0.75;
                const blobs = [
                    { x: 0, y: canopyBaseY + r * 0.55, z: 0, rad: r * 0.72, mat: M.foliageLight },
                    { x: r * 0.38, y: canopyBaseY + r * 0.15, z: r * 0.25, rad: r * 0.52, mat: M.foliageDark },
                    { x: -r * 0.38, y: canopyBaseY + r * 0.2, z: -r * 0.2, rad: r * 0.54, mat: M.foliageDark },
                    { x: -r * 0.2, y: canopyBaseY + r * 0.12, z: r * 0.42, rad: r * 0.48, mat: M.foliageLight },
                    { x: r * 0.24, y: canopyBaseY + r * 0.24, z: -r * 0.36, rad: r * 0.46, mat: M.foliageLight }
                ];
                blobs.forEach(b => {
                    const sGeo = new THREE.SphereGeometry(b.rad, 12, 10);
                    const sMesh = new THREE.Mesh(sGeo, b.mat);
                    sMesh.position.set(b.x, b.y, b.z);
                    sMesh.castShadow = true;
                    sMesh.receiveShadow = true;
                    group.add(sMesh);
                });
                approxHeight = canopyBaseY + r * 1.3;
                break;
            }

            // ================= 5. PADLÓZÓNÁK ÉS KÜLTÉRI ELEMEK =================
            case 'floor_zone':
            case 'zone_grass':
            case 'zone_soil':
            case 'zone_gravel':
            case 'zone_sand':
            case 'zone_paving':
            case 'zone_water': {
                const pat = (typeof getGroundZonePattern === 'function')
                    ? getGroundZonePattern(f)
                    : 'parquet';
                const topMat = this.createTiledFloorMaterial(pat, w, d);
                const sideMat = (pat === 'water') ? M.pondRim : this.materials.basePlate;
                // Finom rétegzés Z-fighting ellen, ha pl. kavicsos utat vagy tavat húzunk fűre
                const layerOffsets = {
                    grass: 0.08,
                    soil: 0.16,
                    sand: 0.22,
                    gravel: 0.28,
                    paving: 0.34,
                    water: 0.40
                };
                const baseY = layerOffsets[pat] !== undefined ? layerOffsets[pat] : 0.14;
                const zoneH = 0.55;
                this.addBoxBottom(group, w, zoneH, d, [sideMat, sideMat, topMat, sideMat, sideMat, sideMat], 0, baseY, 0, false, true);

                // Kerti tó / medence esetén vékony kőszegély a kerület mentén
                if (pat === 'water') {
                    const rimT = 3.2;
                    const rimH = 2.4;
                    this.addBoxBottom(group, w + rimT, rimH, rimT, M.pondRim, 0, baseY, -hd - rimT / 2 + 0.5);
                    this.addBoxBottom(group, w + rimT, rimH, rimT, M.pondRim, 0, baseY, hd + rimT / 2 - 0.5);
                    this.addBoxBottom(group, rimT, rimH, d, M.pondRim, -hw - rimT / 2 + 0.5, baseY, 0);
                    this.addBoxBottom(group, rimT, rimH, d, M.pondRim, hw + rimT / 2 - 0.5, baseY, 0);
                    approxHeight = 3.2;
                } else {
                    approxHeight = 1.6;
                }
                break;
            }

            case 'tree_deciduous': {
                const r = Math.min(hw, hd);
                const trunkH = Math.max(48, r * 2.1);
                const trunkR = Math.max(3.5, r * 0.18);
                // Törzs
                this.addCylBottom(group, trunkR * 0.72, trunkR * 1.15, trunkH, 10, M.treeTrunk, 0, 0, 0);
                // Dús, többrétegű lombkorona
                const crownY = trunkH + r * 0.25;
                const spheres = [
                    { x: 0,         y: crownY + r * 0.42, z: 0,         rad: r * 0.76, mat: M.leafMid },
                    { x: r * 0.45,  y: crownY,            z: r * 0.22,  rad: r * 0.62, mat: M.leafDark },
                    { x: -r * 0.44, y: crownY + r * 0.06, z: -r * 0.2,  rad: r * 0.64, mat: M.leafDark },
                    { x: -r * 0.16, y: crownY + r * 0.08, z: r * 0.46,  rad: r * 0.58, mat: M.leafLight },
                    { x: r * 0.22,  y: crownY + r * 0.14, z: -r * 0.42, rad: r * 0.56, mat: M.leafLight }
                ];
                spheres.forEach(s => {
                    const geo = new THREE.SphereGeometry(s.rad, 14, 12);
                    const mesh = new THREE.Mesh(geo, s.mat);
                    mesh.position.set(s.x, s.y, s.z);
                    mesh.castShadow = true;
                    mesh.receiveShadow = true;
                    group.add(mesh);
                });
                approxHeight = crownY + r * 1.25;
                break;
            }

            case 'tree_pine': {
                const r = Math.min(hw, hd);
                const trunkH = Math.max(24, r * 1.0);
                const trunkR = Math.max(3, r * 0.17);
                this.addCylBottom(group, trunkR * 0.75, trunkR * 1.1, trunkH, 10, M.treeTrunk, 0, 0, 0);
                // 3 egymásra rétegzett fenyőkorona kúp
                const tiers = [
                    { y: trunkH * 0.85, rad: r * 0.96, h: r * 1.65, mat: M.pineDark },
                    { y: trunkH * 0.85 + r * 0.95, rad: r * 0.76, h: r * 1.45, mat: M.pineMid },
                    { y: trunkH * 0.85 + r * 1.85, rad: r * 0.52, h: r * 1.25, mat: M.pineDark }
                ];
                tiers.forEach(t => {
                    this.addCylBottom(group, 0.3, t.rad, t.h, 10, t.mat, 0, t.y, 0);
                });
                approxHeight = trunkH * 0.85 + r * 3.1;
                break;
            }

            case 'bush': {
                const r = Math.min(hw, hd);
                const blobs = [
                    { x: 0,         y: r * 0.55, z: 0,         rad: r * 0.62, mat: M.leafMid },
                    { x: r * 0.42,  y: r * 0.42, z: r * 0.16,  rad: r * 0.5,  mat: M.leafDark },
                    { x: -r * 0.42, y: r * 0.44, z: -r * 0.12, rad: r * 0.52, mat: M.leafLight },
                    { x: 0.08,      y: r * 0.42, z: r * 0.42,  rad: r * 0.46, mat: M.leafLight },
                    { x: -0.1,      y: r * 0.42, z: -r * 0.4,  rad: r * 0.48, mat: M.leafDark }
                ];
                blobs.forEach(b => {
                    const geo = new THREE.SphereGeometry(b.rad, 12, 10);
                    const mesh = new THREE.Mesh(geo, b.mat);
                    mesh.position.set(b.x, b.y, b.z);
                    mesh.castShadow = true;
                    mesh.receiveShadow = true;
                    group.add(mesh);
                });
                approxHeight = r * 1.25;
                break;
            }

            case 'swing': {
                const frameH = Math.max(72, Math.min(115, w * 1.05));
                const spreadZ = Math.max(14, hd - 3);
                const legLen = Math.hypot(frameH, spreadZ);
                const legTilt = Math.atan2(spreadZ, frameH);
                const sideX = hw - 4;

                // A-keret két oldala (4 döntött fa oszlop)
                [-sideX, sideX].forEach(sx => {
                    [-1, 1].forEach(zSign => {
                        const legGeo = new THREE.BoxGeometry(3.4, legLen, 3.4);
                        const legMesh = new THREE.Mesh(legGeo, M.swingWood);
                        legMesh.position.set(sx, frameH / 2, zSign * (spreadZ / 2));
                        legMesh.rotation.x = -zSign * legTilt;
                        legMesh.castShadow = true;
                        legMesh.receiveShadow = true;
                        group.add(legMesh);
                    });
                    // Keresztmerevítő az A-kereten
                    this.addBoxBottom(group, 2.4, 2.4, spreadZ * 1.1, M.swingWood, sx, frameH * 0.45, 0);
                });

                // Felső főgerenda
                this.addBoxBottom(group, w + 4, 4.2, 4.2, M.swingWood, 0, frameH - 1.5, 0);

                // 2 hintaülőke láncokkal
                const seatY = frameH * 0.26;
                const seatW = Math.min(22, w * 0.22);
                const seatD = Math.min(12, d * 0.24);
                const chainH = frameH - seatY - 1.5;
                [-w * 0.21, w * 0.21].forEach(sx => {
                    [-seatW * 0.42, seatW * 0.42].forEach(cx => {
                        this.addCylBottom(group, 0.55, 0.55, chainH, 6, M.chrome, sx + cx, seatY + 1.5, 0, false, false);
                    });
                    this.addBoxBottom(group, seatW, 2.2, seatD, M.swingSeat, sx, seatY, 0);
                });
                approxHeight = frameH + 4;
                break;
            }

            case 'sandbox': {
                const rimH = 9.5;
                const rimT = Math.max(4.5, Math.min(w, d) * 0.1);
                // 4 fa oldalfal + ülőperem
                this.addBoxBottom(group, w, rimH, rimT, M.sandboxWood, 0, 0.08, -hd + rimT / 2);
                this.addBoxBottom(group, w, rimH, rimT, M.sandboxWood, 0, 0.08, hd - rimT / 2);
                this.addBoxBottom(group, rimT, rimH, Math.max(2, d - rimT * 2), M.sandboxWood, -hw + rimT / 2, 0.08, 0);
                this.addBoxBottom(group, rimT, rimH, Math.max(2, d - rimT * 2), M.sandboxWood, hw - rimT / 2, 0.08, 0);
                // Homok ágyás belül
                const innerW = Math.max(4, w - rimT * 2 - 0.2);
                const innerD = Math.max(4, d - rimT * 2 - 0.2);
                const sandMat = this.createTiledFloorMaterial('sand', innerW, innerD);
                this.addBoxBottom(group, innerW, rimH * 0.65, innerD, sandMat, 0, 0.15, 0, false, true);
                approxHeight = rimH + 2;
                break;
            }

            case 'bench': {
                const seatH = 19;
                const backH = 38;
                // Fém lábkeretek
                const lx = hw - 5;
                [-lx, lx].forEach(x => {
                    this.addBoxBottom(group, 2.4, seatH, 2.4, M.darkMetal, x, 0, hd - 3);
                    this.addBoxBottom(group, 2.4, backH, 2.4, M.darkMetal, x, 0, -hd + 3);
                    this.addBoxBottom(group, 2.4, 2.4, d - 4, M.darkMetal, x, seatH - 2.4, 0);
                });
                // 3 ülőléc
                [-0.25, 0.08, 0.4].forEach(zf => {
                    this.addBoxBottom(group, w, 2.2, d * 0.24, M.swingWood, 0, seatH, zf * d);
                });
                // 2 háttámla léc
                [seatH + 7, seatH + 15].forEach(by => {
                    this.addBoxBottom(group, w, 5.2, 2.2, M.swingWood, 0, by, -hd + 3.2);
                });
                approxHeight = backH + 2;
                break;
            }

            case 'fence': {
                const fenceH = 56;
                const posts = Math.max(2, Math.round(w / 32) + 1);
                // Függőleges oszlopok
                for (let i = 0; i < posts; i++) {
                    const px = -hw + (i / (posts - 1)) * w;
                    this.addBoxBottom(group, 4.2, fenceH, 4.2, M.woodDark, px, 0, 0);
                }
                // 2 vízszintes tartóléc
                this.addBoxBottom(group, w, 2.8, 2.2, M.fenceWood, 0, fenceH * 0.28, 0);
                this.addBoxBottom(group, w, 2.8, 2.2, M.fenceWood, 0, fenceH * 0.76, 0);
                // Függőleges kerítéslécek (picket)
                const picketStep = 7.5;
                const picketCount = Math.max(3, Math.floor(w / picketStep));
                for (let i = 0; i < picketCount; i++) {
                    const px = -hw + ((i + 0.5) / picketCount) * w;
                    this.addBoxBottom(group, 4.6, fenceH - 4, 1.6, M.fenceWood, px, 2, 1.4);
                }
                approxHeight = fenceH;
                break;
            }

            case 'grill': {
                const r = Math.min(hw, hd) * 0.72;
                const bowlY = 28;
                const gx = hw * 0.16;
                // 3 láb + kerék
                [[-r * 0.6, -r * 0.5], [r * 0.6, -r * 0.5], [0, r * 0.7]].forEach(([lx, lz]) => {
                    this.addCylBottom(group, 1.1, 1.1, bowlY, 8, M.chrome, gx + lx, 0, lz);
                });
                // Oldalsó fa előkészítő polc
                this.addBoxBottom(group, w * 0.34, 2, d * 0.76, M.swingWood, -hw + w * 0.17, bowlY + 4, 0);
                this.addBoxBottom(group, 2, bowlY + 4, 2, M.darkMetal, -hw + 3, 0, -hd * 0.5);
                this.addBoxBottom(group, 2, bowlY + 4, 2, M.darkMetal, -hw + 3, 0, hd * 0.5);
                // Grill üst + izzó parázs + króm rács
                this.addCylBottom(group, r, r * 0.62, 10, 16, M.darkMetal, gx, bowlY, 0);
                this.addCylBottom(group, r * 0.78, r * 0.78, 1.4, 14, M.emberGlow, gx, bowlY + 7.2, 0, false, false);
                this.addCylBottom(group, r * 0.94, r * 0.94, 0.8, 16, M.chrome, gx, bowlY + 9.8, 0, false, false);
                // Félig felnyitott fedél hátul
                const lid = this.addCylBottom(group, r * 0.55, r * 0.96, 7, 16, M.darkMetal, gx, bowlY + 12, -r * 0.55);
                if (lid) lid.rotation.x = -0.75;
                approxHeight = bowlY + 24;
                break;
            }

            default: {
                approxHeight = 32;
                this.addBoxBottom(group, w, 32, d, M.counterTop, 0, 0, 0);
                break;
            }
        }

        // Kijelölés keret a 3D nézetben (Osztott nézetben vizuális visszajelzés)
        if (isSelected) {
            let selW = w + 4;
            let selD = d + 4;
            let selCx = 0;
            let selCz = 0;
            if (typeof isStairType === 'function' && isStairType(f.type) && typeof computeParametricStairGeometry === 'function') {
                const sb = computeParametricStairGeometry(f).bounds;
                if (sb && Number.isFinite(sb.minX) && Number.isFinite(sb.maxX)) {
                    selW = (sb.maxX - sb.minX) + 4;
                    selD = (sb.maxY - sb.minY) + 4;
                    selCx = (sb.minX + sb.maxX) / 2;
                    selCz = (sb.minY + sb.maxY) / 2;
                }
            }
            const tmpBox = new THREE.BoxGeometry(selW, approxHeight + 4, selD);
            const selGeo = new THREE.EdgesGeometry(tmpBox);
            tmpBox.dispose();
            const selLines = new THREE.LineSegments(selGeo, M.selectionHighlight);
            selLines.position.set(selCx, approxHeight / 2, selCz);
            group.add(selLines);
        }

        this.buildingGroup.add(group);
    },

    // ------------------------------------------------------------------------
    // 7. TELJES 3D SZÍNTÉR ÚJRAÉPÍTÉSE (FALAK + NYÍLÁSZÁRÓK + BÚTOROK + SZINTEK)
    // ------------------------------------------------------------------------
    rebuild3DScene() {
        if (!this.isInitialized) this.init();
        if (!this.buildingGroup) return;

        // Memóriabiztos törlés
        this.disposeObject3D(this.buildingGroup);

        // Aktuális szint szinkronizálása a floorPlans tömbbe
        floorPlans[currentFloor] = {
            nodes: JSON.parse(JSON.stringify(nodes)),
            walls: JSON.parse(JSON.stringify(walls)),
            windows: JSON.parse(JSON.stringify(windows)),
            doors: JSON.parse(JSON.stringify(doors)),
            furnitures: JSON.parse(JSON.stringify(furnitures)),
            historyStack: [...historyStack]
        };

        const hPx = wallHeight || 135;
        const slabThickness = this.SLAB_THICKNESS;
        const floorStep = hPx + slabThickness;

        // Belső séta (walk) módban az ÖSSZES tartalommal rendelkező szintet rendereljük,
        // hogy látszódjon a plafon (ha van fentebbi szint) és fel lehessen menni a lépcsőn!
        // Külső (orbit) nézetben a kiválasztott szint feletti emeletek rejtve maradnak.
        const floorHasContent = (fp) => !!(fp && ((fp.walls && fp.walls.length > 0) || (fp.furnitures && fp.furnitures.length > 0)));
        let floorsToRender;
        if (this.cameraMode === 'walk') {
            let maxPopulated = currentFloor || 0;
            floorPlans.forEach((fp, i) => {
                if (floorHasContent(fp)) maxPopulated = Math.max(maxPopulated, i);
            });
            floorsToRender = floorPlans
                .slice(0, maxPopulated + 1)
                .map((fp, idx) => ({ fp, idx }));
        } else {
            floorsToRender = showAllFloors3D
                ? floorPlans
                    .slice(0, currentFloor + 1)
                    .map((fp, idx) => ({ fp, idx }))
                : [{ fp: floorPlans[currentFloor], idx: 0 }];
        }

        // Épület befoglaló téglalapjának meghatározása (falak + bútorok)
        let minAllX = Infinity, maxAllX = -Infinity, minAllY = Infinity, maxAllY = -Infinity;
        let hasContent = false;
        let highestActiveFloor = 0;

        floorsToRender.forEach(({ fp, idx }) => {
            if (!fp) return;
            let floorHasAny = false;
            if (fp.nodes && fp.nodes.length > 0) {
                fp.nodes.forEach(n => {
                    hasContent = true;
                    floorHasAny = true;
                    if (n.x < minAllX) minAllX = n.x;
                    if (n.x > maxAllX) maxAllX = n.x;
                    if (n.y < minAllY) minAllY = n.y;
                    if (n.y > maxAllY) maxAllY = n.y;
                });
            }
            if (fp.furnitures && fp.furnitures.length > 0) {
                fp.furnitures.forEach(f => {
                    hasContent = true;
                    floorHasAny = true;
                    if (typeof isStairType === 'function' && isStairType(f.type) && typeof computeParametricStairGeometry === 'function') {
                        const geom = computeParametricStairGeometry(f);
                        const ang = f.angle || 0;
                        const cosA = Math.cos(ang), sinA = Math.sin(ang);
                        const expandPt = (lx, ly) => {
                            const wx = f.x + lx * cosA - ly * sinA;
                            const wy = f.y + lx * sinA + ly * cosA;
                            if (wx < minAllX) minAllX = wx;
                            if (wx > maxAllX) maxAllX = wx;
                            if (wy < minAllY) minAllY = wy;
                            if (wy > maxAllY) maxAllY = wy;
                        };
                        geom.flights.forEach(fl => fl.corners.forEach(c => expandPt(c.x, c.y)));
                        geom.landings.forEach(la => la.poly.forEach(c => expandPt(c.x, c.y)));
                        return;
                    }
                    const dims = (typeof getFurnitureDimensions === 'function')
                        ? getFurnitureDimensions(f)
                        : { w: 50, h: 50 };
                    const pad = Math.max(dims.w, dims.h) / 2;
                    if (f.x - pad < minAllX) minAllX = f.x - pad;
                    if (f.x + pad > maxAllX) maxAllX = f.x + pad;
                    if (f.y - pad < minAllY) minAllY = f.y - pad;
                    if (f.y + pad > maxAllY) maxAllY = f.y + pad;
                });
            }
            if (floorHasAny) {
                highestActiveFloor = Math.max(highestActiveFloor, idx + 1);
            }
        });

        this._lastBounds = {
            hasContent,
            minX: minAllX,
            maxX: maxAllX,
            minY: minAllY,
            maxY: maxAllY,
            totalHeight: Math.max(1, highestActiveFloor) * floorStep
        };

        // Alaplemez a teljes terv alatt (stabil világkoordinátákon, így szerkesztéskor nem ugrik a modell!)
        const plateCenterX = hasContent ? ((minAllX + maxAllX) / 2 - this.WORLD_ORIGIN_X) : 0;
        const plateCenterZ = hasContent ? ((minAllY + maxAllY) / 2 - this.WORLD_ORIGIN_Y) : 0;
        const plateW = hasContent ? Math.max(600, (maxAllX - minAllX) + 180) : 1000;
        const plateD = hasContent ? Math.max(500, (maxAllY - minAllY) + 180) : 700;

        const baseFloorPattern = (floorPlans[0] && floorPlans[0].floorPattern) || 'smooth';
        let basePlateMat = this.materials.basePlate;
        if (baseFloorPattern && baseFloorPattern !== 'smooth') {
            const topMat = this.createTiledFloorMaterial(baseFloorPattern, plateW, plateD);
            basePlateMat = [
                this.materials.basePlate, this.materials.basePlate,
                topMat, this.materials.basePlate,
                this.materials.basePlate, this.materials.basePlate
            ];
        }

        this.addBoxBottom(
            this.buildingGroup,
            plateW,
            slabThickness,
            plateD,
            basePlateMat,
            plateCenterX,
            0,
            plateCenterZ,
            false,
            true
        );

        // Szintek feldolgozása
        floorsToRender.forEach(({ fp, idx }) => {
            if (!fp) return;

            const floorElevation = idx * floorStep + slabThickness;
            const isCurrentActiveFloor = (this.cameraMode === 'walk')
                ? true
                : (showAllFloors3D ? idx === currentFloor : true);

            // 1. Emeleti födémlemez / plafon (ha van fentebbi szint tartalommal, lépcsőház-nyílások kivágásával!)
            if (idx > 0 && floorHasContent(fp)) {
                let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
                let maxWallT = 24;
                const prevFp = floorPlans[idx - 1];
                const collectBoundsFromFloor = (fObj) => {
                    if (!fObj) return;
                    if (fObj.nodes) {
                        fObj.nodes.forEach(n => {
                            if (n.x < minX) minX = n.x;
                            if (n.x > maxX) maxX = n.x;
                            if (n.y < minY) minY = n.y;
                            if (n.y > maxY) maxY = n.y;
                        });
                    }
                    if (fObj.walls) {
                        fObj.walls.forEach(w => {
                            const t = w.thickness || 20;
                            if (t > maxWallT) maxWallT = t;
                        });
                    }
                };
                collectBoundsFromFloor(fp);
                // Belső nézetben az alsó szint teljes alapterülete fölé húzzuk a plafont, ha van felsőbb szint
                if (this.cameraMode === 'walk') {
                    collectBoundsFromFloor(prevFp);
                }

                if (minX < maxX && minY < maxY) {
                    const pad = maxWallT / 2 + 1;
                    let slabRects = [{
                        x0: minX - pad,
                        x1: maxX + pad,
                        y0: minY - pad,
                        y1: maxY + pad
                    }];

                    // Lépcsőház-nyílások pontos, szegmensenkénti kivágása az alsó szint lépcsői felett!
                    if (prevFp && Array.isArray(prevFp.furnitures)) {
                        prevFp.furnitures.forEach(f => {
                            const isStair = (typeof isStairType === 'function') ? isStairType(f && f.type) : (f && f.type === 'stairs');
                            if (!f || !isStair) return;
                            const geom = (typeof computeParametricStairGeometry === 'function')
                                ? computeParametricStairGeometry(f)
                                : null;
                            if (!geom) return;
                            const ang = f.angle || 0;
                            const cosA = Math.cos(ang);
                            const sinA = Math.sin(ang);
                            const toWorld = (lx, ly) => ({
                                x: f.x + lx * cosA - ly * sinA,
                                y: f.y + lx * sinA + ly * cosA
                            });
                            const cutPolyBox = (pts) => {
                                if (!pts || pts.length === 0) return;
                                const wPts = pts.map(p => toWorld(p.x, p.y));
                                const hole = {
                                    x0: Math.min(...wPts.map(c => c.x)) - 2,
                                    x1: Math.max(...wPts.map(c => c.x)) + 2,
                                    y0: Math.min(...wPts.map(c => c.y)) - 2,
                                    y1: Math.max(...wPts.map(c => c.y)) + 2
                                };
                                slabRects = this.subtractRects2D(slabRects, hole);
                            };

                            // Pihenők kivágása
                            geom.landings.forEach(la => cutPolyBox(la.poly));

                            // Emelkedő karok kivágása (ferde karoknál több részdobozra bontva a pontos illeszkedésért!)
                            geom.flights.forEach(fl => {
                                const worldDir = ang + fl.dirAngle;
                                const isDiagonal = Math.abs(Math.sin(2 * worldDir)) > 0.12;
                                const subCount = isDiagonal ? Math.max(2, Math.min(6, Math.round(fl.length / 35))) : 1;
                                const hw = fl.width / 2;
                                for (let si = 0; si < subCount; si++) {
                                    const d0 = (si / subCount) * fl.length;
                                    const d1 = ((si + 1) / subCount) * fl.length;
                                    const ax = fl.startX + fl.ux * d0, ay = fl.startY + fl.uy * d0;
                                    const bx = fl.startX + fl.ux * d1, by = fl.startY + fl.uy * d1;
                                    cutPolyBox([
                                        { x: ax - fl.px * hw, y: ay - fl.py * hw },
                                        { x: bx - fl.px * hw, y: by - fl.py * hw },
                                        { x: bx + fl.px * hw, y: by + fl.py * hw },
                                        { x: ax + fl.px * hw, y: ay + fl.py * hw }
                                    ]);
                                }
                            });
                        });
                    }

                    const bottomMat = (this.cameraMode === 'walk') ? this.materials.ceilingSlab : this.materials.floorSlab;
                    const upperFloorPattern = (fp && fp.floorPattern) || 'smooth';
                    slabRects.forEach(r => {
                        const rw = r.x1 - r.x0;
                        const rd = r.y1 - r.y0;
                        if (rw < 1 || rd < 1) return;
                        let slabMat = bottomMat;
                        if (upperFloorPattern && upperFloorPattern !== 'smooth') {
                            const topMat = this.createTiledFloorMaterial(upperFloorPattern, rw, rd);
                            slabMat = [
                                this.materials.floorSlab, this.materials.floorSlab,
                                topMat, bottomMat,
                                this.materials.floorSlab, this.materials.floorSlab
                            ];
                        }
                        this.addBoxBottom(
                            this.buildingGroup,
                            rw,
                            slabThickness,
                            rd,
                            slabMat,
                            (r.x0 + r.x1) / 2 - this.WORLD_ORIGIN_X,
                            floorElevation - slabThickness,
                            (r.y0 + r.y1) / 2 - this.WORLD_ORIGIN_Y,
                            false,
                            true
                        );
                    });
                }
            }

            // 2. Csomóponti illesztőhengerek (résmentes sarkok, a fal színével/textúrájával)
            if (fp.walls && fp.nodes) {
                const nodeMaxThickness = new Array(fp.nodes.length).fill(0);
                const nodeStyle = new Array(fp.nodes.length).fill(null);
                fp.walls.forEach(w => {
                    const t = w.thickness || 20;
                    const sA = (typeof getWallSideStyle === 'function') ? getWallSideStyle(w, 'A') : { color: w.color, texture: w.texture };
                    const sB = (typeof getWallSideStyle === 'function') ? getWallSideStyle(w, 'B') : { color: w.color, texture: w.texture };
                    const sameSides = (sA.color === sB.color && sA.texture === sB.texture);
                    const cornerStyle = sameSides ? sA : { color: '#f8f9fa', texture: 'smooth' };
                    if (w.startNode < nodeMaxThickness.length && t >= nodeMaxThickness[w.startNode]) {
                        nodeMaxThickness[w.startNode] = t;
                        nodeStyle[w.startNode] = cornerStyle;
                    }
                    if (w.endNode < nodeMaxThickness.length && t >= nodeMaxThickness[w.endNode]) {
                        nodeMaxThickness[w.endNode] = t;
                        nodeStyle[w.endNode] = cornerStyle;
                    }
                });

                fp.nodes.forEach((node, nIdx) => {
                    const maxT = nodeMaxThickness[nIdx];
                    if (maxT > 0) {
                        const radius = maxT / 2;
                        const st = nodeStyle[nIdx] || {};
                        const nMat = this.getWallMaterial(st.color, st.texture, isCurrentActiveFloor, false);
                        this.addCylBottom(
                            this.buildingGroup,
                            radius,
                            radius,
                            hPx,
                            20,
                            nMat,
                            node.x - this.WORLD_ORIGIN_X,
                            floorElevation,
                            node.y - this.WORLD_ORIGIN_Y,
                            true,
                            true
                        );
                    }
                });

                // 3. Falak felhúzása ajtó- és ablakkivágásokkal + 3D nyílászárókkal
                fp.walls.forEach((wall, wIdx) => {
                    this.buildWallWithOpenings(fp, wall, wIdx, floorElevation, hPx, isCurrentActiveFloor);
                });
            }

            // 4. Térbeli 3D bútormodellek beillesztése a 2D szimbólumok helyére
            if (fp.furnitures && fp.furnitures.length > 0) {
                fp.furnitures.forEach((f, fIdx) => {
                    const isFurnSelected = (idx === currentFloor) &&
                        selectedElement &&
                        selectedElement.type === 'furniture' &&
                        selectedElement.index === fIdx;
                    this.createFurniture3D(f, floorElevation, isFurnSelected, fp, floorStep);
                });
            }
        });

        // 10. / 13. HÉT: Több szintes belső séta ütközéshálójának és lépcsőzónáinak szinkronizálása
        this.buildAllWalkNavigationData(floorsToRender, floorStep);
        if (this.cameraMode === 'walk' && this.camera) {
            const floorChanged = (this._lastFloorRendered !== currentFloor);
            if (floorChanged) {
                this.resetWalkPosition();
            } else {
                const footY = this.walkState.currentFootY || (this.walkState.currentWalkFloor * floorStep + this.SLAB_THICKNESS);
                this.camera.position.y = footY + this.getWalkEyeHeight();
            }
        }
        this._lastFloorRendered = currentFloor;

        // Első megnyitáskor automatikusan az épületre fókuszálunk
        if (this.needsInitialFocus) {
            if (this.cameraMode === 'walk') {
                this.resetWalkPosition();
            } else {
                this.focusOnBuilding(true);
            }
            this.needsInitialFocus = false;
        }

        if (this.renderer && this.scene && this.camera) {
            this.renderer.render(this.scene, this.camera);
        }
    },

    // ------------------------------------------------------------------------
    // 8. ANIMÁCIÓS CIKLUS (3D ÉS OSZTOTT NÉZETBEN AKTÍV)
    // ------------------------------------------------------------------------
    animate() {
        this.animationFrameId = requestAnimationFrame(() => this.animate());
        const now = performance.now();
        const dt = Math.min(0.1, Math.max(0.001, (now - (this.walkState.lastFrameTime || now)) / 1000));
        this.walkState.lastFrameTime = now;

        if (viewMode !== '3d' && viewMode !== 'split') return;

        if (this.cameraMode === 'walk') {
            this.updateWalkCamera(dt);
        } else if (this.controls) {
            this.controls.update();
        }

        if (this.renderer && this.scene && this.camera) {
            this.renderer.render(this.scene, this.camera);
        }
    }
};

window.Viewer3D = Viewer3D;
