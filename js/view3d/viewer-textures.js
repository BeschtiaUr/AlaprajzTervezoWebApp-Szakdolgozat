// Procedurális 3D fal- és padló/talajtextúrák
Object.assign(Viewer3D, {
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
            // Finom beton szemcsézettség (minta)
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
            parquet: 0.78,
            herringbone: 0.78,
            tile: 0.74,
            checker: 0.74,
            marble: 0.65,
            concrete: 0.88,
            paving: 0.88,
            grass: 0.95,
            soil: 0.95,
            gravel: 0.93,
            sand: 0.94,
            water: 0.22
        };

        if (!this._floorMaterialCache) this._floorMaterialCache = {};
        const tileSz = tileSizes[patternType] || 90;
        const repX = Math.max(0.5, Math.round((worldW / tileSz) * 20) / 20);
        const repY = Math.max(0.5, Math.round((worldD / tileSz) * 20) / 20);
        const cacheKey = `${patternType}|${repX}|${repY}`;
        if (this._floorMaterialCache[cacheKey]) {
            return this._floorMaterialCache[cacheKey];
        }

        let map = null;
        if (baseTex) {
            if (Math.abs(repX - 1) < 0.001 && Math.abs(repY - 1) < 0.001) {
                map = baseTex;
            } else if (typeof baseTex.clone === 'function') {
                map = baseTex.clone();
                map.needsUpdate = true;
                map.repeat.set(repX, repY);
            }
        }

        const mat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            map: map || null,
            roughness: roughnessMap[patternType] !== undefined ? roughnessMap[patternType] : 0.85,
            metalness: patternType === 'water' ? 0.12 : 0.0
        });
        mat.userData.shared = true;
        mat.userData.disposeMap = false;

        // Régi, ritkán használt ismétlési variánsok felszabadítása a GPU memória védelméhez
        const cacheKeys = Object.keys(this._floorMaterialCache);
        if (cacheKeys.length >= 120) {
            const oldestKey = cacheKeys[0];
            const oldMat = this._floorMaterialCache[oldestKey];
            delete this._floorMaterialCache[oldestKey];
            if (oldMat) {
                if (oldMat.map && oldMat.map !== this._floorTextureCache[oldestKey.split('|')[0]] && typeof oldMat.map.dispose === 'function') {
                    oldMat.map.dispose();
                }
                if (typeof oldMat.dispose === 'function') oldMat.dispose();
            }
        }
        this._floorMaterialCache[cacheKey] = mat;
        return mat;
    },

    // Procedurális 3D bútortextúra-generátor (szövet, fa, bőr, szálcsiszolt fém, márvány)
    createFurnitureProceduralTexture(textureType) {
        if (!textureType || textureType === 'default' || textureType === 'smooth') return null;
        if (!this._furnTextureCache) this._furnTextureCache = {};
        if (this._furnTextureCache[textureType]) return this._furnTextureCache[textureType];
        if (typeof document === 'undefined') return null;

        const size = 256;
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const g = c.getContext('2d');
        if (!g) return null;

        // Világos alaptónus, amelyet a MeshStandardMaterial.color színez át élethűen
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, size, size);

        if (textureType === 'fabric') {
            g.fillStyle = '#f4f4f6';
            g.fillRect(0, 0, size, size);
            for (let y = 0; y < size; y += 6) {
                g.fillStyle = (y % 12 === 0) ? 'rgba(60, 70, 80, 0.14)' : 'rgba(60, 70, 80, 0.07)';
                g.fillRect(0, y, size, 2);
            }
            for (let x = 0; x < size; x += 6) {
                g.fillStyle = (x % 12 === 0) ? 'rgba(60, 70, 80, 0.13)' : 'rgba(60, 70, 80, 0.06)';
                g.fillRect(x, 0, 2, size);
            }
        } else if (textureType === 'wood') {
            g.fillStyle = '#f8f5f0';
            g.fillRect(0, 0, size, size);
            for (let y = 0; y < size; y += 8) {
                const shade = 228 + ((y * 13) % 24);
                g.fillStyle = `rgb(${shade}, ${shade - 4}, ${shade - 9})`;
                g.fillRect(0, y, size, 8);
            }
            g.strokeStyle = 'rgba(85, 62, 42, 0.22)';
            g.lineWidth = 1.4;
            for (let i = 0; i < 24; i++) {
                const gy = i * (size / 24) + 4;
                g.beginPath();
                g.moveTo(0, gy);
                g.bezierCurveTo(size * 0.33, gy + ((i % 3) - 1) * 5, size * 0.66, gy - ((i % 2) * 4), size, gy);
                g.stroke();
            }
        } else if (textureType === 'leather') {
            g.fillStyle = '#f2f2f2';
            g.fillRect(0, 0, size, size);
            for (let i = 0; i < 950; i++) {
                const px = (i * 59 + (i % 7) * 13) % size;
                const py = (i * 101 + (i % 5) * 17) % size;
                const v = 218 + (i % 34);
                g.fillStyle = `rgb(${v},${v},${v})`;
                g.beginPath();
                g.arc(px, py, 1.8 + (i % 2), 0, Math.PI * 2);
                g.fill();
            }
            g.strokeStyle = 'rgba(70, 70, 75, 0.12)';
            g.lineWidth = 1;
            for (let k = 0; k < 18; k++) {
                const sy = (k * 37) % size;
                g.beginPath();
                g.moveTo(0, sy);
                g.quadraticCurveTo(size * 0.5, sy + ((k % 3) - 1) * 12, size, (sy + 14) % size);
                g.stroke();
            }
        } else if (textureType === 'metal') {
            g.fillStyle = '#edf0f3';
            g.fillRect(0, 0, size, size);
            for (let y = 0; y < size; y += 2) {
                const v = 224 + ((y * 19) % 30);
                g.fillStyle = `rgb(${v}, ${v + 1}, ${v + 3})`;
                g.fillRect(0, y, size, 1.5);
            }
        } else if (textureType === 'marble') {
            g.fillStyle = '#fafafa';
            g.fillRect(0, 0, size, size);
            for (let i = 0; i < 10; i++) {
                g.strokeStyle = i % 2 === 0 ? 'rgba(110, 120, 132, 0.28)' : 'rgba(148, 160, 175, 0.16)';
                g.lineWidth = 1.2 + (i % 3) * 0.8;
                const sx = (i * 39) % size;
                g.beginPath();
                g.moveTo(sx, 0);
                g.bezierCurveTo(sx + 36, size * 0.32, sx - 40, size * 0.68, sx + 18, size);
                g.stroke();
            }
        }

        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(2, 2);
        this._furnTextureCache[textureType] = tex;
        return tex;
    },

    getFurnitureCustomMaterial(colorHex, textureType) {
        if (!this._furnMaterialCache) this._furnMaterialCache = {};
        const cleanCol = (typeof colorHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(colorHex))
            ? colorHex.toLowerCase()
            : '#c89d7c';
        const cleanTex = (typeof textureType === 'string' && textureType) ? textureType : 'default';
        const key = `${cleanCol}|${cleanTex}`;
        if (this._furnMaterialCache[key]) return this._furnMaterialCache[key];

        const props = {
            fabric:  { roughness: 0.90, metalness: 0.00 },
            wood:    { roughness: 0.68, metalness: 0.02 },
            leather: { roughness: 0.44, metalness: 0.04 },
            metal:   { roughness: 0.32, metalness: 0.62 },
            marble:  { roughness: 0.52, metalness: 0.04 },
            smooth:  { roughness: 0.66, metalness: 0.02 },
            default: { roughness: 0.72, metalness: 0.02 }
        }[cleanTex] || { roughness: 0.72, metalness: 0.02 };

        const map = this.createFurnitureProceduralTexture(cleanTex);
        const mat = new THREE.MeshStandardMaterial({
            color: new THREE.Color(cleanCol),
            map: map || null,
            roughness: props.roughness,
            metalness: props.metalness
        });
        mat.userData.shared = true;
        this._furnMaterialCache[key] = mat;
        return mat;
    },

    // Egyedi színnel/textúrával ellátott bútor anyagkészletének feloldása típusspecifikusan
    resolveFurnitureMaterials(f) {
        if (!f) return this.materials;
        const hasColor = typeof f.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(f.color);
        const hasTex = typeof f.texture === 'string' && f.texture && f.texture !== 'default';
        if (!hasColor && !hasTex) return this.materials;

        const baseColor = hasColor
            ? f.color
            : ((typeof getFurnitureDefaultColor === 'function') ? getFurnitureDefaultColor(f.type) : '#c89d7c');
        const trimColor = (typeof darkenHexColor === 'function') ? darkenHexColor(baseColor, 0.80) : baseColor;
        const tex = hasTex ? f.texture : 'default';

        const mainMat = this.getFurnitureCustomMaterial(baseColor, tex);
        const trimMat = this.getFurnitureCustomMaterial(trimColor, tex);

        const M = Object.assign({}, this.materials);
        switch (f.type) {
            case 'sofa':
                M.sofaMain = mainMat; M.sofaTrim = trimMat; break;
            case 'armchair':
                M.armchairMain = mainMat; M.armchairTrim = trimMat; break;
            case 'bed':
                M.bedDuvet = mainMat; break;
            case 'rug':
                M.rugBase = mainMat; M.rugBorder = trimMat; break;
            case 'tv_unit':
                M.woodMedium = mainMat; break;
            case 'coffee_table':
                M.woodOak = mainMat; M.woodLight = mainMat; M.woodDark = trimMat; break;
            case 'bookshelf':
            case 'wardrobe':
                M.woodWalnut = mainMat; M.woodDark = trimMat; break;
            case 'fireplace':
                M.fireplaceStone = mainMat; M.fireplaceMantel = trimMat; break;
            case 'table':
                M.tableTopWhite = mainMat; M.chairFabric = trimMat; break;
            case 'kitchen_counter':
                M.cabinetBody = mainMat; M.counterTop = trimMat; break;
            case 'kitchen_sink':
                M.steel = mainMat; break;
            case 'cooktop':
                M.cooktopGlass = mainMat; break;
            case 'stove':
                M.stoveBody = mainMat; break;
            case 'fridge':
                M.fridgeBody = mainMat; break;
            case 'nightstand':
                M.woodMedium = mainMat; M.woodOak = mainMat; M.woodDark = trimMat; break;
            case 'desk':
                M.woodHoney = mainMat; M.woodOak = mainMat; M.woodMedium = mainMat; M.woodDark = trimMat; break;
            case 'bathtub':
            case 'toilet':
                M.porcelain = mainMat; break;
            case 'plant':
                M.terracotta = mainMat; break;
            case 'stairs':
            case 'stairs_l_right':
            case 'stairs_l_left':
            case 'stairs_u':
                M.stairTread = mainMat; M.stairStringer = trimMat; break;
            case 'swing':
            case 'bench':
                M.swingWood = mainMat; M.swingSeat = trimMat; break;
            case 'fence':
                M.fenceWood = mainMat; M.woodDark = trimMat; break;
            case 'sandbox':
                M.sandboxWood = mainMat; break;
            case 'grill':
                M.darkMetal = mainMat; break;
            default:
                M.woodMedium = mainMat; break;
        }
        return M;
    }
});
