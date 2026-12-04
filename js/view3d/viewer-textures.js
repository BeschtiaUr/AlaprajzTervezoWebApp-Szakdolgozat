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
    }
});
