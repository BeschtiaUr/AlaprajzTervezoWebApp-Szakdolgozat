// Építészeti milliméterpapír-jellegű rácsháló rajzolása
function drawGrid(isDark = false) {
    const left = -cameraOffset.x / zoomFactor;
    const top = -cameraOffset.y / zoomFactor;
    const right = left + (canvas.width / zoomFactor);
    const bottom = top + (canvas.height / zoomFactor);

    const startX = Math.floor(left / GRID_SIZE) * GRID_SIZE;
    const startY = Math.floor(top / GRID_SIZE) * GRID_SIZE;
    const majorStep = GRID_SIZE * 5;

    ctx.lineWidth = 1 / zoomFactor;
    ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.11)' : 'rgba(71, 98, 122, 0.14)';
    ctx.beginPath();
    for (let x = startX; x <= right; x += GRID_SIZE) {
        if (x % majorStep === 0) continue;
        ctx.moveTo(x, top);
        ctx.lineTo(x, bottom);
    }
    for (let y = startY; y <= bottom; y += GRID_SIZE) {
        if (y % majorStep === 0) continue;
        ctx.moveTo(left, y);
        ctx.lineTo(right, y);
    }
    ctx.stroke();

    // Fő rasztervonalak (minden 5. rácsnál)
    ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.24)' : 'rgba(71, 98, 122, 0.28)';
    ctx.beginPath();
    for (let x = startX; x <= right; x += GRID_SIZE) {
        if (x % majorStep !== 0) continue;
        ctx.moveTo(x, top);
        ctx.lineTo(x, bottom);
    }
    for (let y = startY; y <= bottom; y += GRID_SIZE) {
        if (y % majorStep !== 0) continue;
        ctx.moveTo(left, y);
        ctx.lineTo(right, y);
    }
    ctx.stroke();
}

// ABLAK RAJZOLÁSA
function drawWindow(x, y, angle, length, t) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    const halfT = t / 2;

    ctx.fillStyle = 'white';
    ctx.fillRect(-length / 2, -(halfT + 1), length, t + 2);

    ctx.strokeStyle = '#87CEEB';
    ctx.lineWidth = 4;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    const glassOffSet = Math.max(1, t / 5);
    ctx.moveTo(-length / 2, -glassOffSet); ctx.lineTo(length / 2, -glassOffSet);
    ctx.moveTo(-length / 2, glassOffSet);  ctx.lineTo(length / 2, glassOffSet);
    ctx.stroke();

    ctx.strokeStyle = '#333';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-length / 2, -halfT); ctx.lineTo(-length / 2, halfT);
    ctx.moveTo(length / 2, -halfT);  ctx.lineTo(length / 2, halfT);
    ctx.stroke();

    ctx.restore();
}

// AJTÓ RAJZOLÁSA
function drawDoor(x, y, angle, length, t, isMirrored = false) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    if (isMirrored) {
        ctx.scale(-1, 1);
    }

    const halfT = t / 2;

    ctx.fillStyle = 'white';
    ctx.fillRect(-length / 2, -(halfT + 1), length, t + 2);

    ctx.strokeStyle = '#e67e22';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-length / 2, -halfT);
    ctx.lineTo(-length / 2, -halfT - length);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(51, 51, 51, 0.4)';
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(-length / 2, -halfT, length, 0, -Math.PI / 2, true);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = '#333';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-length / 2, -halfT); ctx.lineTo(-length / 2, halfT);
    ctx.moveTo(length / 2, -halfT);  ctx.lineTo(length / 2, halfT);
    ctx.stroke();

    ctx.restore();
}

// Segédfüggvény egy bútor tényleges pixelbeli szélességének és magasságának lekérésére
function getFurnitureDimensions(fOrType, customSize = 100) {
    if (typeof fOrType === 'object' && fOrType !== null) {
        const meta = FURNITURE_CATALOG[fOrType.type] || { w: 50, h: 50 };
        const scale = (fOrType.size || 100) / 100;
        return {
            w: fOrType.w !== undefined ? fOrType.w : meta.w * scale,
            h: fOrType.h !== undefined ? fOrType.h : meta.h * scale
        };
    } else {
        const meta = FURNITURE_CATALOG[fOrType] || { w: 50, h: 50 };
        const scale = (customSize || 100) / 100;
        return { w: meta.w * scale, h: meta.h * scale };
    }
}

// --- 4 BÚTORKATEGÓRIA PROCEDURÁLIS RAJZOLÁSA ---
function drawFurnitureItem(x, y, type, angle, customSize, isHover = false, customW = null, customH = null, furnObj = null, isSelected = false) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    const dims = getFurnitureDimensions(type, customSize);
    const w = customW !== null ? customW : dims.w;
    const h = customH !== null ? customH : dims.h;
    const hw = w / 2;
    const hh = h / 2;

    ctx.globalAlpha = isHover ? 0.55 : 1.0;
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#2c3e50';

    switch (type) {
        case 'sofa': {
            ctx.fillStyle = '#e74c3c';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.fillStyle = '#c0392b';
            ctx.fillRect(-hw, -hh, w, h * 0.28);
            ctx.fillRect(-hw, -hh + h * 0.28, w * 0.18, h * 0.72);
            ctx.fillRect(hw - w * 0.18, -hh + h * 0.28, w * 0.18, h * 0.72);
            ctx.strokeRect(-hw, -hh, w, h);
            break;
        }
        case 'armchair': {
            ctx.fillStyle = '#e67e22';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.fillStyle = '#d35400';
            ctx.fillRect(-hw, -hh, w, h * 0.28);
            ctx.fillRect(-hw, -hh, w * 0.22, h);
            ctx.fillRect(hw - w * 0.22, -hh, w * 0.22, h);
            ctx.strokeRect(-hw, -hh, w, h);
            break;
        }
        case 'tv_unit': {
            ctx.fillStyle = '#8e6e53';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.strokeRect(-hw, -hh, w, h);
            ctx.fillStyle = '#1e272e';
            ctx.fillRect(-hw * 0.8, -hh * 0.25, w * 0.8, h * 0.25);
            break;
        }
        case 'coffee_table': {
            ctx.fillStyle = '#d2b48c';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.strokeRect(-hw, -hh, w, h);
            ctx.strokeStyle = 'rgba(255,255,255,0.6)';
            ctx.strokeRect(-hw * 0.75, -hh * 0.7, w * 0.75, h * 0.7);
            break;
        }
        case 'bookshelf': {
            ctx.fillStyle = '#8b5e3c';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.strokeRect(-hw, -hh, w, h);
            // Színes könyvgerincek felülnézetből
            const bookColors = ['#c0392b', '#2980b9', '#27ae60', '#f39c12', '#8e44ad', '#16a085'];
            const innerX = -hw + 3;
            const innerW = Math.max(4, w - 6);
            const count = Math.max(4, Math.floor(innerW / 6));
            const bw = innerW / count;
            for (let i = 0; i < count; i++) {
                ctx.fillStyle = bookColors[i % bookColors.length];
                ctx.fillRect(innerX + i * bw + 0.5, -hh + 3, Math.max(1, bw - 1), h - 6);
            }
            break;
        }
        case 'rug': {
            ctx.fillStyle = '#dfd3c3';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.strokeStyle = '#9b836b';
            ctx.lineWidth = 1.6;
            ctx.strokeRect(-hw, -hh, w, h);
            ctx.strokeStyle = '#b99c7c';
            ctx.lineWidth = 1.2;
            ctx.strokeRect(-hw + 6, -hh + 6, Math.max(4, w - 12), Math.max(4, h - 12));
            // Rojtok a két végén
            ctx.strokeStyle = '#a8927a';
            ctx.lineWidth = 1;
            const step = Math.max(5, h / 12);
            ctx.beginPath();
            for (let fy = -hh + 3; fy <= hh - 3; fy += step) {
                ctx.moveTo(-hw, fy); ctx.lineTo(-hw - 4, fy);
                ctx.moveTo(hw, fy);  ctx.lineTo(hw + 4, fy);
            }
            ctx.stroke();
            break;
        }
        case 'table': {
            ctx.fillStyle = '#ecf0f1';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.strokeRect(-hw, -hh, w, h);
            break;
        }
        case 'kitchen_counter': {
            // Tiszta, különálló konyhapult munkalap (mosogató és főzőlap szabadon ráhelyezhető)
            ctx.fillStyle = '#d5dbdf';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.strokeRect(-hw, -hh, w, h);
            ctx.strokeStyle = 'rgba(44, 62, 80, 0.25)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(-hw, hh - 3);
            ctx.lineTo(hw, hh - 3);
            const divs = Math.max(1, Math.round(w / 35) - 1);
            for (let i = 1; i <= divs; i++) {
                const dx = -hw + (w / (divs + 1)) * i;
                ctx.moveTo(dx, -hh);
                ctx.lineTo(dx, hh);
            }
            ctx.stroke();
            break;
        }
        case 'kitchen_sink': {
            // Beépíthető mosogató + króm csaptelep (konyhapultra helyezhető)
            ctx.fillStyle = '#cbd5e1';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.strokeRect(-hw, -hh, w, h);
            // Medence
            ctx.fillStyle = '#94a3b8';
            ctx.fillRect(-hw + 3, -hh + 4, w * 0.62, h - 8);
            ctx.strokeRect(-hw + 3, -hh + 4, w * 0.62, h - 8);
            // Lefolyó
            ctx.fillStyle = '#334155';
            ctx.beginPath();
            ctx.arc(-hw + 3 + w * 0.31, 0, 2.2, 0, Math.PI * 2);
            ctx.fill();
            // Csaptelep (-Y hátsó szélről benyúlik a medence fölé)
            ctx.fillStyle = '#475569';
            ctx.beginPath();
            ctx.arc(-hw + 3 + w * 0.31, -hh + 2.5, 2.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(-hw + 3 + w * 0.31, -hh + 2.5);
            ctx.lineTo(-hw + 3 + w * 0.31, -hh + 10);
            ctx.stroke();
            // Csepegtető bordák a jobb oldalon
            ctx.strokeStyle = '#64748b';
            ctx.lineWidth = 1;
            const drX1 = -hw + 6 + w * 0.62;
            const drX2 = hw - 3;
            if (drX2 > drX1 + 2) {
                for (let ry = -hh + 5; ry <= hh - 5; ry += 4) {
                    ctx.beginPath();
                    ctx.moveTo(drX1, ry);
                    ctx.lineTo(drX2, ry);
                    ctx.stroke();
                }
            }
            break;
        }
        case 'cooktop': {
            // Beépíthető üvegkerámia főzőlap (konyhapultra helyezhető)
            ctx.fillStyle = '#1e293b';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.strokeStyle = '#475569';
            ctx.strokeRect(-hw, -hh, w, h);
            const r1 = Math.min(w, h) * 0.17;
            const r2 = Math.min(w, h) * 0.13;
            const burners = [
                [-0.46, -0.42, r1],
                [ 0.46, -0.42, r2],
                [-0.46,  0.34, r2],
                [ 0.46,  0.34, r1]
            ];
            burners.forEach(([ox, oy, br]) => {
                ctx.strokeStyle = '#ef4444';
                ctx.lineWidth = 1.4;
                ctx.beginPath();
                ctx.arc(ox * hw, oy * hh, br, 0, Math.PI * 2);
                ctx.stroke();
                ctx.strokeStyle = '#94a3b8';
                ctx.lineWidth = 0.8;
                ctx.beginPath();
                ctx.arc(ox * hw, oy * hh, br * 0.52, 0, Math.PI * 2);
                ctx.stroke();
            });
            // Elülső vezérlősáv
            ctx.fillStyle = '#38bdf8';
            ctx.fillRect(-w * 0.18, hh - 3.5, w * 0.36, 1.8);
            break;
        }
        case 'stairs':
        case 'stairs_l_right':
        case 'stairs_l_left':
        case 'stairs_u': {
            const geom = (typeof computeParametricStairGeometry === 'function')
                ? computeParametricStairGeometry(furnObj || { type, w, h })
                : null;

            if (geom) {
                // 1. Törésponti pihenők (tetszőleges szögű konvex poligonok)
                geom.landings.forEach(la => {
                    if (!la.poly || la.poly.length < 3) return;
                    ctx.beginPath();
                    ctx.moveTo(la.poly[0].x, la.poly[0].y);
                    for (let pi = 1; pi < la.poly.length; pi++) {
                        ctx.lineTo(la.poly[pi].x, la.poly[pi].y);
                    }
                    ctx.closePath();
                    ctx.fillStyle = '#ddd0ba';
                    ctx.fill();
                    ctx.strokeStyle = '#5c4033';
                    ctx.lineWidth = 2;
                    ctx.stroke();
                });

                // 2. Emelkedő lépcsőkarok + lépcsőfokok
                geom.flights.forEach(fl => {
                    ctx.beginPath();
                    ctx.moveTo(fl.corners[0].x, fl.corners[0].y);
                    for (let ci = 1; ci < fl.corners.length; ci++) {
                        ctx.lineTo(fl.corners[ci].x, fl.corners[ci].y);
                    }
                    ctx.closePath();
                    ctx.fillStyle = '#e8dcc8';
                    ctx.fill();
                    ctx.strokeStyle = '#5c4033';
                    ctx.lineWidth = 2;
                    ctx.stroke();

                    // Lépcsőfokok merőlegesen a kar irányára
                    const steps = Math.max(4, Math.round(fl.length / 10));
                    const halfStepW = Math.max(2, fl.width / 2 - 2);
                    ctx.strokeStyle = '#7f5f46';
                    ctx.lineWidth = 1;
                    ctx.beginPath();
                    for (let si = 1; si < steps; si++) {
                        const dist = (si / steps) * fl.length;
                        const cx = fl.startX + fl.ux * dist;
                        const cy = fl.startY + fl.uy * dist;
                        ctx.moveTo(cx - fl.px * halfStepW, cy - fl.py * halfStepW);
                        ctx.lineTo(cx + fl.px * halfStepW, cy + fl.py * halfStepW);
                    }
                    ctx.stroke();
                });

                // 3. Iránynyíl (induló kör -> törések -> FEL nyílhegy)
                const pts = geom.arrowPath || [];
                if (pts.length >= 2) {
                    ctx.strokeStyle = '#3d9b8e';
                    ctx.lineWidth = 2.2;
                    ctx.lineJoin = 'round';
                    ctx.beginPath();
                    ctx.moveTo(pts[0].x, pts[0].y);
                    for (let i = 1; i < pts.length; i++) {
                        ctx.lineTo(pts[i].x, pts[i].y);
                    }
                    ctx.stroke();

                    ctx.fillStyle = '#3d9b8e';
                    ctx.beginPath();
                    ctx.arc(pts[0].x, pts[0].y, 3.2, 0, Math.PI * 2);
                    ctx.fill();

                    const pPrev = pts[pts.length - 2];
                    const pEnd = pts[pts.length - 1];
                    const ang = Math.atan2(pEnd.y - pPrev.y, pEnd.x - pPrev.x);
                    const headLen = 9;
                    ctx.beginPath();
                    ctx.moveTo(pEnd.x - headLen * Math.cos(ang - 0.5), pEnd.y - headLen * Math.sin(ang - 0.5));
                    ctx.lineTo(pEnd.x, pEnd.y);
                    ctx.lineTo(pEnd.x - headLen * Math.cos(ang + 0.5), pEnd.y - headLen * Math.sin(ang + 0.5));
                    ctx.stroke();
                }

                // 4. Szakasz-sorszám jelvények (kijelöléskor vagy több szakasz esetén)
                if (!isHover && (isSelected || geom.flights.length > 1)) {
                    geom.flights.forEach((fl, idx) => {
                        ctx.save();
                        ctx.translate(fl.midX, fl.midY);
                        ctx.rotate(-angle);
                        ctx.fillStyle = isSelected ? '#3d9b8e' : 'rgba(24, 34, 44, 0.78)';
                        ctx.beginPath();
                        ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.strokeStyle = '#ffffff';
                        ctx.lineWidth = 1.2;
                        ctx.stroke();
                        ctx.fillStyle = '#ffffff';
                        ctx.font = 'bold 10px Inter, Segoe UI, sans-serif';
                        ctx.textAlign = 'center';
                        ctx.textBaseline = 'middle';
                        ctx.fillText(String(idx + 1), 0, 0.5);
                        ctx.restore();
                    });
                }
            }
            break;
        }
        case 'stove': {
            ctx.fillStyle = '#dfe6e9';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.strokeRect(-hw, -hh, w, h);
            ctx.fillStyle = '#2d3436';
            const r = Math.min(w, h) * 0.16;
            [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]].forEach(([ox, oy]) => {
                ctx.beginPath();
                ctx.arc(ox * hw, oy * hh, r, 0, Math.PI * 2);
                ctx.fill();
            });
            break;
        }
        case 'fridge': {
            ctx.fillStyle = '#f5f6fa';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.strokeRect(-hw, -hh, w, h);
            ctx.beginPath();
            ctx.moveTo(-hw, hh * 0.65);
            ctx.lineTo(hw, hh * 0.65);
            ctx.stroke();
            break;
        }
        case 'bed': {
            ctx.fillStyle = '#f1c40f';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(-hw * 0.85, -hh * 0.88, w * 0.36, h * 0.2);
            ctx.fillRect(hw * 0.12, -hh * 0.88, w * 0.36, h * 0.2);
            ctx.strokeRect(-hw, -hh, w, h);
            break;
        }
        case 'wardrobe': {
            ctx.fillStyle = '#a07855';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.strokeRect(-hw, -hh, w, h);
            ctx.beginPath();
            ctx.moveTo(0, -hh);
            ctx.lineTo(0, hh);
            ctx.stroke();
            break;
        }
        case 'nightstand': {
            ctx.fillStyle = '#c89d7c';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.strokeRect(-hw, -hh, w, h);
            break;
        }
        case 'bathtub': {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.strokeRect(-hw, -hh, w, h);
            ctx.fillStyle = '#dff9fb';
            ctx.fillRect(-hw * 0.85, -hh * 0.78, w * 0.85, h * 0.78);
            ctx.strokeRect(-hw * 0.85, -hh * 0.78, w * 0.85, h * 0.78);
            break;
        }
        case 'toilet': {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(-hw, -hh, w, h * 0.32);
            ctx.strokeRect(-hw, -hh, w, h * 0.32);
            ctx.beginPath();
            ctx.ellipse(0, hh * 0.2, hw * 0.85, hh * 0.65, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            break;
        }
        case 'desk': {
            ctx.fillStyle = '#e1b12c';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.strokeRect(-hw, -hh, w, h);
            ctx.fillStyle = '#353b48';
            ctx.beginPath();
            ctx.arc(0, hh + 8, Math.min(w, h) * 0.28, 0, Math.PI * 2);
            ctx.fill();
            break;
        }
        case 'plant': {
            ctx.fillStyle = '#2ecc71';
            ctx.beginPath();
            ctx.arc(0, 0, Math.min(hw, hh), 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#27ae60';
            ctx.beginPath();
            ctx.arc(0, 0, Math.min(hw, hh) * 0.55, 0, Math.PI * 2);
            ctx.fill();
            break;
        }
        case 'floor_zone':
        case 'zone_grass':
        case 'zone_soil':
        case 'zone_gravel':
        case 'zone_sand':
        case 'zone_paving':
        case 'zone_water': {
            const pat = (typeof getGroundZonePattern === 'function')
                ? getGroundZonePattern(furnObj || type)
                : 'parquet';
            drawGroundPattern2D(ctx, pat, -hw, -hh, w, h);
            ctx.strokeStyle = isSelected ? '#f39c12' : 'rgba(44, 62, 80, 0.42)';
            ctx.lineWidth = isSelected ? 2 : 1.2;
            ctx.setLineDash(isSelected ? [] : [5, 4]);
            ctx.strokeRect(-hw, -hh, w, h);
            ctx.setLineDash([]);
            break;
        }
        case 'tree_deciduous': {
            const r = Math.min(hw, hh);
            // Lombkorona több összefonódó körrel
            ctx.fillStyle = '#4e9a46';
            ctx.strokeStyle = '#245224';
            ctx.lineWidth = 1.6;
            const lobes = [
                [0, -0.32, 0.58], [0.34, -0.1, 0.55], [0.24, 0.3, 0.54],
                [-0.24, 0.3, 0.55], [-0.34, -0.1, 0.56], [0, 0, 0.62]
            ];
            lobes.forEach(([ox, oy, sr]) => {
                ctx.beginPath();
                ctx.arc(ox * r, oy * r, sr * r, 0, Math.PI * 2);
                ctx.fill();
            });
            ctx.beginPath();
            ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
            ctx.stroke();
            // Belső világosabb lomb-réteg + törzs jelölő
            ctx.fillStyle = '#6db85c';
            ctx.beginPath();
            ctx.arc(-r * 0.12, -r * 0.14, r * 0.46, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#6d4c41';
            ctx.beginPath();
            ctx.arc(0, 0, Math.max(3, r * 0.16), 0, Math.PI * 2);
            ctx.fill();
            break;
        }
        case 'tree_pine': {
            const r = Math.min(hw, hh);
            ctx.fillStyle = '#2d6a4f';
            ctx.strokeStyle = '#1b4332';
            ctx.lineWidth = 1.5;
            const spikes = 10;
            ctx.beginPath();
            for (let i = 0; i < spikes * 2; i++) {
                const ang = (i * Math.PI) / spikes;
                const rad = i % 2 === 0 ? r * 0.96 : r * 0.52;
                const px = Math.cos(ang) * rad;
                const py = Math.sin(ang) * rad;
                if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#40916c';
            ctx.beginPath();
            ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#5c4033';
            ctx.beginPath();
            ctx.arc(0, 0, Math.max(2.5, r * 0.14), 0, Math.PI * 2);
            ctx.fill();
            break;
        }
        case 'bush': {
            const r = Math.min(hw, hh);
            ctx.fillStyle = '#52b788';
            ctx.strokeStyle = '#2d6a4f';
            ctx.lineWidth = 1.4;
            [[-0.32, 0.1, 0.52], [0.32, 0.12, 0.5], [0, -0.25, 0.54], [0, 0.15, 0.48]].forEach(([ox, oy, sr]) => {
                ctx.beginPath();
                ctx.arc(ox * r, oy * r, sr * r, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
            });
            break;
        }
        case 'swing': {
            // A-keret lábak
            ctx.strokeStyle = '#5c4033';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(-hw + 4, -hh + 3);
            ctx.lineTo(-hw + 4, hh - 3);
            ctx.moveTo(hw - 4, -hh + 3);
            ctx.lineTo(hw - 4, hh - 3);
            ctx.stroke();
            // Felső gerenda
            ctx.strokeStyle = '#7f5539';
            ctx.lineWidth = 4.5;
            ctx.beginPath();
            ctx.moveTo(-hw + 2, 0);
            ctx.lineTo(hw - 2, 0);
            ctx.stroke();
            // 2 hintaülőke
            const seatW = Math.min(20, w * 0.22);
            const seatH = Math.min(14, h * 0.28);
            ctx.fillStyle = '#e07a5f';
            ctx.strokeStyle = '#3d405b';
            ctx.lineWidth = 1.4;
            [-w * 0.2, w * 0.2].forEach(sx => {
                ctx.fillRect(sx - seatW / 2, -seatH / 2, seatW, seatH);
                ctx.strokeRect(sx - seatW / 2, -seatH / 2, seatW, seatH);
            });
            break;
        }
        case 'sandbox': {
            const rim = Math.max(5, Math.min(w, h) * 0.11);
            ctx.fillStyle = '#a47148';
            ctx.strokeStyle = '#5c4033';
            ctx.lineWidth = 1.8;
            ctx.fillRect(-hw, -hh, w, h);
            ctx.strokeRect(-hw, -hh, w, h);
            drawGroundPattern2D(ctx, 'sand', -hw + rim, -hh + rim, Math.max(4, w - rim * 2), Math.max(4, h - rim * 2));
            ctx.strokeStyle = '#6f4e37';
            ctx.lineWidth = 1.2;
            ctx.strokeRect(-hw + rim, -hh + rim, Math.max(4, w - rim * 2), Math.max(4, h - rim * 2));
            break;
        }
        case 'bench': {
            ctx.fillStyle = '#b07d4f';
            ctx.strokeStyle = '#4a3525';
            ctx.lineWidth = 1.5;
            ctx.fillRect(-hw, -hh, w, h);
            ctx.strokeRect(-hw, -hh, w, h);
            // Háttámla + deszka osztás
            ctx.fillStyle = '#8b5e34';
            ctx.fillRect(-hw, -hh, w, h * 0.28);
            ctx.strokeRect(-hw, -hh, w, h * 0.28);
            ctx.beginPath();
            ctx.moveTo(-hw, h * 0.12);
            ctx.lineTo(hw, h * 0.12);
            ctx.stroke();
            break;
        }
        case 'fence': {
            ctx.fillStyle = '#8d6e63';
            ctx.strokeStyle = '#4e342e';
            ctx.lineWidth = 1.4;
            ctx.fillRect(-hw, -Math.max(2, hh * 0.45), w, Math.max(4, h * 0.45));
            ctx.strokeRect(-hw, -Math.max(2, hh * 0.45), w, Math.max(4, h * 0.45));
            const posts = Math.max(2, Math.round(w / 28) + 1);
            ctx.fillStyle = '#5d4037';
            for (let i = 0; i < posts; i++) {
                const px = -hw + (i / (posts - 1)) * w;
                ctx.fillRect(px - 3, -hh, 6, h);
                ctx.strokeRect(px - 3, -hh, 6, h);
            }
            break;
        }
        case 'grill': {
            const r = Math.min(hw, hh) * 0.85;
            // Oldalsó tálca
            ctx.fillStyle = '#94a3b8';
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 1.4;
            ctx.fillRect(-hw, -hh * 0.45, w * 0.35, h * 0.9);
            ctx.strokeRect(-hw, -hh * 0.45, w * 0.35, h * 0.9);
            // Grill üst + rács
            ctx.fillStyle = '#1e293b';
            ctx.beginPath();
            ctx.arc(hw * 0.18, 0, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.strokeStyle = '#cbd5e1';
            ctx.lineWidth = 1.1;
            for (let gx = -r * 0.65; gx <= r * 0.65; gx += Math.max(3, r * 0.35)) {
                const gy = Math.sqrt(Math.max(0, r * r * 0.72 - gx * gx));
                ctx.beginPath();
                ctx.moveTo(hw * 0.18 + gx, -gy);
                ctx.lineTo(hw * 0.18 + gx, gy);
                ctx.stroke();
            }
            break;
        }
        default: {
            ctx.fillStyle = '#bdc3c7';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.strokeRect(-hw, -hh, w, h);
        }
    }

    ctx.restore();
}

// 2D procedurális padló- és talajminta rajzoló (padló zónákhoz, fűhöz, kavicshoz, homokhoz, stb.)
function drawGroundPattern2D(ctx, pattern, x, y, w, h) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    const pat = pattern || 'parquet';
    if (pat === 'parquet') {
        ctx.fillStyle = '#d9b991';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = 'rgba(120, 78, 38, 0.34)';
        ctx.lineWidth = 1;
        const rowH = 12;
        for (let ry = y, rIdx = 0; ry < y + h; ry += rowH, rIdx++) {
            ctx.beginPath();
            ctx.moveTo(x, ry);
            ctx.lineTo(x + w, ry);
            ctx.stroke();
            const off = (rIdx % 2) * 20;
            for (let rx = x + off; rx < x + w; rx += 40) {
                ctx.beginPath();
                ctx.moveTo(rx, ry);
                ctx.lineTo(rx, ry + rowH);
                ctx.stroke();
            }
        }
    } else if (pat === 'herringbone') {
        ctx.fillStyle = '#cca270';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = 'rgba(105, 65, 30, 0.36)';
        ctx.lineWidth = 1;
        const step = 16;
        for (let py = y - step; py < y + h + step; py += step) {
            for (let px = x - step; px < x + w + step; px += step * 2) {
                ctx.beginPath();
                ctx.moveTo(px, py);
                ctx.lineTo(px + step, py + step);
                ctx.lineTo(px + step * 2, py);
                ctx.stroke();
            }
        }
    } else if (pat === 'tile') {
        ctx.fillStyle = '#e5eaef';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.35)';
        ctx.lineWidth = 1;
        const s = 20;
        for (let rx = x; rx <= x + w; rx += s) {
            ctx.beginPath(); ctx.moveTo(rx, y); ctx.lineTo(rx, y + h); ctx.stroke();
        }
        for (let ry = y; ry <= y + h; ry += s) {
            ctx.beginPath(); ctx.moveTo(x, ry); ctx.lineTo(x + w, ry); ctx.stroke();
        }
    } else if (pat === 'checker') {
        const s = 20;
        for (let ry = y, r = 0; ry < y + h; ry += s, r++) {
            for (let rx = x, c = 0; rx < x + w; rx += s, c++) {
                ctx.fillStyle = (r + c) % 2 === 0 ? '#f1f5f9' : '#475569';
                ctx.fillRect(rx, ry, s, s);
            }
        }
    } else if (pat === 'marble') {
        ctx.fillStyle = '#f3f4f6';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
        ctx.lineWidth = 1.2;
        for (let d = -h; d < w + h; d += 34) {
            ctx.beginPath();
            ctx.moveTo(x + d, y);
            ctx.bezierCurveTo(x + d + 12, y + h * 0.33, x + d - 14, y + h * 0.66, x + d + 10, y + h);
            ctx.stroke();
        }
    } else if (pat === 'concrete') {
        ctx.fillStyle = '#c4cbd2';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = 'rgba(71, 85, 105, 0.16)';
        const step = 14;
        for (let ry = y + 4; ry < y + h; ry += step) {
            for (let rx = x + 4; rx < x + w; rx += step) {
                const jx = ((Math.round(rx * 13 + ry * 7) % 7) - 3);
                const jy = ((Math.round(rx * 5 + ry * 11) % 7) - 3);
                ctx.fillRect(rx + jx, ry + jy, 2, 2);
            }
        }
    } else if (pat === 'paving') {
        ctx.fillStyle = '#b9afa5';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = 'rgba(78, 68, 59, 0.38)';
        ctx.lineWidth = 1;
        const rh = 14, cw = 22;
        for (let ry = y, r = 0; ry < y + h; ry += rh, r++) {
            const off = (r % 2) * (cw / 2);
            for (let rx = x - off; rx < x + w; rx += cw) {
                ctx.strokeRect(rx + 1, ry + 1, cw - 2, rh - 2);
            }
        }
    } else if (pat === 'grass') {
        ctx.fillStyle = '#8cc06b';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = 'rgba(46, 102, 37, 0.45)';
        ctx.lineWidth = 1.1;
        const step = 18;
        for (let ry = y + 8; ry < y + h - 4; ry += step) {
            for (let rx = x + 8; rx < x + w - 4; rx += step) {
                const ox = ((Math.round(rx * 7 + ry * 3) % 9) - 4);
                ctx.beginPath();
                ctx.moveTo(rx + ox, ry + 3);
                ctx.lineTo(rx + ox - 3, ry - 3);
                ctx.moveTo(rx + ox, ry + 3);
                ctx.lineTo(rx + ox, ry - 4);
                ctx.moveTo(rx + ox, ry + 3);
                ctx.lineTo(rx + ox + 3, ry - 2);
                ctx.stroke();
            }
        }
    } else if (pat === 'soil') {
        ctx.fillStyle = '#8b6342';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = 'rgba(62, 39, 20, 0.32)';
        const step = 14;
        for (let ry = y + 5; ry < y + h; ry += step) {
            for (let rx = x + 5; rx < x + w; rx += step) {
                const s = 1.5 + (Math.abs(Math.round(rx + ry)) % 3);
                ctx.beginPath();
                ctx.arc(rx + ((ry * 3) % 7) - 3, ry, s, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    } else if (pat === 'gravel') {
        ctx.fillStyle = '#b4b0a8';
        ctx.fillRect(x, y, w, h);
        const step = 11;
        for (let ry = y + 4; ry < y + h; ry += step) {
            for (let rx = x + 4; rx < x + w; rx += step) {
                const hsh = Math.abs(Math.round(rx * 17 + ry * 31));
                ctx.fillStyle = hsh % 3 === 0 ? '#8c8881' : (hsh % 3 === 1 ? '#d2cec6' : '#736f68');
                ctx.beginPath();
                ctx.arc(rx + (hsh % 5) - 2, ry + ((hsh >> 2) % 5) - 2, 2.2 + (hsh % 2), 0, Math.PI * 2);
                ctx.fill();
            }
        }
    } else if (pat === 'sand') {
        ctx.fillStyle = '#ead39c';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = 'rgba(168, 128, 56, 0.34)';
        const step = 10;
        for (let ry = y + 3; ry < y + h; ry += step) {
            for (let rx = x + 3; rx < x + w; rx += step) {
                const hsh = Math.abs(Math.round(rx * 11 + ry * 23));
                ctx.fillRect(rx + (hsh % 5) - 2, ry + ((hsh >> 1) % 5) - 2, 1.8, 1.8);
            }
        }
    } else if (pat === 'water') {
        ctx.fillStyle = '#5bb8e8';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = 1.3;
        for (let ry = y + 12; ry < y + h - 6; ry += 16) {
            ctx.beginPath();
            for (let rx = x + 6; rx < x + w - 12; rx += 22) {
                ctx.moveTo(rx, ry);
                ctx.quadraticCurveTo(rx + 6, ry - 4, rx + 12, ry);
                ctx.quadraticCurveTo(rx + 18, ry + 4, rx + 22, ry);
            }
            ctx.stroke();
        }
    } else {
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(x, y, w, h);
    }

    ctx.restore();
}

function drawBackgroundImage() {
    if (bgImage) {
        const refW = 1000;
        const refH = 700;
        const scale = Math.min(refW / bgImage.width, refH / bgImage.height);
        const drawWidth = bgImage.width * scale;
        const drawHeight = bgImage.height * scale;
        const x = (refW / 2) - (drawWidth / 2);
        const y = (refH / 2) - (drawHeight / 2);

        ctx.globalAlpha = bgOpacity;
        ctx.drawImage(bgImage, x, y, drawWidth, drawHeight);
        ctx.globalAlpha = 1.0;
    }
}

function drawLockTag(x, y, label, color) {
    ctx.save();
    ctx.font = 'bold 11px Segoe UI, sans-serif';
    const text = `${label}`;
    const metrics = ctx.measureText(text);
    const padX = 7;
    const boxW = metrics.width + padX * 2;
    const boxH = 20;
    const rx = x - boxW / 2;
    const ry = y - boxH - 8;

    ctx.fillStyle = color || '#e74c3c';
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(rx, ry, boxW, boxH, 6);
    } else {
        ctx.rect(rx, ry, boxW, boxH);
    }
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, ry + boxH / 2);
    ctx.restore();
}

// 12. HÉT: Csatlakozott munkatársak egerének és nevének valós idejű megjelenítése a vásznon (képernyőtérben, konstans méretben)
function drawRemoteCursors() {
    if (!window.RealtimeManager || !RealtimeManager.isInLobby()) return;
    if (typeof RealtimeManager.getVisibleRemoteCursors !== 'function') return;

    const cursors = RealtimeManager.getVisibleRemoteCursors(currentFloor || 0);
    if (!cursors || cursors.length === 0) return;

    cursors.forEach(c => {
        const sx = c.x * zoomFactor + cameraOffset.x;
        const sy = c.y * zoomFactor + cameraOffset.y;

        if (sx < -140 || sx > canvas.width + 140 || sy < -60 || sy > canvas.height + 60) {
            return;
        }

        const color = c.color || '#e74c3c';
        const label = String(c.name || 'Munkatárs').slice(0, 28);

        ctx.save();
        ctx.translate(sx, sy);

        // 1. Színes kurzor-nyíl fehér szegéllyel és finom árnyékkal
        ctx.shadowColor = 'rgba(15, 23, 42, 0.35)';
        ctx.shadowBlur = 4;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 1;

        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, 17);
        ctx.lineTo(4.8, 13.2);
        ctx.lineTo(8.2, 20);
        ctx.lineTo(10.8, 18.8);
        ctx.lineTo(7.4, 12.1);
        ctx.lineTo(13, 12.1);
        ctx.closePath();

        ctx.fillStyle = color;
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = '#ffffff';
        ctx.lineJoin = 'round';
        ctx.stroke();

        // 2. Névcímke a kurzor mellett (vászon szélénél automatikus átfordítással)
        ctx.font = '600 11.5px Inter, Segoe UI, sans-serif';
        const metrics = ctx.measureText(label);
        const padX = 7;
        const boxW = Math.ceil(metrics.width + padX * 2);
        const boxH = 20;

        let tagX = 12;
        let tagY = 16;
        if (sx + tagX + boxW > canvas.width - 8) {
            tagX = -boxW - 6;
        }
        if (sy + tagY + boxH > canvas.height - 8) {
            tagY = -boxH - 4;
        }

        ctx.shadowColor = 'rgba(15, 23, 42, 0.28)';
        ctx.shadowBlur = 6;
        ctx.fillStyle = color;
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
            ctx.roundRect(tagX, tagY, boxW, boxH, 5);
        } else {
            ctx.rect(tagX, tagY, boxW, boxH);
        }
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, tagX + padX, tagY + boxH / 2 + 0.5);

        ctx.restore();
    });
}

// 13. HÉT: TAPADÁSKOR FELVILLANÓ SEGÉDVONALAK, CSOMÓPONT-KIJELÖLŐK ÉS ÉLŐ FALHOSSZ
function drawSnapGuidesAndMeasurements(canEditLocally) {
    if (!canEditLocally || !isShowingPlans || currentTool !== 'walls') return;
    if (typeof findClosestNode !== 'function') return;

    const snappedIdx = findClosestNode(mousePosition.x, mousePosition.y);
    let targetX = mousePosition.x;
    let targetY = mousePosition.y;

    if (snappedIdx !== null && nodes[snappedIdx]) {
        targetX = nodes[snappedIdx].x;
        targetY = nodes[snappedIdx].y;
    } else if (hoveredWallIndex !== null && walls[hoveredWallIndex]) {
        const w = walls[hoveredWallIndex];
        const n1 = nodes[w.startNode];
        const n2 = nodes[w.endNode];
        if (n1 && n2) {
            const dx = n2.x - n1.x;
            const dy = n2.y - n1.y;
            const lenSq = dx * dx + dy * dy;
            if (lenSq > 0) {
                const t = Math.max(0, Math.min(1, ((mousePosition.x - n1.x) * dx + (mousePosition.y - n1.y) * dy) / lenSq));
                targetX = n1.x + t * dx;
                targetY = n1.y + t * dy;
            }
        }
    }

    const invZ = 1 / Math.max(0.2, zoomFactor);

    // 1. Segédvonalak és élő hosszmérés fal rajzolása közben
    if (isDrawing && currentStartNode !== null && nodes[currentStartNode]) {
        const start = nodes[currentStartNode];
        const dx = targetX - start.x;
        const dy = targetY - start.y;
        const distPx = Math.hypot(dx, dy);

        // 1/a. 90°-os ortogonális segédvonal (mágnes aktív vagy közel vízszintes/függőleges)
        const isAxisAligned = isNinetyDegreeMode || Math.abs(dx) < 3 || Math.abs(dy) < 3;
        if (isAxisAligned && distPx > 4) {
            ctx.save();
            ctx.strokeStyle = 'rgba(61, 155, 142, 0.85)';
            ctx.lineWidth = 1.4 * invZ;
            ctx.setLineDash([7 * invZ, 5 * invZ]);
            const ux = dx / distPx;
            const uy = dy / distPx;
            const ext = 55 * invZ;
            ctx.beginPath();
            ctx.moveTo(start.x - ux * ext, start.y - uy * ext);
            ctx.lineTo(targetX + ux * ext, targetY + uy * ext);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
        }

        // 1/b. Meglévő csomópontokhoz illesztési segédvonalak (X és Y tengely mentén)
        const alignTolerance = 6;
        let alignedXNode = null;
        let alignedYNode = null;
        for (let i = 0; i < nodes.length; i++) {
            if (i === currentStartNode || i === snappedIdx) continue;
            const n = nodes[i];
            if (!n) continue;
            if (!alignedXNode && Math.abs(n.x - targetX) <= alignTolerance && Math.abs(n.y - targetY) > 10) {
                alignedXNode = n;
            }
            if (!alignedYNode && Math.abs(n.y - targetY) <= alignTolerance && Math.abs(n.x - targetX) > 10) {
                alignedYNode = n;
            }
        }

        if (alignedXNode || alignedYNode) {
            ctx.save();
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
            ctx.lineWidth = 1.25 * invZ;
            ctx.setLineDash([5 * invZ, 4 * invZ]);
            [alignedXNode, alignedYNode].forEach(refNode => {
                if (!refNode) return;
                ctx.beginPath();
                ctx.moveTo(refNode.x, refNode.y);
                ctx.lineTo(targetX, targetY);
                ctx.stroke();

                ctx.setLineDash([]);
                ctx.beginPath();
                ctx.arc(refNode.x, refNode.y, 7 * invZ, 0, Math.PI * 2);
                ctx.stroke();
                ctx.setLineDash([5 * invZ, 4 * invZ]);
            });
            ctx.setLineDash([]);
            ctx.restore();
        }

        // 1/c. Élő méret- és szögcímke a húzott fal mellett
        if (distPx > 6) {
            const unitFactor = (window.AppStore && typeof AppStore.getUnitFactor === 'function') ? AppStore.getUnitFactor() : CM_PER_PX;
            const unitLabel = (window.AppStore && typeof AppStore.getUnitLabel === 'function') ? AppStore.getUnitLabel() : 'cm';
            const lenVal = Math.round(distPx * unitFactor);
            const deg = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);
            const label = `${lenVal} ${unitLabel} · ${deg}°`;

            const midX = (start.x + targetX) / 2;
            const midY = (start.y + targetY) / 2;
            const nx = -dy / distPx;
            const ny = dx / distPx;
            const off = (wallThickness / 2 + 18 * invZ);
            const lx = midX + nx * off;
            const ly = midY + ny * off;

            ctx.save();
            ctx.translate(lx, ly);
            ctx.scale(invZ, invZ);
            ctx.font = '600 11.5px Inter, Segoe UI, sans-serif';
            const metrics = ctx.measureText(label);
            const bw = metrics.width + 14;
            const bh = 21;
            ctx.fillStyle = 'rgba(24, 34, 44, 0.9)';
            ctx.beginPath();
            if (typeof ctx.roundRect === 'function') {
                ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 5);
            } else {
                ctx.rect(-bw / 2, -bh / 2, bw, bh);
            }
            ctx.fill();
            ctx.strokeStyle = 'rgba(77, 184, 168, 0.8)';
            ctx.lineWidth = 1;
            ctx.stroke();

            ctx.fillStyle = '#edf2f7';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, 0, 0.5);
            ctx.restore();
        }
    }

    // 2. Felvillanó csomópont-kijelölő gyűrű (Snap Indicator)
    if (snappedIdx !== null && nodes[snappedIdx]) {
        const sn = nodes[snappedIdx];
        ctx.save();
        ctx.fillStyle = 'rgba(61, 155, 142, 0.24)';
        ctx.strokeStyle = '#3d9b8e';
        ctx.lineWidth = 2.2 * invZ;
        ctx.beginPath();
        ctx.arc(sn.x, sn.y, 11 * invZ, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#4db8a8';
        ctx.beginPath();
        ctx.arc(sn.x, sn.y, 4.5 * invZ, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    } else if (hoveredWallIndex !== null && walls[hoveredWallIndex]) {
        // 3. Fal tengelyére tapadás kijelölő (elágazási pont)
        ctx.save();
        ctx.strokeStyle = '#3d9b8e';
        ctx.fillStyle = 'rgba(61, 155, 142, 0.22)';
        ctx.lineWidth = 1.8 * invZ;
        ctx.beginPath();
        ctx.arc(targetX, targetY, 7.5 * invZ, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        const cs = 5 * invZ;
        ctx.beginPath();
        ctx.moveTo(targetX - cs, targetY);
        ctx.lineTo(targetX + cs, targetY);
        ctx.moveTo(targetX, targetY - cs);
        ctx.lineTo(targetX, targetY + cs);
        ctx.stroke();
        ctx.restore();
    }
}

// FŐ 2D RAJZOLÓ FÜGGVÉNY
function draw() {
    if (!ctx) return;

    const isDark = typeof document !== 'undefined' && document.body && document.body.classList.contains('dark-theme');

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = isDark ? '#1b2530' : '#f8f6f0';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.translate(cameraOffset.x, cameraOffset.y);
    ctx.scale(zoomFactor, zoomFactor);

    drawBackgroundImage();
    drawGrid(isDark);

    const canEditLocally = !window.RealtimeManager || RealtimeManager.isCollabEditingAllowed();
    const pendingLockTags = [];

    ctx.lineCap = 'round';
    if (isShowingPlans) {
        // 0. PADLÓ- ÉS TALAJZÓNÁK (fű, föld, kavics, homok, parketta/járólap zónák – a falak és bútorok ALATT!)
        furnitures.forEach((f, index) => {
            if (!f || typeof isGroundZoneType !== 'function' || !isGroundZoneType(f.type)) return;
            const isSelected = selectedElement && selectedElement.type === 'furniture' && selectedElement.index === index;
            const remoteLock = (window.RealtimeManager && RealtimeManager.isInLobby())
                ? RealtimeManager.getRemoteLockForElement(currentFloor, 'furniture', index)
                : null;
            const dims = getFurnitureDimensions(f);
            if (remoteLock) {
                ctx.shadowColor = remoteLock.color || '#e74c3c';
                ctx.shadowBlur = 16;
                pendingLockTags.push({
                    x: f.x,
                    y: f.y - dims.h / 2,
                    label: remoteLock.name || 'Zárolva',
                    color: remoteLock.color
                });
            } else if (isSelected) {
                ctx.shadowColor = '#f39c12';
                ctx.shadowBlur = 14;
            } else if (index === hoveredFurnitureIndex || index === draggedFurnitureIndex) {
                ctx.shadowColor = '#ff4444';
                ctx.shadowBlur = 12;
            } else {
                ctx.shadowBlur = 0;
            }
            drawFurnitureItem(f.x, f.y, f.type, f.angle, f.size || 100, false, dims.w, dims.h, f, isSelected);
            ctx.shadowBlur = 0;
        });

        // 1. KÉSZ FALAK (több fal kijelölés + kétoldalú szín + A/B oldaljelölő)
        const pendingSideBadges = [];
        walls.forEach((wall, index) => {
            const start = nodes[wall.startNode];
            const end = nodes[wall.endNode];
            if (!start || !end) return;
            const currentT = wall.thickness || 20;

            const multiSelected = Array.isArray(selectedWallIndices) && selectedWallIndices.includes(index);
            const isSelected = multiSelected || (selectedElement && selectedElement.type === 'wall' && selectedElement.index === index);
            const remoteLock = (window.RealtimeManager && RealtimeManager.isInLobby())
                ? RealtimeManager.getRemoteLockForElement(currentFloor, 'wall', index)
                : null;

            ctx.beginPath();
            if (remoteLock) {
                ctx.strokeStyle = remoteLock.color || '#e74c3c';
                ctx.lineWidth = currentT + 3;
                ctx.shadowColor = remoteLock.color || '#e74c3c';
                ctx.shadowBlur = 12;
                pendingLockTags.push({
                    x: (start.x + end.x) / 2,
                    y: (start.y + end.y) / 2 - currentT / 2,
                    label: remoteLock.name || 'Zárolva',
                    color: remoteLock.color || '#e74c3c'
                });
            } else if (isSelected) {
                ctx.strokeStyle = '#f39c12';
                ctx.lineWidth = currentT + 3;
            } else if (index === draggedWallIndex) {
                ctx.strokeStyle = '#05a9af';
                ctx.lineWidth = currentT;
            } else if (index === hoveredWallIndex) {
                ctx.strokeStyle = '#ff4444';
                ctx.lineWidth = currentT;
            } else {
                ctx.strokeStyle = isDark ? '#cbd5e1' : '#333';
                ctx.lineWidth = currentT;
            }
            ctx.moveTo(start.x, start.y);
            ctx.lineTo(end.x, end.y);
            ctx.stroke();
            ctx.shadowBlur = 0;

            // Kétoldalú falszín megjelenítése a fal belsejében (A oldal = +normal, B oldal = -normal)
            const styleA = (typeof getWallSideStyle === 'function') ? getWallSideStyle(wall, 'A') : { color: wall.color || '#f8f9fa' };
            const styleB = (typeof getWallSideStyle === 'function') ? getWallSideStyle(wall, 'B') : { color: wall.color || '#f8f9fa' };
            const hasCustomColor = (styleA.color.toLowerCase() !== '#f8f9fa' || styleB.color.toLowerCase() !== '#f8f9fa');

            const wdx = end.x - start.x;
            const wdy = end.y - start.y;
            const wLen = Math.hypot(wdx, wdy);

            if (!remoteLock && index !== draggedWallIndex && index !== hoveredWallIndex && hasCustomColor && currentT >= 6 && wLen > 1) {
                const innerT = Math.max(3, currentT - 5);
                if (styleA.color.toLowerCase() === styleB.color.toLowerCase()) {
                    ctx.beginPath();
                    ctx.strokeStyle = styleA.color;
                    ctx.lineWidth = innerT;
                    ctx.moveTo(start.x, start.y);
                    ctx.lineTo(end.x, end.y);
                    ctx.stroke();
                } else {
                    // Két párhuzamos félsáv a fal A és B oldalán!
                    const nx = -wdy / wLen;
                    const ny = wdx / wLen;
                    const halfStrip = innerT / 2;
                    const off = innerT / 4;
                    ctx.save();
                    ctx.lineCap = 'butt';
                    ctx.lineWidth = Math.max(2, halfStrip);
                    // A oldal (+normal)
                    ctx.beginPath();
                    ctx.strokeStyle = styleA.color;
                    ctx.moveTo(start.x + nx * off, start.y + ny * off);
                    ctx.lineTo(end.x + nx * off, end.y + ny * off);
                    ctx.stroke();
                    // B oldal (-normal)
                    ctx.beginPath();
                    ctx.strokeStyle = styleB.color;
                    ctx.moveTo(start.x - nx * off, start.y - ny * off);
                    ctx.lineTo(end.x - nx * off, end.y - ny * off);
                    ctx.stroke();
                    ctx.restore();
                }
            }

            // Kijelölt fal(ak)nál A és B oldal jelzők kiírása a fal két oldalán
            if (isSelected && wLen > 18) {
                const nx = -wdy / wLen;
                const ny = wdx / wLen;
                const midX = (start.x + end.x) / 2;
                const midY = (start.y + end.y) / 2;
                const badgeOff = currentT / 2 + 12 / Math.max(0.4, zoomFactor);
                pendingSideBadges.push({
                    ax: midX + nx * badgeOff, ay: midY + ny * badgeOff,
                    bx: midX - nx * badgeOff, by: midY - ny * badgeOff
                });
            }
        });

        // 2. KÉSZ ABLAKOK
        windows.forEach((win, index) => {
            const w = walls[win.wallIndex];
            if (!w) return;
            const currentT = w.thickness || 20;
            const n1 = nodes[w.startNode];
            const n2 = nodes[w.endNode];
            if (!n1 || !n2) return;
            const x = n1.x + (n2.x - n1.x) * win.position;
            const y = n1.y + (n2.y - n1.y) * win.position;
            const angle = Math.atan2(n2.y - n1.y, n2.x - n1.x);

            const isSelected = selectedElement && selectedElement.type === 'window' && selectedElement.index === index;
            const remoteLock = (window.RealtimeManager && RealtimeManager.isInLobby())
                ? RealtimeManager.getRemoteLockForElement(currentFloor, 'window', index)
                : null;

            if (remoteLock && remoteLock.type === 'window') {
                ctx.shadowColor = remoteLock.color || '#e74c3c';
                ctx.shadowBlur = 18;
                pendingLockTags.push({ x, y: y - currentT / 2, label: remoteLock.name || 'Zárolva', color: remoteLock.color });
            } else if (isSelected) {
                ctx.shadowColor = '#f39c12';
                ctx.shadowBlur = 18;
            } else if (index === hoveredWindowIndex || index === draggedWindowIndex) {
                ctx.shadowColor = '#ff4444';
                ctx.shadowBlur = 15;
            } else {
                ctx.shadowBlur = 0;
            }
            drawWindow(x, y, angle, win.length, currentT);
            ctx.shadowBlur = 0;
        });

        // 3. KÉSZ AJTÓK
        doors.forEach((door, index) => {
            const w = walls[door.wallIndex];
            if (!w) return;
            const currentT = w.thickness || 20;
            const n1 = nodes[w.startNode];
            const n2 = nodes[w.endNode];
            if (!n1 || !n2) return;

            const x = n1.x + (n2.x - n1.x) * door.position;
            const y = n1.y + (n2.y - n1.y) * door.position;
            const rotation = door.doorRotation || 0;
            const isFlipped = (rotation === 1 || rotation === 3);
            const isMirrored = (rotation === 2 || rotation === 3);

            const baseAngle = Math.atan2(n2.y - n1.y, n2.x - n1.x);
            const angle = isFlipped ? baseAngle + Math.PI : baseAngle;

            const isSelected = selectedElement && selectedElement.type === 'door' && selectedElement.index === index;
            const remoteLock = (window.RealtimeManager && RealtimeManager.isInLobby())
                ? RealtimeManager.getRemoteLockForElement(currentFloor, 'door', index)
                : null;

            if (remoteLock && remoteLock.type === 'door') {
                ctx.shadowColor = remoteLock.color || '#e74c3c';
                ctx.shadowBlur = 18;
                pendingLockTags.push({ x, y: y - currentT / 2, label: remoteLock.name || 'Zárolva', color: remoteLock.color });
            } else if (isSelected) {
                ctx.shadowColor = '#f39c12';
                ctx.shadowBlur = 18;
            } else if (index === hoveredDoorIndex || index === draggedDoorIndex) {
                ctx.shadowColor = '#ff4444';
                ctx.shadowBlur = 15;
            } else {
                ctx.shadowBlur = 0;
            }
            drawDoor(x, y, angle, door.length, currentT, isMirrored);
            ctx.shadowBlur = 0;
        });

        // 4. NYÍLÁSZÁRÓ ELŐNÉZET
        if (canEditLocally && (currentTool === 'windows' || currentTool === 'doors') && hoveredWallIndex !== null && walls[hoveredWallIndex]) {
            const w = walls[hoveredWallIndex];
            const currentT = w.thickness || 20;
            const n1 = nodes[w.startNode];
            const n2 = nodes[w.endNode];
            if (n1 && n2) {
                const angle = Math.atan2(n2.y - n1.y, n2.x - n1.x);
                ctx.globalAlpha = 0.5;
                if (currentTool === 'windows') drawWindow(mousePosition.x, mousePosition.y, angle, 60, currentT);
                if (currentTool === 'doors') drawDoor(mousePosition.x, mousePosition.y, angle, 50, currentT);
                ctx.globalAlpha = 1.0;
            }
        }

        // 5. ÉPPEN HÚZOTT FAL
        if (canEditLocally && currentTool === 'walls' && isDrawing && currentStartNode !== null && nodes[currentStartNode]) {
            const start = nodes[currentStartNode];
            ctx.lineWidth = wallThickness;
            ctx.strokeStyle = isDark ? 'rgba(203, 213, 225, 0.45)' : 'rgba(51, 51, 51, 0.4)';
            ctx.beginPath();
            ctx.moveTo(start.x, start.y);

            const snappedNodeIndex = findClosestNode(mousePosition.x, mousePosition.y);
            if (snappedNodeIndex !== null) {
                ctx.lineTo(nodes[snappedNodeIndex].x, nodes[snappedNodeIndex].y);
            } else {
                ctx.lineTo(mousePosition.x, mousePosition.y);
            }
            ctx.stroke();
        }

        // 6. ELHELYEZETT BÚTOROK (rétegsorrend: 0 = szőnyeg, 1 = bútorok/pult, 2 = pultra helyezhető csap/főzőlap)
        const getFurnLayer = (f) => {
            const meta = (typeof FURNITURE_CATALOG !== 'undefined' && f) ? FURNITURE_CATALOG[f.type] : null;
            if (meta && meta.isFloorItem) return 0;
            if (meta && meta.countertopMount) return 2;
            return 1;
        };
        const orderedFurnIndices = furnitures
            .map((f, index) => ({ f, index, layer: getFurnLayer(f) }))
            .filter(({ f }) => !f || typeof isGroundZoneType !== 'function' || !isGroundZoneType(f.type))
            .sort((a, b) => a.layer - b.layer);

        orderedFurnIndices.forEach(({ f, index }) => {
            const isSelected = selectedElement && selectedElement.type === 'furniture' && selectedElement.index === index;
            const remoteLock = (window.RealtimeManager && RealtimeManager.isInLobby())
                ? RealtimeManager.getRemoteLockForElement(currentFloor, 'furniture', index)
                : null;
            const dims = getFurnitureDimensions(f);

            if (remoteLock) {
                ctx.shadowColor = remoteLock.color || '#e74c3c';
                ctx.shadowBlur = 18;
                pendingLockTags.push({
                    x: f.x,
                    y: f.y - dims.h / 2,
                    label: remoteLock.name || 'Zárolva',
                    color: remoteLock.color
                });
            } else if (isSelected) {
                ctx.shadowColor = '#f39c12';
                ctx.shadowBlur = 18;
            } else if (index === hoveredFurnitureIndex || index === draggedFurnitureIndex) {
                ctx.shadowColor = '#ff4444';
                ctx.shadowBlur = 15;
            } else {
                ctx.shadowBlur = 0;
            }
            drawFurnitureItem(f.x, f.y, f.type, f.angle, f.size || 100, false, dims.w, dims.h, f, isSelected);
            ctx.shadowBlur = 0;
        });

        // 7. BÚTOR / PADLÓ- ÉS TALAJZÓNA ELŐNÉZET
        if (canEditLocally && currentTool === 'furniture' && selectedFurnitureType) {
            const isGround = (typeof isGroundZoneType === 'function') && isGroundZoneType(selectedFurnitureType);
            if (isGround) {
                const invZ = 1 / Math.max(0.25, zoomFactor);
                const pat = (typeof getGroundZonePattern === 'function') ? getGroundZonePattern(selectedFurnitureType) : 'parquet';
                const scope = (typeof getGroundZoneScope === 'function') ? getGroundZoneScope(selectedFurnitureType) : 'indoor';
                const unitFactor = (window.AppStore && typeof AppStore.getUnitFactor === 'function') ? AppStore.getUnitFactor() : CM_PER_PX;
                const unitLabel = (window.AppStore && typeof AppStore.getUnitLabel === 'function') ? AppStore.getUnitLabel() : 'cm';

                if (zoneDragStart && zoneDragCurrent) {
                    const rx = Math.min(zoneDragStart.x, zoneDragCurrent.x);
                    const ry = Math.min(zoneDragStart.y, zoneDragCurrent.y);
                    const rw = Math.abs(zoneDragCurrent.x - zoneDragStart.x);
                    const rh = Math.abs(zoneDragCurrent.y - zoneDragStart.y);

                    ctx.save();
                    if (rw >= 4 && rh >= 4) {
                        ctx.globalAlpha = zoneDragValid ? 0.68 : 0.42;
                        drawGroundPattern2D(ctx, pat, rx, ry, rw, rh);
                        ctx.globalAlpha = 1.0;

                        if (!zoneDragValid) {
                            ctx.fillStyle = 'rgba(231, 76, 60, 0.25)';
                            ctx.fillRect(rx, ry, rw, rh);
                        }
                        ctx.strokeStyle = zoneDragValid ? '#3d9b8e' : '#e74c3c';
                        ctx.lineWidth = 2.2 * invZ;
                        ctx.setLineDash([7 * invZ, 4 * invZ]);
                        ctx.strokeRect(rx, ry, rw, rh);
                        ctx.setLineDash([]);

                        // Élő méret- és érvényességi címke a kihúzott zóna közepén
                        const dimText = `${Math.round(rw * unitFactor)} × ${Math.round(rh * unitFactor)} ${unitLabel}`;
                        const badgeText = zoneDragValid ? dimText : `${dimText} · ${zoneDragReason || 'Tiltott terület!'}`;
                        ctx.translate(rx + rw / 2, ry + rh / 2);
                        ctx.scale(invZ, invZ);
                        ctx.font = '600 11.5px Inter, Segoe UI, sans-serif';
                        const m = ctx.measureText(badgeText);
                        const bw = m.width + 16, bh = 23;
                        ctx.fillStyle = zoneDragValid ? 'rgba(24, 34, 44, 0.9)' : 'rgba(185, 28, 28, 0.94)';
                        ctx.beginPath();
                        if (typeof ctx.roundRect === 'function') ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 5);
                        else ctx.rect(-bw / 2, -bh / 2, bw, bh);
                        ctx.fill();
                        ctx.fillStyle = '#ffffff';
                        ctx.textAlign = 'center';
                        ctx.textBaseline = 'middle';
                        ctx.fillText(badgeText, 0, 0.5);
                    }
                    ctx.restore();
                } else {
                    // Széthúzás előtti kurzor-célkereszt és azonnali belső/külső státusz-jelzés
                    const snappedHover = (typeof snapGroundZonePoint === 'function') ? snapGroundZonePoint(mousePosition) : mousePosition;
                    const rooms = (typeof getEnclosedWallPolygons === 'function') ? getEnclosedWallPolygons(nodes, walls) : [];
                    const insideNow = (typeof isPointInAnyRoomPoly === 'function') ? isPointInAnyRoomPoly(snappedHover.x, snappedHover.y, rooms) : false;
                    const cursorValid = (scope === 'indoor') ? insideNow : !insideNow;
                    const accentCol = cursorValid ? '#3d9b8e' : '#e74c3c';
                    const hint = cursorValid
                        ? (scope === 'indoor' ? 'Húzd szét a belső padlót' : 'Húzd szét a kültéri talajt')
                        : (scope === 'indoor' ? 'Csak zárt falakon belül!' : 'Nem lehet falakon belül!');

                    ctx.save();
                    ctx.strokeStyle = accentCol;
                    ctx.lineWidth = 1.8 * invZ;
                    const arm = 9 * invZ;
                    ctx.beginPath();
                    ctx.moveTo(snappedHover.x - arm, snappedHover.y);
                    ctx.lineTo(snappedHover.x + arm, snappedHover.y);
                    ctx.moveTo(snappedHover.x, snappedHover.y - arm);
                    ctx.lineTo(snappedHover.x, snappedHover.y + arm);
                    ctx.stroke();

                    ctx.translate(snappedHover.x + 12 * invZ, snappedHover.y - 16 * invZ);
                    ctx.scale(invZ, invZ);
                    ctx.font = '600 11px Inter, Segoe UI, sans-serif';
                    const m = ctx.measureText(hint);
                    const bw = m.width + 14, bh = 21;
                    ctx.fillStyle = cursorValid ? 'rgba(24, 34, 44, 0.88)' : 'rgba(185, 28, 28, 0.92)';
                    ctx.beginPath();
                    if (typeof ctx.roundRect === 'function') ctx.roundRect(0, -bh / 2, bw, bh, 5);
                    else ctx.rect(0, -bh / 2, bw, bh);
                    ctx.fill();
                    ctx.fillStyle = '#ffffff';
                    ctx.textAlign = 'left';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(hint, 7, 0.5);
                    ctx.restore();
                }
            } else {
                drawFurnitureItem(mousePosition.x, mousePosition.y, selectedFurnitureType, currentFurnitureAngle, furnitureSize, true);
            }
        }

        // 8. PIROS CSOMÓPONTOK
        if (currentTool === 'walls' || currentTool === 'select') {
            ctx.fillStyle = '#ff0000';
            nodes.forEach(node => {
                ctx.beginPath();
                ctx.arc(node.x, node.y, 4, 0, Math.PI * 2);
                ctx.fill();
            });
        }

        // 8/b. 13. HÉT: Tapadáskor felvillanó segédvonalak, csomópont-kijelölők és élő falhossz
        drawSnapGuidesAndMeasurements(canEditLocally);

        // 8/c. Kijelölt falak A / B oldaljelző címkéi
        if (pendingSideBadges.length > 0) {
            const invZ = 1 / Math.max(0.25, zoomFactor);
            const activeSide = (typeof activeWallEditSide !== 'undefined') ? activeWallEditSide : 'both';
            const drawSidePill = (px, py, letter, isHighlighted) => {
                ctx.save();
                ctx.translate(px, py);
                ctx.scale(invZ, invZ);
                ctx.fillStyle = isHighlighted ? '#3d9b8e' : 'rgba(24, 34, 44, 0.84)';
                ctx.beginPath();
                ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = isHighlighted ? '#ffffff' : 'rgba(255,255,255,0.45)';
                ctx.lineWidth = 1.2;
                ctx.stroke();
                ctx.fillStyle = '#ffffff';
                ctx.font = 'bold 10px Inter, Segoe UI, sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(letter, 0, 0.5);
                ctx.restore();
            };
            pendingSideBadges.forEach(b => {
                drawSidePill(b.ax, b.ay, 'A', activeSide === 'A' || activeSide === 'both');
                drawSidePill(b.bx, b.by, 'B', activeSide === 'B' || activeSide === 'both');
            });
        }

        // 8/d. Több fal keretes kijelölése (Box Select)
        if (boxSelectStart && boxSelectCurrent) {
            const invZ = 1 / Math.max(0.25, zoomFactor);
            const rx = Math.min(boxSelectStart.x, boxSelectCurrent.x);
            const ry = Math.min(boxSelectStart.y, boxSelectCurrent.y);
            const rw = Math.abs(boxSelectCurrent.x - boxSelectStart.x);
            const rh = Math.abs(boxSelectCurrent.y - boxSelectStart.y);
            ctx.save();
            ctx.fillStyle = 'rgba(61, 155, 142, 0.14)';
            ctx.strokeStyle = '#3d9b8e';
            ctx.lineWidth = 1.5 * invZ;
            ctx.setLineDash([6 * invZ, 4 * invZ]);
            ctx.fillRect(rx, ry, rw, rh);
            ctx.strokeRect(rx, ry, rw, rh);
            ctx.setLineDash([]);
            ctx.restore();
        }

        // 9. 11. HÉT: TÁVOLI ZÁROLÁS CÍMKÉK (A legfelső rétegen, hogy minden esetben olvashatóak legyenek)
        pendingLockTags.forEach(tag => {
            drawLockTag(tag.x, tag.y, tag.label, tag.color);
        });
    }

    ctx.restore();

    // 10. 12. HÉT: Csatlakozott munkatársak valós idejű kurzorai (képernyőtérben, zoom-független olvasható méretben)
    drawRemoteCursors();
}