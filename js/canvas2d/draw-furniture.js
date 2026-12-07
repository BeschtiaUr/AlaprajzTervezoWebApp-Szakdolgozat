// 2D beltéri bútorok és lépcső szimbólumok kirajzolása

// Bútorok procedurális rajzolása
function drawFurnitureItem(x, y, type, angle, customSize, isHover = false, customW = null, customH = null, furnObj = null, isSelected = false) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    const dims = getFurnitureDimensions(type, customSize);
    const w = customW !== null ? customW : dims.w;
    const h = customH !== null ? customH : dims.h;
    const hw = w / 2;
    const hh = h / 2;

    const customCol = (furnObj && typeof furnObj.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(furnObj.color))
        ? furnObj.color
        : null;
    const customTrim = (customCol && typeof darkenHexColor === 'function')
        ? darkenHexColor(customCol, 0.80)
        : null;

    ctx.globalAlpha = isHover ? 0.55 : 1.0;
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#2c3e50';

    switch (type) {
        case 'sofa': {
            ctx.fillStyle = customCol || '#e74c3c';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.fillStyle = customTrim || '#c0392b';
            ctx.fillRect(-hw, -hh, w, h * 0.28);
            ctx.fillRect(-hw, -hh + h * 0.28, w * 0.18, h * 0.72);
            ctx.fillRect(hw - w * 0.18, -hh + h * 0.28, w * 0.18, h * 0.72);
            ctx.strokeRect(-hw, -hh, w, h);
            break;
        }
        case 'armchair': {
            ctx.fillStyle = customCol || '#e67e22';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.fillStyle = customTrim || '#d35400';
            ctx.fillRect(-hw, -hh, w, h * 0.28);
            ctx.fillRect(-hw, -hh, w * 0.22, h);
            ctx.fillRect(hw - w * 0.22, -hh, w * 0.22, h);
            ctx.strokeRect(-hw, -hh, w, h);
            break;
        }
        case 'tv_unit': {
            ctx.fillStyle = customCol || '#8e6e53';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.strokeRect(-hw, -hh, w, h);
            ctx.fillStyle = '#1e272e';
            ctx.fillRect(-hw * 0.8, -hh * 0.25, w * 0.8, h * 0.25);
            break;
        }
        case 'coffee_table': {
            ctx.fillStyle = customCol || '#d2b48c';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.strokeRect(-hw, -hh, w, h);
            ctx.strokeStyle = 'rgba(255,255,255,0.6)';
            ctx.strokeRect(-hw * 0.75, -hh * 0.7, w * 0.75, h * 0.7);
            break;
        }
        case 'bookshelf': {
            ctx.fillStyle = customCol || '#8b5e3c';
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
        case 'fireplace': {
            // Kandallótest és felső kőpárkány (hátlapja -Y felé simul a falhoz)
            ctx.fillStyle = customCol || '#8d7b6d';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.strokeRect(-hw, -hh, w, h);

            ctx.fillStyle = customTrim || '#6f5f53';
            ctx.fillRect(-hw, -hh, w, h * 0.24);
            ctx.strokeRect(-hw, -hh, w, h * 0.24);

            // Belső tűztér (+Y elülső nyílás)
            const boxW = w * 0.56;
            const boxH = h * 0.52;
            ctx.fillStyle = '#24292e';
            ctx.fillRect(-boxW / 2, hh - boxH, boxW, boxH);
            ctx.strokeRect(-boxW / 2, hh - boxH, boxW, boxH);

            // Két hasáb fa + láng szimbólum
            ctx.strokeStyle = '#6d4c41';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(-boxW * 0.3, hh - boxH * 0.32);
            ctx.lineTo(boxW * 0.3, hh - boxH * 0.62);
            ctx.moveTo(-boxW * 0.28, hh - boxH * 0.62);
            ctx.lineTo(boxW * 0.28, hh - boxH * 0.3);
            ctx.stroke();

            ctx.fillStyle = '#ff6b1a';
            ctx.beginPath();
            ctx.arc(0, hh - boxH * 0.48, Math.min(boxW, boxH) * 0.28, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffd166';
            ctx.beginPath();
            ctx.arc(0, hh - boxH * 0.45, Math.min(boxW, boxH) * 0.14, 0, Math.PI * 2);
            ctx.fill();
            break;
        }
        case 'rug': {
            ctx.fillStyle = customCol || '#dfd3c3';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.strokeStyle = customTrim || '#9b836b';
            ctx.lineWidth = 1.6;
            ctx.strokeRect(-hw, -hh, w, h);
            ctx.strokeStyle = customTrim || '#b99c7c';
            ctx.lineWidth = 1.2;
            ctx.strokeRect(-hw + 6, -hh + 6, Math.max(4, w - 12), Math.max(4, h - 12));
            // Rojtok a két végén
            ctx.strokeStyle = customTrim || '#a8927a';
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
            ctx.fillStyle = customCol || '#ecf0f1';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.strokeRect(-hw, -hh, w, h);
            break;
        }
        case 'kitchen_counter': {
            // Tiszta, különálló konyhapult munkalap (mosogató és főzőlap szabadon ráhelyezhető)
            ctx.fillStyle = customCol || '#d5dbdf';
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
                // Törésponti pihenők (tetszőleges szögű konvex poligonok)
                geom.landings.forEach(la => {
                    if (!la.poly || la.poly.length < 3) return;
                    ctx.beginPath();
                    ctx.moveTo(la.poly[0].x, la.poly[0].y);
                    for (let pi = 1; pi < la.poly.length; pi++) {
                        ctx.lineTo(la.poly[pi].x, la.poly[pi].y);
                    }
                    ctx.closePath();
                    ctx.fillStyle = customTrim || '#ddd0ba';
                    ctx.fill();
                    ctx.strokeStyle = '#5c4033';
                    ctx.lineWidth = 2;
                    ctx.stroke();
                });

                // Emelkedő lépcsőkarok + lépcsőfokok
                geom.flights.forEach(fl => {
                    ctx.beginPath();
                    ctx.moveTo(fl.corners[0].x, fl.corners[0].y);
                    for (let ci = 1; ci < fl.corners.length; ci++) {
                        ctx.lineTo(fl.corners[ci].x, fl.corners[ci].y);
                    }
                    ctx.closePath();
                    ctx.fillStyle = customCol || '#e8dcc8';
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

                // Iránynyíl (induló kör -> törések -> FEL nyílhegy)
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

                // Szakasz-sorszám jelvények (kijelöléskor vagy több szakasz esetén)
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
            ctx.fillStyle = customCol || '#dfe6e9';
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
            ctx.fillStyle = customCol || '#f5f6fa';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.strokeRect(-hw, -hh, w, h);
            ctx.beginPath();
            ctx.moveTo(-hw, hh * 0.65);
            ctx.lineTo(hw, hh * 0.65);
            ctx.stroke();
            break;
        }
        case 'bed': {
            ctx.fillStyle = customCol || '#f1c40f';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(-hw * 0.85, -hh * 0.88, w * 0.36, h * 0.2);
            ctx.fillRect(hw * 0.12, -hh * 0.88, w * 0.36, h * 0.2);
            ctx.strokeRect(-hw, -hh, w, h);
            break;
        }
        case 'wardrobe': {
            ctx.fillStyle = customCol || '#a07855';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.strokeRect(-hw, -hh, w, h);
            ctx.beginPath();
            ctx.moveTo(0, -hh);
            ctx.lineTo(0, hh);
            ctx.stroke();
            break;
        }
        case 'nightstand': {
            ctx.fillStyle = customCol || '#c89d7c';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.strokeRect(-hw, -hh, w, h);
            break;
        }
        case 'bathtub': {
            ctx.fillStyle = customCol || '#ffffff';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.strokeRect(-hw, -hh, w, h);
            ctx.fillStyle = '#dff9fb';
            ctx.fillRect(-hw * 0.85, -hh * 0.78, w * 0.85, h * 0.78);
            ctx.strokeRect(-hw * 0.85, -hh * 0.78, w * 0.85, h * 0.78);
            break;
        }
        case 'toilet': {
            ctx.fillStyle = customCol || '#ffffff';
            ctx.fillRect(-hw, -hh, w, h * 0.32);
            ctx.strokeRect(-hw, -hh, w, h * 0.32);
            ctx.beginPath();
            ctx.ellipse(0, hh * 0.2, hw * 0.85, hh * 0.65, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            break;
        }
        case 'desk': {
            ctx.fillStyle = customCol || '#e1b12c';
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
        default: {
            if (typeof drawOutdoorItem2D === 'function' && drawOutdoorItem2D(type, w, h, hw, hh, furnObj, isSelected)) {
                break;
            }
            ctx.fillStyle = '#bdc3c7';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.strokeRect(-hw, -hh, w, h);
        }
    }

    ctx.restore();
}
