/**
 * Shared helper for exporting a job's source, destination, and masking configuration
 * from jobs.html into a new setup workflow.
 */
window.ExportConfigHelper = (function () {
    function normalizeJobType(jobType) {
        return (jobType || '').toLowerCase().replace(/[_\s]/g, '-');
    }

    function getTargetUrl(jobType) {
        const t = normalizeJobType(jobType);
        if (t === 'postgres' || t === 'rdbms' || t === 'sql' || t === 'relational') {
            return '/workflow.html';
        }
        if (t === 'mongo' || t === 'mongodb') {
            return '/workflow-mongo.html';
        }
        if (t === 'json') {
            return '/workflow-json.html';
        }
        if (t === 'csv') {
            return '/workflow-csv.html';
        }
        if (t === 'secure-export' || t === 'secureexport') {
            return '/secure-export.html';
        }
        if (t === 'mongo-secure-export' || t === 'mongo-export') {
            return '/secure-mongo-export.html';
        }
        if (t === 'json-secure-export' || t === 'json-export') {
            return '/secure-json-export.html';
        }
        if (t === 'csv-secure-export' || t === 'csv-export') {
            return '/secure-csv-export.html';
        }
        return null;
    }

    function getExportJobId() {
        const params = new URLSearchParams(window.location.search);
        const id = params.get('exportJobId');
        return id && id.trim() ? id.trim() : null;
    }

    async function fetchJobConfig(jobId) {
        if (!jobId) return null;
        try {
            const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}`);
            if (!res.ok) return null;
            return await res.json();
        } catch (e) {
            console.error('Failed to fetch exported job config:', e);
            return null;
        }
    }

    function selectOption(selectEl, value, fallbackPath) {
        if (!selectEl) return false;
        if (value !== undefined && value !== null && String(value) !== '') {
            const targetVal = String(value);
            for (let i = 0; i < selectEl.options.length; i++) {
                if (String(selectEl.options[i].value) === targetVal) {
                    selectEl.value = selectEl.options[i].value;
                    return true;
                }
            }
        }
        if (fallbackPath) {
            for (let i = 0; i < selectEl.options.length; i++) {
                if (selectEl.options[i].dataset && selectEl.options[i].dataset.path === fallbackPath) {
                    selectEl.value = selectEl.options[i].value;
                    return true;
                }
            }
        }
        return false;
    }

    function deriveTablesFromRules(rules) {
        const tables = new Set();
        const addFromList = (arr) => {
            if (!Array.isArray(arr)) return;
            arr.forEach(item => {
                if (typeof item === 'string' && item.includes('.')) {
                    tables.add(item.split('.')[0]);
                }
            });
        };
        const addFromObj = (obj) => {
            if (!obj || typeof obj !== 'object') return;
            Object.keys(obj).forEach(k => {
                if (k.includes('.')) {
                    tables.add(k.split('.')[0]);
                }
            });
        };
        addFromList(rules.maskingColumns);
        addFromList(rules.partialMaskingColumns);
        addFromList(rules.constraintColumns);
        addFromList(rules.constraintFields);
        addFromList(rules.nullifyColumns);
        addFromObj(rules.defaultValues);
        addFromObj(rules.customFormats);
        return Array.from(tables);
    }

    function applyMaskingRules(state, rules, options) {
        if (!state || !rules) return;
        const opts = options || {};
        const useConstraintFields = !!opts.useConstraintFields;

        state.rules.maskingColumns = Array.isArray(rules.maskingColumns) ? [...rules.maskingColumns] : [];
        state.rules.partialMaskingColumns = Array.isArray(rules.partialMaskingColumns) ? [...rules.partialMaskingColumns] : [];
        state.rules.nullifyColumns = Array.isArray(rules.nullifyColumns) ? [...rules.nullifyColumns] : [];
        state.rules.defaultValues = rules.defaultValues && typeof rules.defaultValues === 'object' ? { ...rules.defaultValues } : {};
        state.rules.customFormats = rules.customFormats && typeof rules.customFormats === 'object' ? { ...rules.customFormats } : {};

        const fphCols = Array.isArray(rules.constraintColumns)
            ? [...rules.constraintColumns]
            : (Array.isArray(rules.constraintFields) ? [...rules.constraintFields] : []);

        if (useConstraintFields) {
            state.rules.constraintFields = fphCols;
        } else {
            state.rules.constraintColumns = fphCols;
            const targetTables = Array.isArray(rules.targetTables) && rules.targetTables.length > 0
                ? [...rules.targetTables]
                : deriveTablesFromRules(rules);
            state.rules.targetTables = targetTables;
            state.selectedTables = [...targetTables];
        }

        if (rules.maskingKey) {
            state.rules.maskingKey = rules.maskingKey;
        }

        disableAiColumnSelection();
    }

    function disableAiColumnSelection() {
        const aiToggle = document.getElementById('aiPiiToggle');
        if (aiToggle) {
            aiToggle.checked = false;
            if (typeof window.toggleAiPiiDetection === 'function') {
                window.toggleAiPiiDetection();
            }
            const bannerText = document.getElementById('aiPiiBannerText');
            const bannerSubtext = document.getElementById('aiPiiBannerSubtext');
            if (bannerText) {
                bannerText.textContent = 'Exported Config Column Selection Active';
            }
            if (bannerSubtext) {
                bannerSubtext.textContent = 'AI auto-detection is disabled. Using the selected columns and masking rules from the exported job configuration.';
            }
        }
    }

    function restoreFphKey(maskingKey) {
        if (!maskingKey || typeof maskingKey !== 'string' || maskingKey.trim().length !== 16) {
            return;
        }
        const manualRadio = document.querySelector('input[name="fphKeyMode"][value="manual16"]');
        if (manualRadio) {
            manualRadio.checked = true;
            if (typeof window.onFphKeyModeChange === 'function') {
                window.onFphKeyModeChange();
            }
            const customInput = document.getElementById('customFullSalt');
            if (customInput) {
                customInput.value = maskingKey.trim();
                if (typeof window.onSaltKeyInput === 'function') {
                    window.onSaltKeyInput();
                }
            }
        }
    }

    function setMigrationName(job) {
        const input = document.getElementById('migrationName');
        if (input && !input.value.trim() && job && job.migrationName) {
            input.value = job.migrationName + ' (Copy)';
        }
    }

    function showExportBanner(job) {
        if (!job) return;
        const step1 = document.getElementById('step1');
        if (!step1) return;
        const existing = document.getElementById('exportConfigBanner');
        if (existing) existing.remove();

        const banner = document.createElement('div');
        banner.id = 'exportConfigBanner';
        banner.className = 'mb-5 p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start justify-between gap-3 shadow-sm';
        banner.innerHTML = `
            <div class="flex items-start gap-3">
                <div class="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                    <i class="fas fa-file-export text-sm"></i>
                </div>
                <div>
                    <div class="text-xs font-bold text-emerald-900 uppercase tracking-wider">Configuration Loaded from Job #${job.id}</div>
                    <div class="text-xs text-emerald-800 mt-0.5">
                        Source, destination, and masking rules from <strong>${escapeHtml(job.migrationName || 'Untitled Job')}</strong> have been applied to this new setup. Review and adjust as needed before submitting.
                    </div>
                </div>
            </div>
            <button type="button" onclick="this.parentElement.remove()" class="text-emerald-600 hover:text-emerald-900 text-xs font-bold px-2 py-1" title="Dismiss">
                <i class="fas fa-times"></i>
            </button>
        `;
        step1.insertBefore(banner, step1.firstChild);
    }

    function escapeHtml(str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    return {
        normalizeJobType,
        getTargetUrl,
        getExportJobId,
        fetchJobConfig,
        selectOption,
        applyMaskingRules,
        restoreFphKey,
        setMigrationName,
        showExportBanner
    };
})();
