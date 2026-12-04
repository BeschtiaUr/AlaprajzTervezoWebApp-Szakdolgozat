// Mérnöki, szabványos DXF (autocad R12 / ac1009) CAD export

const DXFExporter = {
    // Szabványos építészeti rétegek (ASCII rétegnevek a teljes CAD kompatibilitáshoz)
    LAYERS: [
        { name: '0',           color: 7,  ltype: 'CONTINUOUS' },
        { name: 'FALAK',       color: 7,  ltype: 'CONTINUOUS' },
        { name: 'FAL_TENGELY', color: 8,  ltype: 'DASHED'     },
        { name: 'ABLAKOK',     color: 4,  ltype: 'CONTINUOUS' },
        { name: 'AJTOK',       color: 30, ltype: 'CONTINUOUS' },
        { name: 'BUTOROK',     color: 3,  ltype: 'CONTINUOUS' },
        { name: 'FELIRATOK',   color: 5,  ltype: 'CONTINUOUS' }
    ],

    // 7-bit ASCII DXF Unicode escape (\U+XXXX), hogy a magyar ékezetek minden CAD programban hibátlanul jelenjenek meg
    encodeDxfText(str) {
        const s = String(str || '');
        let out = '';
        for (let i = 0; i < s.length; i++) {
            const code = s.charCodeAt(i);
            if (code >= 32 && code <= 126) {
                out += s[i];
            } else if (code > 126) {
                out += '\\U+' + code.toString(16).toUpperCase().padStart(4, '0');
            }
        }
        return out;
    },

    fmt(num) {
        if (!Number.isFinite(num)) return '0.0000';
        const v = Math.abs(num) < 1e-7 ? 0 : num;
        return v.toFixed(4);
    },

    normalizeDeg(deg) {
        let a = deg % 360;
        if (a < 0) a += 360;
        return a;
    },

    sanitizeFilename(name) {
        const base = String(name || 'alaprajz')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-zA-Z0-9_-]+/g, '_')
            .replace(/^_+|_+$/g, '');
        return base || 'alaprajz';
    },

    // DXF Entitás-építő segédfüggvények
    addLine(lines, layer, x1, y1, x2, y2, ltype = null) {
        lines.push('0', 'LINE', '8', layer);
        if (ltype) lines.push('6', ltype);
        lines.push(
            '10', this.fmt(x1),
            '20', this.fmt(y1),
            '30', '0.0000',
            '11', this.fmt(x2),
            '21', this.fmt(y2),
            '31', '0.0000'
        );
    },

    addPolyline(lines, layer, points, closed = true, ltype = null) {
        if (!points || points.length < 2) return;
        lines.push('0', 'POLYLINE', '8', layer);
        if (ltype) lines.push('6', ltype);
        lines.push(
            '66', '1',
            '10', '0.0000',
            '20', '0.0000',
            '30', '0.0000',
            '70', closed ? '1' : '0'
        );
        for (let i = 0; i < points.length; i++) {
            lines.push(
                '0', 'VERTEX',
                '8', layer,
                '10', this.fmt(points[i].x),
                '20', this.fmt(points[i].y),
                '30', '0.0000'
            );
        }
        lines.push('0', 'SEQEND', '8', layer);
    },

    addCircle(lines, layer, cx, cy, radius, ltype = null) {
        if (!Number.isFinite(radius) || radius <= 0.01) return;
        lines.push('0', 'CIRCLE', '8', layer);
        if (ltype) lines.push('6', ltype);
        lines.push(
            '10', this.fmt(cx),
            '20', this.fmt(cy),
            '30', '0.0000',
            '40', this.fmt(radius)
        );
    },

    addArc(lines, layer, cx, cy, radius, startDeg, endDeg, ltype = null) {
        if (!Number.isFinite(radius) || radius <= 0.01) return;
        lines.push('0', 'ARC', '8', layer);
        if (ltype) lines.push('6', ltype);
        lines.push(
            '10', this.fmt(cx),
            '20', this.fmt(cy),
            '30', '0.0000',
            '40', this.fmt(radius),
            '50', this.fmt(this.normalizeDeg(startDeg)),
            '51', this.fmt(this.normalizeDeg(endDeg))
        );
    },

    addText(lines, layer, x, y, text, height = 14, rotationDeg = 0, centered = true) {
        const encoded = this.encodeDxfText(text);
        if (!encoded) return;
        lines.push(
            '0', 'TEXT',
            '8', layer,
            '7', 'STANDARD',
            '10', this.fmt(x),
            '20', this.fmt(y),
            '30', '0.0000',
            '40', this.fmt(height),
            '1', encoded,
            '50', this.fmt(this.normalizeDeg(rotationDeg))
        );
        if (centered) {
            lines.push(
                '72', '1',
                '11', this.fmt(x),
                '21', this.fmt(y),
                '31', '0.0000',
                '73', '2'
            );
        }
    },

    // Kivágási intervallumok összefésülése egy fal mentén
    computeSolidWallSegments(wallLength, openings) {
        if (!openings || openings.length === 0) {
            return [[0, wallLength]];
        }
        const cuts = openings
            .map(o => {
                const center = (o.position || 0.5) * wallLength;
                const half = (o.length || 50) / 2;
                return [Math.max(0, center - half), Math.min(wallLength, center + half)];
            })
            .filter(([a, b]) => b - a > 0.5)
            .sort((a, b) => a[0] - b[0]);

        if (cuts.length === 0) return [[0, wallLength]];

        const merged = [cuts[0]];
        for (let i = 1; i < cuts.length; i++) {
            const last = merged[merged.length - 1];
            if (cuts[i][0] <= last[1] + 0.5) {
                last[1] = Math.max(last[1], cuts[i][1]);
            } else {
                merged.push(cuts[i]);
            }
        }

        const segments = [];
        let cursor = 0;
        for (let i = 0; i < merged.length; i++) {
            const [cStart, cEnd] = merged[i];
            if (cStart - cursor > 0.5) {
                segments.push([cursor, cStart]);
            }
            cursor = Math.max(cursor, cEnd);
        }
        if (wallLength - cursor > 0.5) {
            segments.push([cursor, wallLength]);
        }
        return segments;
    },

    assembleR12Document(entityLines, extMinX, extMinY, extMaxX, extMaxY, planTitle, floorNum) {
        if (!Number.isFinite(extMinX)) {
            extMinX = 0; extMinY = 0; extMaxX = 500; extMaxY = 500;
        }

        const titleY = extMinY - 36;
        const headerText = `${planTitle} - ${floorNum}. emelet (1 egyseg = 1 cm)`;
        this.addText(entityLines, 'FELIRATOK', extMinX, titleY, headerText, 16, 0, false);
        extMinY = Math.min(extMinY, titleY - 12);

        const padExt = 40;
        const limMinX = extMinX - padExt;
        const limMinY = extMinY - padExt;
        const limMaxX = extMaxX + padExt;
        const limMaxY = extMaxY + padExt;

        // Teljes szabványos R12 DXF összeállítása
        const out = [];

        out.push(
            '0', 'SECTION',
            '2', 'HEADER',
            '9', '$ACADVER',
            '1', 'AC1009',
            '9', '$MEASUREMENT',
            '70', '1',
            '9', '$INSUNITS',
            '70', '5',
            '9', '$LUNITS',
            '70', '2',
            '9', '$LUPREC',
            '70', '2',
            '9', '$EXTMIN',
            '10', this.fmt(limMinX),
            '20', this.fmt(limMinY),
            '30', '0.0000',
            '9', '$EXTMAX',
            '10', this.fmt(limMaxX),
            '20', this.fmt(limMaxY),
            '30', '0.0000',
            '9', '$LIMMIN',
            '10', this.fmt(limMinX),
            '20', this.fmt(limMinY),
            '9', '$LIMMAX',
            '10', this.fmt(limMaxX),
            '20', this.fmt(limMaxY),
            '0', 'ENDSEC'
        );

        // Tables szekció (ltype + layer + style)
        out.push('0', 'SECTION', '2', 'TABLES');

        // Vonaltípusok (LTYPE)
        out.push(
            '0', 'TABLE',
            '2', 'LTYPE',
            '70', '2',
            '0', 'LTYPE',
            '2', 'CONTINUOUS',
            '70', '0',
            '3', 'Solid line',
            '72', '65',
            '73', '0',
            '40', '0.0000',
            '0', 'LTYPE',
            '2', 'DASHED',
            '70', '0',
            '3', 'Dashed __ __ __ __',
            '72', '65',
            '73', '2',
            '40', '24.0000',
            '49', '14.0000',
            '49', '-10.0000',
            '0', 'ENDTAB'
        );

        // Rétegek (LAYER)
        out.push(
            '0', 'TABLE',
            '2', 'LAYER',
            '70', String(this.LAYERS.length)
        );
        this.LAYERS.forEach(layer => {
            out.push(
                '0', 'LAYER',
                '2', layer.name,
                '70', '0',
                '62', String(layer.color),
                '6', layer.ltype
            );
        });
        out.push('0', 'ENDTAB');

        // Szövegstílus (STYLE)
        out.push(
            '0', 'TABLE',
            '2', 'STYLE',
            '70', '1',
            '0', 'STYLE',
            '2', 'STANDARD',
            '70', '0',
            '40', '0.0000',
            '41', '1.0000',
            '50', '0.0000',
            '71', '0',
            '42', '12.0000',
            '3', 'txt',
            '4', '',
            '0', 'ENDTAB'
        );

        out.push('0', 'ENDSEC');

        // Blocks szekció
        out.push('0', 'SECTION', '2', 'BLOCKS', '0', 'ENDSEC');

        // Entities szekció
        out.push('0', 'SECTION', '2', 'ENTITIES');
        for (let i = 0; i < entityLines.length; i++) {
            out.push(entityLines[i]);
        }
        out.push('0', 'ENDSEC');

        // Fájl vége
        out.push('0', 'EOF');

        return out.join('\r\n') + '\r\n';
    },

    downloadCurrentFloorDXF() {
        const hasWalls = Array.isArray(walls) && walls.length > 0;
        const hasFurn = Array.isArray(furnitures) && furnitures.length > 0;

        if (!hasWalls && !hasFurn) {
            if (window.RealtimeManager && typeof RealtimeManager.showToast === 'function') {
                RealtimeManager.showToast('A jelenlegi szint üres, nincs exportálható elem a DXF fájlhoz.');
            } else {
                alert('A jelenlegi szint üres, nincs exportálható elem a DXF fájlhoz.');
            }
            return false;
        }

        const dxfContent = this.generateDXF();
        const planSlug = this.sanitizeFilename(typeof currentPlanName !== 'undefined' ? currentPlanName : 'alaprajz');
        const floorNum = (typeof currentFloor !== 'undefined' ? currentFloor : 0) + 1;
        const filename = `${planSlug}_${floorNum}_emelet.dxf`;

        const blob = new Blob([dxfContent], { type: 'application/dxf;charset=ascii' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 1000);

        if (window.RealtimeManager && typeof RealtimeManager.showToast === 'function') {
            RealtimeManager.showToast(`Mérnöki DXF export elkészült: ${filename}`);
        }
        return true;
    }
};

window.DXFExporter = DXFExporter;
