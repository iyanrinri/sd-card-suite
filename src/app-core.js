// ==================== MAGIC BYTES DB ====================
        const COMPOUND_EXTS = ['mcap.enc', 'tar.gz'];

        function getFileExt(name) {
            if (!name) return '';
            const lower = String(name).toLowerCase();
            for (const ext of COMPOUND_EXTS) {
                if (lower.endsWith('.' + ext)) return ext;
            }
            const i = lower.lastIndexOf('.');
            return i > 0 ? lower.slice(i + 1) : '';
        }

        function getBaseName(name) {
            const ext = getFileExt(name);
            return ext ? name.slice(0, -(ext.length + 1)) : name;
        }

        const FILE_SIGNATURES = {
            'jpg': { magic: [0xFF, 0xD8, 0xFF], footer: [0xFF, 0xD9], name: 'JPEG Image' },
            'jpeg': { magic: [0xFF, 0xD8, 0xFF], footer: [0xFF, 0xD9], name: 'JPEG Image' },
            'png': { magic: [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A], name: 'PNG Image' },
            'gif': { magic: [0x47, 0x49, 0x46, 0x38], name: 'GIF Image' },
            'bmp': { magic: [0x42, 0x4D], name: 'BMP Image' },
            'webp': { magic: [0x52, 0x49, 0x46, 0x46], name: 'WebP Image' },
            'mp4': { magic: null, name: 'MP4 Video', checkFn: checkMP4 },
            'avi': { magic: [0x52, 0x49, 0x46, 0x46], name: 'AVI Video' },
            'mov': { magic: null, name: 'MOV Video', checkFn: checkMP4 },
            'mkv': { magic: [0x1A, 0x45, 0xDF, 0xA3], name: 'MKV Video' },
            'mp3': { magic: null, name: 'MP3 Audio', checkFn: checkMP3 },
            'wav': { magic: [0x52, 0x49, 0x46, 0x46], name: 'WAV Audio' },
            'pdf': { magic: [0x25, 0x50, 0x44, 0x46], name: 'PDF Document' },
            'zip': { magic: [0x50, 0x4B, 0x03, 0x04], name: 'ZIP Archive' },
            'mcap': { magic: [0x89, 0x4D, 0x43, 0x41, 0x50, 0x30, 0x0D, 0x0A], name: 'MCAP Recording' },
            'mcap.enc': { magic: [0x4D, 0x43, 0x41, 0x50, 0x45, 0x4E, 0x43, 0x31], name: 'Encrypted MCAP (Foxglove)' },
            'enc': { magic: [0x4D, 0x43, 0x41, 0x50, 0x45, 0x4E, 0x43, 0x31], name: 'Encrypted MCAP' },
            'json': { magic: null, name: 'JSON Metadata', checkFn: checkJSON }
        };

        function checkJSON(header) {
            for (let i = 0; i < header.length; i++) {
                const b = header[i];
                if (b === 0x20 || b === 0x09 || b === 0x0A || b === 0x0D) continue;
                if (b === 0x7B || b === 0x5B) return true;
                return false;
            }
            return false;
        }

        function checkMP4(header) {
            if (header.length >= 8) {
                const ftyp = String.fromCharCode(header[4], header[5], header[6], header[7]);
                return ftyp === 'ftyp';
            }
            return false;
        }

        function checkMP3(header) {
            if (header[0] === 0x49 && header[1] === 0x44 && header[2] === 0x33) return true;
            if (header[0] === 0xFF && (header[1] & 0xE0) === 0xE0) return true;
            return false;
        }

        // ==================== STATE MANAGEMENT ====================
        let scans = {};
        let activeDrives = [];
        let selectedScannerDrive = null;
        let scannerTab = 'mcap';
        let expandedFolders = {};
        let integrityFilter = 'all';
        let videoFileMap = {};
        let driveHandles = [];

        let driveLabels = JSON.parse(localStorage.getItem('sdcard_suite_labels') || '{}');
        let driveTypes = JSON.parse(localStorage.getItem('sdcard_suite_types') || '{}');
        let driveDevices = JSON.parse(localStorage.getItem('sdcard_suite_devices') || '{}');
        let businessNames = (() => {
            try {
                const parsed = JSON.parse(localStorage.getItem('sdcard_suite_biz_names') || '[]');
                return Array.isArray(parsed) ? parsed : [];
            } catch {
                return [];
            }
        })();

        function saveLabelsToStorage() {
            localStorage.setItem('sdcard_suite_labels', JSON.stringify(driveLabels));
            localStorage.setItem('sdcard_suite_types', JSON.stringify(driveTypes));
            localStorage.setItem('sdcard_suite_devices', JSON.stringify(driveDevices));
            localStorage.setItem('sdcard_suite_biz_names', JSON.stringify(businessNames));
        }

        function getBusinessNameForDrive(label) {
            if (!label) return null;
            const trimmed = label.trim();
            return driveLabels[trimmed] || driveLabels[trimmed.toLowerCase()] || null;
        }

        function getDriveTypeForDrive(label) {
            if (!label) return 'Multi Cam';
            const trimmed = label.trim();
            return driveTypes[trimmed] || driveTypes[trimmed.toLowerCase()] || 'Multi Cam';
        }

        function getDeviceNameForDrive(label) {
            if (!label) return '';
            const trimmed = label.trim();
            return driveDevices[trimmed] || driveDevices[trimmed.toLowerCase()] || '';
        }

        // ==================== TOAST & CLIPBOARD ====================
        function showToast(msg, type = 'success') {
            const container = document.getElementById('toastContainer');
            const toast = document.createElement('div');
            toast.className = `toast ${type}`;
            const icon = type === 'success' ? '✅' : type === 'error' ? '❌' : 'ℹ️';
            toast.innerHTML = `<span>${icon}</span><span>${msg}</span>`;
            container.appendChild(toast);
            setTimeout(() => {
                toast.style.opacity = '0';
                toast.style.transform = 'translateY(10px)';
                toast.style.transition = 'all 0.3s ease';
                setTimeout(() => toast.remove(), 300);
            }, 3500);
        }

        function copyToClipboard(text, titleLabel) {
            const box = document.getElementById('clipboardPreviewBox');
            if (box) {
                document.getElementById('clipboardPreviewTitle').textContent = titleLabel || '📋 Hasil Teks yang Disalin ke Clipboard:';
                document.getElementById('clipboardPreviewContent').textContent = text;
                box.classList.add('show');
            }
            if (navigator.clipboard && navigator.clipboard.writeText) {
                return navigator.clipboard.writeText(text);
            }
            return new Promise((resolve, reject) => {
                try {
                    const textarea = document.createElement('textarea');
                    textarea.value = text;
                    textarea.style.position = 'fixed';
                    textarea.style.opacity = '0';
                    document.body.appendChild(textarea);
                    textarea.focus();
                    textarea.select();
                    const success = document.execCommand('copy');
                    document.body.removeChild(textarea);
                    if (success) resolve();
                    else reject(new Error('Copy command failed'));
                } catch (e) {
                    reject(e);
                }
            });
        }

        // ==================== FORMATTING HELPERS ====================
        function formatFileDuration(sec) {
            if (!sec || !isFinite(sec)) return '00:00:00';
            const h = Math.floor(sec / 3600);
            const m = Math.floor((sec % 3600) / 60);
            const s = Math.floor(sec % 60);
            return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
        }

        function formatDurationDec(sec) {
            return (!sec || !isFinite(sec)) ? '0' : `${(sec / 3600).toFixed(2)}`;
        }

        function formatSize(bytes) {
            if (bytes === 0) return '0 B';
            const k = 1024, sizes = ['B', 'KB', 'MB', 'GB'], i = Math.floor(Math.log(bytes) / Math.log(k));
            return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
        }

        function formatDateToDDMMYYYY(dateStr) {
            if (!dateStr) return '';
            const m1 = String(dateStr).match(/^(\d{4})[-_](\d{1,2})[-_](\d{1,2})$/);
            if (m1) return `${String(parseInt(m1[3])).padStart(2, '0')}/${String(parseInt(m1[2])).padStart(2, '0')}/${m1[1]}`;
            const m2 = String(dateStr).match(/^(\d{1,2})[-_](\d{1,2})[-_](\d{4})$/);
            if (m2) return `${String(parseInt(m2[1])).padStart(2, '0')}/${String(parseInt(m2[2])).padStart(2, '0')}/${m2[3]}`;
            return dateStr;
        }

        function extractDeviceInfoAndDate(v, folder, sDate) {
            let dName = '';
            let dDate = '';
            const isMcap = (v.name && (v.name.toLowerCase().endsWith('.mcap') || v.name.toLowerCase().endsWith('.mcap.enc'))) || v.recording_id !== undefined;
            const parts = v.path ? v.path.split('/') : [];
            const recIdx = parts.findIndex(p => p.toLowerCase() === 'recording' && p !== parts[parts.length - 1]);
            
            if (recIdx !== -1 && recIdx + 1 < parts.length) {
                dName = parts[recIdx + 1];
                if (!isMcap && recIdx + 2 < parts.length) {
                    const candidate = parts[recIdx + 2];
                    if (!candidate.toLowerCase().endsWith('.mp4') && 
                        !candidate.toLowerCase().endsWith('.mcap') && 
                        !candidate.toLowerCase().endsWith('.mcap.enc') && 
                        !candidate.toLowerCase().endsWith('.json') && 
                        !candidate.includes('_')) {
                        if (/^\d{4}[-_]\d{1,2}[-_]\d{1,2}$/.test(candidate) || /^\d{1,2}[-_]\d{1,2}[-_]\d{4}$/.test(candidate)) {
                            dDate = candidate;
                        }
                    }
                }
            }

            if (!dName) {
                dName = v.hostname || (parts.length >= 3 ? parts[parts.length - 3] : (folder || 'Unknown'));
            }

            if (isMcap) {
                let ts = v.started_epoch_ms || v.lastModified || null;
                if (ts && !isNaN(ts) && ts > 0) {
                    const epochMs = Number(ts) > 1e11 ? Number(ts) : Number(ts) * 1000;
                    const jkt = new Date(epochMs + 7 * 3600 * 1000);
                    if (!isNaN(jkt.getTime())) {
                        dDate = `${jkt.getUTCFullYear()}-${String(jkt.getUTCMonth() + 1).padStart(2, '0')}-${String(jkt.getUTCDate()).padStart(2, '0')}`;
                    }
                }
            } else {
                if (!dDate && v.lastModified) {
                    const ts = v.lastModified > 1e11 ? v.lastModified : v.lastModified * 1000;
                    const jkt = new Date(Number(ts) + 7 * 3600 * 1000);
                    if (!isNaN(jkt.getTime())) {
                        dDate = `${jkt.getUTCFullYear()}-${String(jkt.getUTCMonth() + 1).padStart(2, '0')}-${String(jkt.getUTCDate()).padStart(2, '0')}`;
                    }
                }
                if (!dDate) {
                    const now = new Date();
                    dDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
                }
            }

            return { dName, dDate };
        }

        // ==================== WRISTCAM 9-COLUMN REPORT ====================
        function buildWristCamReportRows(drivesList) {
            const now = new Date();
            const jakartaDateStr = now.toLocaleDateString('en-GB', {
                timeZone: 'Asia/Jakarta',
                day: '2-digit',
                month: '2-digit',
                year: 'numeric'
            });

            const bizGroups = {};

            for (const { label, data } of drivesList) {
                if (!data) continue;
                const driveType = getDriveTypeForDrive(label);
                let side = null;
                if (driveType === 'Wristcam(L)') side = 'L';
                else if (driveType === 'Wristcam(R)') side = 'R';
                else continue;

                const businessName = getBusinessNameForDrive(label) || label;
                if (!businessName || businessName === 'No Name' || businessName === 'belum diberi label') continue;

                const deviceName = getDeviceNameForDrive(label) || '';
                const allMp4 = data.allMp4 || { folders: {}, totalVideos: 0, totalDuration: 0 };
                let totalVideos = 0;
                let totalSizeBytes = 0;
                let totalDurationSeconds = 0;

                if (allMp4.folders) {
                    for (const folderData of Object.values(allMp4.folders)) {
                        if (!folderData.items) continue;
                        for (const item of folderData.items) {
                            totalSizeBytes += (item.size || 0);
                            let dur = item.duration || 0;
                            if (dur === 0 && item.size > 0) dur = item.size / 5300000;
                            totalDurationSeconds += dur;
                            totalVideos++;
                        }
                    }
                }

                const groupKey = `${deviceName}|${businessName}`;
                if (!bizGroups[groupKey]) {
                    bizGroups[groupKey] = {
                        deviceName: deviceName,
                        businessName: businessName,
                        videosL: 0, videosR: 0,
                        sizeL: 0, sizeR: 0,
                        durL: 0, durR: 0
                    };
                }

                if (side === 'L') {
                    bizGroups[groupKey].videosL += totalVideos;
                    bizGroups[groupKey].sizeL += totalSizeBytes / (1024 ** 3);
                    bizGroups[groupKey].durL += totalDurationSeconds / 3600;
                } else {
                    bizGroups[groupKey].videosR += totalVideos;
                    bizGroups[groupKey].sizeR += totalSizeBytes / (1024 ** 3);
                    bizGroups[groupKey].durR += totalDurationSeconds / 3600;
                }
            }

            return Object.entries(bizGroups)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([key, stats]) => [
                    stats.deviceName,
                    stats.businessName,
                    jakartaDateStr,
                    stats.videosL,
                    stats.videosR,
                    stats.sizeL.toFixed(2).replace('.', ','),
                    stats.sizeR.toFixed(2).replace('.', ','),
                    stats.durL.toFixed(2).replace('.', ','),
                    stats.durR.toFixed(2).replace('.', ',')
                ].join('	'));
        }

        // ==================== DRIVE PICKER & QUEUE ====================
        const hasFS = !!window.showDirectoryPicker;
        const uploadZone = document.getElementById('uploadZone');
        const multiDriveInput = document.getElementById('multiDriveInput');
        const driveQueueEl = document.getElementById('driveQueue');
        const loading = document.getElementById('loading');
        const results = document.getElementById('results');
        const progressText = document.getElementById('progressText');
        const progressBar = document.getElementById('progressBar');

        document.getElementById('btnSelect').addEventListener('click', (e) => { e.stopPropagation(); addDrive(); });
        uploadZone.addEventListener('click', (e) => {
            if (e.target === uploadZone || e.target.classList.contains('upload-icon') || e.target.tagName === 'H3' || e.target.tagName === 'P') addDrive();
        });
        uploadZone.addEventListener('dragover', (e) => { e.preventDefault(); uploadZone.style.borderColor = 'var(--accent-primary)'; });
        uploadZone.addEventListener('dragleave', () => { uploadZone.style.borderColor = 'var(--border-color)'; });
        uploadZone.addEventListener('drop', (e) => {
            e.preventDefault();
            uploadZone.style.borderColor = 'var(--border-color)';
            const files = Array.from(e.dataTransfer.files);
            if (files.length > 0) {
                const rootName = 'DragDrop_' + (driveHandles.length + 1);
                driveHandles.push({ name: rootName, handle: null, files: files });
                renderDriveQueue();
                showToast(`✅ "${rootName}" ditambahkan (${files.length} file)`, 'success');
            }
        });

        document.getElementById('btnAddMore').addEventListener('click', () => addDrive());
        document.getElementById('btnScanAll').addEventListener('click', () => scanAllDrives());

        multiDriveInput.addEventListener('change', (e) => {
            const files = Array.from(e.target.files);
            if (!files.length) return;
            const firstPath = files[0].webkitRelativePath;
            let rootName = firstPath ? firstPath.split('/')[0] : '';
            if (!rootName || rootName === '\\' || rootName === '/') {
                rootName = `Drive USB ${driveHandles.length + 1}`;
            }

            const isDup = driveHandles.some(h => h.name === rootName);
            if (isDup) {
                showToast(`Drive atau Folder "${rootName}" sudah ada di antrian`, 'warning');
                multiDriveInput.value = '';
                return;
            }

            driveHandles.push({ name: rootName, handle: null, files: files });
            renderDriveQueue();
            showToast(`✅ "${rootName}" ditambahkan (${files.length} file)`, 'success');
            multiDriveInput.value = '';
        });

        async function addDrive() {
            if (window.pywebview?.api?.pick_folder) {
                try {
                    const res = await window.pywebview.api.pick_folder();
                    if (!res) return;
                    const isDup = driveHandles.some(h => h.folderPath && h.folderPath === res.folderPath);
                    if (isDup) {
                        showToast(`Drive tersebut sudah ada di antrian`, 'warning');
                        return;
                    }
                    const displayName = res.name || `Drive USB ${driveHandles.length + 1}`;
                    driveHandles.push({ name: displayName, folderPath: res.folderPath, pyFiles: res.files, handle: null, files: null });
                    renderDriveQueue();
                    showToast(`✅ "${displayName}" ditambahkan (${res.files.length} file)`, 'success');
                    return;
                } catch (e) {
                    console.warn('PyWebView folder picker error:', e);
                }
            }
            if (hasFS) {
                try {
                    const handle = await window.showDirectoryPicker();
                    let isDup = false;
                    for (const h of driveHandles) {
                        if (h.handle && await handle.isSameEntry(h.handle)) {
                            isDup = true;
                            break;
                        }
                    }
                    if (isDup) {
                        showToast(`Drive tersebut sudah ada di antrian`, 'warning');
                        return;
                    }
                    let displayName = handle.name;
                    if (!displayName || displayName === '\\' || displayName === '/') {
                        displayName = `Drive USB ${driveHandles.length + 1}`;
                    }
                    driveHandles.push({ name: displayName, handle: handle, files: null });
                    renderDriveQueue();
                    showToast(`✅ "${displayName}" ditambahkan`, 'success');
                    return;
                } catch (e) {
                    if (e.name === 'AbortError') return;
                    console.warn('DirectoryPicker fallback:', e.message);
                }
            }
            multiDriveInput.click();
        }

        function removeDrive(idx) {
            driveHandles.splice(idx, 1);
            renderDriveQueue();
        }

        function updateDriveItem(idx, field, value) {
            const h = driveHandles[idx];
            if (!h) return;
            if (field === 'name') {
                const oldName = h.name;
                h.name = value.trim() || oldName;
                if (driveLabels[oldName]) {
                    driveLabels[h.name] = driveLabels[oldName];
                    delete driveLabels[oldName];
                }
            } else if (field === 'biz') {
                if (value.trim()) {
                    driveLabels[h.name] = value.trim();
                    driveLabels[h.name.toLowerCase()] = value.trim();
                    if (!businessNames.includes(value.trim())) businessNames.push(value.trim());
                } else {
                    delete driveLabels[h.name];
                    delete driveLabels[h.name.toLowerCase()];
                }
            } else if (field === 'dev') {
                if (value.trim()) {
                    driveDevices[h.name] = value.trim();
                    driveDevices[h.name.toLowerCase()] = value.trim();
                } else {
                    delete driveDevices[h.name];
                }
            } else if (field === 'type') {
                driveTypes[h.name] = value;
                driveTypes[h.name.toLowerCase()] = value;
            }
            saveLabelsToStorage();
        }

        function renderDriveQueue() {
            const list = document.getElementById('driveList');
            document.getElementById('driveCount').textContent = driveHandles.length;
            if (driveHandles.length === 0) {
                driveQueueEl.classList.remove('show');
                return;
            }
            driveQueueEl.classList.add('show');
            list.innerHTML = driveHandles.map((h, i) => {
                const isSelected = h.selected !== false;
                const info = h.pyFiles ? `${h.pyFiles.length} file` : (h.files ? `${h.files.length} file` : 'FS Handle');
                const curBiz = getBusinessNameForDrive(h.name) || '';
                const curDev = getDeviceNameForDrive(h.name) || '';
                const curType = getDriveTypeForDrive(h.name) || 'Multi Cam';

                return `
                <div class="drive-item">
                    <input type="checkbox" ${isSelected ? 'checked' : ''} onchange="toggleDriveSelection(${i}, this.checked)" title="Pilih untuk Edit Massal" style="cursor:pointer;">
                    <span>💾</span>
                    <input type="text" class="drive-item-input" value="${h.name}" onchange="updateDriveItem(${i}, 'name', this.value)" style="font-weight:bold; min-width:140px;" title="Nama Drive / USB">
                    <input type="text" class="drive-item-input" value="${curBiz}" placeholder="Nama Bisnis..." readonly style="flex:1; min-width:160px; cursor:default; opacity:0.85;" title="Nama Bisnis">
                    <select class="drive-item-input" onchange="updateDriveItem(${i}, 'type', this.value)">
                        <option value="Multi Cam" ${curType === 'Multi Cam' ? 'selected' : ''}>🎯 Multi Cam</option>
                        <option value="Wristcam(L)" ${curType === 'Wristcam(L)' ? 'selected' : ''}>Wristcam(L)</option>
                        <option value="Wristcam(R)" ${curType === 'Wristcam(R)' ? 'selected' : ''}>Wristcam(R)</option>
                    </select>
                    <span style="font-size:0.75rem; color:var(--text-muted);">(${info})</span>
                    <button class="drive-remove" onclick="removeDrive(${i})" title="Hapus">✕</button>
                </div>`;
            }).join('');
            const selectAllEl = document.getElementById('bulkSelectAll');
            if (selectAllEl) {
                selectAllEl.checked = driveHandles.length > 0 && driveHandles.every(h => h.selected !== false);
            }
        }

        function toggleDriveSelection(idx, checked) {
            if (driveHandles[idx]) {
                driveHandles[idx].selected = checked;
            }
            const selectAllEl = document.getElementById('bulkSelectAll');
            if (selectAllEl) {
                selectAllEl.checked = driveHandles.length > 0 && driveHandles.every(h => h.selected !== false);
            }
        }

        function toggleAllDrivesSelection(checked) {
            driveHandles.forEach(h => { h.selected = checked; });
            renderDriveQueue();
        }

        document.getElementById('btnApplyBulkQueue').addEventListener('click', () => {
            if (driveHandles.length === 0) return;
            const bName = document.getElementById('bulkBizNameInput')?.value.trim() || '';
            const dName = document.getElementById('bulkDevNameInput')?.value.trim() || '';
            const dType = document.getElementById('bulkTypeSelect')?.value || '';

            if (!bName && !dName && !dType) {
                showToast('Isi nama bisnis, device, atau tipe terlebih dahulu', 'warning');
                return;
            }

            let appliedCount = 0;
            driveHandles.forEach((h, idx) => {
                if (h.selected === false) return;
                if (bName) updateDriveItem(idx, 'biz', bName);
                if (dName) updateDriveItem(idx, 'dev', dName);
                if (dType) updateDriveItem(idx, 'type', dType);
                appliedCount++;
            });

            if (appliedCount === 0) {
                showToast('Pilih minimal 1 drive yang dicentang', 'warning');
                return;
            }

            renderDriveQueue();
            showToast(`Label diterapkan untuk ${appliedCount} drive terpilih!`, 'success');
        });

        async function collectFilesFromHandle(handle, basePath) {
            const files = [];
            for await (const entry of handle.values()) {
                if (entry.kind === 'file') {
                    try {
                        const file = await entry.getFile();
                        file._relativePath = basePath + '/' + entry.name;
                        files.push(file);
                    } catch (e) {}
                } else if (entry.kind === 'directory') {
                    const sub = await collectFilesFromHandle(entry, basePath + '/' + entry.name);
                    files.push(...sub);
                }
            }
            return files;
        }

        // ==================== SCAN ALL DRIVES EXECUTION ====================
        async function scanAllDrives() {
            if (!driveHandles.length) {
                showToast('Belum ada drive ditambahkan!', 'error');
                return;
            }

            uploadZone.style.display = 'none';
            driveQueueEl.classList.remove('show');
            document.getElementById('topFilterSection').style.display = 'none';
            loading.classList.add('show');
            results.classList.remove('show');

            scans = {};
            activeDrives = [];
            videoFileMap = {};
            expandedFolders = {};

            const targetFilter = (document.getElementById('targetNameFilter').value || 'recording.mp4').trim().toLowerCase();

            for (let d = 0; d < driveHandles.length; d++) {
                const dh = driveHandles[d];
                const driveLabel = dh.name;
                activeDrives.push(driveLabel);

                progressText.textContent = `Membaca drive ${d + 1}/${driveHandles.length}: ${driveLabel}...`;
                progressBar.style.width = Math.round(((d + 1) / driveHandles.length) * 40) + '%';

                let rawFiles = [];
                try {
                    if (dh.pyFiles) {
                        rawFiles = dh.pyFiles.map(f => ({
                            name: f.name,
                            size: f.size,
                            lastModified: f.lastModified,
                            _relativePath: driveLabel + '/' + f.path,
                            _pyDuration: f.duration,
                            slice: (start, end) => ({
                                arrayBuffer: async () => {
                                    const b64 = await window.pywebview.api.read_file_slice(f.absPath, start, end);
                                    const bin = atob(b64);
                                    const bytes = new Uint8Array(bin.length);
                                    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
                                    return bytes.buffer;
                                }
                            }),
                            text: async () => {
                                const b64 = await window.pywebview.api.read_file_slice(f.absPath, 0, f.size);
                                const bin = atob(b64);
                                const bytes = new Uint8Array(bin.length);
                                for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
                                return new TextDecoder().decode(bytes);
                            }
                        }));
                    } else if (dh.handle) {
                        rawFiles = await collectFilesFromHandle(dh.handle, driveLabel);
                    } else if (dh.files) {
                        rawFiles = dh.files;
                    }
                } catch (e) {
                    showToast(`Gagal membaca ${driveLabel}: ${e.message}`, 'error');
                }

                let files = rawFiles.filter(f => !f.name.startsWith('.') && f.name !== 'Thumbs.db' && f.name !== 'desktop.ini');

                // Fast lookup map for sidecar JSON metadata files
                const jsonMap = new Map();
                for (const f of files) {
                    if (f.name.toLowerCase().endsWith('.json')) {
                        const rPath = f._relativePath || f.webkitRelativePath || (driveLabel + '/' + f.name);
                        const p = rPath.split('/');
                        const fPath = p.slice(0, -1).join('/') || '/';
                        const lower = f.name.toLowerCase();
                        jsonMap.set(fPath + '/' + lower, f);
                        jsonMap.set(fPath + '/' + lower.slice(0, -5), f);
                    }
                }

                const folderMap = {};
                const allMp4Map = {};
                const mcapMap = {};
                const integrityFiles = [];
                let corruptCount = 0, healthyCount = 0;

                for (let i = 0; i < files.length; i++) {
                    const file = files[i];
                    const relPath = file._relativePath || file.webkitRelativePath || (driveLabel + '/' + file.name);
                    
                    if (i % 10 === 0) {
                        const pct = Math.round(40 + ((i + 1) / files.length) * 60 * ((d + 1) / driveHandles.length));
                        progressText.textContent = `Memindai ${driveLabel}: ${i + 1}/${files.length} file...`;
                        progressBar.style.width = pct + '%';
                        await new Promise(r => setTimeout(r, 0));
                    }

                    const integ = await checkFileIntegrity(file, relPath);
                    integrityFiles.push(integ);
                    if (integ.status === 'corrupt') corruptCount++;
                    else healthyCount++;

                    const ext = getFileExt(file.name);
                    const isMp4 = ext === 'mp4' || file.name.toLowerCase().endsWith('.mp4');
                    const isMcap = ext === 'mcap' || ext === 'mcap.enc' || file.name.toLowerCase().endsWith('.mcap') || file.name.toLowerCase().endsWith('.mcap.enc');
                    const isJson = ext === 'json' || file.name.toLowerCase().endsWith('.json');
                    const isTarget = !isMcap && !isJson && (file.name.toLowerCase() === targetFilter);

                    const parts = relPath.split('/');
                    const folderPath = parts.slice(0, parts.length - 1).join('/') || '/';

                    let duration = 0;
                    let started_epoch_ms = null;
                    let hostname = '';
                    let recording_id = '';
                    let complete = true;
                    let sidecarMeta = null;
                    let sidecarFile = null;

                    if (isMp4 && integ.status === 'healthy') {
                        if (typeof file._pyDuration === 'number' && file._pyDuration > 0) {
                            duration = file._pyDuration;
                        } else {
                            try { duration = await getVideoDuration(file); } catch (e) { duration = 0; }
                        }
                    } else if (isMcap) {
                        const baseStem = getBaseName(file.name).toLowerCase();
                        sidecarFile = jsonMap.get(folderPath + '/' + baseStem) ||
                                      jsonMap.get(folderPath + '/' + baseStem + '.json') ||
                                      jsonMap.get(folderPath + '/' + file.name.toLowerCase() + '.json');
                        
                        if (sidecarFile) {
                            try {
                                const jsonText = await sidecarFile.text();
                                sidecarMeta = JSON.parse(jsonText);
                                if (Number.isFinite(sidecarMeta.duration_seconds)) {
                                    duration = Number(sidecarMeta.duration_seconds);
                                }
                                if (sidecarMeta.complete !== undefined) complete = !!sidecarMeta.complete;
                                const rec = sidecarMeta.recording || {};
                                hostname = rec.hostname || (rec.partner && rec.partner.device_id ? ('atlascm' + rec.partner.device_id) : '');
                                recording_id = rec.recording_id || sidecarMeta.mcap || baseStem;
                                started_epoch_ms = rec.started_epoch_ms || sidecarMeta.started_epoch_ms || null;
                            } catch (e) {
                                console.warn('Error reading sidecar JSON:', e);
                            }
                        }
                        
                        if (duration === 0 && file.size > 0) {
                            duration = file.size / 5300000;
                        }
                    }

                    const itemData = {
                        file: file,
                        sidecarFile: sidecarFile,
                        sidecarMeta: sidecarMeta,
                        path: relPath,
                        name: file.name,
                        duration: duration,
                        size: file.size,
                        lastModified: file.lastModified,
                        started_epoch_ms: started_epoch_ms,
                        hostname: hostname,
                        recording_id: recording_id,
                        complete: complete,
                        status: integ.status,
                        reason: integ.reason,
                        type: integ.type
                    };

                    if (isTarget) {
                        if (!folderMap[folderPath]) folderMap[folderPath] = { items: [], totalDuration: 0, count: 0 };
                        folderMap[folderPath].items.push(itemData);
                        folderMap[folderPath].totalDuration += duration;
                        folderMap[folderPath].count++;
                    }

                    if (isMp4) {
                        if (!allMp4Map[folderPath]) allMp4Map[folderPath] = { items: [], totalDuration: 0, count: 0 };
                        allMp4Map[folderPath].items.push(itemData);
                        allMp4Map[folderPath].totalDuration += duration;
                        allMp4Map[folderPath].count++;
                    }

                    if (isMcap) {
                        if (!mcapMap[folderPath]) mcapMap[folderPath] = { items: [], totalDuration: 0, count: 0 };
                        mcapMap[folderPath].items.push(itemData);
                        mcapMap[folderPath].totalDuration += duration;
                        mcapMap[folderPath].count++;
                    }
                }

                let tDur = 0, tCount = 0;
                Object.values(folderMap).forEach(f => { tDur += f.totalDuration; tCount += f.count; });

                let aDur = 0, aCount = 0;
                Object.values(allMp4Map).forEach(f => { aDur += f.totalDuration; aCount += f.count; });

                let mDur = 0, mCount = 0;
                Object.values(mcapMap).forEach(f => { mDur += f.totalDuration; mCount += f.count; });

                const now = new Date();
                const timestampStr = now.toLocaleDateString('id-ID') + ' ' + now.toLocaleTimeString('id-ID');

                scans[driveLabel] = {
                    status: 'done',
                    folders: folderMap,
                    totalVideos: tCount,
                    totalDuration: tDur,
                    allMp4: {
                        folders: allMp4Map,
                        totalVideos: aCount,
                        totalDuration: aDur
                    },
                    mcapData: {
                        folders: mcapMap,
                        totalVideos: mCount,
                        totalDuration: mDur
                    },
                    integrity: {
                        total: files.length,
                        healthy: healthyCount,
                        corrupt: corruptCount,
                        files: integrityFiles
                    },
                    timestamp: timestampStr
                };
            }

            loading.classList.remove('show');
            selectedScannerDrive = activeDrives[0] || null;

            // Otomatis pilih tab yang ada isinya saat selesai scan
            const firstScan = selectedScannerDrive ? scans[selectedScannerDrive] : null;
            if (firstScan) {
                if ((firstScan.mcapData?.totalVideos || 0) > 0) scannerTab = 'mcap';
                else if ((firstScan.totalVideos || 0) > 0) scannerTab = 'recording';
                else if ((firstScan.allMp4?.totalVideos || 0) > 0) scannerTab = 'allmp4';
                else if ((firstScan.integrity?.corrupt || 0) > 0) scannerTab = 'integrity';

                document.querySelectorAll('.tab-btn').forEach(b => {
                    b.classList.toggle('active', b.dataset.tab === scannerTab);
                });
            }

            saveScanToHistory();
            renderResultsView();
            showToast(`✅ Berhasil memindai ${activeDrives.length} drive!`, 'success');
            sendScanDataToUsbMatrix(activeDrives);
        }

        async function sendScanDataToUsbMatrix(driveLabels) {
            const USB_MATRIX_API = 'https://pcuploader.bromn.biz.id/api/usb-matrix';
            const payload = [];
            const seenPaths = new Set();

            const extractLogicalDate = (item, folderPath) => {
                const pathMatch = (item.path || folderPath || '').match(/\b(\d{4}-\d{2}-\d{2})\b/);
                if (pathMatch) return pathMatch[1];
                if (item.started_epoch_ms) {
                    return new Date(item.started_epoch_ms).toISOString().slice(0, 10);
                }
                if (item.lastModified) {
                    return new Date(item.lastModified).toISOString().slice(0, 10);
                }
                return new Date().toISOString().slice(0, 10);
            };

            for (const driveLabel of driveLabels) {
                const scan = scans[driveLabel];
                if (!scan) continue;

                const folderGroups = [
                    scan.allMp4?.folders || {},
                    scan.mcapData?.folders || {},
                    scan.folders || {}
                ];

                for (const group of folderGroups) {
                    for (const [folderPath, folderData] of Object.entries(group)) {
                        for (const item of (folderData.items || [])) {
                            const filePath = item.path || `${folderPath}/${item.name}`;
                            if (seenPaths.has(filePath)) continue;
                            seenPaths.add(filePath);

                            const cameraId = item.hostname || getDeviceNameForDrive(driveLabel) || driveLabel;
                            payload.push({
                                camera_id: cameraId,
                                logical_date: extractLogicalDate(item, folderPath),
                                duration_seconds: Math.round(item.duration || 0),
                                folder_path: folderPath,
                                file_path: filePath,
                                file_type: getFileExt(item.name),
                                is_complete: Boolean(item.complete)
                            });
                        }
                    }
                }
            }

            if (payload.length === 0) return;

            try {
                const res = await fetch(USB_MATRIX_API, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                if (!res.ok) {
                    throw new Error(`HTTP ${res.status}`);
                }
                showToast(`📡 ${payload.length} data scan terkirim ke USB Matrix API`, 'success');
            } catch (err) {
                console.warn('Gagal mengirim ke USB Matrix API:', err);
                showToast(`⚠️ Gagal kirim ke USB Matrix API: ${err.message}`, 'warning');
            }
        }

        // ==================== INTEGRITY CHECK ====================
        async function checkFileIntegrity(file, path) {
            const ext = getFileExt(file.name);
            const sig = FILE_SIGNATURES[ext];
            const result = {
                name: file.name,
                path: path,
                size: file.size,
                ext: ext,
                type: sig ? sig.name : (ext ? ext.toUpperCase() + ' File' : 'File'),
                status: 'healthy',
                reason: '',
                lastModified: file.lastModified
            };

            if (file.size === 0) {
                result.status = 'corrupt';
                result.reason = 'File kosong (0 bytes)';
                return result;
            }

            const minSizes = { jpg: 100, jpeg: 100, png: 67, mp4: 1000, mov: 1000, mp3: 100, pdf: 67, zip: 22, mcap: 64, 'mcap.enc': 64, enc: 64, json: 2 };
            if (minSizes[ext] && file.size < minSizes[ext]) {
                result.status = 'corrupt';
                result.reason = `Ukuran terlalu kecil (${formatSize(file.size)})`;
                return result;
            }

            if (sig) {
                try {
                    const headerBlob = file.slice(0, Math.min(file.size, 64));
                    const headerBuf = await headerBlob.arrayBuffer();
                    const header = new Uint8Array(headerBuf);

                    if (sig.checkFn) {
                        if (!sig.checkFn(header)) {
                            result.status = 'corrupt';
                            result.reason = 'Header format tidak valid';
                            return result;
                        }
                    } else if (sig.magic) {
                        let match = true;
                        for (let i = 0; i < sig.magic.length; i++) {
                            if (header[i] !== sig.magic[i]) { match = false; break; }
                        }
                        if (!match) {
                            result.status = 'corrupt';
                            result.reason = 'Magic bytes tidak sesuai format';
                            return result;
                        }
                    }
                } catch (e) {
                    result.status = 'corrupt';
                    result.reason = 'Gagal membaca file: ' + e.message;
                    return result;
                }
            }
            return result;
        }

        function getVideoDuration(file) {
            return new Promise((resolve) => {
                const video = document.createElement('video');
                video.preload = 'metadata';
                const timeout = setTimeout(() => {
                    URL.revokeObjectURL(video.src);
                    resolve(0);
                }, 5000);
                video.onloadedmetadata = () => {
                    clearTimeout(timeout);
                    URL.revokeObjectURL(video.src);
                    resolve(isFinite(video.duration) ? video.duration : 0);
                };
                video.onerror = () => {
                    clearTimeout(timeout);
                    URL.revokeObjectURL(video.src);
                    resolve(0);
                };
                video.src = URL.createObjectURL(file);
            });
        }

        // ==================== TIME FILTER CALCULATION ====================
        function getRecordingTimeFilteredData(driveData) {
            if (!driveData || !driveData.folders) return { folders: {}, totalVideos: 0, totalDuration: 0 };
            const startVal = document.getElementById('startTimeFilter').value || "09:00";
            const endVal = document.getElementById('endTimeFilter').value || "13:00";
            const [startH, startM] = startVal.split(':').map(Number);
            const [endH, endM] = endVal.split(':').map(Number);
            const startMin = startH * 60 + startM;
            const endMin = endH * 60 + endM;

            const filteredFolders = {};
            let totalVideos = 0;
            let totalDuration = 0;

            for (const [folderPath, folderData] of Object.entries(driveData.folders)) {
                const matchedItems = (folderData.items || []).filter(item => {
                    if (!item.lastModified) return false;
                    const d = new Date(item.lastModified);
                    const itemMin = d.getHours() * 60 + d.getMinutes();
                    return itemMin >= startMin && itemMin <= endMin;
                });

                if (matchedItems.length > 0) {
                    let folderDur = 0;
                    matchedItems.forEach(it => folderDur += (it.duration || 0));
                    filteredFolders[folderPath] = {
                        items: matchedItems,
                        totalDuration: folderDur,
                        count: matchedItems.length
                    };
                    totalVideos += matchedItems.length;
                    totalDuration += folderDur;
                }
            }

            return { folders: filteredFolders, totalVideos, totalDuration };
        }

        function getTabReportData(type, driveData) {
            if (!driveData) return { folders: {}, totalVideos: 0, totalDuration: 0 };
            if (type === 'mcap') return driveData.mcapData || { folders: {}, totalVideos: 0, totalDuration: 0 };
            if (type === 'recording9to13') return getRecordingTimeFilteredData(driveData);
            if (type === 'allmp4') return driveData.allMp4 || { folders: {}, totalVideos: 0, totalDuration: 0 };
            return driveData;
        }

        function getAutoDetectReportData(driveData) {
            if (!driveData) return { type: 'none', reportData: null };
            if (driveData.mcapData && driveData.mcapData.totalVideos > 0 && Object.keys(driveData.mcapData.folders || {}).length > 0) {
                return { type: 'mcap', reportData: driveData.mcapData };
            }
            if (driveData.folders && driveData.totalVideos > 0 && Object.keys(driveData.folders || {}).length > 0) {
                return { type: 'recording', reportData: driveData };
            }
            if (driveData.allMp4 && driveData.allMp4.totalVideos > 0 && Object.keys(driveData.allMp4.folders || {}).length > 0) {
                return { type: 'recording', reportData: driveData.allMp4 };
            }
            return { type: 'none', reportData: null };
        }

        // ==================== UI RENDERING ====================
        function renderResultsView() {
            results.classList.add('show');
            renderDrivePills();
            renderTabContent();
        }

        function renderDrivePills() {
            const container = document.getElementById('drivePillsContainer');
            if (activeDrives.length <= 1) {
                document.getElementById('driveSelectorBar').style.display = 'flex';
                container.innerHTML = activeDrives.map(driveLabel => {
                    const biz = getBusinessNameForDrive(driveLabel);
                    const title = biz ? `${biz} (${driveLabel})` : driveLabel;
                    return `<span class="drive-pill active"><span>💾</span><span>${title}</span></span>`;
                }).join('');
                return;
            }
            document.getElementById('driveSelectorBar').style.display = 'flex';
            container.innerHTML = activeDrives.map(driveLabel => {
                const isActive = driveLabel === selectedScannerDrive;
                const biz = getBusinessNameForDrive(driveLabel);
                const title = biz ? `${biz} (${driveLabel})` : driveLabel;
                return `
                <button class="drive-pill ${isActive ? 'active' : ''}" onclick="switchDrive('${driveLabel}')">
                    <span>💾</span>
                    <span>${title}</span>
                </button>`;
            }).join('');
        }

        function switchDrive(driveLabel) {
            selectedScannerDrive = driveLabel;
            saveScanToHistory();
            renderResultsView();
        }

        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                scannerTab = btn.dataset.tab;
                renderTabContent();
            });
        });

        document.getElementById('startTimeFilter').addEventListener('change', renderTabContent);
        document.getElementById('endTimeFilter').addEventListener('change', renderTabContent);

        function renderTabContent() {
            const driveData = selectedScannerDrive ? scans[selectedScannerDrive] : null;
            const timeFilterCard = document.getElementById('timeFilterCard');
            const tabContentFolders = document.getElementById('tabContentFolders');
            const tabContentIntegrity = document.getElementById('tabContentIntegrity');
            const tabContentHistory = document.getElementById('tabContentHistory');
            const statsGrid = document.getElementById('statsGrid');
            const btnCopyCorrupt = document.getElementById('btnCopyCorrupt');
            const btnExportCorruptCsv = document.getElementById('btnExportCorruptCsv');
            const btnCopyCurrentDrive = document.getElementById('btnCopyCurrentDrive');
            const btnCopyAllDrives = document.getElementById('btnCopyAllDrives');
            const btnCopyHoursCurrent = document.getElementById('btnCopyHoursCurrent');
            const btnCopyHoursAll = document.getElementById('btnCopyHoursAll');

            if (!driveData) return;

            document.getElementById('tabMcapBadge').textContent = driveData.mcapData?.totalVideos || 0;
            document.getElementById('tabRecordingBadge').textContent = driveData.totalVideos || 0;
            document.getElementById('tabRecording9to13Badge').textContent = getRecordingTimeFilteredData(driveData).totalVideos || 0;
            document.getElementById('tabAllMp4Badge').textContent = driveData.allMp4?.totalVideos || 0;
            document.getElementById('tabIntegrityBadge').textContent = driveData.integrity?.corrupt || 0;
            const historyList = JSON.parse(localStorage.getItem('sdcard_suite_history') || '[]');
            const historyBadge = document.getElementById('tabHistoryBadge');
            if (historyBadge) historyBadge.textContent = historyList.length;
            document.getElementById('scanTimestampInfo').textContent = `Scan selesai: ${driveData.timestamp || '-'}`;

            if (tabContentHistory) tabContentHistory.style.display = 'none';

            if (scannerTab === 'history') {
                timeFilterCard.style.display = 'none';
                tabContentFolders.style.display = 'none';
                tabContentIntegrity.style.display = 'none';
                if (tabContentHistory) tabContentHistory.style.display = 'block';
                btnCopyCorrupt.style.display = 'none';
                btnExportCorruptCsv.style.display = 'none';
                btnCopyCurrentDrive.style.display = 'none';
                btnCopyAllDrives.style.display = 'none';
                btnCopyHoursCurrent.style.display = 'none';
                btnCopyHoursAll.style.display = 'none';
                statsGrid.innerHTML = '';
                renderHistoryTab();
                return;
            }

            if (scannerTab === 'integrity') {
                timeFilterCard.style.display = 'none';
                tabContentFolders.style.display = 'none';
                tabContentIntegrity.style.display = 'block';
                btnCopyCorrupt.style.display = 'inline-flex';
                btnExportCorruptCsv.style.display = 'inline-flex';
                btnCopyCurrentDrive.style.display = 'none';
                btnCopyAllDrives.style.display = 'none';
                btnCopyHoursCurrent.style.display = 'none';
                btnCopyHoursAll.style.display = 'none';

                statsGrid.innerHTML = `
                    <div class="mini-card">
                        <div class="card-label">TOTAL FILE</div>
                        <div class="card-value">${driveData.integrity?.total || 0}</div>
                        <div class="card-sub">file diperiksa</div>
                    </div>
                    <div class="mini-card">
                        <div class="card-label">FILE SEHAT</div>
                        <div class="card-value" style="color:var(--success);">${driveData.integrity?.healthy || 0}</div>
                        <div class="card-sub">file valid</div>
                    </div>
                    <div class="mini-card ${driveData.integrity?.corrupt > 0 ? 'danger' : ''}">
                        <div class="card-label" style="${driveData.integrity?.corrupt > 0 ? 'color:#ef4444;' : ''}">FILE CORRUPT</div>
                        <div class="card-value" style="${driveData.integrity?.corrupt > 0 ? 'color:#ef4444;' : ''}">${driveData.integrity?.corrupt || 0}</div>
                        <div class="card-sub">file bermasalah</div>
                    </div>
                    <div class="mini-card ${driveData.integrity?.corrupt > 0 ? 'danger' : ''}">
                        <div class="card-label">TINGKAT CORRUPT</div>
                        <div class="card-value">${driveData.integrity?.total > 0 ? ((driveData.integrity.corrupt / driveData.integrity.total) * 100).toFixed(1) + '%' : '0%'}</div>
                        <div class="card-sub">dari total file</div>
                    </div>
                `;

                renderIntegrityFiles();
                return;
            }

            tabContentIntegrity.style.display = 'none';
            tabContentFolders.style.display = 'flex';
            btnCopyCorrupt.style.display = 'none';
            btnExportCorruptCsv.style.display = 'none';
            const hasMultipleDrives = activeDrives.length > 1;
            btnCopyCurrentDrive.style.display = hasMultipleDrives ? 'none' : 'inline-flex';
            btnCopyAllDrives.style.display = hasMultipleDrives ? 'inline-flex' : 'none';
            btnCopyHoursCurrent.style.display = hasMultipleDrives ? 'none' : 'inline-flex';
            btnCopyHoursAll.style.display = hasMultipleDrives ? 'inline-flex' : 'none';

            timeFilterCard.style.display = scannerTab === 'recording9to13' ? 'flex' : 'none';

            const activeReportData = getTabReportData(scannerTab, driveData);
            const folderCount = Object.keys(activeReportData.folders || {}).length;

            statsGrid.innerHTML = `
                <div class="mini-card">
                    <div class="card-label">TOTAL RECORDING / VIDEO</div>
                    <div class="card-value" style="color:var(--cyan);">${activeReportData.totalVideos || 0}</div>
                    <div class="card-sub">file ditemukan</div>
                </div>
                <div class="mini-card">
                    <div class="card-label">TOTAL DURASI</div>
                    <div class="card-value">${formatDurationDec(activeReportData.totalDuration || 0)}</div>
                    <div class="card-sub">${formatFileDuration(activeReportData.totalDuration || 0)}</div>
                </div>
                <div class="mini-card">
                    <div class="card-label">TOTAL FOLDER</div>
                    <div class="card-value" style="color:var(--purple);">${folderCount}</div>
                    <div class="card-sub">folder berisi file</div>
                </div>
                <div class="mini-card">
                    <div class="card-label">RATA-RATA PER FOLDER</div>
                    <div class="card-value" style="color:var(--success);">${folderCount > 0 ? (activeReportData.totalVideos / folderCount).toFixed(1) : '0'}</div>
                    <div class="card-sub">file per folder</div>
                </div>
            `;

            renderFolderList(activeReportData.folders || {});
        }

        function renderFolderList(foldersMap) {
            const container = document.getElementById('tabContentFolders');
            const keys = Object.keys(foldersMap).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

            if (keys.length === 0) {
                container.innerHTML = `
                    <div style="text-align:center; color:var(--text-muted); padding:32px; font-style:italic; font-size:0.85rem;">
                        Tidak ada recording / video ditemukan di tab ini
                    </div>`;
                return;
            }

            container.innerHTML = keys.map((folderPath, fIdx) => {
                const folder = foldersMap[folderPath];
                const isExpanded = expandedFolders[folderPath] !== false;
                const uid = `f_${fIdx}`;

                const listRows = (folder.items || []).map((file, iIdx) => {
                    const rowId = `v_${fIdx}_${iIdx}`;
                    videoFileMap[rowId] = file;
                    const isMcapFile = file.name.toLowerCase().endsWith('.mcap') || file.name.toLowerCase().endsWith('.mcap.enc');
                    const sidecarTag = isMcapFile ? (file.sidecarMeta ? '<span style="font-size:0.7rem; color:#34d399; background:rgba(52,211,153,0.12); padding:2px 6px; border-radius:4px;">JSON OK</span>' : '<span style="font-size:0.7rem; color:#fbbf24; background:rgba(251,191,36,0.12); padding:2px 6px; border-radius:4px;">Est.</span>') : '';
                    return `
                    <div class="video-row" onclick="playLocalVideo('${rowId}', '${file.name.replace(/'/g, "\\'")}')">
                        <div style="display:flex; align-items:center; gap:8px; min-width:0;">
                            <span>${isMcapFile ? '📦' : '🎥'}</span>
                            <span style="font-family:monospace; text-overflow:ellipsis; overflow:hidden; white-space:nowrap; max-width:420px;">
                                ${file.name}
                            </span>
                            ${sidecarTag}
                        </div>
                        <div style="display:flex; align-items:center; gap:15px;">
                            <span style="font-size:0.75rem; color:var(--text-muted);">${formatSize(file.size)}</span>
                            <span style="font-size:0.75rem; color:var(--text-muted);">${new Date(file.lastModified).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span>
                            <span style="font-weight:bold; color:var(--accent-primary);">${formatFileDuration(file.duration)}</span>
                        </div>
                    </div>`;
                }).join('');

                return `
                <div class="folder-item ${isExpanded ? 'open' : ''}" id="folder_item_${uid}">
                    <div class="folder-header" onclick="toggleFolder('${folderPath.replace(/'/g, "\\'")}', '${uid}')">
                        <div style="display:flex; align-items:center; gap:10px;">
                            <span style="font-size:1.1rem;">📁</span>
                            <div>
                                <div style="font-weight:bold; font-size:0.85rem; color:#fff;">${folderPath}</div>
                                <div style="font-size:0.75rem; color:var(--text-muted);">${folder.count} file | ${formatFileDuration(folder.totalDuration)}</div>
                            </div>
                        </div>
                        <div style="display:flex; align-items:center; gap:12px;">
                            <span style="font-weight:bold; color:var(--accent-primary); font-size:0.85rem;">${formatDurationDec(folder.totalDuration)}</span>
                            <span class="folder-toggle">▼</span>
                        </div>
                    </div>
                    <div class="folder-details">
                        ${listRows}
                    </div>
                </div>`;
            }).join('');
        }

        function toggleFolder(folderPath, uid) {
            const current = expandedFolders[folderPath] !== false;
            expandedFolders[folderPath] = !current;
            const item = document.getElementById(`folder_item_${uid}`);
            if (item) item.classList.toggle('open');
        }

        document.querySelectorAll('.filter-integrity-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.filter-integrity-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                integrityFilter = btn.dataset.filter;
                renderIntegrityFiles();
            });
        });

        function renderIntegrityFiles() {
            const driveData = selectedScannerDrive ? scans[selectedScannerDrive] : null;
            if (!driveData || !driveData.integrity) return;

            document.getElementById('countIntegAll').textContent = driveData.integrity.total || 0;
            document.getElementById('countIntegHealthy').textContent = driveData.integrity.healthy || 0;
            document.getElementById('countIntegCorrupt').textContent = driveData.integrity.corrupt || 0;

            let fList = driveData.integrity.files || [];
            if (integrityFilter === 'healthy') fList = fList.filter(f => f.status === 'healthy');
            if (integrityFilter === 'corrupt') fList = fList.filter(f => f.status === 'corrupt');

            const container = document.getElementById('integrityFileList');
            if (fList.length === 0) {
                container.innerHTML = `<div style="text-align:center; color:var(--text-muted); padding:24px; font-style:italic;">Tidak ada file untuk ditampilkan</div>`;
                return;
            }

            container.innerHTML = fList.map(f => `
                <div class="file-item ${f.status}">
                    <div style="min-width:0; flex:1;">
                        <div style="font-weight:bold; font-size:0.8rem; color:#fff; word-break:break-all;">${f.name}</div>
                        <div style="font-size:0.7rem; color:var(--text-muted); font-family:monospace; word-break:break-all; margin-top:2px;">${f.path}</div>
                        <div style="display:flex; gap:10px; font-size:0.7rem; color:var(--text-secondary); margin-top:4px;">
                            <span>📏 ${formatSize(f.size)}</span>
                            <span>📋 ${f.type}</span>
                            ${f.status === 'corrupt' ? `<span style="color:#ef4444; font-weight:bold;">⚠️ ${f.reason}</span>` : ''}
                        </div>
                    </div>
                    <span class="file-status-badge ${f.status}">${f.status === 'corrupt' ? '❌ Corrupt' : '✅ Sehat'}</span>
                </div>
            `).join('');
        }

        function playLocalVideo(rowId, name) {
            const item = videoFileMap[rowId];
            if (!item) return;
            const modal = document.getElementById('videoModalOverlay');
            const player = document.getElementById('videoModalPlayer');
            const videoContainer = document.getElementById('videoContainer');
            const mcapInfoContainer = document.getElementById('mcapInfoContainer');
            const title = document.getElementById('videoModalTitle');

            const isMcap = item.name.toLowerCase().endsWith('.mcap') || item.name.toLowerCase().endsWith('.mcap.enc');

            if (isMcap) {
                player.pause();
                if (player.src) { URL.revokeObjectURL(player.src); player.src = ''; }
                videoContainer.style.display = 'none';
                mcapInfoContainer.style.display = 'block';
                title.innerHTML = `📦 Detail Rekaman MCAP: <span style="color:#fff;">${item.name}</span>`;
                renderMcapModalContent(item);
            } else {
                videoContainer.style.display = 'flex';
                mcapInfoContainer.style.display = 'none';
                title.innerHTML = `📺 Play Video: <span style="color:#fff;">${name}</span>`;
                if (player.src) URL.revokeObjectURL(player.src);
                player.src = URL.createObjectURL(item.file || item);
            }
            modal.classList.add('show');
        }

        function renderMcapModalContent(item) {
            const container = document.getElementById('mcapInfoContainer');
            const isEnc = item.name.toLowerCase().endsWith('.mcap.enc');
            const dateStr = item.started_epoch_ms ? new Date(Number(item.started_epoch_ms)).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) + ' WIB' : (item.lastModified ? new Date(item.lastModified).toLocaleString('id-ID') : '-');
            const durationFmt = `${formatFileDuration(item.duration)} (${(item.duration / 3600).toFixed(2)})`;
            const sidecarStatus = item.sidecarMeta ? `✅ Terhubung (${item.recording_id || 'OK'})` : `⚠️ Estimasi (Sidecar JSON tidak ditemukan)`;

            container.innerHTML = `
                <div style="background: rgba(99,102,241,0.08); border: 1px solid rgba(99,102,241,0.25); border-radius: 12px; padding: 18px; margin-bottom: 16px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; flex-wrap:wrap; gap:8px;">
                        <span style="font-weight:bold; font-size:1.1rem; color:var(--cyan);">
                            ${isEnc ? '🔒 Foxglove Encrypted MCAP' : '📦 Foxglove MCAP Container'}
                        </span>
                        <span class="file-status-badge ${item.status || 'healthy'}" style="font-size:0.8rem;">
                            ${item.status === 'corrupt' ? '❌ ' + (item.reason || 'Corrupt') : (item.complete ? '✅ Complete (Utuh)' : '⚠️ Incomplete')}
                        </span>
                    </div>
                    <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap:12px; font-size:0.85rem;">
                        <div><span style="color:var(--text-muted);">Nama File:</span> <div style="font-weight:600; word-break:break-all;">${item.name}</div></div>
                        <div><span style="color:var(--text-muted);">Device / Hostname:</span> <div style="font-weight:600; color:var(--accent-secondary);">${item.hostname || '-'}</div></div>
                        <div><span style="color:var(--text-muted);">Total Durasi:</span> <div style="font-weight:700; color:var(--success); font-size:1rem;">${durationFmt}</div></div>
                        <div><span style="color:var(--text-muted);">Ukuran File:</span> <div style="font-weight:600;">${formatSize(item.size)}</div></div>
                        <div><span style="color:var(--text-muted);">Waktu Mulai:</span> <div style="font-weight:600;">${dateStr}</div></div>
                        <div><span style="color:var(--text-muted);">Metadata Sidecar:</span> <div style="font-weight:600; color:var(--purple);">${sidecarStatus}</div></div>
                    </div>
                </div>
                <div style="background: rgba(0,0,0,0.3); border-radius: 8px; padding: 12px 16px; font-size:0.8rem; color:var(--text-secondary); line-height:1.5;">
                    💡 <b>Catatan Pemutaran:</b> Format <code>.mcap</code> / <code>.mcap.enc</code> adalah binary ROS2 container (rekaman multi-sensor Foxglove) yang tidak dapat diputar langsung di tag HTML5 Video browser. Gunakan aplikasi <b>Foxglove Studio</b> atau dekripsi terlebih dahulu menggunakan <b>BQ Decryptor Tool</b> untuk melihat video stream.
                </div>
            `;
        }

        function closeVideoModal(e) {
            if (e && e.target !== document.getElementById('videoModalOverlay') && e.type !== 'click') return;
            const modal = document.getElementById('videoModalOverlay');
            const player = document.getElementById('videoModalPlayer');
            player.pause();
            if (player.src) { URL.revokeObjectURL(player.src); player.src = ''; }
            modal.classList.remove('show');
        }

        // ==================== COPY LAPORAN & HOURS FUNCTIONS ====================
        document.getElementById('btnCopyCurrentDrive').addEventListener('click', () => {
            if (!selectedScannerDrive) return;
            copySdCardSummaryReport([selectedScannerDrive]);
        });

        document.getElementById('btnCopyAllDrives').addEventListener('click', () => {
            copySdCardSummaryReport(activeDrives);
        });

        document.getElementById('btnCopyHoursCurrent').addEventListener('click', () => {
            if (!selectedScannerDrive) return;
            copyHoursSheetReport([selectedScannerDrive]);
        });

        document.getElementById('btnCopyHoursAll').addEventListener('click', () => {
            copyHoursSheetReport(activeDrives);
        });

        document.getElementById('btnCopyCorrupt').addEventListener('click', () => {
            if (!selectedScannerDrive) return;
            copyCorruptReport(scans[selectedScannerDrive]);
        });

        document.getElementById('btnExportCorruptCsv').addEventListener('click', () => {
            if (!selectedScannerDrive) return;
            exportCorruptCsv(scans[selectedScannerDrive]);
        });

        function formatJakartaDateISO(epochMs) {
            const d = new Date(Number(epochMs) + 7 * 3600 * 1000);
            if (isNaN(d.getTime())) return '';
            return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
        }

        function formatUTCDateISO(epochMs) {
            const d = new Date(Number(epochMs));
            if (isNaN(d.getTime())) return '';
            return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
        }

        function formatUTCTimeHMS(epochMs) {
            const d = new Date(Number(epochMs));
            if (isNaN(d.getTime())) return '';
            return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}:${String(d.getUTCSeconds()).padStart(2, '0')}`;
        }

        function formatHoursHM(totalSec) {
            const sec = Math.max(0, Math.round(totalSec || 0));
            const h = Math.floor(sec / 3600);
            const m = Math.floor((sec % 3600) / 60);
            return `${h}h ${String(m).padStart(2, '0')}m`;
        }

        // Format 1: Copy Laporan -> Sheet SD Card
        // Kolom: Business Name | WRISTCAM | MULTICAM / MONDK360 | Total SD Card | Status
        function copySdCardSummaryReport(driveLabelsList) {
            if (!driveLabelsList || driveLabelsList.length === 0) {
                showToast('Tidak ada data drive untuk disalin', 'error');
                return;
            }

            const bizSummary = {};

            for (const label of driveLabelsList) {
                const driveData = scans[label];
                if (!driveData || driveData.status !== 'done') continue;

                const bizName = getBusinessNameForDrive(label) || label || 'Unknown';
                const driveType = getDriveTypeForDrive(label);

                if (!bizSummary[bizName]) {
                    bizSummary[bizName] = {
                        businessName: bizName,
                        wristcamCount: 0,
                        multicamCount: 0
                    };
                }

                if (driveType === 'Wristcam(L)' || driveType === 'Wristcam(R)') {
                    bizSummary[bizName].wristcamCount += 1;
                } else {
                    bizSummary[bizName].multicamCount += 1;
                }
            }

            const rows = Object.values(bizSummary)
                .sort((a, b) => a.businessName.localeCompare(b.businessName))
                .map(item => {
                    const totalSd = item.wristcamCount + item.multicamCount;
                    return [
                        item.businessName,
                        item.wristcamCount,
                        item.multicamCount,
                        totalSd,
                        'Done'
                    ].join('\t');
                });

            if (rows.length === 0) {
                showToast('Tidak ada data laporan untuk disalin', 'error');
                return;
            }

            const titleLabel = driveLabelsList.length > 1
                ? '📋 Hasil Copy Laporan SD Card (SEMUA Drive):'
                : '📋 Hasil Copy Laporan SD Card:';

            copyToClipboard(rows.join('\n'), titleLabel).then(() => {
                showToast(`Laporan SD Card (${rows.length} baris) berhasil disalin!`, 'success');
            }).catch(() => showToast('Gagal menyalin laporan', 'error'));
        }

        // Format 2: Copy Hours -> Sheet Hours
        // Kolom: Business Name | Upload Date | CM Name | Start Recording Date | Start Time | End Recording Date | End Time | Videos | Hours | Hours Formatted
        function copyHoursSheetReport(driveLabelsList) {
            if (!driveLabelsList || driveLabelsList.length === 0) {
                showToast('Tidak ada data drive untuk disalin', 'error');
                return;
            }

            const nowMs = Date.now();
            const uploadDateStr = formatJakartaDateISO(nowMs);
            const allRows = [];

            for (const label of driveLabelsList) {
                const driveData = scans[label];
                if (!driveData || driveData.status !== 'done') continue;

                let reportData = getTabReportData(scannerTab, driveData);
                if (!reportData || !reportData.folders || Object.keys(reportData.folders).length === 0) {
                    const auto = getAutoDetectReportData(driveData);
                    if (auto.reportData) reportData = auto.reportData;
                }

                if (!reportData || !reportData.folders || Object.keys(reportData.folders).length === 0) {
                    continue;
                }

                const bizName = getBusinessNameForDrive(label) || label || 'Unknown';
                const manualDevName = getDeviceNameForDrive(label);
                const devMap = {};

                for (const [folder, folderData] of Object.entries(reportData.folders)) {
                    for (const v of (folderData.items || [])) {
                        const extracted = extractDeviceInfoAndDate(v, folder, uploadDateStr);
                        const cmName = (extracted.dName && extracted.dName !== 'Unknown')
                            ? extracted.dName
                            : (manualDevName || 'Unknown');

                        // Determine start and end timestamps (in ms)
                        const durSec = Number(v.duration) || 0;
                        let startMs = null;
                        let endMs = null;

                        if (v.started_epoch_ms && !isNaN(v.started_epoch_ms) && Number(v.started_epoch_ms) > 0) {
                            startMs = Number(v.started_epoch_ms) > 1e11 ? Number(v.started_epoch_ms) : Number(v.started_epoch_ms) * 1000;
                            endMs = startMs + (durSec * 1000);
                        } else if (v.lastModified && Number(v.lastModified) > 0) {
                            endMs = Number(v.lastModified) > 1e11 ? Number(v.lastModified) : Number(v.lastModified) * 1000;
                            startMs = endMs - (durSec * 1000);
                        } else {
                            startMs = nowMs;
                            endMs = nowMs + (durSec * 1000);
                        }

                        const startRecDate = formatUTCDateISO(startMs) || extracted.dDate || uploadDateStr;
                        const groupKey = `${bizName}|${folder}|${cmName}|${startRecDate}`;

                        if (!devMap[groupKey]) {
                            devMap[groupKey] = {
                                businessName: bizName,
                                uploadDate: uploadDateStr,
                                cmName: cmName,
                                minStartMs: startMs,
                                maxEndMs: endMs,
                                videos: 0,
                                totalDurSec: 0
                            };
                        } else {
                            if (startMs < devMap[groupKey].minStartMs) devMap[groupKey].minStartMs = startMs;
                            if (endMs > devMap[groupKey].maxEndMs) devMap[groupKey].maxEndMs = endMs;
                        }

                        devMap[groupKey].videos += 1;
                        devMap[groupKey].totalDurSec += durSec;
                    }
                }

                for (const key of Object.keys(devMap).sort()) {
                    const g = devMap[key];
                    const startRecDate = formatUTCDateISO(g.minStartMs);
                    const startTime = formatUTCTimeHMS(g.minStartMs);
                    const endRecDate = formatUTCDateISO(g.maxEndMs);
                    const endTime = formatUTCTimeHMS(g.maxEndMs);
                    const hoursDec = (g.totalDurSec / 3600).toFixed(2).replace('.', ',');
                    const hoursFmt = formatHoursHM(g.totalDurSec);

                    allRows.push([
                        g.businessName,
                        g.uploadDate,
                        g.cmName,
                        startRecDate,
                        startTime,
                        endRecDate,
                        endTime,
                        g.videos,
                        hoursDec,
                        hoursFmt
                    ].join('\t'));
                }
            }

            if (allRows.length === 0) {
                showToast('Tidak ada data durasi/video untuk disalin', 'error');
                return;
            }

            const titleLabel = driveLabelsList.length > 1
                ? '⏱️ Hasil Copy Hours (SEMUA Drive):'
                : '⏱️ Hasil Copy Hours:';

            copyToClipboard(allRows.join('\n'), titleLabel).then(() => {
                showToast(`Copy Hours (${allRows.length} baris) berhasil disalin!`, 'success');
            }).catch(() => showToast('Gagal menyalin Copy Hours', 'error'));
        }

        function copyCorruptReport(driveData) {
            if (!driveData || !driveData.integrity || !driveData.integrity.files) return;
            const bad = driveData.integrity.files.filter(f => f.status === 'corrupt');
            if (!bad.length) {
                showToast('Tidak ada file corrupt untuk disalin', 'info');
                return;
            }
            const text = bad.map((f, i) => `${i + 1}. ${f.path}
   Alasan: ${f.reason}`).join('\n\n');
            copyToClipboard(`=== FILE CORRUPT ===\nTotal: ${bad.length}\n\n${text}`, '📋 Daftar File Corrupt:').then(() => {
                showToast('Daftar file corrupt berhasil disalin!', 'success');
            }).catch(() => showToast('Gagal menyalin daftar corrupt', 'error'));
        }

        function exportCorruptCsv(driveData) {
            if (!driveData || !driveData.integrity || !driveData.integrity.files) return;
            const lines = ['Status,Nama File,Path,Ukuran,Tipe,Alasan,Tanggal Dimodifikasi'];
            driveData.integrity.files.forEach(f => {
                const dateStr = new Date(f.lastModified).toLocaleDateString('id-ID') + ' ' + new Date(f.lastModified).toLocaleTimeString('id-ID');
                lines.push([f.status, `"${f.name}"`, `"${f.path}"`, formatSize(f.size), f.type, `"${f.reason}"`, `"${dateStr}"`].join(','));
            });

            const b = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(b);
            a.download = `corrupt_report_${selectedScannerDrive || 'sdcard'}.csv`;
            a.click();
            showToast('Laporan CSV berhasil di-download!', 'success');
        }

        function backToQueue() {
            const resEl = document.getElementById('results');
            const upEl = document.getElementById('uploadZone');
            const topEl = document.getElementById('topFilterSection');
            if (resEl) resEl.classList.remove('show');
            if (upEl) upEl.style.display = 'block';
            if (topEl) topEl.style.display = 'flex';
            renderDriveQueue();
        }

        function doReset() {
            results.classList.remove('show');
            document.getElementById('clipboardPreviewBox').classList.remove('show');
            uploadZone.style.display = '';
            document.getElementById('topFilterSection').style.display = 'flex';
            multiDriveInput.value = '';
            progressBar.style.width = '0%';
            driveHandles = [];
            scans = {};
            activeDrives = [];
            renderDriveQueue();
        }

        async function syncToDashboard() {
            const btn = document.getElementById('btnSyncDashboard');
            if (btn && btn.disabled) return;
            const originalHtml = btn ? btn.innerHTML : '';

            try {
                const apiUrl = window.__API_URL__;
                if (!apiUrl) {
                    showToast("VITE_API_URL belum diatur di .env", "error");
                    return;
                }

                const hoursRows = [];
                const summaryRows = [];

                if (activeDrives.length > 0) {
                    const bizSummary = {};
                    const nowMs = Date.now();
                    const uploadDateStr = formatJakartaDateISO(nowMs);

                    for (const label of activeDrives) {
                        const driveData = scans[label];
                        if (!driveData || driveData.status !== 'done') continue;

                        const bizName = getBusinessNameForDrive(label) || label || 'Unknown';
                        const driveType = getDriveTypeForDrive(label);

                        if (!bizSummary[bizName]) {
                            bizSummary[bizName] = { businessName: bizName, wristcamCount: 0, multicamCount: 0 };
                        }
                        if (driveType === 'Wristcam(L)' || driveType === 'Wristcam(R)') {
                            bizSummary[bizName].wristcamCount += 1;
                        } else {
                            bizSummary[bizName].multicamCount += 1;
                        }

                        const reportData = getAutoDetectReportData(driveData);
                        const folderSources = [reportData.folders, driveData.mcapData?.folders, driveData.allMp4?.folders];
                        let targetFolders = {};
                        for (const src of folderSources) {
                            if (src && Object.keys(src).length > 0) {
                                targetFolders = src;
                                break;
                            }
                        }
                        for (const [folder, folderData] of Object.entries(targetFolders)) {
                            const items = folderData.items || [];
                            if (items.length === 0) continue;
                            let totalDur = 0;
                            let minStart = null;
                            let maxEnd = null;
                            let cmName = getDeviceNameForDrive(label) || folder;
                            for (const v of items) {
                                const dur = Number(v.duration) || 0;
                                totalDur += dur;
                                const ext = extractDeviceInfoAndDate(v, folder, uploadDateStr);
                                if (!getDeviceNameForDrive(label) && ext.dName) cmName = ext.dName;
                                const sMs = v.started_epoch_ms ? (Number(v.started_epoch_ms) > 1e11 ? Number(v.started_epoch_ms) : Number(v.started_epoch_ms) * 1000) : (v.lastModified || nowMs);
                                const eMs = sMs + dur * 1000;
                                if (minStart === null || sMs < minStart) minStart = sMs;
                                if (maxEnd === null || eMs > maxEnd) maxEnd = eMs;
                            }
                            const startRecDate = formatUTCDateISO(minStart) || uploadDateStr;
                            const endRecDate = formatUTCDateISO(maxEnd) || uploadDateStr;
                            hoursRows.push([
                                bizName,
                                uploadDateStr,
                                cmName,
                                startRecDate,
                                formatUTCTimeHMS(minStart),
                                endRecDate,
                                formatUTCTimeHMS(maxEnd),
                                String(items.length),
                                formatDurationDec(totalDur).replace('.', ','),
                                formatHoursHM(totalDur)
                            ]);
                        }
                    }

                    for (const item of Object.values(bizSummary).sort((a, b) => a.businessName.localeCompare(b.businessName))) {
                        const totalSd = item.wristcamCount + item.multicamCount;
                        summaryRows.push([
                            item.businessName,
                            item.wristcamCount,
                            item.multicamCount,
                            totalSd,
                            'Done'
                        ]);
                    }
                } else {
                    const history = JSON.parse(localStorage.getItem('sdcard_suite_history') || '[]');
                    const bizSummary = {};
                    for (const item of history) {
                        if (item.hoursText) {
                            for (const line of item.hoursText.split('\n')) {
                                if (line.trim()) hoursRows.push(line.split('\t'));
                            }
                        }
                        if (item.summaryText) {
                            for (const line of item.summaryText.split('\n')) {
                                if (!line.trim()) continue;
                                const cols = line.split('\t');
                                const bizName = cols[0] || 'Unknown';
                                if (!bizSummary[bizName]) {
                                    bizSummary[bizName] = { businessName: bizName, wristcamCount: 0, multicamCount: 0 };
                                }
                                bizSummary[bizName].wristcamCount += Number(cols[1]) || 0;
                                bizSummary[bizName].multicamCount += Number(cols[2]) || 0;
                            }
                        }
                    }
                    for (const item of Object.values(bizSummary).sort((a, b) => a.businessName.localeCompare(b.businessName))) {
                        const totalSd = item.wristcamCount + item.multicamCount;
                        summaryRows.push([
                            item.businessName,
                            item.wristcamCount,
                            item.multicamCount,
                            totalSd,
                            'Done'
                        ]);
                    }
                }

                if (hoursRows.length === 0 && summaryRows.length === 0) {
                    showToast("Tidak ada data untuk disinkronkan.", "warning");
                    return;
                }

                if (btn) {
                    btn.disabled = true;
                    btn.innerHTML = '<span class="btn-spinner"></span> Syncing...';
                }

                await fetch(apiUrl, {
                    method: 'POST',
                    mode: 'no-cors',
                    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                    body: JSON.stringify({
                        batches: [
                            { sheetName: 'Hours', startCol: 2, rows: hoursRows },
                            { sheetName: 'SD Card', startCol: 4, rows: summaryRows }
                        ]
                    })
                });

                showToast(`✅ Sukses! Data dikirim ke sheet Hours (B:J) & SD Card (D:H)!`, "success");
                doReset();
            } catch (err) {
                showToast(`❌ Error: ${err.message || 'Koneksi gagal'}`, "error");
            } finally {
                if (btn) {
                    btn.disabled = false;
                    btn.innerHTML = originalHtml;
                }
            }
        }

// Expose functions used by inline HTML event handlers (ES module scope)
Object.assign(window, {
    backToQueue,
    doReset,
    updateDriveItem,
    removeDrive,
    toggleDriveSelection,
    toggleAllDrivesSelection,
    switchDrive,
    toggleFolder,
    playLocalVideo,
    closeVideoModal,
    syncToDashboard,
});

// ==================== SCAN HISTORY (ANTI-DUPLICATE UPSERT) ====================
function saveScanToHistory() {
    const history = JSON.parse(localStorage.getItem('sdcard_suite_history') || '[]');
    const nowIso = formatJakartaDateISO(Date.now());

    for (const label of activeDrives) {
        const driveData = scans[label];
        if (!driveData) continue;
        const bizName = getBusinessNameForDrive(label) || label;
        const key = `${bizName}|${label}|${nowIso}`;
        const reportData = getAutoDetectReportData(driveData);

        // Build summary & hours text for this drive
        const hoursLines = [];
        const folderSources = [reportData.folders, driveData.mcapData?.folders, driveData.allMp4?.folders];
        let targetFolders = {};
        for (const src of folderSources) {
            if (src && Object.keys(src).length > 0) {
                targetFolders = src;
                break;
            }
        }
        const corruptCount = driveData.integrity?.corrupt || 0;
        const sdCardCount = Object.keys(targetFolders).length || 1;
        const dType = getDriveTypeForDrive(label);
        const isWristcam = dType === 'Wristcam(L)' || dType === 'Wristcam(R)';
        const wristcamCount = isWristcam ? sdCardCount : 0;
        const multicamCount = isWristcam ? 0 : sdCardCount;
        const statusText = 'Uploading';
        const summaryLine = `${bizName}\t${wristcamCount}\t${multicamCount}\t${sdCardCount}\t${statusText}`;
        for (const [folder, folderData] of Object.entries(targetFolders)) {
            const items = folderData.items || [];
            if (items.length === 0) continue;
            let totalDur = 0;
            let minStart = null;
            let maxEnd = null;
            let cmName = getDeviceNameForDrive(label) || folder;
            for (const v of items) {
                const dur = Number(v.duration) || 0;
                totalDur += dur;
                const ext = extractDeviceInfoAndDate(v, folder, nowIso);
                if (!getDeviceNameForDrive(label) && ext.dName) cmName = ext.dName;
                const sMs = v.started_epoch_ms ? (Number(v.started_epoch_ms) > 1e11 ? Number(v.started_epoch_ms) : Number(v.started_epoch_ms) * 1000) : (v.lastModified || Date.now());
                const eMs = sMs + dur * 1000;
                if (minStart === null || sMs < minStart) minStart = sMs;
                if (maxEnd === null || eMs > maxEnd) maxEnd = eMs;
            }
            const startRecDate = formatUTCDateISO(minStart) || nowIso;
            const endRecDate = formatUTCDateISO(maxEnd) || nowIso;
            hoursLines.push(`${bizName}\t${nowIso}\t${cmName}\t${startRecDate}\t${formatUTCTimeHMS(minStart)}\t${endRecDate}\t${formatUTCTimeHMS(maxEnd)}\t${items.length}\t${formatDurationDec(totalDur).replace('.', ',')}\t${formatHoursHM(totalDur)}`);
        }

        const entry = {
            key,
            bizName,
            driveLabel: label,
            date: nowIso,
            updatedAt: new Date().toLocaleTimeString('id-ID'),
            totalVideos: reportData.totalVideos || 0,
            totalDurationSec: reportData.totalDuration || 0,
            corruptCount: driveData.integrity?.corrupt || 0,
            summaryText: summaryLine,
            hoursText: hoursLines.join('\n'),
        };

        const existingIdx = history.findIndex(h => h.key === key);
        if (existingIdx >= 0) {
            history[existingIdx] = entry;
        } else {
            history.unshift(entry);
        }
    }

    localStorage.setItem('sdcard_suite_history', JSON.stringify(history.slice(0, 100)));
    const badge = document.getElementById('tabHistoryBadge');
    if (badge) badge.textContent = Math.min(history.length, 100);
}

function renderHistoryTab() {
    const container = document.getElementById('tabContentHistory');
    if (!container) return;
    const history = JSON.parse(localStorage.getItem('sdcard_suite_history') || '[]');

    if (history.length === 0) {
        container.innerHTML = `<div style="text-align:center; padding:40px; color:var(--text-muted);">Belum ada riwayat scan tersimpan.</div>`;
        return;
    }

    container.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; flex-wrap:wrap; gap:8px;">
            <span style="font-size:0.82rem; color:var(--text-secondary);">Menampilkan ${history.length} riwayat (otomatis update jika scan ulang di hari yang sama)</span>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
                <button class="btn btn-outline" onclick="copyAllHistorySummary()" style="padding:4px 10px; font-size:0.75rem;">📋 Copy Laporan Semua</button>
                <button class="btn btn-outline" onclick="copyAllHistoryHours()" style="padding:4px 10px; font-size:0.75rem; color:var(--cyan);">⏱️ Copy Hours Semua</button>
                <button class="btn btn-outline" onclick="clearAllHistory()" style="padding:4px 10px; font-size:0.75rem; color:#f87171;">🗑️ Hapus Semua</button>
            </div>
        </div>
        <div style="display:flex; flex-direction:column; gap:8px;">
            ${history.map((h, idx) => `
                <div class="drive-item" style="justify-content:space-between; flex-wrap:wrap; gap:10px;">
                    <div style="display:flex; flex-direction:column; gap:2px;">
                        <div style="font-weight:700; font-size:0.9rem; color:#fff;">
                            ${h.bizName} <span style="color:var(--text-muted); font-weight:400;">(${h.driveLabel})</span>
                        </div>
                        <div style="font-size:0.75rem; color:var(--text-secondary);">
                            📅 ${h.date} • 🕒 ${h.updatedAt} • 🎬 ${h.totalVideos} file • ⏱️ ${formatHoursHM(h.totalDurationSec)} • ❌ ${h.corruptCount} corrupt
                        </div>
                    </div>
                    <div style="display:flex; gap:6px; align-items:center;">
                        <button class="btn btn-outline" onclick="copyHistoryItem(${idx}, 'summary')" style="padding:4px 10px; font-size:0.75rem;">📋 Copy Laporan</button>
                        <button class="btn btn-outline" onclick="copyHistoryItem(${idx}, 'hours')" style="padding:4px 10px; font-size:0.75rem; color:var(--cyan);">⏱️ Copy Hours</button>
                        <button class="drive-remove" onclick="deleteHistoryItem(${idx})" title="Hapus">✕</button>
                    </div>
                </div>
            `).join('')}
        </div>
    `;
}

function copyHistoryItem(idx, type) {
    const history = JSON.parse(localStorage.getItem('sdcard_suite_history') || '[]');
    const item = history[idx];
    if (!item) return;
    const text = type === 'hours' ? item.hoursText : item.summaryText;
    if (!text) {
        showToast('Data kosong untuk item ini', 'warning');
        return;
    }
    copyToClipboard(text, type === 'hours' ? `Hours (${item.bizName})` : `Laporan (${item.bizName})`);
}

function deleteHistoryItem(idx) {
    const history = JSON.parse(localStorage.getItem('sdcard_suite_history') || '[]');
    history.splice(idx, 1);
    localStorage.setItem('sdcard_suite_history', JSON.stringify(history));
    const badge = document.getElementById('tabHistoryBadge');
    if (badge) badge.textContent = history.length;
    renderHistoryTab();
}

function clearAllHistory() {
    localStorage.removeItem('sdcard_suite_history');
    const badge = document.getElementById('tabHistoryBadge');
    if (badge) badge.textContent = '0';
    renderHistoryTab();
    showToast('Semua riwayat dihapus', 'success');
}

Object.assign(window, {
    copyHistoryItem,
    deleteHistoryItem,
    clearAllHistory,
});

function openHistoryFromHome() {
    const resEl = document.getElementById('results');
    const upEl = document.getElementById('uploadZone');
    const topEl = document.getElementById('topFilterSection');
    if (upEl) upEl.style.display = 'none';
    if (topEl) topEl.style.display = 'none';
    if (resEl) resEl.classList.add('show');
    scannerTab = 'history';
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === 'history'));
    const tabContentFolders = document.getElementById('tabContentFolders');
    const tabContentIntegrity = document.getElementById('tabContentIntegrity');
    const tabContentHistory = document.getElementById('tabContentHistory');
    const timeFilterCard = document.getElementById('timeFilterCard');
    if (timeFilterCard) timeFilterCard.style.display = 'none';
    if (tabContentFolders) tabContentFolders.style.display = 'none';
    if (tabContentIntegrity) tabContentIntegrity.style.display = 'none';
    if (tabContentHistory) tabContentHistory.style.display = 'block';
    ['btnCopyCorrupt', 'btnExportCorruptCsv', 'btnCopyCurrentDrive', 'btnCopyAllDrives', 'btnCopyHoursCurrent', 'btnCopyHoursAll'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
    });
    document.getElementById('statsGrid').innerHTML = '';
    renderHistoryTab();
}

const initHist = JSON.parse(localStorage.getItem('sdcard_suite_history') || '[]');
const homeBadgeEl = document.getElementById('homeHistoryBadge');
if (homeBadgeEl) homeBadgeEl.textContent = initHist.length;

Object.assign(window, { openHistoryFromHome });

function copyAllHistoryHours() {
    const history = JSON.parse(localStorage.getItem('sdcard_suite_history') || '[]');
    const allHours = history.map(h => h.hoursText).filter(Boolean).join('\n');
    if (!allHours) {
        showToast('Belum ada data hours di riwayat', 'warning');
        return;
    }
    copyToClipboard(allHours, `Hours Semua Riwayat (${history.length} drive)`);
    showToast(`✅ Hours dari ${history.length} riwayat disalin ke clipboard!`, 'success');
}

Object.assign(window, { copyAllHistoryHours });

function copyAllHistorySummary() {
    const history = JSON.parse(localStorage.getItem('sdcard_suite_history') || '[]');
    const allSummary = history.map(h => h.summaryText).filter(Boolean).join('\n');
    if (!allSummary) {
        showToast('Belum ada data laporan di riwayat', 'warning');
        return;
    }
    copyToClipboard(allSummary, `Laporan Semua Riwayat (${history.length} drive)`);
    showToast(`✅ Laporan dari ${history.length} riwayat disalin ke clipboard!`, 'success');
}

Object.assign(window, { copyAllHistorySummary });

function resetAllLocalData() {
    localStorage.clear();
    driveLabels = {};
    driveTypes = {};
    driveDevices = {};
    businessNames = [];
    doReset();
    showToast('🗑️ Semua data lokal berhasil di-reset!', 'success');
}

Object.assign(window, { resetAllLocalData });
