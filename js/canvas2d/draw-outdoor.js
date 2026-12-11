// 2D padlózónák és kültéri kerti elemek kirajzolása

function drawOutdoorItem2D(type, w, h, hw, hh, furnObj, isSelected) {
    switch (type) {
        case 'floor_slab': {
            const pat = (typeof getGroundZonePattern === 'function')
                ? getGroundZonePattern(furnObj || type)
                : 'smooth';
            if (pat === 'smooth') {
                ctx.fillStyle = 'rgba(148, 163, 184, 0.24)';
                ctx.fillRect(-hw, -hh, w, h);
            } else {
                ctx.save();
                ctx.globalAlpha = 0.86;
                drawGroundPattern2D(ctx, pat, -hw, -hh, w, h);
                ctx.restore();
            }
            if (typeof isFloorEditMode !== 'undefined' && isFloorEditMode) {
                ctx.strokeStyle = isSelected ? '#f39c12' : 'rgba(61, 155, 142, 0.85)';
                ctx.lineWidth = isSelected ? 2.4 : 1.6;
                ctx.setLineDash(isSelected ? [] : [7, 4]);
                ctx.strokeRect(-hw, -hh, w, h);
                ctx.setLineDash([]);
            }
            break;
        }
        case 'floor_cutout': {
            ctx.fillStyle = 'rgba(239, 68, 68, 0.14)';
            ctx.fillRect(-hw, -hh, w, h);
            ctx.strokeStyle = isSelected ? '#f39c12' : 'rgba(239, 68, 68, 0.82)';
            ctx.lineWidth = isSelected ? 2.4 : 1.5;
            ctx.setLineDash(isSelected ? [] : [6, 4]);
            ctx.strokeRect(-hw, -hh, w, h);
            ctx.setLineDash([]);
            // Építészeti födémáttörés / nyílás X-jelölés
            ctx.strokeStyle = isSelected ? 'rgba(243, 156, 18, 0.85)' : 'rgba(239, 68, 68, 0.52)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(-hw, -hh);
            ctx.lineTo(hw, hh);
            ctx.moveTo(hw, -hh);
            ctx.lineTo(-hw, hh);
            ctx.stroke();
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
            const customCol = (furnObj && typeof furnObj.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(furnObj.color))
                ? furnObj.color
                : null;
            const postCol = (customCol && typeof darkenHexColor === 'function') ? darkenHexColor(customCol, 0.72) : '#5d4037';
            const edgeCol = (customCol && typeof darkenHexColor === 'function') ? darkenHexColor(customCol, 0.55) : '#4e342e';

            ctx.fillStyle = customCol || '#8d6e63';
            ctx.strokeStyle = edgeCol;
            ctx.lineWidth = 1.4;
            ctx.fillRect(-hw, -Math.max(2, hh * 0.45), w, Math.max(4, h * 0.45));
            ctx.strokeRect(-hw, -Math.max(2, hh * 0.45), w, Math.max(4, h * 0.45));
            const posts = Math.max(2, Math.round(w / 28) + 1);
            ctx.fillStyle = postCol;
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
        default:
            return false;
    }
    return true;
}
