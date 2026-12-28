let adminInfo = JSON.parse(localStorage.getItem('adminInfo')) || JSON.parse(sessionStorage.getItem('adminInfo')) || null;
let weekdayData = []; // Array of objects mapping to 'schedules' table (8 fields)
let deletedIds = [];
let currentWeekFilter = 'all';
let deletedNavIds = [];
let weekendData = [];
let outlines = [];
let deletedWeekendIds = [];
let currentWeekendFilter = 'upcoming';
let adminUsers = [];
let deletedAdminIds = [];
let webConnections = [];
let deletedWebConnectionUsernames = [];
let publishers = [];
let deletedPublisherIds = [];
let assignmentHistory = [];
let assignmentSortField = 'date'; // 'name', 'date', 'part'
let assignmentSortAsc = true;
let activeHelperRowIdx = null;
let activeHelperField = null;
let activeHelperFilterOnly = true;

// 회중 통합 설정 및 기초 데이터 글로벌 상태
let congregationType = localStorage.getItem('CONGREGATION_TYPE') || 'korean';
let showInterpTag = localStorage.getItem('SHOW_INTERP_TAG') !== 'false';
let showWeekdayInterpCheck = localStorage.getItem('SHOW_WEEKDAY_INTERP_CHECK') !== 'false';
let showSlCheck = localStorage.getItem('SHOW_SL_CHECK') !== 'false';
let showInterpColumn = localStorage.getItem('SHOW_INTERP_COLUMN') !== 'false';
let masterItems = JSON.parse(localStorage.getItem('MASTER_ITEMS')) || DEFAULT_MASTER_ITEMS;

// Focus Management for Weekend Table
let nextFocusTarget = { idx: null, field: null };
const weekendFieldSequence = ['speaker', 'congregation', 'speaker_contact', 'inviter', 'chairman', 'interpreter_name', 'reader', 'bible_reader', 'prayer'];


document.addEventListener('DOMContentLoaded', async () => {
    await checkAndApplyCustomDatabase();
    if (adminInfo) {
        showManagerContent();
    } else {
        showLoginSection();
    }
    setupEventListeners();
});

function setupEventListeners() {
    document.getElementById('btn-login').addEventListener('click', handleLogin);

    const adminPwInput = document.getElementById('admin-pw');
    const adminNameInput = document.getElementById('admin-name');
    if (adminPwInput) {
        adminPwInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                handleLogin();
            }
        });
    }
    if (adminNameInput) {
        adminNameInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                if (adminPwInput) adminPwInput.focus();
            }
        });
    }

    document.getElementById('btn-logout').addEventListener('click', () => {
        localStorage.removeItem('adminInfo');
        sessionStorage.removeItem('adminInfo');
        sessionStorage.removeItem('SESSION_SUPABASE_URL');
        sessionStorage.removeItem('SESSION_SUPABASE_KEY');
        location.reload();
    });

    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(c => c.style.display = 'none');


            btn.classList.add('active');
            const tabId = btn.getAttribute('data-tab');
            document.getElementById(`${tabId}-tab`).style.display = 'flex';

            if (tabId === 'menu-settings') {
                loadNavLinks();
                loadAdminAccounts();
                loadWebConnections();
                loadAppSettings();
                renderMasterItemsUI();
            } else if (tabId === 'weekend-data') {
                loadWeekendData();
            } else if (tabId === 'publisher-mgmt') {
                loadPublishers();
            } else if (tabId === 'assignment-mgmt') {
                prepareAssignmentMgmt();
            } else if (tabId === 'print-schedules') {
                loadPrintTab();
            }
        });
    });

    document.getElementById('btn-add-publisher').addEventListener('click', addPublisherRow);
    document.getElementById('btn-save-publishers').addEventListener('click', savePublishers);
    document.getElementById('btn-auto-assign-all').addEventListener('click', executeAutoAssignment);
    document.getElementById('btn-delete-history-range').addEventListener('click', deleteHistoryByRange);
    document.getElementById('btn-delete-history-2years').addEventListener('click', deleteHistoryOlderThan2Years);

    document.getElementById('btn-add-account').addEventListener('click', addAdminAccountRow);
    document.getElementById('btn-save-accounts').addEventListener('click', saveAdminAccounts);

    document.getElementById('btn-show-outlines').addEventListener('click', () => {
        const section = document.getElementById('outlines-manager-section');
        section.style.display = (section.style.display === 'flex') ? 'none' : 'flex';
        if (section.style.display === 'flex') loadOutlines();
    });

    document.getElementById('btn-process-outlines').addEventListener('click', processOutlinesBulk);
    document.getElementById('btn-save-weekend').addEventListener('click', saveWeekendData);
    document.getElementById('btn-execute-move').addEventListener('click', executeMove);

    document.getElementById('btn-search-weekend').addEventListener('click', loadWeekendData);
    document.getElementById('btn-reset-weekend').addEventListener('click', resetWeekendFilters);
    document.getElementById('btn-delete-selected-weekend').addEventListener('click', deleteSelectedWeekendRows);
    document.getElementById('btn-batch-delete-weekend').addEventListener('click', deleteWeekendByRange);

    const btnGenSlots = document.getElementById('btn-generate-slots');
    if (btnGenSlots) {
        btnGenSlots.addEventListener('click', handleBatchGenerate);
    }

    // 평일/주말 테이블 키보드 이동 (Enter: 다음 칸, ArrowUp/ArrowDown: 위/아래 행 같은 열)
    const bindTableKeyboardNav = (tableId) => {
        const tbl = document.getElementById(tableId);
        if (!tbl) return;
        tbl.addEventListener('keydown', (e) => {
            if (e.target.tagName !== 'INPUT') return;
            if (e.key === 'Enter') {
                e.preventDefault();
                const inputs = Array.from(tbl.querySelectorAll('input[type="text"], input[type="date"]'));
                const index = inputs.indexOf(e.target);
                if (index > -1 && index < inputs.length - 1) {
                    inputs[index + 1].focus();
                    if (inputs[index + 1].select) inputs[index + 1].select();
                }
            } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                const td = e.target.closest('td');
                const tr = e.target.closest('tr');
                if (!td || !tr) return;
                const colIdx = Array.from(tr.children).indexOf(td);
                const targetTr = e.key === 'ArrowDown' ? tr.nextElementSibling : tr.previousElementSibling;
                if (targetTr && targetTr.children[colIdx]) {
                    const nextInput = targetTr.children[colIdx].querySelector('input[type="text"], input[type="date"], select');
                    if (nextInput) {
                        e.preventDefault();
                        nextInput.focus();
                        if (nextInput.select) nextInput.select();
                    }
                }
            }
        });
    };
    bindTableKeyboardNav('weekday-data-table');
    bindTableKeyboardNav('weekend-data-table');

    // Ctrl+S / Cmd+S 단축키 저장 및 미저장 이탈 경고
    window.hasUnsavedChanges = false;
    document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
            const managerVisible = document.getElementById('manager-content')?.style.display !== 'none';
            if (managerVisible) {
                e.preventDefault();
                const weekendTab = document.getElementById('tab-weekend');
                if (weekendTab && weekendTab.classList.contains('active') && typeof saveWeekendData === 'function') {
                    saveWeekendData();
                } else if (typeof saveData === 'function') {
                    saveData();
                }
            }
        }
    });
    window.addEventListener('beforeunload', (e) => {
        if (window.hasUnsavedChanges) {
            e.preventDefault();
            e.returnValue = '';
        }
    });

    document.getElementById('check-all-weekend').addEventListener('change', (e) => {
        const checked = e.target.checked;
        document.querySelectorAll('.check-weekend').forEach(cb => {
            cb.checked = checked;
        });
    });



    document.getElementById('btn-save-data').addEventListener('click', saveData);

    const btnFetchWol = document.getElementById('btn-fetch-wol');
    if (btnFetchWol) {
        btnFetchWol.addEventListener('click', fetchWolData);
    }

    const btnShowManual = document.getElementById('btn-show-manual');
    if (btnShowManual) {
        btnShowManual.addEventListener('click', () => {
            const area = document.getElementById('manual-fetch-area');
            area.style.display = area.style.display === 'none' ? 'flex' : 'none';
        });
    }
    const btnFetchManual = document.getElementById('btn-fetch-manual');
    if (btnFetchManual) {
        btnFetchManual.addEventListener('click', () => {
            const html = document.getElementById('wol-manual-html').value;
            if (!html || !html.trim()) return alert('복사한 텍스트(Ctrl+A, Ctrl+C 후 사용)를 먼저 텍스트 상자에 붙여 넣고 아래에 제공해 주세요.');
            parseWolHtml(html);
        });
    }

    const weekFilter = document.getElementById('week-filter');
    if (weekFilter) {
        weekFilter.addEventListener('change', (e) => {
            currentWeekFilter = e.target.value;
            renderWeekdayTable();
        });
    }

    document.getElementById('btn-add-nav').addEventListener('click', () => {
        navLinks.push({ label: '새 버튼', type: 'internal', target: '평일집회', sort_order: navLinks.length + 1 });
        renderNavLinks();
    });

    document.getElementById('btn-save-nav').addEventListener('click', saveNavLinks);

    document.getElementById('btn-delete-week').addEventListener('click', deleteWeek);
    document.getElementById('btn-delete-past').addEventListener('click', deletePastWeeks);

    // Print Tab Event Listeners
    const btnPrintAll = document.getElementById('btn-print-select-all');
    if (btnPrintAll) {
        btnPrintAll.addEventListener('click', () => {
            document.querySelectorAll('.print-week-checkbox').forEach(cb => cb.checked = true);
        });
    }

    const btnPrintNone = document.getElementById('btn-print-select-none');
    if (btnPrintNone) {
        btnPrintNone.addEventListener('click', () => {
            document.querySelectorAll('.print-week-checkbox').forEach(cb => cb.checked = false);
        });
    }

    const btnTriggerPrint = document.getElementById('btn-trigger-print');
    if (btnTriggerPrint) {
        btnTriggerPrint.addEventListener('click', triggerPrintFlow);
    }

    const btnTriggerWeekendPrint = document.getElementById('btn-trigger-weekend-print');
    if (btnTriggerWeekendPrint) {
        btnTriggerWeekendPrint.addEventListener('click', triggerWeekendPrintFlow);
    }

    const printStartInput = document.getElementById('print-weekend-start-date');
    const printEndInput = document.getElementById('print-weekend-end-date');
    if (printStartInput) printStartInput.addEventListener('change', updateWeekendPrintBudget);
    if (printEndInput) printEndInput.addEventListener('change', updateWeekendPrintBudget);

    // Supabase Settings Event Listeners
    const btnSaveSupabase = document.getElementById('btn-save-supabase');
    if (btnSaveSupabase) btnSaveSupabase.addEventListener('click', saveCustomSupabase);

    const btnResetSupabase = document.getElementById('btn-reset-supabase');
    if (btnResetSupabase) btnResetSupabase.addEventListener('click', resetCustomSupabase);



    const btnSaveMenuWebLogins = document.getElementById('btn-save-menu-web-logins');
    if (btnSaveMenuWebLogins) btnSaveMenuWebLogins.addEventListener('click', saveWebConnections);

    const btnAddWebLogin = document.getElementById('btn-add-web-login');
    if (btnAddWebLogin) btnAddWebLogin.addEventListener('click', addWebConnectionRow);

    const btnCopySql = document.getElementById('btn-copy-sql');
    if (btnCopySql) btnCopySql.addEventListener('click', copySchemaSql);

    const btnSeedDb = document.getElementById('btn-seed-db');
    if (btnSeedDb) btnSeedDb.addEventListener('click', seedInitialData);

    // 회중 유형 및 기초 데이터 이벤트 리스너
    const congTypeSelect = document.getElementById('congregation-type-select');
    if (congTypeSelect) congTypeSelect.addEventListener('change', handleCongregationTypeChange);

    const optTag = document.getElementById('opt-show-interp-tag');
    if (optTag) optTag.addEventListener('change', (e) => {
        showInterpTag = e.target.checked;
        applyCongregationModeUI();
    });

    const optWeekdayCheck = document.getElementById('opt-show-weekday-interp-check');
    if (optWeekdayCheck) optWeekdayCheck.addEventListener('change', (e) => {
        showWeekdayInterpCheck = e.target.checked;
        applyCongregationModeUI();
    });

    const optSlCheck = document.getElementById('opt-show-sl-check');
    if (optSlCheck) optSlCheck.addEventListener('change', (e) => {
        showSlCheck = e.target.checked;
        applyCongregationModeUI();
    });

    const optCol = document.getElementById('opt-show-interp-column');
    if (optCol) optCol.addEventListener('change', (e) => {
        showInterpColumn = e.target.checked;
        applyCongregationModeUI();
    });

    const btnAddMasterCat = document.getElementById('btn-add-master-cat');
    if (btnAddMasterCat) btnAddMasterCat.addEventListener('click', addMasterCategory);

    const btnAddMasterTask = document.getElementById('btn-add-master-task');
    if (btnAddMasterTask) btnAddMasterTask.addEventListener('click', addMasterTaskType);

    const btnAddMasterGrade = document.getElementById('btn-add-master-grade');
    if (btnAddMasterGrade) btnAddMasterGrade.addEventListener('click', addMasterInterpGrade);

    const btnSaveMasterItems = document.getElementById('btn-save-master-items');
    if (btnSaveMasterItems) btnSaveMasterItems.addEventListener('click', saveMasterItemsSettings);
}

function showLoginSection() {
    document.getElementById('login-section').style.display = 'flex';
    document.getElementById('manager-content').style.display = 'none';
}

function showManagerContent() {
    document.getElementById('login-section').style.display = 'none';
    document.getElementById('manager-content').style.display = 'flex';
    document.getElementById('manager-content').style.flexDirection = 'column';
    document.getElementById('manager-content').style.flex = '1';
    document.getElementById('manager-content').style.overflow = 'hidden';

    // 최고관리자 여부에 따른 탭 노출 제어
    const isSuper = adminInfo && adminInfo.role === 'superadmin';
    document.getElementById('tab-menu-settings').style.display = isSuper ? 'inline-block' : 'none';

    // 일반 관리자 권한별 탭 노출 제어
    const canWeekday = isSuper || (adminInfo && adminInfo.can_manage_weekday);
    const canWeekend = isSuper || (adminInfo && adminInfo.can_manage_weekend);

    const weekdayBtn = document.querySelector('.tab-btn[data-tab="weekday-data"]');
    const weekendBtn = document.querySelector('.tab-btn[data-tab="weekend-data"]');

    if (weekdayBtn) weekdayBtn.style.display = canWeekday ? 'inline-flex' : 'none';
    if (weekendBtn) weekendBtn.style.display = canWeekend ? 'inline-flex' : 'none';

    // 전도인/배정/인쇄 관리는 일정을 관리할 수 있는 모든 관리자에게 노출
    // 단, 주말집회 관리만 체크되어 있을 때는 전도인 관리, 배정 관리 메뉴는 노출되지 않도록 함
    const canManage = canWeekday;
    const pubBtn = document.querySelector('.tab-btn[data-tab="publisher-mgmt"]');
    const assignBtn = document.querySelector('.tab-btn[data-tab="assignment-mgmt"]');
    const printBtn = document.getElementById('tab-print-schedules');
    if (pubBtn) pubBtn.style.display = canManage ? 'inline-flex' : 'none';
    if (assignBtn) assignBtn.style.display = canManage ? 'inline-flex' : 'none';
    if (printBtn) printBtn.style.display = canWeekday ? 'inline-flex' : 'none';

    // 최고관리자 전용 버튼 제한 (주말집회 관리)
    const restrictedElements = [
        'btn-show-outlines',
        'btn-generate-slots',
        'btn-delete-selected-weekend',
        'btn-batch-delete-weekend'
    ];
    restrictedElements.forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            // 일괄 생성 영역은 부모 filter-box를 숨김
            if (id === 'btn-generate-slots') {
                const filterBox = el.closest('.filter-box');
                if (filterBox) filterBox.style.display = isSuper ? 'flex' : 'none';
            } else {
                el.style.display = isSuper ? 'inline-flex' : 'none';
            }
        }
    });

    // 권한이 전혀 없는 경우 처리
    const noPermSection = document.getElementById('no-permission-section');
    const tabBar = document.querySelector('.tab-bar');
    const tabContents = document.querySelectorAll('.tab-content');

    if (!canWeekday && !canWeekend) {
        if (noPermSection) noPermSection.style.display = 'flex';
        if (tabBar) tabBar.style.display = 'none';
        tabContents.forEach(c => c.style.display = 'none');
    } else {
        if (noPermSection) noPermSection.style.display = 'none';
        if (tabBar) tabBar.style.display = 'flex';

        // 기본 탭 설정 및 비활성화된 탭 숨김
        if (canWeekday) {
            document.getElementById('weekday-data-tab').style.display = 'flex';
            document.getElementById('weekend-data-tab').style.display = 'none';
            if (weekdayBtn) weekdayBtn.classList.add('active');
            if (weekendBtn) weekendBtn.classList.remove('active');
        } else if (canWeekend) {
            document.getElementById('weekend-data-tab').style.display = 'flex';
            document.getElementById('weekday-data-tab').style.display = 'none';
            if (weekendBtn) weekendBtn.classList.add('active');
            if (weekdayBtn) weekdayBtn.classList.remove('active');
            loadWeekendData(); // 주말 데이터 로드 트리거
        }
    }

    loadAllData();

    const userInfoEl = document.getElementById('user-info');
    if (userInfoEl) {
        userInfoEl.textContent = `${adminInfo.name} (${adminInfo.role === 'superadmin' ? '최고관리자' : '관리자'})`;
    }

    // 관리자 글꼴 즉시 적용
    supabaseClient.from('app_settings').select('*').then(({ data }) => {
        if (data) {
            const fontManager = data.find(s => s.key === 'font_manager')?.value || 'Pretendard';
            ensureFontLoaded(fontManager);
            applyFontToBody(fontManager);
        }
    });

    initPresence();
}

async function handleLogin() {
    const name = document.getElementById('admin-name').value.trim();
    const pw = document.getElementById('admin-pw').value.trim();

    if (!name || !pw) {
        alert('이름과 비밀번호를 입력하세요.');
        return;
    }

    try {
        // 1. 먼저 defaultSupabaseClient를 사용하여 database_connections에 등록된 설정이 있는지 확인합니다.
        let isCustomDb = false;
        let dbConfig = null;
        if (defaultSupabaseClient) {
            const { data: matchedDb, error: dbErr } = await defaultSupabaseClient
                .from('database_connections')
                .select('*')
                .eq('username', name)
                .eq('password', pw)
                .maybeSingle();

            if (matchedDb && matchedDb.supabase_url && matchedDb.supabase_key) {
                dbConfig = matchedDb;
                console.log('[Login] 커스텀 DB 정보 발견:', dbConfig.supabase_url);
                // Active 클라이언트를 커스텀 DB로 전환
                supabaseClient = window.supabase.createClient(dbConfig.supabase_url, dbConfig.supabase_key, {
                    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
                });
                APP_CONFIG.SUPABASE_URL = dbConfig.supabase_url;
                APP_CONFIG.SUPABASE_KEY = dbConfig.supabase_key;

                // 세션에 저장하여 세션 유지
                sessionStorage.setItem('SESSION_SUPABASE_URL', dbConfig.supabase_url);
                sessionStorage.setItem('SESSION_SUPABASE_KEY', dbConfig.supabase_key);
                isCustomDb = true;
            }
        }

        // 2. 현재 활성화된 supabaseClient(커스텀 또는 기본)에서 사용자 로그인 인증을 수행합니다.
        const { data, error } = await supabaseClient
            .from('admin_users')
            .select('*')
            .eq('username', name)
            .eq('password', pw)
            .maybeSingle();

        if (data) {
            adminInfo = {
                name: data.username,
                role: data.role || 'superadmin',
                can_manage_weekday: data.can_manage_weekday !== false, // 기본값 true
                can_manage_weekend: data.can_manage_weekend !== false  // 기본값 true
            };
            localStorage.setItem('adminInfo', JSON.stringify(adminInfo));
            sessionStorage.setItem('adminInfo', JSON.stringify(adminInfo));
            showManagerContent();
        } else if (isCustomDb && dbConfig) {
            // DB 연결은 확인되었으나 admin_users에 계정이 없는 경우, 해당 관리자 계정을 커스텀 DB의 admin_users에 자동 동기화/생성 후 로그인
            console.log('[Login] 커스텀 DB에 관리자 계정 자동 생성 및 동기화 진행');
            try {
                await supabaseClient.from('admin_users').upsert([{
                    username: name,
                    password: pw,
                    role: 'superadmin',
                    can_manage_weekday: true,
                    can_manage_weekend: true
                }]);
            } catch (autoErr) {
                console.warn('[Login] admin_users 자동 생성 실패:', autoErr);
            }
            adminInfo = {
                name: name,
                role: 'superadmin',
                can_manage_weekday: true,
                can_manage_weekend: true
            };
            localStorage.setItem('adminInfo', JSON.stringify(adminInfo));
            sessionStorage.setItem('adminInfo', JSON.stringify(adminInfo));
            showManagerContent();
        } else {
            alert('이름 또는 비밀번호가 일치하지 않습니다.');
        }
    } catch (error) {
        console.error('Login error:', error);
        alert('로그인 중 오류가 발생했습니다.');
    }
}

async function loadAllData() {
    try {
        // 1. 앱 설정(회중 유형, 수어 맞춤 설정, 컬럼 설정 등)을 DB에서 먼저 완전히 로드
        await loadAppSettings();

        // 2. Fetch schedules
        const { data: schData, error: schErr } = await supabaseClient
            .from('schedules')
            .select('*')
            .eq('sheet_type', '평일집회')
            .order('sort_order', { ascending: true });

        if (schErr) throw schErr;
        weekdayData = schData || [];
        deletedIds = [];

        // 직접 입력 시 제외 대상 검증(checkPartnerExclusion)을 위해 publishers 데이터도 미리 로드해둡니다.
        const { data: pubData, error: pubErr } = await supabaseClient
            .from('publishers')
            .select('*')
            .order('name', { ascending: true });
        if (!pubErr && pubData) {
            publishers = pubData;
        }

        renderWeekdayTable();
        updateWeekFilterDropdown();
    } catch (error) {
        console.error('Data load error:', error);
        alert('데이터를 불러오는 중 오류가 발생했습니다.');
    } finally {

    }
}

// ==========================================
// 폰트 헬퍼 함수 (Font Helpers)
// ==========================================

const FONT_CDN_MAP = {
    'Pretendard': "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.css",
    'Noto Sans KR': "https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700;800&display=swap",
    'Nanum Gothic': "https://fonts.googleapis.com/css2?family=Nanum+Gothic:wght@400;700;800&display=swap",
    'Nanum Myeongjo': "https://fonts.googleapis.com/css2?family=Nanum+Myeongjo:wght@400;700;800&display=swap",
    'Gowun Dodum': "https://fonts.googleapis.com/css2?family=Gowun+Dodum&display=swap"
};

const FONT_FAMILY_MAP = {
    'Pretendard': "'Pretendard', -apple-system, BlinkMacSystemFont, system-ui, sans-serif",
    'Noto Sans KR': "'Noto Sans KR', sans-serif",
    'Nanum Gothic': "'Nanum Gothic', sans-serif",
    'Nanum Myeongjo': "'Nanum Myeongjo', serif",
    'Gowun Dodum': "'Gowun Dodum', sans-serif"
};

function ensureFontLoaded(fontName) {
    if (!fontName || !FONT_CDN_MAP[fontName]) return;
    const linkId = `font-link-${fontName.replace(/\s/g, '-')}`;
    if (document.getElementById(linkId)) return; // already loaded
    const link = document.createElement('link');
    link.id = linkId;
    link.rel = 'stylesheet';
    link.href = FONT_CDN_MAP[fontName];
    document.head.appendChild(link);
}

async function loadAppSettings() {
    try {
        const { data } = await supabaseClient.from('app_settings').select('*');
        if (data) {
            const congName = data.find(s => s.key === 'congregation_name')?.value;
            if (congName) {
                const el = document.getElementById('congregation-name-input');
                if (el) el.value = congName;
                localStorage.setItem('congregationName', congName);
            }
            const typeVal = data.find(s => s.key === 'congregation_type')?.value;
            if (typeVal) {
                congregationType = typeVal;
                localStorage.setItem('CONGREGATION_TYPE', typeVal);
            }
            const tagVal = data.find(s => s.key === 'show_interp_tag')?.value;
            if (tagVal !== undefined) {
                showInterpTag = tagVal === 'true';
                localStorage.setItem('SHOW_INTERP_TAG', showInterpTag ? 'true' : 'false');
            }

            const weekdayCheckVal = data.find(s => s.key === 'show_weekday_interp_check')?.value;
            if (weekdayCheckVal !== undefined) {
                showWeekdayInterpCheck = weekdayCheckVal === 'true';
                localStorage.setItem('SHOW_WEEKDAY_INTERP_CHECK', showWeekdayInterpCheck ? 'true' : 'false');
            }

            const checkVal = data.find(s => s.key === 'show_sl_check')?.value;
            if (checkVal !== undefined) {
                showSlCheck = checkVal === 'true';
                localStorage.setItem('SHOW_SL_CHECK', showSlCheck ? 'true' : 'false');
            }

            const colVal = data.find(s => s.key === 'show_interp_column')?.value;
            if (colVal !== undefined) {
                showInterpColumn = colVal === 'true';
                localStorage.setItem('SHOW_INTERP_COLUMN', showInterpColumn ? 'true' : 'false');
            }

            const masterVal = data.find(s => s.key === 'custom_master_items')?.value;
            if (masterVal) {
                try {
                    masterItems = JSON.parse(masterVal);
                    localStorage.setItem('MASTER_ITEMS', JSON.stringify(masterItems));
                } catch(e){}
            }

            const fontViewer = data.find(s => s.key === 'font_viewer')?.value;
            if (fontViewer) {
                const el = document.getElementById('font-viewer-select');
                if (el) el.value = fontViewer;
                localStorage.setItem('fontViewer', fontViewer);
            }

            const fontManager = data.find(s => s.key === 'font_manager')?.value;
            if (fontManager) {
                const el = document.getElementById('font-manager-select');
                if (el) el.value = fontManager;
                localStorage.setItem('fontManager', fontManager);
                ensureFontLoaded(fontManager);
                applyFontToBody(fontManager);
            }

            const fontPrint = data.find(s => s.key === 'font_print')?.value;
            if (fontPrint) {
                const el = document.getElementById('font-print-select');
                if (el) el.value = fontPrint;
                localStorage.setItem('fontPrint', fontPrint);
            }

            // Sync column configs from DB if saved on server
            const dbWkday = data.find(s => s.key === 'weekday_cols_config')?.value;
            if (dbWkday) {
                try {
                    weekdayCols = JSON.parse(dbWkday);
                    localStorage.setItem('weekdayCols', dbWkday);
                } catch (e) {}
            }

            const dbWkend = data.find(s => s.key === 'weekend_cols_config')?.value;
            if (dbWkend) {
                try {
                    weekendCols = JSON.parse(dbWkend);
                    localStorage.setItem('weekendCols', dbWkend);
                } catch (e) {}
            }
        }
    } catch(e) {
        console.error('loadAppSettings error:', e);
    }

    // Ensure core SL columns are always present in column arrays
    if (!weekdayCols.some(c => c.key === 'interpreter')) {
        const actionIdx = weekdayCols.findIndex(c => c.key === 'action');
        const interpCol = { key: 'interpreter', label: '통역', width: '40px', isCore: true, className: 'sl-col-weekday-interp', align: 'center' };
        if (actionIdx !== -1) {
            weekdayCols.splice(actionIdx, 0, interpCol);
        } else {
            weekdayCols.push(interpCol);
        }
    }
    weekdayCols.forEach(c => {
        if (c.key === 'interpreter') c.className = 'sl-col-weekday-interp';
    });

    if (!weekendCols.some(c => c.key === 'is_confirmed')) {
        const topicIdx = weekendCols.findIndex(c => c.key === 'topic');
        const slCol = { key: 'is_confirmed', label: 'SL', width: '40px', isCore: true, className: 'sl-col-check', align: 'center' };
        if (topicIdx !== -1) {
            weekendCols.splice(topicIdx + 1, 0, slCol);
        } else {
            weekendCols.push(slCol);
        }
    }
    if (!weekendCols.some(c => c.key === 'interpreter_name')) {
        const chairmanIdx = weekendCols.findIndex(c => c.key === 'chairman');
        const interpCol = { key: 'interpreter_name', label: '수어통역', width: '72px', isCore: true, className: 'sl-col-interp', align: 'center' };
        if (chairmanIdx !== -1) {
            weekendCols.splice(chairmanIdx + 1, 0, interpCol);
        } else {
            weekendCols.push(interpCol);
        }
    }
    weekendCols.forEach(c => {
        if (c.key === 'is_confirmed') c.className = 'sl-col-check';
        if (c.key === 'interpreter_name') c.className = 'sl-col-interp';
        if (c.key === 'bible_reader') c.className = 'kr-col-reader';
    });

    const typeSelect = document.getElementById('congregation-type-select');
    if (typeSelect) typeSelect.value = congregationType;

    const optTag = document.getElementById('opt-show-interp-tag');
    if (optTag) optTag.checked = showInterpTag;

    const optWeekdayCheck = document.getElementById('opt-show-weekday-interp-check');
    if (optWeekdayCheck) optWeekdayCheck.checked = showWeekdayInterpCheck;

    const optCheck = document.getElementById('opt-show-sl-check');
    if (optCheck) optCheck.checked = showSlCheck;

    const optCol = document.getElementById('opt-show-interp-column');
    if (optCol) optCol.checked = showInterpColumn;

    applyCongregationModeUI();
}

function handleCongregationTypeChange(e) {
    const val = e.target.value;
    congregationType = val;
    localStorage.setItem('CONGREGATION_TYPE', val);

    if (val === 'sign_language') {
        showInterpTag = true;
        showWeekdayInterpCheck = true;
        showSlCheck = true;
        showInterpColumn = true;
    } else {
        showInterpTag = false;
        showWeekdayInterpCheck = false;
        showSlCheck = false;
        showInterpColumn = false;
    }

    const optTag = document.getElementById('opt-show-interp-tag');
    if (optTag) optTag.checked = showInterpTag;
    const optWeekdayCheck = document.getElementById('opt-show-weekday-interp-check');
    if (optWeekdayCheck) optWeekdayCheck.checked = showWeekdayInterpCheck;
    const optCheck = document.getElementById('opt-show-sl-check');
    if (optCheck) optCheck.checked = showSlCheck;
    const optCol = document.getElementById('opt-show-interp-column');
    if (optCol) optCol.checked = showInterpColumn;

    applyCongregationModeUI();
    renderWeekdayTable();
    renderWeekendTable();
    renderPublishersTable();
}

function applyCongregationModeUI() {
    const isSL = congregationType === 'sign_language';

    // 1. 수어회중 옵션 박스 및 등급 관리 표시
    const slOptionsBox = document.getElementById('sign-language-options-box');
    if (slOptionsBox) {
        slOptionsBox.style.display = isSL ? 'block' : 'none';
    }

    const interpGradesBox = document.getElementById('master-interp-grades-box');
    if (interpGradesBox) {
        interpGradesBox.style.display = isSL ? 'block' : 'none';
    }

    // 2. 전도인 관리 (농인 여부, 통역 등급)
    const deafGradeElements = document.querySelectorAll('.sl-col-deaf, .sl-col-interp-grade');
    deafGradeElements.forEach(el => {
        el.style.display = isSL ? '' : 'none';
    });

    // 3. 평일집회 통역 체크박스 컬럼
    const weekdayInterpElements = document.querySelectorAll('.sl-col-weekday-interp');
    weekdayInterpElements.forEach(el => {
        el.style.display = (isSL && showWeekdayInterpCheck) ? '' : 'none';
    });

    // 4. 주말집회 SL 체크박스 컬럼
    const slCheckElements = document.querySelectorAll('.sl-col-check');
    slCheckElements.forEach(el => {
        el.style.display = (isSL && showSlCheck) ? '' : 'none';
    });

    // 5. 주말집회 수어통역자 컬럼
    const interpColElements = document.querySelectorAll('.sl-col-interp');
    interpColElements.forEach(el => {
        el.style.display = (isSL && showInterpColumn) ? '' : 'none';
    });

    // 6. 주말집회 낭독자 컬럼 (한국어 회중 전용)
    const readerColElements = document.querySelectorAll('.kr-col-reader');
    readerColElements.forEach(el => {
        el.style.display = isSL ? 'none' : '';
    });
}

function renderMasterItemsUI() {
    // Categories
    const catContainer = document.getElementById('master-categories-list');
    if (catContainer) {
        catContainer.innerHTML = (masterItems.weekday_categories || []).map((cat, idx) => `
            <span class="badge-num" style="background:var(--gray-100); color:var(--gray-800); font-size:0.75rem; padding:4px 8px; border-radius:6px; border:1px solid var(--border); display:inline-flex; align-items:center; gap:6px;">
                <strong>${escapeHtml(cat.label)}</strong> <small style="color:var(--gray-500);">(${escapeHtml(cat.key)})</small>
                <i class="fas fa-times" onclick="deleteMasterCategory(${idx})" style="cursor:pointer; color:var(--danger); margin-left:4px;"></i>
            </span>
        `).join('');
    }

    // Task Types
    const taskContainer = document.getElementById('master-task-types-list');
    if (taskContainer) {
        taskContainer.innerHTML = (masterItems.task_types || []).map((task, idx) => `
            <span class="badge-num" style="background:rgba(147, 51, 234, 0.1); color:var(--purple); font-size:0.75rem; padding:4px 8px; border-radius:6px; border:1px solid rgba(147, 51, 234, 0.2); display:inline-flex; align-items:center; gap:6px;">
                <strong>${escapeHtml(task.label)}</strong> <small style="color:var(--gray-500);">(${escapeHtml(task.key)})</small>
                <i class="fas fa-times" onclick="deleteMasterTaskType(${idx})" style="cursor:pointer; color:var(--danger); margin-left:4px;"></i>
            </span>
        `).join('');
    }

    // Interpretation Grades
    const gradeContainer = document.getElementById('master-interp-grades-list');
    if (gradeContainer) {
        gradeContainer.innerHTML = (masterItems.interpretation_grades || []).map((g, idx) => `
            <span class="badge-num" style="background:rgba(16, 185, 129, 0.1); color:var(--success); font-size:0.75rem; padding:4px 8px; border-radius:6px; border:1px solid rgba(16, 185, 129, 0.2); display:inline-flex; align-items:center; gap:6px;">
                <strong>${escapeHtml(g)} 등급</strong>
                <i class="fas fa-times" onclick="deleteMasterInterpGrade(${idx})" style="cursor:pointer; color:var(--danger); margin-left:4px;"></i>
            </span>
        `).join('');
    }
}

function addMasterCategory() {
    const key = document.getElementById('input-new-cat-key').value.trim();
    const label = document.getElementById('input-new-cat-label').value.trim();
    if (!key || !label) return alert('코드와 표시 이름을 모두 입력하세요.');
    if (!masterItems.weekday_categories) masterItems.weekday_categories = [];
    masterItems.weekday_categories.push({ key, label });
    document.getElementById('input-new-cat-key').value = '';
    document.getElementById('input-new-cat-label').value = '';
    renderMasterItemsUI();
}

function deleteMasterCategory(idx) {
    if (!confirm('이 카테고리를 삭제하시겠습니까?')) return;
    masterItems.weekday_categories.splice(idx, 1);
    renderMasterItemsUI();
}

function addMasterTaskType() {
    const key = document.getElementById('input-new-task-key').value.trim();
    const label = document.getElementById('input-new-task-label').value.trim();
    if (!key || !label) return alert('코드와 표시 이름을 모두 입력하세요.');
    if (!masterItems.task_types) masterItems.task_types = [];
    masterItems.task_types.push({ key, label });
    document.getElementById('input-new-task-key').value = '';
    document.getElementById('input-new-task-label').value = '';
    renderMasterItemsUI();
}

function deleteMasterTaskType(idx) {
    if (!confirm('이 직무를 삭제하시겠습니까?')) return;
    masterItems.task_types.splice(idx, 1);
    renderMasterItemsUI();
}

function addMasterInterpGrade() {
    const grade = document.getElementById('input-new-interp-grade').value.trim().toUpperCase();
    if (!grade) return alert('등급명을 입력하세요.');
    if (!masterItems.interpretation_grades) masterItems.interpretation_grades = [];
    if (masterItems.interpretation_grades.includes(grade)) return alert('이미 존재하는 등급입니다.');
    masterItems.interpretation_grades.push(grade);
    document.getElementById('input-new-interp-grade').value = '';
    renderMasterItemsUI();
}

function deleteMasterInterpGrade(idx) {
    if (!confirm('이 등급을 삭제하시겠습니까?')) return;
    masterItems.interpretation_grades.splice(idx, 1);
    renderMasterItemsUI();
}

async function saveMasterItemsSettings() {
    showInterpTag = document.getElementById('opt-show-interp-tag')?.checked ?? true;
    showWeekdayInterpCheck = document.getElementById('opt-show-weekday-interp-check')?.checked ?? true;
    showSlCheck = document.getElementById('opt-show-sl-check')?.checked ?? true;
    showInterpColumn = document.getElementById('opt-show-interp-column')?.checked ?? true;

    // Read fonts & congregation name
    const congName = document.getElementById('congregation-name-input')?.value || '';
    const fontViewer = document.getElementById('font-viewer-select')?.value || 'Pretendard';
    const fontManager = document.getElementById('font-manager-select')?.value || 'Pretendard';
    const fontPrint = document.getElementById('font-print-select')?.value || 'Pretendard';

    localStorage.setItem('CONGREGATION_TYPE', congregationType);
    localStorage.setItem('SHOW_INTERP_TAG', showInterpTag ? 'true' : 'false');
    localStorage.setItem('SHOW_WEEKDAY_INTERP_CHECK', showWeekdayInterpCheck ? 'true' : 'false');
    localStorage.setItem('SHOW_SL_CHECK', showSlCheck ? 'true' : 'false');
    localStorage.setItem('SHOW_INTERP_COLUMN', showInterpColumn ? 'true' : 'false');
    localStorage.setItem('MASTER_ITEMS', JSON.stringify(masterItems));

    localStorage.setItem('congregationName', congName);
    localStorage.setItem('fontViewer', fontViewer);
    localStorage.setItem('fontManager', fontManager);
    localStorage.setItem('fontPrint', fontPrint);

    // Instantly apply Manager Font to body
    ensureFontLoaded(fontManager);
    applyFontToBody(fontManager);

    try {
        const now = new Date().toISOString();
        const settingsToUpsert = [
            { key: 'congregation_name', value: congName, updated_at: now },
            { key: 'font_viewer', value: fontViewer, updated_at: now },
            { key: 'font_manager', value: fontManager, updated_at: now },
            { key: 'font_print', value: fontPrint, updated_at: now },
            { key: 'congregation_type', value: congregationType, updated_at: now },
            { key: 'show_interp_tag', value: showInterpTag ? 'true' : 'false', updated_at: now },
            { key: 'show_weekday_interp_check', value: showWeekdayInterpCheck ? 'true' : 'false', updated_at: now },
            { key: 'show_sl_check', value: showSlCheck ? 'true' : 'false', updated_at: now },
            { key: 'show_interp_column', value: showInterpColumn ? 'true' : 'false', updated_at: now },
            { key: 'custom_master_items', value: JSON.stringify(masterItems), updated_at: now }
        ];

        const { error } = await supabaseClient.from('app_settings').upsert(settingsToUpsert, { onConflict: 'key' });
        if (error) console.warn('[MasterItems] DB save warning:', error);

        alert('기본 설정 및 기초 데이터가 저장되었습니다.');
        broadcastChange('회중 설정');
        applyCongregationModeUI();
        renderWeekdayTable();
        renderWeekendTable();
        renderPublishersTable();
    } catch(e) {
        console.error(e);
        alert('설정 저장 중 오류 발생: ' + e.message);
    }
}

const CATEGORY_MAP = [
    { val: 'top', short: '상단', full: '상단 (성경읽기/첫노래)' },
    { val: 'treasures', short: '보물', full: '보물 (성경에 담긴 보물)' },
    { val: 'ministry', short: '봉사', full: '봉사 (야외 봉사에 힘쓰십시오)' },
    { val: 'living', short: '생활', full: '생활 (그리스도인 생활)' },
    { val: 'sunday', short: '광고', full: '광고' }
];

function getCategoryOptions(selectedVal, expanded = false) {
    return CATEGORY_MAP.map(c => {
        const text = expanded ? c.full : c.short;
        const isMatch = (c.val === selectedVal || c.short === selectedVal || c.full === selectedVal);
        const selected = isMatch ? 'selected' : '';
        return `<option value="${c.val}" ${selected} title="${c.full}">${text}</option>`;
    }).join('');
}

window.expandCategorySelect = (selectEl) => {
    const val = selectEl.value;
    selectEl.innerHTML = getCategoryOptions(val, true);
};

window.collapseCategorySelect = (selectEl) => {
    const val = selectEl.value;
    selectEl.innerHTML = getCategoryOptions(val, false);
};

let activeContextMenuTarget = null; // { tableType, colIndex, colKey, isCore, label }

const defaultWeekdayCols = [
    { key: 'category', label: '분류', width: '60px', isCore: true, align: 'center' },
    { key: 'week_date', label: '주차', width: '105px', isCore: true, align: 'center' },
    { key: 'part_num', label: '부분', width: '65px', isCore: true, align: 'center' },
    { key: 'content', label: '내용(주제)', width: 'auto', minWidth: '180px', isCore: true, align: 'center' },
    { key: 'duration', label: '시간', width: '70px', isCore: true, align: 'center' },
    { key: 'assignee_1', label: '배정1', width: '72px', isCore: true, align: 'center' },
    { key: 'assignee_2', label: '배정2', width: '72px', isCore: true, align: 'center' },
    { key: 'interpreter', label: '통역', width: '40px', isCore: true, className: 'sl-col-weekday-interp', align: 'center' },
    { key: 'action', label: '관리', width: '100px', isCore: true, isAction: true, align: 'center' }
];

let weekdayCols = JSON.parse(localStorage.getItem('weekdayCols') || 'null') || defaultWeekdayCols.map(c => ({ ...c }));
weekdayCols.forEach(c => {
    c.align = 'center';
    if (c.key === 'interpreter') {
        c.className = 'sl-col-weekday-interp';
    }
    if (c.key === 'content' && !c.width) {
        c.width = 'auto';
        c.minWidth = '180px';
    }
    if ((c.key === 'assignee_1' || c.key === 'assignee_2') && !c.width) {
        c.width = '72px';
    }
    if (c.key === 'action' && !c.width) c.width = '100px';
});

const defaultWeekendCols = [
    { key: 'select', label: '선택', width: '40px', isCore: true, isSelect: true, align: 'center' },
    { key: 'meeting_date', label: '날짜', width: '90px', isCore: true, className: 'col-date', align: 'center' },
    { key: 'outline_no', label: '골자', width: '60px', isCore: true, align: 'center' },
    { key: 'topic', label: '주제', width: 'auto', minWidth: '160px', isCore: true, align: 'center' },
    { key: 'is_confirmed', label: 'SL', width: '40px', isCore: true, className: 'sl-col-check', align: 'center' },
    { key: 'speaker', label: '연사', width: '72px', isCore: true, align: 'center' },
    { key: 'congregation', label: '회중', width: '85px', isCore: true, align: 'center' },
    { key: 'speaker_contact', label: '연사연락처', width: '95px', isCore: true, align: 'center' },
    { key: 'inviter', label: '초대자', width: '72px', isCore: true, align: 'center' },
    { key: 'chairman', label: '사회', width: '72px', isCore: true, align: 'center' },
    { key: 'interpreter_name', label: '수어통역', width: '72px', isCore: true, className: 'sl-col-interp', align: 'center' },
    { key: 'reader', label: '파수대', width: '72px', isCore: true, align: 'center' },
    { key: 'bible_reader', label: '낭독', width: '72px', isCore: true, className: 'kr-col-reader', align: 'center' },
    { key: 'prayer', label: '기도', width: '72px', isCore: true, align: 'center' },
    { key: 'action', label: '관리', width: '130px', isCore: true, isAction: true, align: 'center' }
];

let weekendCols = JSON.parse(localStorage.getItem('weekendCols') || 'null') || defaultWeekendCols.map(c => ({ ...c }));
weekendCols.forEach(c => {
    c.align = 'center';
    if (c.key === 'topic' && !c.width) {
        c.width = 'auto';
        c.minWidth = '160px';
    }
    if (['speaker', 'chairman', 'interpreter_name', 'reader', 'bible_reader', 'prayer', 'inviter'].includes(c.key) && !c.width) {
        c.width = '72px';
    }
});

// ==========================================
// 컬럼 너비 마우스 드래그 조절 (평일/주말 공통)
// ==========================================
window.startColumnResize = (e, tableType, colIndex) => {
    e.preventDefault();
    e.stopPropagation();

    const th = e.target.closest('th');
    if (!th) return;

    const cols = tableType === 'weekday' ? weekdayCols : weekendCols;
    const col = cols[colIndex];
    if (!col) return;

    const startX = e.touches ? e.touches[0].clientX : e.clientX;
    const startWidth = th.getBoundingClientRect().width;
    const resizerEl = e.target;

    resizerEl.classList.add('resizing');
    document.body.classList.add('is-col-resizing');

    let latestWidth = Math.round(startWidth);

    const onMove = (moveEvent) => {
        const currentX = moveEvent.touches ? moveEvent.touches[0].clientX : moveEvent.clientX;
        const delta = currentX - startX;
        latestWidth = Math.max(36, Math.round(startWidth + delta));
        th.style.width = `${latestWidth}px`;
        th.style.minWidth = `${latestWidth}px`;
    };

    const onEnd = () => {
        resizerEl.classList.remove('resizing');
        document.body.classList.remove('is-col-resizing');
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onEnd);
        document.removeEventListener('touchmove', onMove);
        document.removeEventListener('touchend', onEnd);
        document.removeEventListener('touchcancel', onEnd);

        col.width = `${latestWidth}px`;
        col.minWidth = `${latestWidth}px`;
        saveColumnConfig(tableType);
    };

    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onEnd);
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', onEnd);
    document.addEventListener('touchcancel', onEnd);
};

window.resetColumnWidth = (e, tableType, colIndex) => {
    e.preventDefault();
    e.stopPropagation();
    const cols = tableType === 'weekday' ? weekdayCols : weekendCols;
    const defaults = tableType === 'weekday' ? defaultWeekdayCols : defaultWeekendCols;
    const col = cols[colIndex];
    if (!col) return;
    const def = defaults.find(d => d.key === col.key);
    col.width = def?.width || '100px';
    if (def?.minWidth) col.minWidth = def.minWidth;
    else delete col.minWidth;
    saveColumnConfig(tableType);
};

// ==========================================
// 평일/주말 집회 배정칸 팝업 트리거 (PC: Ctrl+좌클릭 / 모바일: 2초 길게 누름)
// + 동일 배정자 이름 실시간 하이라이트 (연속/중복 배정 체크)
// ==========================================
let assigneeLongPressTimer = null;
let activeHelperTableType = 'weekday';

window.handleAssigneeClick = (e, rowIdx, field, tableType = 'weekday') => {
    if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        e.stopPropagation();
        openAssignmentHelper(rowIdx, field, tableType);
    }
};

window.handleAssigneeTouchStart = (e, rowIdx, field, tableType = 'weekday') => {
    clearTimeout(assigneeLongPressTimer);
    assigneeLongPressTimer = setTimeout(() => {
        assigneeLongPressTimer = null;
        if (navigator.vibrate) navigator.vibrate(30);
        if (document.activeElement && document.activeElement.blur) {
            document.activeElement.blur();
        }
        openAssignmentHelper(rowIdx, field, tableType);
    }, 2000);
};

window.handleAssigneeTouchEnd = () => {
    if (assigneeLongPressTimer) {
        clearTimeout(assigneeLongPressTimer);
        assigneeLongPressTimer = null;
    }
};

window.clearAssigneeHighlights = () => {
    document.querySelectorAll('.data-table input.name-match-highlight, .data-table input.name-match-active').forEach(el => {
        el.classList.remove('name-match-highlight', 'name-match-active');
    });
};

window.highlightMatchingAssignees = (inputEl, tableId) => {
    window.clearAssigneeHighlights();
    if (!inputEl) return;
    const raw = (inputEl.value || '').trim();
    if (!raw) return;

    const tbl = document.getElementById(tableId);
    if (!tbl) return;

    const allInputs = tbl.querySelectorAll('input[data-assignee-cell="1"]');
    let matchCount = 0;
    allInputs.forEach(el => {
        const val = (el.value || '').trim();
        if (!val) return;
        const isMatch = (val === raw) || (raw.length >= 2 && val.includes(raw));
        if (isMatch) {
            matchCount++;
            if (el === inputEl) {
                el.classList.add('name-match-active');
            } else {
                el.classList.add('name-match-highlight');
            }
        }
    });
    if (matchCount <= 1) {
        inputEl.classList.remove('name-match-active');
    }
};

function checkIsSuperAdmin() {
    if (typeof adminInfo === 'undefined' || !adminInfo) return false;
    const role = (adminInfo.role || '').toLowerCase();
    return role === 'superadmin' || role === 'super_admin' || adminInfo.is_super === true;
}

window.openHeaderContextMenu = (e, tableType, colIndex) => {
    e.preventDefault();
    e.stopPropagation();

    // 일반 관리자는 마우스 우측 팝업 메뉴를 아예 작동시키지 않음 (메시지창 없음)
    if (!checkIsSuperAdmin()) {
        return;
    }

    const cols = tableType === 'weekday' ? weekdayCols : weekendCols;
    const col = cols[colIndex];
    if (!col) return;

    activeContextMenuTarget = {
        tableType,
        colIndex,
        colKey: col.key,
        isCore: !!col.isCore,
        label: col.label
    };

    const menu = document.getElementById('table-header-context-menu');
    if (!menu) return;

    menu.style.display = 'block';
    menu.style.left = `${e.clientX}px`;
    menu.style.top = `${e.clientY}px`;
};

window.hideHeaderContextMenu = () => {
    const menu = document.getElementById('table-header-context-menu');
    if (menu) menu.style.display = 'none';
};

document.addEventListener('click', () => window.hideHeaderContextMenu());
document.addEventListener('scroll', () => window.hideHeaderContextMenu(), true);

window.executeColumnMenuAction = (actionType) => {
    window.hideHeaderContextMenu();
    if (!activeContextMenuTarget) return;

    if (!checkIsSuperAdmin()) return;

    const { tableType, colIndex, isCore, label } = activeContextMenuTarget;
    const cols = tableType === 'weekday' ? weekdayCols : weekendCols;

    if (actionType === 'insert_left' || actionType === 'insert_right') {
        const newLabel = prompt('추가할 열 항목 이름을 입력하세요:', '새 열');
        if (!newLabel || !newLabel.trim()) return;

        const widthInput = prompt(`'${newLabel.trim()}' 열의 기본 너비를 입력하세요 (auto 또는 숫자px / 기본값: 85):`, '85');
        let widthVal = '85px';
        if (widthInput !== null && widthInput.trim()) {
            if (widthInput.trim().toLowerCase() === 'auto') {
                widthVal = 'auto';
            } else {
                const parsedWidth = parseInt(widthInput.replace(/[^0-9]/g, ''));
                if (!isNaN(parsedWidth) && parsedWidth >= 30) {
                    widthVal = parsedWidth + 'px';
                }
            }
        }

        const defaultMin = widthVal !== 'auto' ? parseInt(widthVal) : '150';
        const minWidthInput = prompt(`'${newLabel.trim()}' 열의 최소 너비(min-width)를 입력하세요 (숫자px / 없으면 엔터):`, defaultMin);
        let minWidthVal = null;
        if (minWidthInput !== null && minWidthInput.trim()) {
            const parsedMin = parseInt(minWidthInput.replace(/[^0-9]/g, ''));
            if (!isNaN(parsedMin) && parsedMin >= 20) {
                minWidthVal = parsedMin + 'px';
            }
        }

        const newColKey = 'col_custom_' + Date.now();
        const newCol = {
            key: newColKey,
            label: newLabel.trim(),
            width: widthVal,
            minWidth: minWidthVal,
            isCore: false,
            align: 'center'
        };

        const targetIdx = actionType === 'insert_left' ? colIndex : colIndex + 1;
        cols.splice(targetIdx, 0, newCol);

        saveColumnConfig(tableType);
    } else if (actionType === 'resize_col') {
        const curCol = cols[colIndex];
        const curW = curCol.width || '85px';
        const curMinW = curCol.minWidth || (curW !== 'auto' ? curW : '');

        const newWidthInput = prompt(`[${label}] 열의 기본 너비를 입력하세요 (auto 또는 숫자px):`, curW);
        if (newWidthInput === null) return;

        let newW = curW;
        if (newWidthInput.trim().toLowerCase() === 'auto') {
            newW = 'auto';
        } else if (newWidthInput.trim()) {
            const parsedWidth = parseInt(newWidthInput.replace(/[^0-9]/g, ''));
            if (!isNaN(parsedWidth) && parsedWidth >= 30) {
                newW = parsedWidth + 'px';
            }
        }

        const newMinInput = prompt(`[${label}] 열의 최소 너비(min-width)를 입력하세요 (숫자px / 없으면 엔터):`, curMinW ? parseInt(curMinW) : '');
        let newMinW = null;
        if (newMinInput !== null && newMinInput.trim()) {
            const parsedMin = parseInt(newMinInput.replace(/[^0-9]/g, ''));
            if (!isNaN(parsedMin) && parsedMin >= 20) {
                newMinW = parsedMin + 'px';
            }
        }

        curCol.width = newW;
        curCol.minWidth = newMinW;

        saveColumnConfig(tableType);
    } else if (actionType === 'rename_col') {
        const newName = prompt('[' + label + '] 열의 새 이름을 입력하세요:', label);
        if (!newName || !newName.trim() || newName.trim() === label) return;

        cols[colIndex].label = newName.trim();
        saveColumnConfig(tableType);
    } else if (actionType === 'delete_col') {
        if (isCore) {
            if (!confirm('🚨 경고: 최고관리자 권한으로 시스템 기본 열 [' + label + ']을(를) 삭제합니다. 계속하시겠습니까?')) {
                return;
            }
        } else {
            if (!confirm('[' + label + '] 열을 삭제하시겠습니까?')) return;
        }

        cols.splice(colIndex, 1);
        saveColumnConfig(tableType);
    }
};

async function saveColumnConfig(tableType) {
    const cols = tableType === 'weekday' ? weekdayCols : weekendCols;
    const storageKey = tableType === 'weekday' ? 'weekdayCols' : 'weekendCols';
    const dbKey = tableType === 'weekday' ? 'weekday_cols_config' : 'weekend_cols_config';

    localStorage.setItem(storageKey, JSON.stringify(cols));

    if (tableType === 'weekday') renderWeekdayTable();
    else renderWeekendTable();

    if (typeof supabaseClient !== 'undefined' && supabaseClient) {
        try {
            await supabaseClient.from('app_settings').upsert([
                { key: dbKey, value: JSON.stringify(cols), updated_at: new Date().toISOString() }
            ]);
        } catch (e) {
            console.error('[saveColumnConfig] Sync error:', e);
        }
    }
}

function renderWeekdayTable() {
    const thead = document.querySelector('#weekday-data-table thead tr');
    if (thead) {
        thead.innerHTML = weekdayCols.map((col, idx) => {
            const cls = col.className ? ` class="${col.className}"` : '';
            const minW = col.minWidth ? `min-width:${col.minWidth};` : (col.width ? `min-width:${col.width};` : '');
            const style = `style="width:${col.width || 'auto'}; ${minW} text-align:center; cursor:context-menu;"`;
            return `<th${cls} ${style} oncontextmenu="openHeaderContextMenu(event, 'weekday', ${idx})" title="경계 드래그: 열 너비 조정 / 경계 더블클릭: 기본 너비 복원">${escapeHtml(col.label)}<div class="col-resizer" onmousedown="startColumnResize(event, 'weekday', ${idx})" ontouchstart="startColumnResize(event, 'weekday', ${idx})" ondblclick="resetColumnWidth(event, 'weekday', ${idx})" title="드래그하여 열 너비 조정 (더블클릭 시 초기화)"></div></th>`;
        }).join('');
    }

    const tbody = document.querySelector('#weekday-data-table tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    const displayData = currentWeekFilter === 'all'
        ? weekdayData
        : weekdayData.filter(d => d.week_date === currentWeekFilter);

    displayData.forEach((row) => {
        const originalIdx = weekdayData.indexOf(row);
        const tr = document.createElement('tr');

        let rowCellsHtml = weekdayCols.map(col => {
            if (col.key === 'category') {
                const catFull = CATEGORY_MAP.find(c => c.val === row.category || c.short === row.category)?.full || '';
                return `<td><select onchange="updateWeekdayData(${originalIdx}, 'category', this.value); collapseCategorySelect(this);" onmousedown="expandCategorySelect(this);" onblur="collapseCategorySelect(this);" title="${escapeHtml(catFull)}" style="border:none; background:transparent; font-size:0.8rem; width:100%; cursor:pointer; padding:0 2px;">${getCategoryOptions(row.category, false)}</select></td>`;
            } else if (col.key === 'week_date') {
                return `<td style="text-align:center;"><input type="text" value="${escapeHtml(row.week_date || '')}" title="${escapeHtml(row.week_date || '')}" oninput="this.title=this.value" onmouseenter="this.title=this.value" onchange="updateWeekdayData(${originalIdx}, 'week_date', this.value)" style="border:none; background:transparent; text-align:center; font-size:0.8rem;"></td>`;
            } else if (col.key === 'part_num') {
                return `<td style="text-align:center;"><input type="text" value="${escapeHtml(row.part_num || '')}" title="${escapeHtml(row.part_num || '')}" oninput="this.title=this.value" onmouseenter="this.title=this.value" onchange="updateWeekdayData(${originalIdx}, 'part_num', this.value)" style="border:none; background:transparent; text-align:center; font-size:0.8rem;"></td>`;
            } else if (col.key === 'content') {
                return `<td><input type="text" value="${escapeHtml(row.content || '')}" title="${escapeHtml(row.content || '')}" oninput="this.title=this.value" onmouseenter="this.title=this.value" onchange="updateWeekdayData(${originalIdx}, 'content', this.value)" style="border:none; background:transparent;"></td>`;
            } else if (col.key === 'duration') {
                return `<td style="text-align:center;"><input type="text" value="${escapeHtml(row.duration || '')}" title="${escapeHtml(row.duration || '')}" oninput="this.title=this.value" onmouseenter="this.title=this.value" onchange="updateWeekdayData(${originalIdx}, 'duration', this.value)" style="border:none; background:transparent; text-align:center;"></td>`;
            } else if (col.key === 'assignee_1') {
                return `<td><input type="text" data-assignee-cell="1" value="${escapeHtml(row.assignee_1 || '')}" title="${escapeHtml(row.assignee_1 || '')} (PC: Ctrl+클릭 / 모바일: 2초 길게 누르면 추천 팝업)" oninput="this.title=this.value; highlightMatchingAssignees(this, 'weekday-data-table')" onfocus="highlightMatchingAssignees(this, 'weekday-data-table')" onblur="clearAssigneeHighlights()" onmouseenter="this.title=this.value" onchange="updateWeekdayData(${originalIdx}, 'assignee_1', this.value)" onclick="handleAssigneeClick(event, ${originalIdx}, 'assignee_1', 'weekday')" ontouchstart="handleAssigneeTouchStart(event, ${originalIdx}, 'assignee_1', 'weekday')" ontouchend="handleAssigneeTouchEnd()" ontouchmove="handleAssigneeTouchEnd()" ontouchcancel="handleAssigneeTouchEnd()" placeholder="Ctrl+클릭" style="border:none; background:transparent;"></td>`;
            } else if (col.key === 'assignee_2') {
                return `<td><input type="text" data-assignee-cell="1" value="${escapeHtml(row.assignee_2 || '')}" title="${escapeHtml(row.assignee_2 || '')} (PC: Ctrl+클릭 / 모바일: 2초 길게 누르면 추천 팝업)" oninput="this.title=this.value; highlightMatchingAssignees(this, 'weekday-data-table')" onfocus="highlightMatchingAssignees(this, 'weekday-data-table')" onblur="clearAssigneeHighlights()" onmouseenter="this.title=this.value" onchange="updateWeekdayData(${originalIdx}, 'assignee_2', this.value)" onclick="handleAssigneeClick(event, ${originalIdx}, 'assignee_2', 'weekday')" ontouchstart="handleAssigneeTouchStart(event, ${originalIdx}, 'assignee_2', 'weekday')" ontouchend="handleAssigneeTouchEnd()" ontouchmove="handleAssigneeTouchEnd()" ontouchcancel="handleAssigneeTouchEnd()" placeholder="Ctrl+클릭" style="border:none; background:transparent;"></td>`;
            } else if (col.key === 'interpreter') {
                return `<td class="sl-col-weekday-interp" style="text-align:center;"><input type="checkbox" ${row.interpreter === 'Y' ? 'checked' : ''} onchange="updateWeekdayData(${originalIdx}, 'interpreter', this.checked ? 'Y' : 'N')"></td>`;
            } else if (col.key === 'action') {
                return `<td style="text-align:center;">
                    <div class="action-btn-group">
                        <button class="btn-mini" onclick="insertRow(${originalIdx})" style="background: #00b894;" title="추가"><i class="fas fa-plus"></i></button>
                        <button class="btn-mini" onclick="clearRow(${originalIdx})" style="background: #e17055;" title="내용 초기화"><i class="fas fa-eraser"></i></button>
                        <button class="btn-mini" onclick="deleteRow(${originalIdx})" style="background: #d63031;" title="행 삭제"><i class="fas fa-trash"></i></button>
                    </div>
                </td>`;
            } else {
                const val = row[col.key] || '';
                return `<td><input type="text" value="${escapeHtml(val)}" title="${escapeHtml(val)}" oninput="this.title=this.value" onmouseenter="this.title=this.value" onchange="updateWeekdayData(${originalIdx}, '${col.key}', this.value)" style="border:none; background:transparent;"></td>`;
            }
        }).join('');

        tr.innerHTML = rowCellsHtml;
        tbody.appendChild(tr);
    });

    applyCongregationModeUI();
}

window.updateWeekdayData = (idx, field, value) => {
    weekdayData[idx][field] = value;
    window.hasUnsavedChanges = true;
    if ((field === 'assignee_1' || field === 'assignee_2') && value) {
        checkPublisherRemarks(value);
        checkPartnerExclusion(idx);
    }
};

function checkPublisherRemarks(name) {
    if (!name) return;
    const pub = publishers.find(p => p.name.trim() === name.trim());
    if (pub && pub.remarks && pub.remarks.trim() !== '') {
        alert(`[전도인 비고 안내 - ${pub.name}]\n${pub.remarks}`);
    }
}

function checkPartnerExclusion(idx) {
    const row = weekdayData[idx];
    if (!row) return;
    
    console.log('[디버그] checkPartnerExclusion 실행 - 카테고리:', row.category, '행:', row);
    
    // 야외 봉사(ministry) 파트에서만 적용됨
    if (row.category !== 'ministry') {
        console.log('[디버그] 야외 봉사(ministry) 파트가 아니므로 검사를 스킵합니다.');
        return;
    }
    
    const name1 = (row.assignee_1 || '').trim().replace(/\s+/g, '');
    const name2 = (row.assignee_2 || '').trim().replace(/\s+/g, '');
    
    console.log('[디버그] 배정된 전도인 이름:', name1, ' / ', name2);
    
    if (name1 && name2) {
        const pub1 = publishers.find(p => (p.name || '').trim().replace(/\s+/g, '') === name1);
        const pub2 = publishers.find(p => (p.name || '').trim().replace(/\s+/g, '') === name2);
        
        console.log('[디버그] 찾은 전도인 명단 매칭:', pub1, pub2);
        
        if (pub1 && pub2) {
            const excludes1 = (pub1.excluded_names || '').split(',').map(s => s.trim().replace(/\s+/g, '')).filter(Boolean);
            const excludes2 = (pub2.excluded_names || '').split(',').map(s => s.trim().replace(/\s+/g, '')).filter(Boolean);
            
            const normName1 = pub1.name.trim().replace(/\s+/g, '');
            const normName2 = pub2.name.trim().replace(/\s+/g, '');
            
            console.log('[디버그] 제외 리스트:', normName1, '=>', excludes1, '|', normName2, '=>', excludes2);
            
            if (excludes1.includes(normName2) || excludes2.includes(normName1)) {
                alert(`[배정 경고]\n'${pub1.name}' 전도인과 '${pub2.name}' 전도인은 함께 배정할 수 없는 제외 대상입니다.`);
            } else {
                console.log('[디버그] 제외 대상 관계가 아닙니다. 정상 배정 가능.');
            }
        } else {
            console.log('[디버그] 전도인 명단에서 배정1 또는 배정2 이름을 찾지 못해 검사를 생략합니다. (임의 이름 입력 등)');
        }
    }
}

function hasPartnerExclusionViolation() {
    console.log('[디버그] 저장 전 전체 제외 대상 검사 시작. 데이터 수:', weekdayData.length);
    for (let i = 0; i < weekdayData.length; i++) {
        const row = weekdayData[i];
        if (row.category !== 'ministry') continue;
        
        const name1 = (row.assignee_1 || '').trim().replace(/\s+/g, '');
        const name2 = (row.assignee_2 || '').trim().replace(/\s+/g, '');
        
        if (name1 && name2) {
            const pub1 = publishers.find(p => (p.name || '').trim().replace(/\s+/g, '') === name1);
            const pub2 = publishers.find(p => (p.name || '').trim().replace(/\s+/g, '') === name2);
            
            if (pub1 && pub2) {
                const excludes1 = (pub1.excluded_names || '').split(',').map(s => s.trim().replace(/\s+/g, '')).filter(Boolean);
                const excludes2 = (pub2.excluded_names || '').split(',').map(s => s.trim().replace(/\s+/g, '')).filter(Boolean);
                
                const normName1 = pub1.name.trim().replace(/\s+/g, '');
                const normName2 = pub2.name.trim().replace(/\s+/g, '');
                
                if (excludes1.includes(normName2) || excludes2.includes(normName1)) {
                    alert(`[저장 실패]\n${row.week_date} 주간의 '${row.part_num} ${row.content}' 항목에서\n'${pub1.name}' 전도인과 '${pub2.name}' 전도인은 함께 배정할 수 없는 제외 대상입니다. 수정 후 다시 저장해주세요.`);
                    return true;
                }
            }
        }
    }
    console.log('[디버그] 저장 전 검증 완료. 위반 사항 없음.');
    return false;
}

window.deleteRow = (idx) => {
    if (confirm('이 행을 삭제하시겠습니까?')) {
        const item = weekdayData[idx];
        if (item.id) deletedIds.push(item.id);
        weekdayData.splice(idx, 1);
        renderWeekdayTable();
    }
};

window.insertRow = (idx) => {
    const prevRow = weekdayData[idx];
    const newRow = {
        category: prevRow.category || 'living',
        week_date: prevRow.week_date || '',
        part_num: '',
        content: '',
        duration: '',
        assignee_1: '',
        assignee_2: '',
        sheet_type: '평일집회',
        sort_order: 0 // Will be handled on save or fixed locally
    };

    // Insert after current index
    weekdayData.splice(idx + 1, 0, newRow);

    // Recalculate sort orders for all to be safe
    weekdayData.forEach((row, i) => {
        row.sort_order = i + 1;
    });

    renderWeekdayTable();
};

async function fetchWolData() {
    const url = document.getElementById('wol-url-input').value;
    if (!url) return alert('URL을 입력하세요.');

    let html = '';
    try {
        const proxyUrl = `https://corsproxy.io/?${encodeURIComponent(url)}`;
        const response = await fetch(proxyUrl);
        if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);
        html = await response.text();
    } catch (err1) {
        console.log('corsproxy.io failed, trying first fallback (codetabs)...', err1);
        try {
            const fallbackUrl = `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(url)}`;
            const response2 = await fetch(fallbackUrl);
            if (!response2.ok) throw new Error(`Fallback HTTP Error: ${response2.status}`);
            html = await response2.text();
        } catch (err2) {
            console.log('codetabs failed, trying second fallback (allorigins)...', err2);
            try {
                const fallbackUrl2 = `https://api.allorigins.win/get?url=${encodeURIComponent(url)}`;
                const response3 = await fetch(fallbackUrl2);
                if (!response3.ok) throw new Error(`AllOrigins HTTP Error: ${response3.status}`);
                const json = await response3.json();
                html = json.contents;
            } catch (err3) {
                console.error(err3);
                return alert('목록 서버가 JW.org 보안 또는 CORS 프록시 장애로 차단되었습니다. 아래에 있는 [수동 붙여넣기 모드] 버튼을 눌러 수동으로 파싱해주세요.');
            }
        }
    }

    await parseWolHtml(html);
}

async function parseWolHtml(html) {

    try {
        const parser = new DOMParser();
        const doc = parser.parseFromString(html, 'text/html');

        let defaultWeekDate = '';
        const titleElem = doc.querySelector('h1');
        if (titleElem) defaultWeekDate = titleElem.textContent.trim();

        // defaultWeekDate에 연도가 없는 경우(예: '1월 4-10일'), 문서 제목이나 URL에서 연도를 감지하여 자동 보완
        if (defaultWeekDate && !defaultWeekDate.match(/\b\d{2,4}\s*년/)) {
            const pageTitle = doc.querySelector('title')?.textContent || '';
            const wolUrlInput = document.getElementById('wol-url-input')?.value || '';
            const yearMatch = pageTitle.match(/\b(20\d\d)\b/) || wolUrlInput.match(/\b(20\d\d)\b/);
            if (yearMatch) {
                defaultWeekDate = `${yearMatch[1]}년 ${defaultWeekDate}`;
            }
        }

        let weekDate = prompt('집회 주간 날짜를 입력하세요. (연도 포함 권장, 예: 2027년 1월 4-10일)', defaultWeekDate);
        if (!weekDate) { showLoading(false); return; }

        let bibleRange = '';
        const allLinks = doc.querySelectorAll('a');
        for (let i = 0; i < allLinks.length; i++) {
            let href = allLinks[i].getAttribute('href') || '';
            // The first Bible citation link in the WOL meeting page is the weekly reading range
            if (href.includes('/bc/') || href.includes('/b/')) {
                bibleRange = allLinks[i].textContent.trim();
                break;
            }
        }

        if (!bibleRange) {
            bibleRange = prompt('주간 성경읽기 범위를 파싱하지 못했습니다. 직접 입력해주세요 (예: 이사야 52-53장)', '');
        } else {
            let confirmRange = prompt('자동 추출된 주간 성경읽기 범위입니다. 맞으면 확인(엔터)을 눌러주세요', bibleRange);
            if (confirmRange === null) { showLoading(false); return; }
            bibleRange = confirmRange;
        }

        let newParts = [];
        let sortCounter = (weekdayData.length > 0) ? Math.max(...weekdayData.map(d => d.sort_order || 0)) + 1 : 1;

        if (bibleRange) {
            newParts.push({ category: 'top', week_date: weekDate, part_num: '', content: bibleRange, duration: '', assignee_1: '', assignee_2: '', sheet_type: '평일집회', sort_order: sortCounter++ });
        }

        const elements = doc.querySelectorAll('h2, h3, p');
        let currentSection = 'treasures';
        let hasFoundStartSong = false;
        let pendingPart = null;
        let lastSongText = '';

        let lastAddedText = "";
        elements.forEach(el => {
            let text = el.textContent.trim().replace(/\s+/g, ' ');
            if (!text || text === lastAddedText) return;
            lastAddedText = text;

            if (text.includes('성경에 담긴 보물')) { currentSection = 'treasures'; return; }
            if (text.includes('야외 봉사에 힘쓰십시오')) { currentSection = 'ministry'; return; }
            if (text.includes('그리스도인 생활')) { currentSection = 'living'; return; }

            // Title and Top level parsing
            if (text.startsWith('노래') && !text.includes('맺음말') && !hasFoundStartSong && currentSection === 'treasures') {
                hasFoundStartSong = true;

                let cleanText = text;
                let duration = "";

                const durationMatch = cleanText.match(/\(([^)]*?분)\)/);
                if (durationMatch) {
                    duration = durationMatch[0];
                    cleanText = cleanText.replace(duration, "").trim();
                }

                // Deduplicate repetitive phrases
                const prayerSuffix = " 및 기도 | 소개말";
                if (cleanText.includes(prayerSuffix + " " + prayerSuffix)) {
                    cleanText = cleanText.replace(prayerSuffix + " " + prayerSuffix, prayerSuffix).trim();
                }

                newParts.push({
                    category: 'top',
                    week_date: weekDate,
                    part_num: '',
                    content: cleanText,
                    duration: duration,
                    assignee_1: '', assignee_2: '',
                    sheet_type: '평일집회',
                    sort_order: sortCounter++
                });
            }
            else if (text.startsWith('노래') && currentSection === 'living' && !text.includes('맺음말')) {
                if (lastSongText !== text) {
                    newParts.push({ category: 'living', week_date: weekDate, part_num: '', content: text, duration: '', assignee_1: '', assignee_2: '', sheet_type: '평일집회', sort_order: sortCounter++ });
                    lastSongText = text;
                }
            }
            else {
                let matchCombined = text.match(/^(\d+)\.\s*(.*?)\((.*?분)\)(.*)?$/);
                if (matchCombined) {
                    let partNum = matchCombined[1] + ".";
                    let contentTitle = matchCombined[2].trim();
                    let durationStr = '(' + matchCombined[3] + ')';

                    if (matchCombined[4]) contentTitle += ' ' + matchCombined[4].trim();

                    newParts.push({
                        category: currentSection,
                        week_date: weekDate,
                        part_num: partNum,
                        content: contentTitle,
                        duration: durationStr,
                        assignee_1: '', assignee_2: '',
                        sheet_type: '평일집회',
                        sort_order: sortCounter++
                    });
                    pendingPart = null;
                }
                else if (text.includes('맺음말') && text.includes('분)')) {
                    // "맺음�?(3�? | ?�래 130 �?기도"
                    let matchEnd = text.match(/^(.*?)\((.*?분)\)(.*)/);
                    if (matchEnd) {
                        newParts.push({
                            category: 'living',
                            week_date: weekDate,
                            part_num: '맺음말',
                            content: matchEnd[3].replace('|', '').trim(),
                            duration: '(' + matchEnd[2] + ')',
                            assignee_1: '', assignee_2: '',
                            sheet_type: '평일집회',
                            sort_order: sortCounter++
                        });
                    }
                    pendingPart = null;
                }
                else {
                    // Check if it's JUST the title "1. 예수께서의 이로운 사랑의.." without time
                    let matchTitle = text.match(/^(\d+)\.\s*(.+)/);
                    if (matchTitle && !text.includes('분)')) {
                        pendingPart = {
                            category: currentSection,
                            week_date: weekDate,
                            part_num: matchTitle[1] + ".",
                            content: matchTitle[2].trim(),
                            duration: '',
                            assignee_1: '', assignee_2: '',
                            sheet_type: '평일집회',
                            sort_order: sortCounter++
                        };
                        newParts.push(pendingPart);
                    }
                    // Check if we have a pending part and this text contains a time like `(XX�?`
                    else if (pendingPart && text.indexOf('분)') !== -1) {
                        let matchDuration = text.match(/\((.*?분)\)(.*)/);
                        if (matchDuration) {
                            pendingPart.duration = '(' + matchDuration[1] + ')';
                            let extraContent = matchDuration[2].trim();
                            if (extraContent) {
                                pendingPart.content += ' ' + extraContent;
                            }
                            pendingPart = null; // Completed this part
                        }
                    }
                }
            }
        });


        if (newParts.length > 0) {
            weekdayData = [...weekdayData, ...newParts];
            currentWeekFilter = weekDate; // Switch to the newly fetched week
            renderWeekdayTable();
            updateWeekFilterDropdown();
            alert(`${newParts.length}개의 항목이 파싱/배치 되었습니다.\n내부 데이터를 확인하고 반드시 [최종 변경사항 저장]을 누르세요.`);
        } else {
            alert('파싱된 항목이 없습니다.');
        }

    } catch (e) {
        console.error(e);
        alert('스크래핑 중 오류가 발생했습니다.');
    }

}

async function saveData() {
    if (hasPartnerExclusionViolation()) {
        return;
    }

    try {
        if (deletedIds.length > 0) {
            const { error: delErr } = await supabaseClient
                .from('schedules')
                .delete()
                .in('id', deletedIds);
            if (delErr) throw delErr;
            deletedIds = [];
        }

        const toInsert = weekdayData.filter(d => !d.id).map(d => {
            return {
                category: d.category,
                week_date: d.week_date,
                part_num: d.part_num,
                content: d.content,
                duration: d.duration,
                assignee_1: d.assignee_1,
                assignee_2: d.assignee_2,
                sheet_type: d.sheet_type,
                sort_order: d.sort_order
            };
        });

        if (toInsert.length > 0) {
            const { error: insErr } = await supabaseClient
                .from('schedules')
                .insert(toInsert);
            if (insErr) throw insErr;
        }

        const toUpdate = weekdayData.filter(d => d.id);
        if (toUpdate.length > 0) {
            const { error: updErr } = await supabaseClient
                .from('schedules')
                .upsert(toUpdate);
            if (updErr) throw updErr;
        }

        window.hasUnsavedChanges = false;
        alert('데이터가 성공적으로 저장되었습니다.');
        broadcastChange('평일집회');
        await syncAssignmentHistory('weekday'); // 이력 동기화 추가
        loadAllData();
    } catch (error) {
        console.error('Save error:', error);
        alert('저장 중 오류가 발생했습니다.');
    } finally {

    }
}

function broadcastChange(tabType) {
    if (presenceChannel) {
        presenceChannel.send({
            type: 'broadcast',
            event: 'data_saved',
            payload: { adminName: adminInfo.name, tabType: tabType }
        });
    }
}

function showSyncToast(adminName, tabType) {
    const toast = document.createElement('div');
    toast.className = 'sync-toast';
    toast.innerHTML = `
        <div style="background:#fff; padding:15px; border-radius:8px; box-shadow:0 4px 6px rgba(0,0,0,0.1);">
            <strong>${adminName}</strong>님이 <strong>${tabType}</strong> 데이터를 업데이트했습니다.
            <button onclick="location.reload()" style="margin-left:10px; cursor:pointer;">지�??�로고침</button>
        </div>
    `;
    toast.style.position = 'fixed';
    toast.style.bottom = '20px';
    toast.style.right = '20px';
    toast.style.zIndex = '9999';
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 10000);
}



function updateWeekFilterDropdown() {
    const filter = document.getElementById('week-filter');
    if (!filter) return;

    // Get unique week dates
    const uniqueWeeks = [...new Set(weekdayData.map(d => d.week_date).filter(w => w))];

    // Custom sort: Use parseWeekDate helper
    uniqueWeeks.sort((a, b) => {
        const dateA = parseWeekDate(a);
        const dateB = parseWeekDate(b);
        if (!dateA || !dateB) return a.localeCompare(b);
        return dateA.start - dateB.start;
    });

    let html = '<option value="all">전체 보기</option>';
    uniqueWeeks.forEach(w => {
        html += `<option value="${w}" ${w === currentWeekFilter ? 'selected' : ''}>${w}</option>`;
    });
    filter.innerHTML = html;

    // 배정 관리 탭의 주차 필터도 함께 갱신
    const assignFilter = document.getElementById('assign-week-filter');
    if (assignFilter) {
        let assignHtml = '<option value="all">전체 주차</option>';
        uniqueWeeks.forEach(w => {
            assignHtml += `<option value="${w}">${w}</option>`;
        });
        assignFilter.innerHTML = assignHtml;
    }
}
async function loadNavLinks() {

    try {
        // Load nav links
        const { data: navData, error: navErr } = await supabaseClient
            .from('navigation_links')
            .select('*')
            .order('sort_order', { ascending: true });

        if (navErr) {
            console.warn('[NavLinks] Failed or table missing:', navErr.message || navErr);
            navLinks = [];
        } else {
            navLinks = navData || [];
        }
        deletedNavIds = [];
        renderNavLinks();

        // Load app settings
        const { data: settingsData, error: settingsErr } = await supabaseClient
            .from('app_settings')
            .select('*');

        if (!settingsErr && settingsData) {
            const congName = settingsData.find(s => s.key === 'congregation_name')?.value || localStorage.getItem('congregationName') || '';
            const fontViewer = settingsData.find(s => s.key === 'font_viewer')?.value || localStorage.getItem('fontViewer') || 'Pretendard';
            const fontManager = settingsData.find(s => s.key === 'font_manager')?.value || localStorage.getItem('fontManager') || 'Pretendard';
            const fontPrint = settingsData.find(s => s.key === 'font_print')?.value || localStorage.getItem('fontPrint') || 'Pretendard';

            document.getElementById('congregation-name-input').value = congName;
            document.getElementById('font-viewer-select').value = fontViewer;
            document.getElementById('font-manager-select').value = fontManager;
            document.getElementById('font-print-select').value = fontPrint;

            // Cache in localStorage as well, so manager.html and index.html can load instantly!
            localStorage.setItem('congregationName', congName);
            localStorage.setItem('fontViewer', fontViewer);
            localStorage.setItem('fontManager', fontManager);
            localStorage.setItem('fontPrint', fontPrint);

            // Apply Manager Font to body
            ensureFontLoaded(fontManager);
            applyFontToBody(fontManager);

            // Sync column configs from DB if saved on server
            const dbWkday = settingsData.find(s => s.key === 'weekday_cols_config')?.value;
            if (dbWkday) {
                try {
                    weekdayCols = JSON.parse(dbWkday);
                    localStorage.setItem('weekdayCols', dbWkday);
                    renderWeekdayTable();
                } catch (e) {}
            }
            const dbWkend = settingsData.find(s => s.key === 'weekend_cols_config')?.value;
            if (dbWkend) {
                try {
                    weekendCols = JSON.parse(dbWkend);
                    localStorage.setItem('weekendCols', dbWkend);
                    renderWeekendTable();
                } catch (e) {}
            }
        }

        // Load Supabase Connection details into settings UI
        const urlInput = document.getElementById('supabase-url-input');
        const keyInput = document.getElementById('supabase-key-input');
        const sqlTextarea = document.getElementById('db-sql-textarea');
        if (urlInput) urlInput.value = APP_CONFIG.SUPABASE_URL;
        if (keyInput) keyInput.value = APP_CONFIG.SUPABASE_KEY;
        if (sqlTextarea) sqlTextarea.value = SUPABASE_SCHEMA_SQL;
    } catch (e) {
        console.error('Error loading menu settings:', e);
    }

}

function renderNavLinks() {
    const tbody = document.querySelector('#nav-links-table tbody');
    tbody.innerHTML = '';

    navLinks.forEach((link, index) => {
        const tr = document.createElement('tr');

        let uiType = 'external';
        if (link.type === 'internal') {
            if (link.target === '평일집회') uiType = 'weekday';
            else if (link.target === '주말집회') uiType = 'weekend';
            else uiType = 'external'; // 외부 링크
        }

        const isPreset = (uiType === 'weekday' || uiType === 'weekend');

        tr.innerHTML = `
            <td><input type="text" value="${escapeHtml(link.label)}" onchange="updateNavLink(${index}, 'label', this.value)"></td>
            <td>
                <select onchange="handleNavTypeChange(${index}, this.value)">
                    <option value="weekday" ${uiType === 'weekday' ? 'selected' : ''}>평일집회</option>
                    <option value="weekend" ${uiType === 'weekend' ? 'selected' : ''}>주말집회</option>
                    <option value="external" ${uiType === 'external' ? 'selected' : ''}>외부링크</option>
                </select>
            </td>
            <td>
                <input type="text" 
                    value="${escapeHtml(link.target)}" 
                    placeholder="${isPreset ? '자동 지정됨' : 'https://...'}" 
                    onchange="updateNavLink(${index}, 'target', this.value)"
                    ${isPreset ? 'disabled style="background:#f1f2f6; color:#777;"' : ''}>
            </td>
            <td><input type="number" value="${link.sort_order}" style="width:60px; padding:6px;" onchange="updateNavLink(${index}, 'sort_order', parseInt(this.value))"></td>
            <td style="text-align:center;"><span class="btn-delete" onclick="deleteNavLink(${index})"><i class="fas fa-trash"></i></span></td>
        `;
        tbody.appendChild(tr);
    });
}

window.handleNavTypeChange = (index, uiValue) => {
    const link = navLinks[index];
    if (uiValue === 'weekday') {
        link.type = 'internal';
        link.target = '평일집회';
    } else if (uiValue === 'weekend') {
        link.type = 'internal';
        link.target = '주말집회';
    } else {
        link.type = 'external';
        link.target = '';
    }
    renderNavLinks();
};


function updateNavLink(index, field, value) {
    navLinks[index][field] = value;
}

function deleteNavLink(index) {
    if (!confirm('이 버튼을 삭제하시겠습니까?')) return;
    const link = navLinks[index];
    if (link.id) deletedNavIds.push(link.id);
    navLinks.splice(index, 1);
    renderNavLinks();
}

async function saveNavLinks() {

    try {
        // 1. Save Congregation Name and Fonts
        const congName = document.getElementById('congregation-name-input').value;
        const fontViewer = document.getElementById('font-viewer-select').value;
        const fontManager = document.getElementById('font-manager-select').value;
        const fontPrint = document.getElementById('font-print-select').value;

        const now = new Date().toISOString();
        const settingsUpserts = [
            { key: 'congregation_name', value: congName, updated_at: now },
            { key: 'font_viewer', value: fontViewer, updated_at: now },
            { key: 'font_manager', value: fontManager, updated_at: now },
            { key: 'font_print', value: fontPrint, updated_at: now }
        ];

        const { error: settingsErr } = await supabaseClient
            .from('app_settings')
            .upsert(settingsUpserts, { onConflict: 'key' });

        if (settingsErr) {
            console.warn('[AppSettings] Save warning (saved to localStorage):', settingsErr);
        }

        // localStorage 캐시도 즉시 업데이트 (다음 로딩 시 최신값 반영)
        localStorage.setItem('congregationName', congName);
        localStorage.setItem('fontViewer', fontViewer);
        localStorage.setItem('fontManager', fontManager);
        localStorage.setItem('fontPrint', fontPrint);

        // Instantly apply Manager Font to body
        ensureFontLoaded(fontManager);
        applyFontToBody(fontManager);

        // 2. Delete Nav Links
        if (deletedNavIds.length > 0) {
            await supabaseClient.from('navigation_links').delete().in('id', deletedNavIds);
        }

        // 3. Save Nav Links (Split into Update and Insert to avoid ID null issues)
        const updates = navLinks.filter(l => l.id).map(l => ({
            id: l.id,
            label: l.label,
            type: l.type,
            target: l.target,
            sort_order: l.sort_order
        }));

        const inserts = navLinks.filter(l => !l.id).map(l => ({
            label: l.label,
            type: l.type,
            target: l.target,
            sort_order: l.sort_order
        }));

        if (updates.length > 0) {
            const { error: upErr } = await supabaseClient.from('navigation_links').upsert(updates);
            if (upErr) throw upErr;
        }
        if (inserts.length > 0) {
            const { error: inErr } = await supabaseClient.from('navigation_links').insert(inserts);
            if (inErr) throw inErr;
        }

        alert('메뉴 설정이 저장되었습니다.');
        broadcastChange('메뉴 링크');
        await loadNavLinks();
    } catch (e) {
        console.error(e);
        alert('메뉴 설정 저장 중 오류 발생: ' + e.message);
    }

}


function deleteWeek() {
    if (currentWeekFilter === 'all') {
        alert('삭제할 특정 주차를 선택해 주세요.');
        return;
    }

    if (!confirm(`${currentWeekFilter} 주차의 모든 데이터를 삭제하시겠습니까? (삭제 버튼을 눌러야 최종 반영됩니다)`)) return;

    // Find matching items
    const toDelete = weekdayData.filter(d => d.week_date === currentWeekFilter);
    toDelete.forEach(item => {
        if (item.id) deletedIds.push(item.id);
    });

    // Remove from local list
    weekdayData = weekdayData.filter(d => d.week_date !== currentWeekFilter);

    currentWeekFilter = 'all';
    renderWeekdayTable();
    updateWeekFilterDropdown();
    alert('삭제되었습니다. 변경사항을 서버에 반영하려면 [최종 변경사항 저장] 버튼을 눌러주세요.');
}

function deletePastWeeks() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const uniqueWeeks = [...new Set(weekdayData.map(d => d.week_date).filter(w => w))];
    const pastWeeks = uniqueWeeks.filter(w => {
        const parsed = parseWeekDate(w);
        // If the week ended before today, it's a past week
        return parsed && parsed.end < today;
    });

    if (pastWeeks.length === 0) {
        alert('삭제할 지난 계획서가 없습니다.');
        return;
    }

    const previewList = pastWeeks.slice(0, 10).join('\n') + (pastWeeks.length > 10 ? `\n... 외 ${pastWeeks.length - 10}개 주차` : '');
    const confirmMsg = `다음 지난 주차(${pastWeeks.length}개)의 데이터를 모두 삭제하시겠습니까?\n\n[삭제 대상 주차]\n${previewList}\n\n※ 삭제 후 [최종 변경사항 저장] 버튼을 눌러야 서버에 반영됩니다.`;
    if (!confirm(confirmMsg)) return;

    pastWeeks.forEach(weekStr => {
        const toDelete = weekdayData.filter(d => d.week_date === weekStr);
        toDelete.forEach(item => {
            if (item.id) deletedIds.push(item.id);
        });
        weekdayData = weekdayData.filter(d => d.week_date !== weekStr);
    });

    currentWeekFilter = 'all';
    renderWeekdayTable();
    updateWeekFilterDropdown();
    alert(`${pastWeeks.length}개 주차의 데이터가 삭제되었습니다. [최종 변경사항 저장] 버튼을 눌러주세요.`);
}
async function loadWeekendData() {

    try {
        const { data: outData } = await supabaseClient.from('public_talk_outlines').select('*');
        outlines = outData || [];

        const dateFromVal = document.getElementById('search-date-from')?.value;
        const outlineNoVal = document.getElementById('search-outline-no')?.value;
        const keywordVal = document.getElementById('search-keyword')?.value;

        const startInput = document.getElementById('gen-start-date');
        const endInput = document.getElementById('gen-end-date');
        if (startInput && !startInput.value) {
            const now = new Date();
            const yearAhead = new Date();
            yearAhead.setFullYear(now.getFullYear() + 1);

            startInput.value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
            endInput.value = `${yearAhead.getFullYear()}-${String(yearAhead.getMonth() + 1).padStart(2, '0')}-${String(yearAhead.getDate()).padStart(2, '0')}`;
        }

        let query = supabaseClient.from('public_talks').select('*').order('meeting_date', { ascending: true }).order('created_at', { ascending: true });

        if (dateFromVal) {
            query = query.gte('meeting_date', dateFromVal);
        } else {
            const todayStr = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD
            query = query.gte('meeting_date', todayStr);
        }

        if (outlineNoVal) {
            query = query.eq('outline_no', outlineNoVal);
        }

        if (keywordVal) {
            query = query.or(`speaker.ilike.%${keywordVal}%,topic.ilike.%${keywordVal}%,congregation.ilike.%${keywordVal}%`);
        }

        const { data, error } = await query;
        if (error) throw error;

        weekendData = data || [];
        deletedWeekendIds = [];
        renderWeekendTable();

        if (weekendData.length === 0) {

            const hasFilters = dateFromVal || outlineNoVal || keywordVal;
            if (hasFilters) {
                console.log('검색 조건에 맞는 결과가 없습니다.');
            } else {
                console.log('현재 시점의 주말일정이 없습니다. 우선 [주말일정 생성] 버튼을 눌러 일정을 만들어주세요.');
            }
        }
    } catch (e) {
        console.error(e);
        alert('주말 데이터를 불러오는 중 오류 발생');
    }

}

function resetWeekendFilters() {
    document.getElementById('search-date-from').value = '';
    document.getElementById('search-outline-no').value = '';
    document.getElementById('search-keyword').value = '';
    loadWeekendData();
}


async function deleteWeekendByRange() {
    const start = prompt('삭제할 기간의 시작 날짜를 입력하세요 (예: 2023-01-01)');
    if (!start) return;
    const end = prompt('삭제할 기간의 종료 날짜를 입력하세요 (예: 2023-12-31)');
    if (!end) return;

    if (!confirm(`${start} 부터 ${end} 까지의 모든 주말 일정을 시스템에서 완전히 삭제합니다.\n이 작업은 복구할 수 없습니다. 계속하시겠습니까?`)) {
        return;
    }


    try {
        const { count, error: countError } = await supabaseClient
            .from('public_talks')
            .select('*', { count: 'exact', head: true })
            .gte('meeting_date', start)
            .lte('meeting_date', end);

        if (countError) throw countError;

        if (count === 0) {
            alert('해당 기간에 삭제할 데이터가 없습니다.');

            return;
        }

        if (!confirm(`총 ${count}개의 일정이 검색되었습니다. 정말로 모두 영구 삭제하시겠습니까?`)) {

            return;
        }

        const { error: delError } = await supabaseClient
            .from('public_talks')
            .delete()
            .gte('meeting_date', start)
            .lte('meeting_date', end);

        if (delError) throw delError;

        alert(`${count}개의 일정이 성공적으로 삭제되었습니다.`);
        loadWeekendData();
    } catch (e) {
        console.error(e);
        alert('일괄 삭제 중 오류가 발생했습니다.');
    }

}

async function deleteSelectedWeekendRows() {
    const checkedBoxes = Array.from(document.querySelectorAll('.check-weekend:checked'));
    if (checkedBoxes.length === 0) {
        alert('삭제할 항목을 먼저 선택하세요.');
        return;
    }

    if (!confirm(`선택한 ${checkedBoxes.length}개의 일정(날짜 포함)을 시스템에서 완전히 삭제하시겠습니까?\n이 작업은 복구할 수 복구할 수 없습니다.`)) {
        return;
    }


    try {
        const idsToDelete = checkedBoxes.map(cb => cb.getAttribute('data-id')).filter(id => id);

        if (idsToDelete.length > 0) {
            const { error } = await supabaseClient.from('public_talks').delete().in('id', idsToDelete);
            if (error) throw error;
        }

        alert(`선택한 ${checkedBoxes.length}개의 항목이 성공적으로 삭제되었습니다.`);
        loadWeekendData();
    } catch (e) {
        console.error(e);
        alert('선택 삭제 중 오류가 발생했습니다.');
    }

}

async function handleBatchGenerate() {
    const start = document.getElementById('gen-start-date').value;
    const end = document.getElementById('gen-end-date').value;
    const day = parseInt(document.getElementById('gen-target-day').value);

    if (!start || !end) {
        alert('시작일과 종료일을 입력해주세요.');
        return;
    }

    const dayName = day === 0 ? '일요일' : '토요일';
    if (!confirm(`${start} ~ ${end} 기간 내의 모든 ${dayName} 빈 일정을 생성하시겠습니까?`)) return;


    try {
        const count = await syncWeekendSlots(start, end, day);
        alert(`${count}개의 일정이 생성되었습니다.`);
        loadWeekendData();
    } catch (e) {
        console.error(e);
        alert('일정 생성 중 오류가 발생했습니다.');
    }

}

async function syncWeekendSlots(startDateStr, endDateStr, targetDayOfWeek) {
    const start = new Date(startDateStr);
    const end = new Date(endDateStr);

    const dates = [];
    let current = new Date(start.getFullYear(), start.getMonth(), start.getDate(), 0, 0, 0);

    let diff = (targetDayOfWeek + 7 - current.getDay()) % 7;
    current.setDate(current.getDate() + diff);

    while (current <= end) {
        const yyyy = current.getFullYear();
        const mm = String(current.getMonth() + 1).padStart(2, '0');
        const dd = String(current.getDate()).padStart(2, '0');
        dates.push(`${yyyy}-${mm}-${dd}`);

        current.setDate(current.getDate() + 7);
    }

    if (dates.length === 0) return 0;

    const { data: existing } = await supabaseClient
        .from('public_talks')
        .select('meeting_date')
        .gte('meeting_date', dates[0])
        .lte('meeting_date', dates[dates.length - 1]);

    const existingDates = new Set(existing?.map(d => d.meeting_date) || []);
    const toInsert = dates.filter(d => !existingDates.has(d)).map(d => ({
        meeting_date: d
    }));

    if (toInsert.length > 0) {
        const { error } = await supabaseClient.from('public_talks').insert(toInsert);
        if (error) throw error;
    }
    return toInsert.length;
}

async function loadOutlines() {
    const { data } = await supabaseClient.from('public_talk_outlines').select('*').order('outline_no', { ascending: true });
    outlines = data || [];
}

function renderWeekendTable() {
    const thead = document.querySelector('#weekend-data-table thead tr');
    if (thead) {
        thead.innerHTML = weekendCols.map((col, idx) => {
            const cls = col.className ? ` class="${col.className}"` : '';
            const minW = col.minWidth ? `min-width:${col.minWidth};` : (col.width ? `min-width:${col.width};` : '');
            const style = `style="width:${col.width || 'auto'}; ${minW} text-align:center; cursor:context-menu;"`;
            return `<th${cls} ${style} oncontextmenu="openHeaderContextMenu(event, 'weekend', ${idx})" title="경계 드래그: 열 너비 조정 / 경계 더블클릭: 기본 너비 복원">${escapeHtml(col.label)}<div class="col-resizer" onmousedown="startColumnResize(event, 'weekend', ${idx})" ontouchstart="startColumnResize(event, 'weekend', ${idx})" ondblclick="resetColumnWidth(event, 'weekend', ${idx})" title="드래그하여 열 너비 조정 (더블클릭 시 초기화)"></div></th>`;
        }).join('');
    }

    const tbody = document.querySelector('#weekend-data-table tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    weekendData.forEach((row, idx) => {
        const tr = document.createElement('tr');
        const outlineTopic = outlines.find(o => o.outline_no === row.outline_no)?.topic || '';

        const d = new Date(row.meeting_date);
        const dateDisplay = isNaN(d) ? '' : `${String(d.getFullYear()).slice(-2)}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;

        if (row._dupStatus === '6month') {
            tr.style.backgroundColor = '#FFA500';
        } else if (row._dupStatus === '12month') {
            tr.style.backgroundColor = '#FFCC99';
        }

        let rowCellsHtml = weekendCols.map(col => {
            if (col.key === 'select') {
                return `<td style="text-align:center;"><input type="checkbox" class="check-weekend" data-id="${row.id || ''}"></td>`;
            } else if (col.key === 'meeting_date') {
                return `<td class="col-date" style="text-align:center;">
                    <div class="weekend-date-form">
                        <span class="weekend-date-display" style="font-size:0.8rem;">${dateDisplay}</span>
                        <input type="date" value="${row.meeting_date || ''}" title="${row.meeting_date || ''}" oninput="this.title=this.value" onmouseenter="this.title=this.value" onchange="updateWeekendData(${idx}, 'meeting_date', this.value)" onclick="if(this.showPicker) this.showPicker()" style="background:transparent; border:none; font-size:0.8rem;">
                    </div>
                </td>`;
            } else if (col.key === 'outline_no') {
                return `<td><input type="text" data-idx="${idx}" data-field="outline_no" value="${row.outline_no || ''}" title="${escapeHtml(row.outline_no || '')}" oninput="this.title=this.value" onmouseenter="this.title=this.value" onchange="handleOutlineChange(${idx}, this.value)" placeholder="번호" style="border:none; background:transparent; text-align:center;"></td>`;
            } else if (col.key === 'topic') {
                return `<td><input type="text" data-idx="${idx}" data-field="topic" value="${row.topic || outlineTopic}" title="${escapeHtml(row.topic || outlineTopic)}" oninput="this.title=this.value" onmouseenter="this.title=this.value" onchange="updateWeekendData(${idx}, 'topic', this.value)" placeholder="주제" style="border:none; background:transparent;"></td>`;
            } else if (col.key === 'is_confirmed') {
                return `<td class="sl-col-check" style="text-align:center;"><input type="checkbox" ${row.is_confirmed ? 'checked' : ''} onchange="updateWeekendData(${idx}, 'is_confirmed', this.checked)"></td>`;
            } else if (col.key === 'speaker') {
                return `<td><input type="text" data-assignee-cell="1" data-idx="${idx}" data-field="speaker" value="${row.speaker || ''}" title="${escapeHtml(row.speaker || '')} (PC: Ctrl+클릭 / 모바일: 2초 길게 누름)" oninput="this.title=this.value; highlightMatchingAssignees(this, 'weekend-data-table')" onfocus="highlightMatchingAssignees(this, 'weekend-data-table')" onblur="clearAssigneeHighlights()" onmouseenter="this.title=this.value" onchange="updateWeekendData(${idx}, 'speaker', this.value)" onclick="handleAssigneeClick(event, ${idx}, 'speaker', 'weekend')" ontouchstart="handleAssigneeTouchStart(event, ${idx}, 'speaker', 'weekend')" ontouchend="handleAssigneeTouchEnd()" ontouchmove="handleAssigneeTouchEnd()" ontouchcancel="handleAssigneeTouchEnd()" style="border:none; background:transparent;"></td>`;
            } else if (col.key === 'congregation') {
                return `<td><input type="text" data-idx="${idx}" data-field="congregation" value="${row.congregation || ''}" title="${escapeHtml(row.congregation || '')}" oninput="this.title=this.value" onmouseenter="this.title=this.value" onchange="updateWeekendData(${idx}, 'congregation', this.value)" style="border:none; background:transparent;"></td>`;
            } else if (col.key === 'speaker_contact') {
                return `<td><input type="text" data-idx="${idx}" data-field="speaker_contact" value="${row.speaker_contact || ''}" title="${escapeHtml(row.speaker_contact || '')}" oninput="this.title=this.value" onmouseenter="this.title=this.value" onchange="updateWeekendData(${idx}, 'speaker_contact', this.value)" style="border:none; background:transparent;"></td>`;
            } else if (col.key === 'inviter') {
                return `<td><input type="text" data-assignee-cell="1" data-idx="${idx}" data-field="inviter" value="${row.inviter || ''}" title="${escapeHtml(row.inviter || '')} (PC: Ctrl+클릭 / 모바일: 2초 길게 누름)" oninput="this.title=this.value; highlightMatchingAssignees(this, 'weekend-data-table')" onfocus="highlightMatchingAssignees(this, 'weekend-data-table')" onblur="clearAssigneeHighlights()" onmouseenter="this.title=this.value" onchange="updateWeekendData(${idx}, 'inviter', this.value)" onclick="handleAssigneeClick(event, ${idx}, 'inviter', 'weekend')" ontouchstart="handleAssigneeTouchStart(event, ${idx}, 'inviter', 'weekend')" ontouchend="handleAssigneeTouchEnd()" ontouchmove="handleAssigneeTouchEnd()" ontouchcancel="handleAssigneeTouchEnd()" style="border:none; background:transparent;"></td>`;
            } else if (col.key === 'chairman') {
                return `<td><input type="text" data-assignee-cell="1" data-idx="${idx}" data-field="chairman" value="${row.chairman || ''}" title="${escapeHtml(row.chairman || '')} (PC: Ctrl+클릭 / 모바일: 2초 길게 누름)" oninput="this.title=this.value; highlightMatchingAssignees(this, 'weekend-data-table')" onfocus="highlightMatchingAssignees(this, 'weekend-data-table')" onblur="clearAssigneeHighlights()" onmouseenter="this.title=this.value" onchange="updateWeekendData(${idx}, 'chairman', this.value)" onclick="handleAssigneeClick(event, ${idx}, 'chairman', 'weekend')" ontouchstart="handleAssigneeTouchStart(event, ${idx}, 'chairman', 'weekend')" ontouchend="handleAssigneeTouchEnd()" ontouchmove="handleAssigneeTouchEnd()" ontouchcancel="handleAssigneeTouchEnd()" style="border:none; background:transparent;"></td>`;
            } else if (col.key === 'interpreter_name') {
                return `<td class="sl-col-interp"><input type="text" data-assignee-cell="1" data-idx="${idx}" data-field="interpreter_name" value="${row.interpreter_name || ''}" title="${escapeHtml(row.interpreter_name || '')} (PC: Ctrl+클릭 / 모바일: 2초 길게 누름)" oninput="this.title=this.value; highlightMatchingAssignees(this, 'weekend-data-table')" onfocus="highlightMatchingAssignees(this, 'weekend-data-table')" onblur="clearAssigneeHighlights()" onmouseenter="this.title=this.value" onchange="updateWeekendData(${idx}, 'interpreter_name', this.value)" onclick="handleAssigneeClick(event, ${idx}, 'interpreter_name', 'weekend')" ontouchstart="handleAssigneeTouchStart(event, ${idx}, 'interpreter_name', 'weekend')" ontouchend="handleAssigneeTouchEnd()" ontouchmove="handleAssigneeTouchEnd()" ontouchcancel="handleAssigneeTouchEnd()" style="border:none; background:transparent;"></td>`;
            } else if (col.key === 'reader') {
                return `<td><input type="text" data-assignee-cell="1" data-idx="${idx}" data-field="reader" value="${row.reader || ''}" title="${escapeHtml(row.reader || '')} (PC: Ctrl+클릭 / 모바일: 2초 길게 누름)" oninput="this.title=this.value; highlightMatchingAssignees(this, 'weekend-data-table')" onfocus="highlightMatchingAssignees(this, 'weekend-data-table')" onblur="clearAssigneeHighlights()" onmouseenter="this.title=this.value" onchange="updateWeekendData(${idx}, 'reader', this.value)" onclick="handleAssigneeClick(event, ${idx}, 'reader', 'weekend')" ontouchstart="handleAssigneeTouchStart(event, ${idx}, 'reader', 'weekend')" ontouchend="handleAssigneeTouchEnd()" ontouchmove="handleAssigneeTouchEnd()" ontouchcancel="handleAssigneeTouchEnd()" style="border:none; background:transparent;"></td>`;
            } else if (col.key === 'bible_reader') {
                return `<td class="kr-col-reader"><input type="text" data-assignee-cell="1" data-idx="${idx}" data-field="bible_reader" value="${row.bible_reader || ''}" title="${escapeHtml(row.bible_reader || '')} (PC: Ctrl+클릭 / 모바일: 2초 길게 누름)" oninput="this.title=this.value; highlightMatchingAssignees(this, 'weekend-data-table')" onfocus="highlightMatchingAssignees(this, 'weekend-data-table')" onblur="clearAssigneeHighlights()" onmouseenter="this.title=this.value" onchange="updateWeekendData(${idx}, 'bible_reader', this.value)" onclick="handleAssigneeClick(event, ${idx}, 'bible_reader', 'weekend')" ontouchstart="handleAssigneeTouchStart(event, ${idx}, 'bible_reader', 'weekend')" ontouchend="handleAssigneeTouchEnd()" ontouchmove="handleAssigneeTouchEnd()" ontouchcancel="handleAssigneeTouchEnd()" style="border:none; background:transparent;"></td>`;
            } else if (col.key === 'prayer') {
                return `<td><input type="text" data-assignee-cell="1" data-idx="${idx}" data-field="prayer" value="${row.prayer || ''}" title="${escapeHtml(row.prayer || '')} (PC: Ctrl+클릭 / 모바일: 2초 길게 누름)" oninput="this.title=this.value; highlightMatchingAssignees(this, 'weekend-data-table')" onfocus="highlightMatchingAssignees(this, 'weekend-data-table')" onblur="clearAssigneeHighlights()" onmouseenter="this.title=this.value" onchange="updateWeekendData(${idx}, 'prayer', this.value)" onclick="handleAssigneeClick(event, ${idx}, 'prayer', 'weekend')" ontouchstart="handleAssigneeTouchStart(event, ${idx}, 'prayer', 'weekend')" ontouchend="handleAssigneeTouchEnd()" ontouchmove="handleAssigneeTouchEnd()" ontouchcancel="handleAssigneeTouchEnd()" style="border:none; background:transparent;"></td>`;
            } else if (col.key === 'action') {
                return `<td>
                    <div class="action-btn-group">
                        <button onclick="openMoveModal(${idx})" class="btn-mini" style="background:#0984e3;" title="데이터 이동"><i class="fas fa-arrow-right"></i></button>
                        <button onclick="addWeekendRow(${idx})" class="btn-mini" style="background:#00b894;" title="추가"><i class="fas fa-plus"></i></button>
                        <button class="btn-mini" onclick="clearWeekendRow(${idx})" style="background:#e17055;" title="내용 초기화"><i class="fas fa-eraser"></i></button>
                        <button class="btn-mini" onclick="deleteWeekendRow(${idx})" style="background:#d63031;" title="행 삭제"><i class="fas fa-trash"></i></button>
                    </div>
                </td>`;
            } else {
                const val = row[col.key] || '';
                return `<td><input type="text" data-idx="${idx}" data-field="${col.key}" value="${escapeHtml(val)}" title="${escapeHtml(val)}" oninput="this.title=this.value" onmouseenter="this.title=this.value" onchange="updateWeekendData(${idx}, '${col.key}', this.value)" style="border:none; background:transparent;"></td>`;
            }
        }).join('');

        tr.innerHTML = rowCellsHtml;
        tbody.appendChild(tr);
    });

    applyCongregationModeUI();

    // Handle next focus after render
    if (nextFocusTarget.idx !== null && nextFocusTarget.field !== null) {
        const targetInput = document.querySelector(`input[data-idx="${nextFocusTarget.idx}"][data-field="${nextFocusTarget.field}"]`);
        if (targetInput) {
            targetInput.focus();
            if (targetInput.select) targetInput.select();
        }
        nextFocusTarget = { idx: null, field: null };
    }
}

window.updateWeekendData = (idx, field, value) => {
    weekendData[idx][field] = value;
    window.hasUnsavedChanges = true;

    // Set next focus target in sequence
    const currentSeqIdx = weekendFieldSequence.indexOf(field);
    if (currentSeqIdx !== -1 && currentSeqIdx < weekendFieldSequence.length - 1) {
        nextFocusTarget = { idx, field: weekendFieldSequence[currentSeqIdx + 1] };
    }

    renderWeekendTable();
};

async function handleOutlineChange(idx, val) {
    if (!val) {
        weekendData[idx].outline_no = '';
        weekendData[idx].topic = '';
        weekendData[idx]._dupStatus = null;
        renderWeekendTable();
        return;
    }

    weekendData[idx].outline_no = val;

    const found = outlines.find(o => o.outline_no === val);
    if (found) {
        weekendData[idx].topic = found.topic;
    }

    // Auto-advance focus to speaker after outline (skipping topic)
    nextFocusTarget = { idx, field: 'speaker' };


    let meetingDate = new Date(weekendData[idx].meeting_date);
    if (isNaN(meetingDate)) meetingDate = new Date();

    const localDup = weekendData.find((d, i) => i !== idx && d.outline_no === val && d.meeting_date);
    if (localDup) {
        const dupDate = new Date(localDup.meeting_date);
        const diffMonths = (meetingDate - dupDate) / (1000 * 60 * 60 * 24 * 30);

        if (Math.abs(diffMonths) <= 6) {
            alert(`[경고] 현재 목록의 ${localDup.meeting_date} 일정과 골자가 중복됩니다. (6개월 내)\n강제로 입력하지만 주황색으로 표시됩니다.`);
            weekendData[idx]._dupStatus = '6month';
            renderWeekendTable();
            return;
        } else if (Math.abs(diffMonths) <= 12) {
            if (confirm(`[주의] 현재 목록의 ${localDup.meeting_date} 일정과 골자가 중복됩니다. (12개월 내)\n계속 입력하시겠습니까?`)) {
                weekendData[idx]._dupStatus = '12month';
                renderWeekendTable();
                return;
            } else {
                weekendData[idx].outline_no = '';
                weekendData[idx].topic = '';
                weekendData[idx]._dupStatus = null;
                renderWeekendTable();
                return;
            }
        }
    }

    const sixMonthsAgo = new Date(meetingDate);
    sixMonthsAgo.setMonth(meetingDate.getMonth() - 6);
    const twelveMonthsAgo = new Date(meetingDate);
    twelveMonthsAgo.setMonth(meetingDate.getMonth() - 12);

    try {
        const { data: dups } = await supabaseClient
            .from('public_talks')
            .select('meeting_date, speaker')
            .eq('outline_no', val)
            .neq('id', weekendData[idx].id || '00000000-0000-0000-0000-000000000000')
            .gte('meeting_date', twelveMonthsAgo.toISOString().split('T')[0])
            .lte('meeting_date', meetingDate.toISOString().split('T')[0]);

        if (dups && dups.length > 0) {
            const lastUsed = dups.sort((a, b) => new Date(b.meeting_date) - new Date(a.meeting_date))[0];
            const lastDate = new Date(lastUsed.meeting_date);

            if (lastDate >= sixMonthsAgo) {
                alert(`[경고] 서버 기록의 ${lastUsed.meeting_date} (${lastUsed.speaker || '정보없음'}) 일정과 중복됩니다. (6개월 내)\n주황색으로 표시됩니다.`);
                weekendData[idx]._dupStatus = '6month';
            } else {
                if (confirm(`[주의] 서버 기록의 ${lastUsed.meeting_date} (${lastUsed.speaker || '정보없음'}) 일정과 중복됩니다. (12개월 내)\n계속 입력하시겠습니까?`)) {
                    weekendData[idx]._dupStatus = '12month';
                } else {
                    weekendData[idx].outline_no = '';
                    weekendData[idx].topic = '';
                    weekendData[idx]._dupStatus = null;
                }
            }
        } else {
            weekendData[idx]._dupStatus = null;
        }
    } catch (e) {
        console.error('Duplicate check error:', e);
    }

    renderWeekendTable();
}

let moveSourceIdx = null;

function openMoveModal(idx) {
    moveSourceIdx = idx;
    const source = weekendData[idx];
    document.getElementById('move-source-info').textContent = `${source.meeting_date} 데이터를 어디로 이동할까요?`;

    const targetSelect = document.getElementById('move-target-select');
    targetSelect.innerHTML = '';

    weekendData.forEach((d, i) => {
        if (i !== idx) {
            const option = document.createElement('option');
            option.value = i;
            option.textContent = `${d.meeting_date} ${d.speaker ? '(' + d.speaker + ')' : '(미입력)'}`;
            targetSelect.appendChild(option);
        }
    });

    document.getElementById('move-data-modal').style.display = 'flex';
}

function closeMoveModal() {
    document.getElementById('move-data-modal').style.display = 'none';
}

async function executeMove() {
    const targetIdx = parseInt(document.getElementById('move-target-select').value);
    if (isNaN(targetIdx)) return;

    const source = weekendData[moveSourceIdx];
    const target = weekendData[targetIdx];

    if (target.speaker && !confirm('해당 날짜에 이미 데이터가 있습니다. 덮어씌울까요?')) return;

    const fields = ['outline_no', 'topic', 'speaker', 'congregation', 'speaker_contact', 'inviter'];
    fields.forEach(f => {
        target[f] = source[f];
        source[f] = '';
    });

    alert(`${source.meeting_date} 에서 ${target.meeting_date} 로 데이터가 이동했습니다.\n[최종 변경사항 저장]을 눌러야 서버에 반영됩니다.`);
    closeMoveModal();
    renderWeekendTable();
}

window.clearWeekendRow = (idx) => {
    if (!confirm('이 행의 내용을 초기화하시겠습니까? (날짜는 보존)')) return;
    const row = weekendData[idx];
    const fields = ['outline_no', 'topic', 'speaker', 'congregation', 'speaker_contact', 'inviter', 'chairman', 'reader', 'bible_reader', 'prayer'];
    fields.forEach(f => row[f] = '');
    row._dupStatus = null;
    renderWeekendTable();
};

window.deleteWeekendRow = (idx) => {
    if (!confirm('이 행을 삭제하시겠습니까? (최종 변경사항 저장 시 서버에 반영됩니다)')) return;
    const item = weekendData[idx];
    if (item && item.id) {
        deletedWeekendIds.push(item.id);
    }
    weekendData.splice(idx, 1);
    renderWeekendTable();
};

function addWeekendRow(idx) {
    const baseDate = (typeof idx === 'number' && weekendData[idx]) ? weekendData[idx].meeting_date : '';

    const newRow = {
        meeting_date: baseDate,
        outline_no: '',
        topic: '',
        speaker: '',
        congregation: '',
        speaker_contact: '',
        inviter: '',
        chairman: '',
        reader: '',
        bible_reader: '',
        prayer: ''
    };

    if (typeof idx === 'number') {
        weekendData.splice(idx + 1, 0, newRow);
    } else {
        weekendData.push(newRow);
    }
    renderWeekendTable();
}

async function saveWeekendData() {

    try {
        if (deletedWeekendIds.length > 0) {
            const { error: delErr } = await supabaseClient
                .from('public_talks')
                .delete()
                .in('id', deletedWeekendIds);
            if (delErr) throw delErr;
            deletedWeekendIds = [];
        }

        // Filter out rows without a valid meeting_date (prevents 400 on DATE NOT NULL)
        const validNewRows = weekendData.filter(d => !d.id && d.meeting_date && d.meeting_date.trim() !== '');
        const validExistingRows = weekendData.filter(d => d.id && d.meeting_date && d.meeting_date.trim() !== '');
        const skippedCount = weekendData.filter(d => !d.meeting_date || d.meeting_date.trim() === '').length;

        if (skippedCount > 0) {
            if (!confirm(`날짜가 입력되지 않은 행 ${skippedCount}개는 저장에서 제외됩니다.\n계속 저장하시겠습니까?`)) return;
        }

        const toInsert = validNewRows.map(d => ({
            meeting_date: d.meeting_date,
            outline_no: d.outline_no || null,
            topic: d.topic || null,
            speaker: d.speaker || null,
            congregation: d.congregation || null,
            speaker_contact: d.speaker_contact || null,
            inviter: d.inviter || null,
            chairman: d.chairman || null,
            interpreter_name: d.interpreter_name || null,
            is_confirmed: !!d.is_confirmed,
            reader: d.reader || null,
            bible_reader: d.bible_reader || null,
            prayer: d.prayer || null
        }));

        const toUpdate = validExistingRows.map(d => ({
            id: d.id,
            meeting_date: d.meeting_date,
            outline_no: d.outline_no || null,
            topic: d.topic || null,
            speaker: d.speaker || null,
            congregation: d.congregation || null,
            speaker_contact: d.speaker_contact || null,
            inviter: d.inviter || null,
            chairman: d.chairman || null,
            interpreter_name: d.interpreter_name || null,
            is_confirmed: !!d.is_confirmed,
            reader: d.reader || null,
            bible_reader: d.bible_reader || null,
            prayer: d.prayer || null
        }));

        if (toInsert.length > 0) {
            const { error } = await supabaseClient
                .from('public_talks')
                .insert(toInsert);
            if (error) {
                console.error('[saveWeekendData] Insert error:', JSON.stringify(error));
                throw error;
            }
        }
        if (toUpdate.length > 0) {
            const { error } = await supabaseClient.from('public_talks').upsert(toUpdate, { onConflict: 'id' });
            if (error) {
                console.error('[saveWeekendData] Update error:', JSON.stringify(error));
                throw error;
            }
        }

        window.hasUnsavedChanges = false;
        alert('주말 데이터가 성공적으로 저장되었습니다.');
        broadcastChange('주말집회');
        await syncAssignmentHistory('weekend'); // 이력 동기화 추가
        loadWeekendData();
    } catch (e) {
        console.error('[saveWeekendData] Exception:', e);
        const msg = e?.message || e?.details || JSON.stringify(e) || '알 수 없는 오류';
        alert('저장 중 오류 발생:\n' + msg);
    }

}

async function processOutlinesBulk() {
    const input = document.getElementById('outlines-bulk-input').value;
    if (!input.trim()) return alert('텍스트를 입력하세요.');

    const lines = input.split('\n');
    const parsed = [];
    const resultEl = document.getElementById('outlines-sync-result');
    resultEl.style.display = 'block';
    resultEl.innerHTML = '<span style="color:#0984e3;">분석 �?..</span>';

    lines.forEach(line => {
        const match = line.trim().match(/^(\d+)[.\-\s\t]+(.+)$/);
        if (match) {
            parsed.push({ outline_no: match[1], topic: match[2].trim() });
        }
    });

    if (parsed.length === 0) {
        resultEl.innerHTML = '<span style="color:#d63031;">분석할 데이터가 없습니다. 형식을 확인해주세요. (예: 1. 제목)</span>';
        return;
    }

    if (!confirm(`${parsed.length}개의 골자를 분석했습니다. DB에 동기화하시겠습니까?\n(기존 번호는 업데이트하고, 새 번호는 추가합니다)`)) return;


    try {
        const { error } = await supabaseClient.from('public_talk_outlines').upsert(parsed);
        if (error) throw error;

        resultEl.innerHTML = `<span style="color:#00b894; font-weight:bold;">성공: ${parsed.length}개의 골자가 동기화되었습니다.</span>`;
        broadcastChange('강연 골자');
        await loadOutlines();
        renderWeekendTable();
    } catch (e) {
        console.error(e);
        resultEl.innerHTML = '<span style="color:#d63031;">?�류 발생: ' + e.message + '</span>';
    }

}

let deletedAdminUsernames = [];

async function loadAdminAccounts() {
    if (!adminInfo || adminInfo.role !== 'superadmin') return;

    try {
        const { data, error } = await supabaseClient
            .from('admin_users')
            .select('*')
            .order('username', { ascending: true });

        if (error) throw error;
        adminUsers = data || [];
        deletedAdminIds = [];
        deletedAdminUsernames = [];
        renderAdminAccountsTable();
    } catch (e) {
        console.error(e);
        alert('계정 정보를 불러오는 중 오류 발생: ' + (e.message || e));
    }
}

function renderAdminAccountsTable() {
    const tbody = document.querySelector('#admin-accounts-table tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    adminUsers.forEach((user, idx) => {
        const tr = document.createElement('tr');
        const isSelf = user.username === adminInfo.name;

        tr.innerHTML = `
            <td><input type="text" class="admin-input-username" data-idx="${idx}" value="${escapeHtml(user.username)}" oninput="updateAdminUserData(${idx}, 'username', this.value)" onchange="updateAdminUserData(${idx}, 'username', this.value)" ${isSelf ? 'disabled' : ''} placeholder="아이디/이름"></td>
            <td><input type="text" class="admin-input-password" data-idx="${idx}" value="${escapeHtml(user.password)}" oninput="updateAdminUserData(${idx}, 'password', this.value)" onchange="updateAdminUserData(${idx}, 'password', this.value)" placeholder="비밀번호"></td>
            <td>
                <select class="admin-select-role" data-idx="${idx}" onchange="updateAdminUserData(${idx}, 'role', this.value)">
                    <option value="superadmin" ${user.role === 'superadmin' ? 'selected' : ''}>최고관리자</option>
                    <option value="admin" ${user.role !== 'superadmin' ? 'selected' : ''}>일반관리자</option>
                </select>
            </td>
            <td style="text-align:center;">
                <input type="checkbox" class="admin-check-weekday" data-idx="${idx}" ${user.can_manage_weekday !== false ? 'checked' : ''} onchange="updateAdminUserData(${idx}, 'can_manage_weekday', this.checked)">
            </td>
            <td style="text-align:center;">
                <input type="checkbox" class="admin-check-weekend" data-idx="${idx}" ${user.can_manage_weekend !== false ? 'checked' : ''} onchange="updateAdminUserData(${idx}, 'can_manage_weekend', this.checked)">
            </td>
            <td style="text-align:center;">
                ${isSelf ? '-' : `<span class="btn-delete" onclick="deleteAdminAccount(${idx})"><i class="fas fa-trash"></i></span>`}
            </td>
        `;
        tbody.appendChild(tr);
    });
}

window.updateAdminUserData = (idx, field, value) => {
    if (adminUsers[idx]) {
        adminUsers[idx][field] = value;
    }
};

window.deleteAdminAccount = (idx) => {
    if (!confirm('이 계정을 삭제하시겠습니까?')) return;
    const user = adminUsers[idx];
    if (user.id) deletedAdminIds.push(user.id);
    if (user.username) deletedAdminUsernames.push(user.username.trim());
    adminUsers.splice(idx, 1);
    renderAdminAccountsTable();
};

function addAdminAccountRow() {
    adminUsers.push({
        username: '',
        password: '',
        role: 'admin',
        can_manage_weekday: true,
        can_manage_weekend: true
    });
    renderAdminAccountsTable();
}

async function saveAdminAccounts() {
    // 1. DOM의 실제 입력값으로 adminUsers 배열 완벽 동기화
    const rows = document.querySelectorAll('#admin-accounts-table tbody tr');
    rows.forEach((row, idx) => {
        if (!adminUsers[idx]) return;
        const uInput = row.querySelector('.admin-input-username');
        const pInput = row.querySelector('.admin-input-password');
        const rSelect = row.querySelector('.admin-select-role');
        const wCheck = row.querySelector('.admin-check-weekday');
        const weCheck = row.querySelector('.admin-check-weekend');

        if (uInput && !uInput.disabled) adminUsers[idx].username = uInput.value.trim();
        if (pInput) adminUsers[idx].password = pInput.value.trim();
        if (rSelect) adminUsers[idx].role = rSelect.value;
        if (wCheck) adminUsers[idx].can_manage_weekday = wCheck.checked;
        if (weCheck) adminUsers[idx].can_manage_weekend = weCheck.checked;
    });

    // 2. 유효성 검사 (빈 값 및 중복 체크)
    const seenUsernames = new Set();
    for (let i = 0; i < adminUsers.length; i++) {
        const u = adminUsers[i];
        if (!u.username || !u.username.trim()) {
            alert(`[${i + 1}번째 행] 이름(ID)을 입력해 주세요.`);
            return;
        }
        if (!u.password || !u.password.trim()) {
            alert(`[${i + 1}번째 행 (${u.username})] 비밀번호를 입력해 주세요.`);
            return;
        }
        const trimmedU = u.username.trim();
        if (seenUsernames.has(trimmedU)) {
            alert(`계정 이름 "${trimmedU}"이(가) 중복되어 있습니다. 서로 다른 이름을 사용해 주세요.`);
            return;
        }
        seenUsernames.add(trimmedU);
    }

    try {
        // 3. 삭제 처리
        if (deletedAdminIds.length > 0) {
            const { error: delErr } = await supabaseClient.from('admin_users').delete().in('id', deletedAdminIds);
            if (delErr) console.warn('[AdminAccounts] Delete error:', delErr);
            deletedAdminIds = [];
        }

        // 4. 추가 및 수정 처리
        const toInsert = adminUsers.filter(u => !u.id).map(u => ({
            username: u.username.trim(),
            password: u.password.trim(),
            role: u.role,
            can_manage_weekday: u.can_manage_weekday !== false,
            can_manage_weekend: u.can_manage_weekend !== false
        }));
        const toUpdate = adminUsers.filter(u => u.id).map(u => ({
            id: u.id,
            username: u.username.trim(),
            password: u.password.trim(),
            role: u.role,
            can_manage_weekday: u.can_manage_weekday !== false,
            can_manage_weekend: u.can_manage_weekend !== false
        }));

        if (toInsert.length > 0) {
            const { error: insErr } = await supabaseClient.from('admin_users').insert(toInsert);
            if (insErr) throw insErr;
        }
        if (toUpdate.length > 0) {
            const { error: updErr } = await supabaseClient.from('admin_users').upsert(toUpdate);
            if (updErr) throw updErr;
        }

        // 5. 커스텀 DB 사용 중인 경우 메인 DB의 database_connections 테이블에도 자동 동기화
        if (defaultSupabaseClient && (APP_CONFIG.SUPABASE_URL !== defaultUrl || sessionStorage.getItem('SESSION_SUPABASE_URL') || localStorage.getItem('CUSTOM_SUPABASE_URL'))) {
            try {
                // 삭제된 사용자 database_connections에서도 제거
                if (deletedAdminUsernames.length > 0) {
                    await defaultSupabaseClient
                        .from('database_connections')
                        .delete()
                        .in('username', deletedAdminUsernames);
                    deletedAdminUsernames = [];
                }

                // 현재 등록된 모든 관리자 계정을 database_connections에 매핑 등록
                const webConnsToUpsert = adminUsers.map(u => ({
                    username: u.username.trim(),
                    password: u.password.trim(),
                    supabase_url: APP_CONFIG.SUPABASE_URL,
                    supabase_key: APP_CONFIG.SUPABASE_KEY
                }));

                if (webConnsToUpsert.length > 0) {
                    await defaultSupabaseClient
                        .from('database_connections')
                        .upsert(webConnsToUpsert);
                    console.log('[AdminAccounts] 중앙 database_connections 동기화 완료');
                }
            } catch (syncErr) {
                console.warn('[AdminAccounts] 중앙 database_connections 동기화 건너뜀/오류:', syncErr);
            }
        }

        alert('계정 정보가 성공적으로 저장되었습니다.');
        broadcastChange('관리자 계정');
        await loadAdminAccounts();
    } catch (e) {
        console.error(e);
        alert('계정 저장 중 오류 발생: ' + (e.message || e));
    }
}
let presenceChannel = null;
const currentSessionId = 'sess_' + Math.random().toString(36).substring(2, 10) + Date.now().toString(36);
let syncCountdownTimer = null;

function initPresence() {
    if (!adminInfo || !adminInfo.name) return;

    if (presenceChannel) {
        supabaseClient.removeChannel(presenceChannel);
    }

    presenceChannel = supabaseClient.channel('manager_presence');

    presenceChannel
        .on('presence', { event: 'sync' }, () => {
            const state = presenceChannel.presenceState();
            updatePresenceUI(state);
        })
        .on('broadcast', { event: 'data_saved' }, ({ payload }) => {
            if (!payload) return;
            // 본인 세션에서 보낸 이벤트는 무시
            if (payload.sessionId === currentSessionId) return;
            triggerSyncAutoReload(payload.adminName || '다른 관리자', payload.tabType || '데이터');
        })
        .subscribe(async (status) => {
            if (status === 'SUBSCRIBED') {
                await presenceChannel.track({
                    name: adminInfo.name,
                    online_at: new Date().toISOString(),
                    sessionId: currentSessionId
                });
            }
        });
}

function updatePresenceUI(state) {
    const listElement = document.getElementById('active-admins-list');
    if (!listElement) return;

    const activeUserNames = [];
    const uniqueUserNames = new Set();

    for (const key in state) {
        state[key].forEach(presence => {
            if (presence.name) uniqueUserNames.add(presence.name);
        });
    }

    uniqueUserNames.forEach(name => {
        if (name === adminInfo.name) {
            activeUserNames.push(`${name}(나)`);
        } else {
            activeUserNames.push(name);
        }
    });

    if (activeUserNames.length > 0) {
        listElement.textContent = `현재 접속 중: ${activeUserNames.join(', ')}`;
    } else {
        listElement.textContent = '현재 접속 중: 아무도 없음..';
    }
}

function broadcastChange(tabType) {
    if (presenceChannel) {
        presenceChannel.send({
            type: 'broadcast',
            event: 'data_saved',
            payload: {
                adminName: (adminInfo && adminInfo.name) ? adminInfo.name : '관리자',
                tabType: tabType,
                sessionId: currentSessionId
            }
        });
    }
}

function triggerSyncAutoReload(adminName, tabType) {
    const modal = document.getElementById('sync-auto-reload-modal');
    const msg = document.getElementById('sync-modal-msg');
    const countdownEl = document.getElementById('sync-countdown-text');
    const btnNow = document.getElementById('btn-sync-reload-now');

    if (!modal) {
        alert(`[데이터 동기화 알림]\n\n'${adminName}' 관리자가 [${tabType}] 데이터를 저장했습니다.\n데이터 덮어쓰기 방지를 위해 최신 데이터로 새로고침합니다.`);
        location.reload();
        return;
    }

    if (msg) {
        msg.innerHTML = `<strong>${escapeHtml(adminName)}</strong> 관리자가 <strong>[${escapeHtml(tabType)}]</strong> 데이터를 저장했습니다.<br><span style="color:var(--danger); font-weight:700;">데이터 덮어쓰기(충돌)를 방지</span>하기 위해 최신 화면으로 자동 새로고침합니다.`;
    }

    modal.style.display = 'flex';

    if (btnNow) {
        btnNow.onclick = () => {
            if (syncCountdownTimer) clearInterval(syncCountdownTimer);
            location.reload();
        };
    }

    let remainingSec = 2;
    if (countdownEl) {
        countdownEl.textContent = `${remainingSec}초 후 자동으로 새로고침됩니다...`;
    }

    if (syncCountdownTimer) clearInterval(syncCountdownTimer);
    syncCountdownTimer = setInterval(() => {
        remainingSec--;
        if (remainingSec <= 0) {
            clearInterval(syncCountdownTimer);
            location.reload();
        } else if (countdownEl) {
            countdownEl.textContent = `${remainingSec}초 후 자동으로 새로고침됩니다...`;
        }
    }, 1000);
}

// ==========================================
// 전도인 관리 (Publisher Management)
// ==========================================

async function loadPublishers() {
    try {
        const { data, error } = await supabaseClient
            .from('publishers')
            .select('*')
            .order('name', { ascending: true });

        if (error) throw error;
        publishers = data || [];
        deletedPublisherIds = [];
        renderPublishersTable();
    } catch (e) {
        console.error(e);
        alert('전도인 정보를 불러오는 중 오류 발생');
    }
}

function renderPublishersTable() {
    const tbody = document.querySelector('#publisher-data-table tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    const grades = (masterItems && masterItems.interpretation_grades) ? masterItems.interpretation_grades : ['A', 'B', 'C', 'D'];

    publishers.forEach((p, idx) => {
        const tr = document.createElement('tr');
        
        const gradeOptions = ['없음', ...grades].map(g => {
            const val = g === '없음' ? '' : g;
            const sel = p.interpretation_grade === val ? 'selected' : '';
            return `<option value="${val}" ${sel}>${escapeHtml(g)}</option>`;
        }).join('');

        tr.innerHTML = `
            <td><input type="text" value="${escapeHtml(p.name || '')}" oninput="updatePublisherData(${idx}, 'name', this.value)" onchange="updatePublisherData(${idx}, 'name', this.value)" style="width:100%;"></td>
            <td>
                <select onchange="updatePublisherData(${idx}, 'gender', this.value)">
                    <option value="남" ${p.gender === '남' ? 'selected' : ''}>남</option>
                    <option value="여" ${p.gender === '여' ? 'selected' : ''}>여</option>
                </select>
            </td>
            <td><input type="number" value="${p.birth_year || ''}" onchange="updatePublisherData(${idx}, 'birth_year', parseInt(this.value))" placeholder="1990" style="width:100%;"></td>
            <td class="pub-weekend-col" style="text-align:center;"><input type="checkbox" ${p.can_weekend_chairman ? 'checked' : ''} onchange="updatePublisherData(${idx}, 'can_weekend_chairman', this.checked)"></td>
            <td class="pub-weekend-col" style="text-align:center;"><input type="checkbox" ${p.can_watchtower ? 'checked' : ''} onchange="updatePublisherData(${idx}, 'can_watchtower', this.checked)"></td>
            <td class="pub-weekend-col" style="text-align:center;"><input type="checkbox" ${p.can_watchtower_reading ? 'checked' : ''} onchange="updatePublisherData(${idx}, 'can_watchtower_reading', this.checked)"></td>
            <td class="sl-col-deaf" style="text-align:center;"><input type="checkbox" ${p.is_deaf ? 'checked' : ''} onchange="updatePublisherData(${idx}, 'is_deaf', this.checked)"></td>
            <td class="sl-col-interp-grade"><select onchange="updatePublisherData(${idx}, 'interpretation_grade', this.value)" style="width:100%; font-size:0.75rem;">${gradeOptions}</select></td>
            <td style="text-align:center;"><input type="checkbox" ${p.can_chairman ? 'checked' : ''} onchange="updatePublisherData(${idx}, 'can_chairman', this.checked)"></td>
            <td style="text-align:center;"><input type="checkbox" ${p.can_prayer ? 'checked' : ''} onchange="updatePublisherData(${idx}, 'can_prayer', this.checked)"></td>
            <td style="text-align:center;"><input type="checkbox" ${p.can_reading ? 'checked' : ''} onchange="updatePublisherData(${idx}, 'can_reading', this.checked)"></td>
            <td style="text-align:center;"><input type="checkbox" ${p.can_field_service ? 'checked' : ''} onchange="updatePublisherData(${idx}, 'can_field_service', this.checked)"></td>
            <td style="text-align:center;"><input type="checkbox" ${p.can_talk ? 'checked' : ''} onchange="updatePublisherData(${idx}, 'can_talk', this.checked)"></td>
            <td style="text-align:center;"><input type="checkbox" ${p.can_bible_study ? 'checked' : ''} onchange="updatePublisherData(${idx}, 'can_bible_study', this.checked)"></td>
            <td style="text-align:center;"><input type="checkbox" ${p.limit_3min ? 'checked' : ''} onchange="updatePublisherData(${idx}, 'limit_3min', this.checked)"></td>
            <td style="text-align:center;"><input type="checkbox" ${p.period_6month ? 'checked' : ''} onchange="updatePublisherData(${idx}, 'period_6month', this.checked)"></td>
            <td style="text-align:center;"><input type="checkbox" ${p.period_1year ? 'checked' : ''} onchange="updatePublisherData(${idx}, 'period_1year', this.checked)"></td>
            <td style="text-align:center;"><input type="checkbox" ${p.period_always ? 'checked' : ''} onchange="updatePublisherData(${idx}, 'period_always', this.checked)"></td>
            <td><input type="text" value="${escapeHtml(p.excluded_names || '')}" oninput="updatePublisherData(${idx}, 'excluded_names', this.value)" onchange="updatePublisherData(${idx}, 'excluded_names', this.value)" placeholder="김자매, 박자매" style="width:100%;"></td>
            <td><input type="text" value="${escapeHtml(p.remarks || '')}" oninput="updatePublisherData(${idx}, 'remarks', this.value)" onchange="updatePublisherData(${idx}, 'remarks', this.value)" placeholder="특이사항 입력" style="width:100%;"></td>
            <td style="text-align:center;">
                <button class="btn-mini btn-mini-del" onclick="deletePublisherRow(${idx})"><i class="fas fa-trash"></i></button>
            </td>
        `;
        tbody.appendChild(tr);
    });

    applyCongregationModeUI();
}

window.updatePublisherData = (idx, field, value) => {
    // If it's the birth_year field and value is NaN, set to null
    if (field === 'birth_year' && isNaN(value)) {
        value = null;
    }
    publishers[idx][field] = value;
};

function addPublisherRow() {
    publishers.push({
        name: '',
        gender: '남',
        birth_year: null,
        can_weekend_chairman: false,
        can_watchtower: false,
        can_watchtower_reading: false,
        is_deaf: false,
        interpretation_grade: '',
        can_chairman: false,
        can_prayer: false,
        can_reading: false,
        can_field_service: false,
        can_talk: false,
        can_bible_study: false,
        limit_3min: false,
        period_6month: false,
        period_1year: false,
        period_always: false,
        excluded_names: '',
        remarks: ''
    });
    renderPublishersTable();
}

window.deletePublisherRow = (idx) => {
    if (!confirm('이 전도인을 명단에서 삭제하시겠습니까?')) return;
    const p = publishers[idx];
    if (p.id) deletedPublisherIds.push(p.id);
    publishers.splice(idx, 1);
    renderPublishersTable();
};

async function savePublishers() {
    try {
        // 빈 이름 및 중복 이름 사전 검증 (DB name UNIQUE NOT NULL 제약 방지)
        const nameSet = new Set();
        for (let i = 0; i < publishers.length; i++) {
            const trimmedName = (publishers[i].name || '').trim();
            if (!trimmedName) {
                alert(`${i + 1}번째 행의 전도인 이름이 비어 있습니다.\n이름을 입력하거나 빈 행을 삭제한 후 저장해주세요.`);
                return;
            }
            if (nameSet.has(trimmedName)) {
                alert(`중복된 전도인 이름이 있습니다: "${trimmedName}"\n동명이인은 구분할 수 있게(예: ${trimmedName}A, ${trimmedName}B) 입력해주세요.`);
                return;
            }
            nameSet.add(trimmedName);
        }

        if (deletedPublisherIds.length > 0) {
            const { error: delErr } = await supabaseClient.from('publishers').delete().in('id', deletedPublisherIds);
            if (delErr) throw delErr;
            deletedPublisherIds = [];
        }

        // Clean data before sending to Supabase
        const cleanData = publishers.map(p => {
            const parsedYear = (p.birth_year === null || p.birth_year === undefined || p.birth_year === '' || isNaN(parseInt(p.birth_year)))
                ? null
                : parseInt(p.birth_year);
            return {
                id: p.id, // Only for toUpdate
                name: (p.name || '').trim(),
                gender: p.gender || '남',
                birth_year: parsedYear,
                can_weekend_chairman: !!p.can_weekend_chairman,
                can_watchtower: !!p.can_watchtower,
                can_watchtower_reading: !!p.can_watchtower_reading,
                is_deaf: !!p.is_deaf,
                interpretation_grade: p.interpretation_grade || null,
                can_chairman: !!p.can_chairman,
                can_prayer: !!p.can_prayer,
                can_reading: !!p.can_reading,
                can_field_service: !!p.can_field_service,
                can_bible_study: !!p.can_bible_study,
                can_talk: !!p.can_talk,
                limit_3min: !!p.limit_3min,
                period_6month: !!p.period_6month,
                period_1year: !!p.period_1year,
                period_always: !!p.period_always,
                excluded_names: p.excluded_names || '',
                remarks: p.remarks || ''
            };
        });

        const toInsert = cleanData.filter(p => !p.id).map(p => {
            const { id, ...rest } = p;
            return rest;
        });
        const toUpdate = cleanData.filter(p => p.id);

        if (toInsert.length > 0) {
            const { error } = await supabaseClient.from('publishers').insert(toInsert);
            if (error) throw error;
        }
        if (toUpdate.length > 0) {
            const { error } = await supabaseClient.from('publishers').upsert(toUpdate);
            if (error) throw error;
        }

        alert('전도인 명단이 저장되었습니다.');
        broadcastChange('전도인 관리');
        loadPublishers();
    } catch (e) {
        console.error('[savePublishers] Error:', e);
        const detail = e?.message || e?.details || String(e);
        alert(`전도인 저장 중 오류가 발생했습니다.\n\n상세 내용: ${detail}`);
    }
}

async function prepareAssignmentMgmt() {
    const summaryEl = document.getElementById('assignment-history-summary');
    if (!summaryEl) return;
    summaryEl.textContent = '배정 이력 데이터를 분석하는 중...';

    try {
        // 1. 배정 이력 테이블에서 전체 데이터 가져오기
        const { data: dbHistory, error } = await supabaseClient
            .from('assignment_history')
            .select('*');
        if (error) throw error;

        // 2. 현재 화면에 있는 평일 데이터(저장 전 변경사항 포함 가능)의 주차/날짜 목록 추출
        const localWeeks = [...new Set(weekdayData.map(d => d.week_date).filter(w => w))];
        const localWeekDates = localWeeks.map(w => parseWeekDate(w)?.start?.toISOString().split('T')[0]).filter(d => d);

        // 3. DB 이력 중 평일 관련 이력만 필터링하고 현재 화면과 겹치는 날짜는 제외
        const combinedHistory = (dbHistory || [])
            .filter(h => !['주말사회', '낭독', '기도'].includes(h.task_type))
            .filter(h => !localWeekDates.includes(h.meeting_date))
            .map(h => ({
                name: h.publisher_name,
                date: new Date(h.meeting_date),
                type: h.task_type,
                partner: h.partner_name,
                week_date: h.week_date || h.meeting_date,
                content: h.content || ''
            }));

        // 4. 현재 화면(로컬)의 평일 배정 정보를 이력에 추가
        weekdayData.forEach(row => {
            const startDate = parseWeekDate(row.week_date)?.start;
            if (!startDate) return;
            if (row.assignee_1) {
                let taskType = row.category === 'top'
                    ? ((row.content && (row.content.includes('소개말') || row.content.includes('기도'))) ? '시작 기도' : '사회자')
                    : (row.part_num || 'weekday_part');
                if (taskType === '맺음말') taskType = '마치는 기도';
                combinedHistory.push({ name: row.assignee_1, date: startDate, type: taskType, partner: row.assignee_2, week_date: row.week_date, content: row.content });
            }
            if (row.assignee_2) {
                let taskType = row.category === 'top'
                    ? ((row.content && (row.content.includes('소개말') || row.content.includes('기도'))) ? '시작 기도' : '사회자')
                    : (row.part_num || 'weekday_part');
                if (taskType === '맺음말') taskType = '마치는 기도';
                combinedHistory.push({ name: row.assignee_2, date: startDate, type: taskType, partner: row.assignee_1, week_date: row.week_date, content: row.content });
            }
        });

        assignmentHistory = combinedHistory;

        // 전도인 정보도 최신화
        const { data: pubRes } = await supabaseClient.from('publishers').select('*');
        publishers = pubRes || [];

        renderAssignmentSummaryTable();
    } catch (e) {
        console.error(e);
        summaryEl.textContent = '데이터 분석 중 오류가 발생했습니다.';
    }
}

function renderAssignmentSummaryTable() {
    const summaryEl = document.getElementById('assignment-history-summary');
    if (!summaryEl) return;

    // 최근 배정 정보를 전도인별로 정리
    const rows = publishers.map(p => {
        const myHistory = assignmentHistory.filter(h => h.name === p.name).sort((a, b) => b.date - a.date);
        if (myHistory.length > 0) {
            const last = myHistory[0];
            return {
                name: p.name,
                date: last.date,
                week_date: last.week_date || '',
                type: last.type || '-',
                content: last.content || '-',
                partner: last.partner || '-',
                hasHistory: true
            };
        } else {
            return {
                name: p.name,
                date: new Date(0),
                week_date: '',
                type: '-',
                content: '-',
                partner: '-',
                hasHistory: false
            };
        }
    });

    // 정렬 수행
    rows.sort((a, b) => {
        let cmp = 0;
        if (assignmentSortField === 'name') {
            cmp = a.name.localeCompare(b.name, 'ko-KR');
        } else if (assignmentSortField === 'date') {
            cmp = a.date - b.date;
            if (cmp === 0) {
                cmp = a.name.localeCompare(b.name, 'ko-KR');
            }
        } else if (assignmentSortField === 'part') {
            cmp = a.type.localeCompare(b.type, 'ko-KR');
            if (cmp === 0) {
                cmp = a.date - b.date;
                if (cmp === 0) {
                    cmp = a.name.localeCompare(b.name, 'ko-KR');
                }
            }
        }
        return cmp * (assignmentSortAsc ? 1 : -1);
    });

    let summaryHtml = `<div style="margin-bottom:15px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
        <div>
            <strong style="color:var(--primary);">분석 완료:</strong> 총 ${assignmentHistory.length}건의 이력이 확인되었습니다. (현재 화면 내용 포함)<br>
            <span style="font-size:0.8rem; color:var(--gray-500);">* 이름을 더블클릭하면 해당 전도인의 전체 이력을 볼 수 있습니다. 열 제목을 클릭하면 정렬됩니다.</span>
        </div>
        <button onclick="syncAllWeekdayHistory()" class="btn btn-primary" style="height:36px; font-size:0.8rem; white-space:nowrap;">
            <i class="fas fa-sync-alt"></i> 계획표 기준 전체 동기화
        </button>
    </div>`;

    const getIndicator = (field) => {
        if (assignmentSortField === field) {
            return assignmentSortAsc ? ' <span style="font-size:0.65rem;">▲</span>' : ' <span style="font-size:0.65rem;">▼</span>';
        }
        return '';
    };

    summaryHtml += `<table class="data-table" style="font-size:0.75rem; margin-top:10px; table-layout:fixed; width:100%;">
        <colgroup>
            <col style="width:90px;">
            <col style="width:120px;">
            <col style="width:55px;">
            <col style="width:auto;">
            <col style="width:90px;">
        </colgroup>
        <thead>
            <tr>
                <th onclick="toggleAssignmentSort('name')" style="cursor:pointer; user-select:none; text-align:center;">이름${getIndicator('name')}</th>
                <th onclick="toggleAssignmentSort('date')" style="cursor:pointer; user-select:none; text-align:center;">최근 주차${getIndicator('date')}</th>
                <th onclick="toggleAssignmentSort('part')" style="cursor:pointer; user-select:none; text-align:center;">파트${getIndicator('part')}</th>
                <th style="text-align:center;">내용</th>
                <th style="text-align:center;">파트너</th>
            </tr>
        </thead>
        <tbody>`;

    rows.forEach(r => {
        const nameCell = `<td style="text-align:center; font-weight:bold; cursor:pointer; text-decoration:underline;" ondblclick="showPublisherHistoryPopup('${r.name}')" title="더블클릭시 전체 이력 조회">${escapeHtml(r.name)}</td>`;
        if (r.hasHistory) {
            const weekStr = r.week_date || r.date.toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' });
            summaryHtml += `<tr>
                ${nameCell}
                <td style="text-align:center; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(weekStr)}</td>
                <td style="text-align:center; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(r.type)}</td>
                <td style="text-align:left; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${escapeHtml(r.content)}">${escapeHtml(r.content)}</td>
                <td style="text-align:center; color:var(--primary); font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(r.partner)}</td>
            </tr>`;
        } else {
            summaryHtml += `<tr>
                ${nameCell}
                <td colspan="4" style="color:var(--gray-400); text-align:center;">기록 없음</td>
            </tr>`;
        }
    });

    summaryHtml += `</tbody></table>`;
    summaryEl.innerHTML = summaryHtml;
}

window.toggleAssignmentSort = (field) => {
    if (assignmentSortField === field) {
        assignmentSortAsc = !assignmentSortAsc;
    } else {
        assignmentSortField = field;
        assignmentSortAsc = true;
    }
    renderAssignmentSummaryTable();
};

async function executeAutoAssignment() {
    const selectedWeek = document.getElementById('assign-week-filter')?.value || 'all';
    const weekLabel = selectedWeek === 'all' ? '전체 주차' : selectedWeek;

    if (!confirm(`[${weekLabel}]의 비어있는 배정 항목들을 자동으로 채우시겠습니까?\n이전 배정 이력을 분석하여 최적의 전도인을 배정합니다.`)) return;

    await loadAllData();
    await loadWeekendData();
    await prepareAssignmentMgmt();

    let changeCount = 0;

    // 평일 데이터 필터링
    const targetWeekdayData = selectedWeek === 'all'
        ? weekdayData
        : weekdayData.filter(d => d.week_date === selectedWeek);

    // 주말 데이터 필터링 (선택된 주차의 범위 내에 있는 날짜만)
    let targetWeekendData = weekendData;
    if (selectedWeek !== 'all') {
        const range = parseWeekDate(selectedWeek);
        if (range) {
            targetWeekendData = weekendData.filter(d => {
                const meetingDate = new Date(d.meeting_date);
                return meetingDate >= range.start && meetingDate <= range.end;
            });
        }
    }

    targetWeekdayData.forEach(row => {
        if (row.assignee_1) return;

        let taskType = '';
        let filterField = '';

        if (row.part_num && row.part_num.includes('사회')) {
            filterField = 'can_chairman';
            taskType = 'chairman';
        } else if (row.content && row.content.includes('성경 낭독')) {
            filterField = 'can_reading';
            taskType = 'reading';
        } else if (row.category === 'ministry') {
            filterField = 'can_field_service';
            taskType = 'ministry';
        } else if (row.category === 'living' && row.content.includes('연구')) {
            filterField = 'can_bible_study';
            taskType = 'bible_study';
        }

        if (filterField) {
            // 배정자 1 배정
            const candidate1 = findBestCandidate(row, filterField, taskType);
            if (candidate1) {
                row.assignee_1 = candidate1.name;
                changeCount++;

                let partnerVal = null;
                // 만약 2인 배정이 필요한 파트라면 (예: 야외봉사 항목) assignee_2도 시도
                if (row.category === 'ministry' && !row.assignee_2) {
                    const candidate2 = findBestCandidate(row, filterField, taskType, candidate1.name);
                    if (candidate2 && candidate2.name !== candidate1.name) {
                        row.assignee_2 = candidate2.name;
                        partnerVal = candidate2.name;
                        changeCount++;
                        assignmentHistory.push({ name: candidate2.name, date: parseWeekDate(row.week_date).start, type: taskType, partner: candidate1.name, week_date: row.week_date, content: row.content });
                    }
                }
                assignmentHistory.push({ name: candidate1.name, date: parseWeekDate(row.week_date).start, type: taskType, partner: partnerVal, week_date: row.week_date, content: row.content });
            }
        }
    });

    targetWeekendData.forEach(row => {
        if (!row.chairman) {
            const candidate = findBestCandidate(row, 'can_chairman', 'chairman');
            if (candidate) {
                row.chairman = candidate.name;
                changeCount++;
                assignmentHistory.push({ name: candidate.name, date: new Date(row.meeting_date), type: 'chairman', week_date: row.meeting_date, content: row.topic ? `사회 및 공개 강연: ${row.topic}` : '주말사회' });
            }
        }
        if (!row.reader) {
            const candidate = findBestCandidate(row, 'can_reading', 'reading');
            if (candidate) {
                row.reader = candidate.name;
                changeCount++;
                assignmentHistory.push({ name: candidate.name, date: new Date(row.meeting_date), type: 'reading', week_date: row.meeting_date, content: '파수대 낭독' });
            }
        }
    });

    if (changeCount > 0) {
        alert(`${changeCount}개의 배정이 자동으로 완료되었습니다. 내용을 확인하고 '저장' 버튼을 각각 눌러주세요.`);
        renderWeekdayTable();
        renderWeekendTable();
    } else {
        alert('자동 배정할 수 있는 빈 항목이 없거나 적합한 전도인을 찾지 못했습니다.');
    }
}

function findBestCandidate(row, filterField, taskType, currentPartnerName = null) {
    let candidates = publishers.filter(p => p[filterField] === true);
    if (candidates.length === 0) return null;

    const durationMin = row.duration ? parseInt(row.duration.replace(/[^0-9]/g, '')) : 0;
    const meetingDate = parseWeekDate(row.week_date)?.start || (row.meeting_date ? new Date(row.meeting_date) : new Date());

    // 야외봉사(category === 'ministry') 제약사항 필터링
    if (row.category === 'ministry') {
        candidates = candidates.filter(p => {
            // '3분 이하만 가능' 전도인인데 duration이 3분 초과인 경우
            if (p.limit_3min && durationMin > 3) {
                return false;
            }

            // '상시 가능' 전도인은 기간 체크 생략
            if (p.period_always) {
                return true;
            }

            // 최근 야외봉사 이력 조회
            const myMinistryHistory = assignmentHistory
                .filter(h => h.name === p.name && (h.type === 'ministry' || h.type === '야외봉사' || (h.type && h.type.includes('배정'))))
                .sort((a, b) => b.date - a.date);

            const lastMinDate = myMinistryHistory.length > 0 ? myMinistryHistory[0].date : new Date(0);
            if (lastMinDate.getTime() > 0) {
                const diffMonths = (meetingDate - lastMinDate) / (1000 * 60 * 60 * 24 * 30.44);
                // 6개월 제한 체크
                if (p.period_6month && diffMonths < 6) {
                    return false;
                }
                // 1년 제한 체크
                if (p.period_1year && diffMonths < 12) {
                    return false;
                }
            }

            return true;
        });
    }

    if (candidates.length === 0) return null;

    candidates.forEach(p => {
        const myHistory = assignmentHistory.filter(h => h.name === p.name);
        if (myHistory.length === 0) {
            p._lastDate = new Date(0);
            p._lastPartner = null;
        } else {
            const sorted = myHistory.sort((a, b) => b.date - a.date);
            p._lastDate = sorted[0].date;
            p._lastPartner = sorted[0].partner;
        }
    });

    // 우선순위 정렬: 
    // 1. 배정일이 오래된 사람 우선
    // 2. 만약 현재 파트너(있다면)가 직전 파트너와 같다면 순위를 뒤로 미룸
    candidates.sort((a, b) => {
        // 직전 파트너 중복 체크 (가점/감점 방식)
        let scoreA = a._lastDate.getTime();
        let scoreB = b._lastDate.getTime();

        if (currentPartnerName) {
            if (a._lastPartner === currentPartnerName) scoreA += 1000 * 60 * 60 * 24 * 30; // 약 한달치 패널티
            if (b._lastPartner === currentPartnerName) scoreB += 1000 * 60 * 60 * 24 * 30;
        }

        return scoreA - scoreB;
    });

    return candidates[0];
}

// ==========================================
// 배정 이력 동기화 (Assignment History Sync)
// ==========================================

async function syncAssignmentHistory(type) {
    try {
        if (type === 'weekday') {
            // 현재 화면에 표시된 주차(week_date)들의 이력을 삭제 후 재생성
            const uniqueWeeks = [...new Set(weekdayData.map(d => d.week_date).filter(w => w))];
            for (const weekStr of uniqueWeeks) {
                const startDate = parseWeekDate(weekStr)?.start;
                if (!startDate) continue;
                const startDateStr = startDate.toISOString().split('T')[0];

                // 1. 해당 주차의 기존 이력 삭제
                await supabaseClient.from('assignment_history').delete().eq('meeting_date', startDateStr);

                // 2. 새로운 이력 추출 및 삽입
                const weekParts = weekdayData.filter(d => d.week_date === weekStr);
                const newHistory = [];
                weekParts.forEach(p => {
                    let taskType = p.category === 'top'
                        ? ((p.content && (p.content.includes('소개말') || p.content.includes('기도'))) ? '시작 기도' : '사회자')
                        : (p.part_num || 'weekday_part');
                    if (taskType === '맺음말') taskType = '마치는 기도';
                    if (p.assignee_1) {
                        newHistory.push({
                            publisher_name: p.assignee_1,
                            task_type: taskType,
                            meeting_date: startDateStr,
                            week_date: weekStr,
                            content: p.content || null,
                            partner_name: p.assignee_2 || null
                        });
                    }
                    if (p.assignee_2) {
                        newHistory.push({
                            publisher_name: p.assignee_2,
                            task_type: taskType,
                            meeting_date: startDateStr,
                            week_date: weekStr,
                            content: p.content || null,
                            partner_name: p.assignee_1 || null
                        });
                    }
                });

                if (newHistory.length > 0) {
                    await supabaseClient.from('assignment_history').insert(newHistory);
                }
            }
        } else if (type === 'weekend') {
            // 현재 화면에 표시된 모든 날짜의 이력을 삭제 후 재생성
            const uniqueDates = [...new Set(weekendData.map(d => d.meeting_date).filter(d => d))];
            for (const dateStr of uniqueDates) {
                // 1. 해당 날짜의 기존 이력 삭제
                await supabaseClient.from('assignment_history').delete().eq('meeting_date', dateStr);

                // 2. 새로운 이력 추출 및 삽입
                const row = weekendData.find(d => d.meeting_date === dateStr);
                if (!row) continue;

                const newHistory = [];
                if (row.chairman) {
                    newHistory.push({
                        publisher_name: row.chairman,
                        task_type: '주말사회',
                        meeting_date: dateStr,
                        week_date: dateStr,
                        content: row.topic ? `사회 및 공개 강연: ${row.topic}` : '주말사회'
                    });
                }
                if (row.reader) {
                    newHistory.push({
                        publisher_name: row.reader,
                        task_type: '낭독',
                        meeting_date: dateStr,
                        week_date: dateStr,
                        content: '파수대 낭독'
                    });
                }
                if (row.prayer) {
                    newHistory.push({
                        publisher_name: row.prayer,
                        task_type: '기도',
                        meeting_date: dateStr,
                        week_date: dateStr,
                        content: '폐회 기도'
                    });
                }

                if (newHistory.length > 0) {
                    await supabaseClient.from('assignment_history').insert(newHistory);
                }
            }
        }
        console.log(`[Sync] ${type} assignment history synchronized.`);
    } catch (e) {
        console.error('History sync error:', e);
    }
}

// ==========================================
// 평일 집회 배정 도우미 (Assignment Helper)
// ==========================================

async function loadAssignmentHelperData() {
    // 1. 전도인 명단이 비어있는 경우 로드
    if (publishers.length === 0) {
        const { data: pubRes, error: pubErr } = await supabaseClient
            .from('publishers')
            .select('*')
            .order('name', { ascending: true });
        if (pubErr) throw pubErr;
        publishers = pubRes || [];
    }

    if (activeHelperTableType === 'weekend') {
        // 주말 집회 배정 이력 (public_talks DB + 로컬 weekendData 병합)
        const { data: dbTalks, error: talksErr } = await supabaseClient
            .from('public_talks')
            .select('*');
        if (talksErr) throw talksErr;

        const localDates = new Set(weekendData.map(d => d.meeting_date).filter(Boolean));
        const mergedTalks = [
            ...(dbTalks || []).filter(t => t.meeting_date && !localDates.has(t.meeting_date)),
            ...weekendData.filter(t => t.meeting_date)
        ];

        const weekendHistory = [];
        mergedTalks.forEach(row => {
            const d = new Date(row.meeting_date);
            if (isNaN(d)) return;
            const topicText = row.topic || '';
            if (row.chairman) weekendHistory.push({ name: row.chairman.trim(), date: d, type: '공강사회', week_date: row.meeting_date, content: topicText });
            if (row.reader) weekendHistory.push({ name: row.reader.trim(), date: d, type: '파수대', week_date: row.meeting_date, content: topicText });
            if (row.bible_reader) weekendHistory.push({ name: row.bible_reader.trim(), date: d, type: '파낭독', week_date: row.meeting_date, content: topicText });
            if (row.prayer) weekendHistory.push({ name: row.prayer.trim(), date: d, type: '주말기도', week_date: row.meeting_date, content: topicText });
            if (row.interpreter_name) weekendHistory.push({ name: row.interpreter_name.trim(), date: d, type: '수어통역', week_date: row.meeting_date, content: topicText });
            if (row.speaker) weekendHistory.push({ name: row.speaker.trim(), date: d, type: '공개강연', week_date: row.meeting_date, content: topicText });
        });

        assignmentHistory = weekendHistory;
        return;
    }

    // 2. 배정 이력 테이블에서 데이터 로드 (매번 최신 상태 유지)
    const { data: dbHistory, error: histErr } = await supabaseClient
        .from('assignment_history')
        .select('*');
    if (histErr) throw histErr;

    // 3. 현재 로컬 화면에 있는 평일 주차/날짜 데이터 목록
    const localWeeks = [...new Set(weekdayData.map(d => d.week_date).filter(w => w))];
    const localWeekDates = localWeeks.map(w => parseWeekDate(w)?.start?.toISOString().split('T')[0]).filter(d => d);

    // 4. 로컬 화면 데이터와 겹치지 않으며 주말 이력을 제외한 평일 DB 이력만 추출
    const combinedHistory = (dbHistory || [])
        .filter(h => !['주말사회', '낭독', '기도'].includes(h.task_type))
        .filter(h => !localWeekDates.includes(h.meeting_date))
        .map(h => ({
            name: h.publisher_name,
            date: new Date(h.meeting_date),
            type: h.task_type,
            partner: h.partner_name,
            week_date: h.week_date || h.meeting_date,
            content: h.content || ''
        }));

    // 5. 현재 로컬 화면에 있는 평일 배정 내역을 임시 이력에 병합
    weekdayData.forEach(row => {
        const startDate = parseWeekDate(row.week_date)?.start;
        if (!startDate) return;
        if (row.assignee_1) {
            let taskType = row.category === 'top'
                ? ((row.content && (row.content.includes('소개말') || row.content.includes('기도'))) ? '시작 기도' : '사회자')
                : (row.part_num || 'weekday_part');
            if (taskType === '맺음말') taskType = '마치는 기도';
            combinedHistory.push({ name: row.assignee_1, date: startDate, type: taskType, partner: row.assignee_2, week_date: row.week_date, content: row.content });
        }
        if (row.assignee_2) {
            let taskType = row.category === 'top'
                ? ((row.content && (row.content.includes('소개말') || row.content.includes('기도'))) ? '시작 기도' : '사회자')
                : (row.part_num || 'weekday_part');
            if (taskType === '맺음말') taskType = '마치는 기도';
            combinedHistory.push({ name: row.assignee_2, date: startDate, type: taskType, partner: row.assignee_1, week_date: row.week_date, content: row.content });
        }
    });

    assignmentHistory = combinedHistory;
}

async function openAssignmentHelper(rowIdx, field, tableType = 'weekday') {
    activeHelperRowIdx = rowIdx;
    activeHelperField = field;
    activeHelperTableType = tableType;
    activeHelperFilterOnly = true;

    const modal = document.getElementById('assignment-helper-modal');
    if (!modal) return;

    const titleEl = document.getElementById('assignment-helper-modal-title');
    if (titleEl) {
        const titleText = tableType === 'weekend' ? '주말 집회 배정 도우미' : '평일 집회 배정 도우미';
        titleEl.innerHTML = `<i class="fas fa-magic" style="color:var(--primary); margin-right:8px;"></i>${titleText}`;
    }

    modal.style.display = 'flex';
    document.getElementById('assignment-helper-content').innerHTML = `
        <div style="padding:40px 20px; text-align:center; color:var(--gray-500);">
            <i class="fas fa-spinner fa-spin" style="font-size:1.8rem; color:var(--primary); margin-bottom:12px;"></i>
            <p style="font-weight:600; font-size:0.88rem;">전도인 명단 및 배정 이력을 분석하고 있습니다...</p>
        </div>
    `;

    try {
        await loadAssignmentHelperData();
        renderAssignmentHelper();
    } catch (e) {
        console.error(e);
        document.getElementById('assignment-helper-content').innerHTML = `
            <div style="padding:40px 20px; text-align:center; color:var(--danger);">
                <i class="fas fa-exclamation-circle" style="font-size:1.8rem; margin-bottom:12px;"></i>
                <p style="font-weight:600; font-size:0.88rem;">데이터 분석 중 오류가 발생했습니다.</p>
                <p style="font-size:0.75rem; color:var(--gray-500); margin-top:4px;">${escapeHtml(e.message || '')}</p>
            </div>
        `;
    }
}

function renderAssignmentHelper() {
    const contentEl = document.getElementById('assignment-helper-content');
    if (!contentEl) return;

    const isWeekendHelper = activeHelperTableType === 'weekend';
    const row = isWeekendHelper ? weekendData[activeHelperRowIdx] : weekdayData[activeHelperRowIdx];
    if (!row) return;

    let filterField = '';
    let taskType = '';
    let roleLabel = '';

    // 1. 역할 판단
    if (isWeekendHelper) {
        if (activeHelperField === 'chairman') {
            filterField = 'can_weekend_chairman';
            taskType = '공강사회';
            roleLabel = '주말 공강사회 가능자';
        } else if (activeHelperField === 'reader') {
            filterField = 'can_watchtower';
            taskType = '파수대';
            roleLabel = '주말 파수대 가능자';
        } else if (activeHelperField === 'bible_reader') {
            filterField = 'can_watchtower_reading';
            taskType = '파낭독';
            roleLabel = '주말 파낭독 가능자';
        } else if (activeHelperField === 'prayer') {
            filterField = 'can_prayer';
            taskType = '주말기도';
            roleLabel = '주말 마치는 기도 가능자';
        } else if (activeHelperField === 'interpreter_name') {
            filterField = '';
            taskType = '수어통역';
            roleLabel = '수어 통역자 선택';
        } else if (activeHelperField === 'speaker') {
            filterField = '';
            taskType = '공개강연';
            roleLabel = '공개 강연 연사 선택';
        } else {
            filterField = '';
            taskType = activeHelperField;
            roleLabel = '전도인 선택';
        }
    } else if (row.category === 'top') {
        const isOpeningPrayer = row.content && (row.content.includes('소개말') || row.content.includes('기도'));
        if (isOpeningPrayer) {
            filterField = 'can_prayer';
            taskType = '시작 기도';
            roleLabel = '시작 기도 배정 (기도 가능자)';
        } else {
            filterField = 'can_chairman';
            taskType = '사회자';
            roleLabel = '집회 사회 가능자';
        }
    } else if (row.part_num === '맺음말') {
        filterField = 'can_prayer';
        taskType = '마치는 기도';
        roleLabel = '마치는 기도 배정 (기도 가능자)';
    } else if (row.category === 'treasures') {
        if ((row.part_num && row.part_num.includes('3')) || (row.content && row.content.includes('성경 낭독'))) {
            filterField = 'can_reading';
            taskType = 'reading';
            roleLabel = '성경 낭독 (보물3) 가능자';
        } else {
            filterField = 'can_talk';
            taskType = 'talk';
            roleLabel = '성경에 담긴 보물 1, 2 가능자 (연설)';
        }
    } else if (row.category === 'ministry') {
        filterField = 'can_field_service';
        taskType = 'ministry';
        roleLabel = '실연 가능자';
    } else if (row.category === 'living') {
        if (row.content && (row.content.includes('연구') || row.content.includes('회중 성서 연구'))) {
            filterField = 'can_bible_study';
            taskType = 'bible_study';
            roleLabel = '회중 성서 연구 사회자';
        } else {
            filterField = '';
            taskType = 'living_other';
            roleLabel = '전체 전도인 (일반 파트)';
        }
    } else {
        filterField = '';
        taskType = 'other';
        roleLabel = '전체 전도인';
    }

    // 각 전도인의 마지막 배정 정보 및 제약조건 분석
    const durationMin = row.duration ? parseInt(row.duration.replace(/[^0-9]/g, '')) : 0;
    const meetingDate = parseWeekDate(row.week_date)?.start || new Date();

    publishers.forEach(p => {
        const pubName = (p.name || '').trim();
        const allHist = assignmentHistory.filter(h => (h.name || '').trim() === pubName).sort((a, b) => b.date - a.date);

        let matchHist = [];
        if (['공강사회', '파수대', '파낭독', '주말기도', '수어통역', '공개강연'].includes(taskType)) {
            matchHist = assignmentHistory.filter(h => (h.name || '').trim() === pubName && h.type === taskType).sort((a, b) => b.date - a.date);
        } else if (taskType === '사회자') {
            matchHist = assignmentHistory.filter(h => (h.name || '').trim() === pubName && (h.type === '사회자' || h.type === 'chairman' || h.type.includes('사회'))).sort((a, b) => b.date - a.date);
        } else if (taskType === '시작 기도') {
            matchHist = assignmentHistory.filter(h => h.name === p.name && (h.type === '시작 기도' || h.type.includes('시작 기도') || h.type.includes('시작기도'))).sort((a, b) => b.date - a.date);
        } else if (taskType === '마치는 기도') {
            matchHist = assignmentHistory.filter(h => h.name === p.name && (h.type === '마치는 기도' || h.type.includes('마치는 기도') || h.type.includes('맺음말'))).sort((a, b) => b.date - a.date);
        } else if (taskType === 'talk') {
            matchHist = assignmentHistory.filter(h => h.name === p.name && (h.type === 'talk' || h.type.includes('연설') || h.type.includes('보물'))).sort((a, b) => b.date - a.date);
        } else if (taskType === 'reading') {
            matchHist = assignmentHistory.filter(h => h.name === p.name && (h.type === 'reading' || h.type.includes('낭독'))).sort((a, b) => b.date - a.date);
        } else if (taskType === 'ministry') {
            matchHist = assignmentHistory.filter(h => h.name === p.name && (h.type === 'ministry' || h.type === '야외봉사' || (h.type && h.type.includes('배정')))).sort((a, b) => b.date - a.date);
        } else if (taskType === 'bible_study') {
            matchHist = assignmentHistory.filter(h => h.name === p.name && (h.type === 'bible_study' || h.type.includes('연구') || h.type.includes('서적'))).sort((a, b) => b.date - a.date);
        } else {
            matchHist = allHist;
        }

        p._lastDate = matchHist.length > 0 ? matchHist[0].date : new Date(0);
        p._lastPart = matchHist.length > 0 ? matchHist[0].type : '-';
        p._lastContent = matchHist.length > 0 ? (matchHist[0].content || '') : '';
        p._overallLastDate = allHist.length > 0 ? allHist[0].date : new Date(0);
        p._overallLastPart = allHist.length > 0 ? allHist[0].type : '-';
        p._overallLastContent = allHist.length > 0 ? (allHist[0].content || '') : '';

        // 제약조건 검사
        p._isRestricted = false;
        p._restrictionReason = '';
        if (row.category === 'ministry') {
            if (p.limit_3min && durationMin > 3) {
                p._isRestricted = true;
                p._restrictionReason = '3분 이하 파트만 가능';
            } else if (!p.period_always) {
                const myMinistryHistory = assignmentHistory
                    .filter(h => h.name === p.name && (h.type === 'ministry' || h.type === '야외봉사' || (h.type && h.type.includes('배정'))))
                    .sort((a, b) => b.date - a.date);
                const lastMinDate = myMinistryHistory.length > 0 ? myMinistryHistory[0].date : new Date(0);
                if (lastMinDate.getTime() > 0) {
                    const diffMonths = (meetingDate - lastMinDate) / (1000 * 60 * 60 * 24 * 30.44);
                    if (p.period_6month && diffMonths < 6) {
                        p._isRestricted = true;
                        p._restrictionReason = `6개월 제한 (${Math.floor(diffMonths)}개월 전 배정)`;
                    } else if (p.period_1year && diffMonths < 12) {
                        p._isRestricted = true;
                        p._restrictionReason = `1년 제한 (${Math.floor(diffMonths)}개월 전 배정)`;
                    }
                }
            }
        }
    });

    // 전도인 필터링
    const forceEligibleOnly = (row.category === 'top' || row.part_num === '맺음말');

    // 이미 배정된 상대 이름(파트너 또는 전도인) 파악 → excluded_names 검사용
    const otherField = (activeHelperField === 'assignee_1') ? 'assignee_2' : 'assignee_1';
    const assignedOtherName = (row[otherField] || '').trim();

    // excluded_names 기반 제외 여부 판단 함수
    // ※ 야외봉사(ministry) 파트에서 배정1+배정2 둘 다 입력될 때만 적용
    //   (상대방이 비어있거나, 다른 파트에서는 제외 로직 무시)
    const applyExcludeFilter = (row.category === 'ministry') && (assignedOtherName !== '');

    const isExcludedByNames = (candidate) => {
        // 1) 후보자의 excluded_names에 상대방 이름이 포함된 경우 제외
        const myExcludes = (candidate.excluded_names || '').split(',').map(s => s.trim()).filter(Boolean);
        if (myExcludes.includes(assignedOtherName)) return true;
        // 2) 상대방의 excluded_names에 이 후보자 이름이 포함된 경우 제외
        const otherPub = publishers.find(pp => pp.name === assignedOtherName);
        if (otherPub) {
            const otherExcludes = (otherPub.excluded_names || '').split(',').map(s => s.trim()).filter(Boolean);
            if (otherExcludes.includes(candidate.name)) return true;
        }
        return false;
    };

    let eligiblePublishers = [];
    if (activeHelperFilterOnly || forceEligibleOnly) {
        if (filterField) {
            eligiblePublishers = publishers.filter(p => p[filterField] === true && !p._isRestricted && (!applyExcludeFilter || !isExcludedByNames(p)));
        } else {
            eligiblePublishers = publishers.filter(p => !p._isRestricted && (!applyExcludeFilter || !isExcludedByNames(p)));
        }
    } else {
        if (filterField) {
            eligiblePublishers = publishers.filter(p => p[filterField] === true && (!applyExcludeFilter || !isExcludedByNames(p)));
        } else {
            eligiblePublishers = publishers.filter(p => !applyExcludeFilter || !isExcludedByNames(p));
        }
    }

    // 정렬 수행
    eligiblePublishers.sort((a, b) => {
        if (a._isRestricted && !b._isRestricted) return 1;
        if (!a._isRestricted && b._isRestricted) return -1;

        let cmp = a._lastDate - b._lastDate;
        if (cmp === 0) {
            cmp = a._overallLastDate - b._overallLastDate;
            if (cmp === 0) {
                cmp = a.name.localeCompare(b.name, 'ko-KR');
            }
        }
        return cmp;
    });

    // 헤더 및 안내 영역 렌더링
    const summaryDateLabel = isWeekendHelper ? '날짜:' : '주차:';
    const summaryDateValue = isWeekendHelper ? (row.meeting_date || '') : (row.week_date || '');
    const summaryItemValue = isWeekendHelper
        ? `${taskType}${row.topic ? ` (${row.topic})` : ''}`
        : `${row.part_num || ''} ${row.content || ''}`.trim();

    let html = `
        <div style="margin-bottom:16px; background:var(--gray-50); border:1px solid var(--border); padding:12px; border-radius:var(--radius); font-size:0.82rem;">
            <div style="display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px;">
                <div><b>${summaryDateLabel}</b> <span style="color:var(--primary); font-weight:600;">${escapeHtml(summaryDateValue)}</span></div>
                <div><b>항목:</b> <span style="font-weight:600;">${escapeHtml(summaryItemValue)}</span></div>
                <div><b>역할 분류:</b> <span class="badge-num" style="background:var(--primary-bg); color:var(--primary); font-weight:bold; border-radius:12px; padding:2px 8px; font-size:0.75rem;">${roleLabel}</span></div>
            </div>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; flex-wrap:wrap; gap:8px;">
            <div style="font-size:0.78rem; color:var(--gray-500); line-height:1.4;">
                * 목록에서 <b>이름을 클릭</b>하면 입력란에 즉시 대입됩니다.<br>
                * <b>추천 1순위 (이번 차례)</b>: 해당 역할을 수행한 지 가장 오래되었거나 이력이 없는 전도인입니다.
            </div>
            <div class="field-group" style="align-self: flex-end; ${row.category === 'top' ? 'display:none;' : ''}">
                <label class="field-label" style="margin-right:4px;">필터:</label>
                <select class="field" onchange="toggleHelperFilter(this.value)" style="height:34px; padding:4px 8px; font-size:0.78rem; border-radius:6px;">
                    <option value="eligible" ${activeHelperFilterOnly ? 'selected' : ''}>배정 가능 전도인만 보기</option>
                    <option value="all" ${!activeHelperFilterOnly ? 'selected' : ''}>전체 전도인 보기</option>
                </select>
            </div>
        </div>

        <div style="max-height:360px; overflow:auto; border:1px solid var(--border); border-radius:var(--radius);">
            <table class="data-table" style="font-size:0.78rem; text-align:center; table-layout:fixed; width:100%; ${isWeekendHelper ? '' : 'min-width:680px;'}">
                <colgroup>
                    ${isWeekendHelper ? `
                        <col style="width:30%;">
                        <col style="width:35%;">
                        <col style="width:35%;">
                    ` : `
                        <col style="width:110px;">
                        <col style="width:130px;">
                        <col style="width:280px;">
                        <col style="width:280px;">
                    `}
                </colgroup>
                <thead>
                    <tr>
                        <th style="text-align:center;">이름</th>
                        <th style="text-align:center;">${isWeekendHelper ? `마지막 배정 (${escapeHtml(taskType)})` : '마지막 배정 (해당 파트)'}</th>
                        ${isWeekendHelper ? '' : '<th style="text-align:center;">마지막 파트 내용 (해당 파트)</th>'}
                        <th style="text-align:center;">${isWeekendHelper ? '마지막 배정 (주말 전체)' : '마지막 배정 (전체)'}</th>
                    </tr>
                </thead>
                <tbody>
    `;

    const colSpanCount = isWeekendHelper ? 3 : 4;
    const formatYmd = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;

    if (eligiblePublishers.length === 0) {
        html += `
            <tr>
                <td colspan="${colSpanCount}" style="padding:32px; color:var(--gray-400); text-align:center; font-weight:500;">조건에 일치하는 전도인이 없습니다.</td>
            </tr>
        `;
    } else {
        eligiblePublishers.forEach((p, index) => {
            const hasPartHistory = p._lastDate.getTime() > 0;
            const hasOverallHistory = p._overallLastDate.getTime() > 0;

            const partDateStr = hasPartHistory
                ? (isWeekendHelper ? formatYmd(p._lastDate) : p._lastDate.toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' }))
                : '이력 없음';
            const overallDateStr = hasOverallHistory
                ? (isWeekendHelper ? formatYmd(p._overallLastDate) : p._overallLastDate.toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' }))
                : '이력 없음';

            const isEligible = !filterField || p[filterField] === true;

            let nameCellHtml = `${escapeHtml(p.name)}`;
            if (!isEligible) {
                nameCellHtml += `<br><span style="font-size:0.65rem; color:var(--danger); font-weight:normal;">(비대상)</span>`;
            } else if (p._isRestricted) {
                nameCellHtml += `<br><span style="background:var(--danger); color:white; font-size:0.65rem; font-weight:bold; padding:2px 6px; border-radius:4px; display:inline-block; margin-top:3px;"><i class="fas fa-exclamation-triangle"></i> ${escapeHtml(p._restrictionReason)}</span>`;
            }

            if (isWeekendHelper) {
                const partRoleBadge = hasPartHistory
                    ? ` <span style="color:var(--gray-500); font-size:0.72rem; font-weight:400;">(${escapeHtml(taskType)})</span>`
                    : '';
                const overallRoleBadge = hasOverallHistory && p._overallLastPart && p._overallLastPart !== '-'
                    ? ` <span style="color:var(--gray-500); font-size:0.72rem;">(${escapeHtml(p._overallLastPart)})</span>`
                    : '';
                html += `
                    <tr style="cursor:pointer; transition: background 0.15s;" onclick="selectHelperPublisher('${escapeHtml(p.name)}')" onmouseover="this.style.background='var(--primary-bg)'" onmouseout="this.style.background='none'">
                        <td style="font-weight:bold; color:var(--primary); font-size:0.84rem; text-align:center; padding:10px 8px; ${!isEligible ? 'opacity: 0.5;' : ''}">${nameCellHtml}</td>
                        <td style="text-align:center; font-weight:${hasPartHistory ? '600' : '400'}; color:${hasPartHistory ? '#111827' : 'var(--gray-400)'};">${partDateStr}${partRoleBadge}</td>
                        <td style="text-align:center; color:${hasOverallHistory ? '#374151' : 'var(--gray-400)'};">${overallDateStr}${overallRoleBadge}</td>
                    </tr>
                `;
            } else {
                let truncatedLast = p._lastContent || '';
                if (truncatedLast.length > 30) {
                    truncatedLast = truncatedLast.substring(0, 30) + '...';
                }
                const lastContentStr = truncatedLast
                    ? `<span style="color:var(--gray-500); font-size:0.72rem;"> · ${escapeHtml(truncatedLast)}</span>`
                    : '';

                let truncatedOverall = p._overallLastContent || '';
                if (truncatedOverall.length > 30) {
                    truncatedOverall = truncatedOverall.substring(0, 30) + '...';
                }
                const overallContentStr = truncatedOverall
                    ? ` · ${escapeHtml(truncatedOverall)}`
                    : '';

                html += `
                    <tr style="cursor:pointer; transition: background 0.15s;" onclick="selectHelperPublisher('${escapeHtml(p.name)}')" onmouseover="this.style.background='var(--primary-bg)'" onmouseout="this.style.background='none'">
                        <td style="font-weight:bold; color:var(--primary); font-size:0.82rem; text-align:center; padding:10px 8px; ${!isEligible ? 'opacity: 0.5;' : ''}">${nameCellHtml}</td>
                        <td style="text-align:center; color:${hasPartHistory ? '#000' : 'var(--gray-400)'};">${partDateStr}</td>
                        <td style="text-align:left; color:var(--gray-700); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; padding:8px;" title="${escapeHtml(p._lastContent || '')}">
                            <span style="font-weight:600;">${escapeHtml(p._lastPart)}</span>${lastContentStr}
                        </td>
                        <td style="text-align:center; color:var(--gray-500); font-size:0.75rem;" title="${escapeHtml(p._overallLastContent || '')}">${overallDateStr}<div style="font-size:0.70rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:260px; margin:0 auto;">${escapeHtml(p._overallLastPart)}${overallContentStr}</div></td>
                    </tr>
                `;
            }
        });
    }

    html += `
                </tbody>
            </table>
        </div>
    `;

    contentEl.innerHTML = html;
}

function toggleHelperFilter(val) {
    activeHelperFilterOnly = (val === 'eligible');
    renderAssignmentHelper();
}

function selectHelperPublisher(name) {
    if (activeHelperRowIdx === null || !activeHelperField) return;

    const pub = publishers.find(p => p.name === name);
    if (pub && pub._isRestricted) {
        if (!confirm(`[경고] ${pub.name} 전도인은 이 파트에 적합하지 않습니다 (${pub._restrictionReason}).\n그래도 강제로 배정하시겠습니까?`)) {
            return;
        }
    }

    const targetIdx = activeHelperRowIdx;

    // 로컬 데이터 객체 업데이트
    window.hasUnsavedChanges = true;
    if (activeHelperTableType === 'weekend') {
        weekendData[activeHelperRowIdx][activeHelperField] = name;
        renderWeekendTable();
        closeAssignmentHelperModal();
        return;
    }
    weekdayData[activeHelperRowIdx][activeHelperField] = name;

    // 테이블 다시 그리기
    renderWeekdayTable();

    // 모달 닫기
    closeAssignmentHelperModal();

    // Remarks check
    checkPublisherRemarks(name);

    // Partner exclusion check
    checkPartnerExclusion(targetIdx);
}

function closeAssignmentHelperModal() {
    const modal = document.getElementById('assignment-helper-modal');
    if (modal) modal.style.display = 'none';
    activeHelperRowIdx = null;
    activeHelperField = null;
}

// Print Tab Feature Implementation
async function loadPrintTab() {
    try {
        // Render week checkboxes
        const grid = document.getElementById('print-weeks-checkbox-grid');
        if (!grid) return;

        // Ensure weekdayData is loaded
        if (weekdayData.length === 0) {
            const { data: schData, error: schErr } = await supabaseClient
                .from('schedules')
                .select('*')
                .eq('sheet_type', '평일집회')
                .order('sort_order', { ascending: true });

            if (!schErr && schData) {
                weekdayData = schData;
            }
        }

        const uniqueWeeks = [...new Set(weekdayData.map(d => d.week_date).filter(w => w))];

        // Sort weeks using parseWeekDate helper
        uniqueWeeks.sort((a, b) => {
            const dateA = parseWeekDate(a);
            const dateB = parseWeekDate(b);
            if (!dateA || !dateB) return a.localeCompare(b);
            return dateA.start - dateB.start;
        });

        if (uniqueWeeks.length === 0) {
            grid.innerHTML = '<p style="color: var(--gray-400); font-size: 0.8rem; grid-column: 1/-1;">평일집회 데이터가 없습니다. 먼저 평일집회 탭에서 데이터를 로드/추가해 주세요.</p>';
            return;
        }

        grid.innerHTML = uniqueWeeks.map((week, idx) => {
            return `
                <label style="display: flex; align-items: center; gap: 8px; cursor: pointer; padding: 8px 12px; background: var(--gray-50); border: 1px solid var(--gray-200); border-radius: var(--radius-sm); font-size: 0.82rem; font-weight: 500; transition: all var(--transition);" class="print-week-item">
                    <input type="checkbox" class="print-week-checkbox" value="${escapeHtml(week)}" style="width: 16px; height: 16px; cursor: pointer;">
                    <span style="color: var(--gray-800);">${escapeHtml(week)}</span>
                </label>
            `;
        }).join('');

        // Set default dates for weekend print if empty
        const printStartInput = document.getElementById('print-weekend-start-date');
        const printEndInput = document.getElementById('print-weekend-end-date');
        if (printStartInput && !printStartInput.value) {
            const now = new Date();
            const threeMonthsAhead = new Date();
            threeMonthsAhead.setMonth(now.getMonth() + 3);

            printStartInput.value = now.toLocaleDateString('en-CA'); // YYYY-MM-DD
            printEndInput.value = threeMonthsAhead.toLocaleDateString('en-CA');

            // Trigger initial budget update
            setTimeout(() => {
                updateWeekendPrintBudget();
            }, 100);
        }

        // Theme custom color visibility toggle
        const themeSelect = document.getElementById('print-weekend-theme');
        const customWrap = document.getElementById('print-weekend-custom-color-wrap');
        if (themeSelect && customWrap) {
            themeSelect.onchange = function() {
                customWrap.style.display = (themeSelect.value === 'custom') ? 'flex' : 'none';
            };
        }

    } catch (e) {
        console.error('Error loading print tab data:', e);
        alert('인쇄 데이터를 로드하는 중 오류가 발생했습니다.');
    }
}

async function triggerPrintFlow() {
    // Get checked weeks
    const checkedBoxes = Array.from(document.querySelectorAll('.print-week-checkbox:checked'));
    if (checkedBoxes.length === 0) {
        alert('인쇄할 주차를 최소 하나 이상 선택해 주세요.');
        return;
    }

    const selectedWeeks = checkedBoxes.map(cb => cb.value);

    // Read settings (congregation_name, font_print) from app_settings
    let fontPrint = 'Pretendard';
    let congName = '춘천남부회중';
    try {
        const { data: settingsData } = await supabaseClient
            .from('app_settings')
            .select('*');
        if (settingsData) {
            fontPrint = settingsData.find(s => s.key === 'font_print')?.value || 'Pretendard';
            congName = settingsData.find(s => s.key === 'congregation_name')?.value || '춘천남부회중';
        }
    } catch (e) {
        console.warn('설정 데이터 로드 실패, 기본값 사용:', e);
        const congInput = document.getElementById('congregation-name-input');
        if (congInput && congInput.value) {
            congName = congInput.value.trim();
        }
    }

    // Read print1-scale-mode option
    const scaleMode = document.querySelector('input[name="print-scale-mode"]:checked')?.value || 'scale';

    // Generate Print View in new window
    generatePrintView(selectedWeeks, congName, fontPrint, scaleMode);
}

function updateWeekendPrintBudget() {
    const startInput = document.getElementById('print-weekend-start-date');
    const endInput = document.getElementById('print-weekend-end-date');
    const infoEl = document.getElementById('print-weekend-budget-info');
    if (!startInput || !endInput || !infoEl) return;

    const startDate = startInput.value;
    const endDate = endInput.value;
    if (!startDate || !endDate) {
        infoEl.innerHTML = `<span style="color: var(--gray-400); font-size: 0.78rem;">시작일과 종료일을 모두 선택해 주세요.</span>`;
        return;
    }

    const dStart = new Date(startDate);
    const dEnd = new Date(endDate);
    if (dStart > dEnd) {
        infoEl.innerHTML = `<span style="color: var(--danger); font-weight: 600; font-size: 0.78rem;"><i class="fas fa-exclamation-circle"></i> 시작일이 종료일보다 늦습니다.</span>`;
        return;
    }

    try {
        // Calculate weeks in range
        let count = 0;
        let curr = new Date(dStart);
        while (curr <= dEnd) {
            count++;
            curr.setDate(curr.getDate() + 7);
        }

        let statusHtml = "";
        let recommendHtml = "";

        if (count <= 16) {
            statusHtml = `
                <span style="color: var(--success); font-weight: 700;">
                    <i class="fas fa-check-circle"></i> A4 1페이지 최적 범위 (${count}개 주차 / 약 ${Math.ceil(count / 4.3)}개월)
                </span>
                <span style="color: var(--gray-600); font-size: 0.75rem; margin-left: 6px;">- 1장에 깔끔하게 들어갑니다.</span>
            `;
        } else {
            statusHtml = `
                <span style="color: var(--danger); font-weight: 700;">
                    <i class="fas fa-exclamation-triangle"></i> 용량 초과 주의 (${count}개 주차)
                </span>
                <span style="color: var(--gray-600); font-size: 0.75rem; margin-left: 6px;">- 16주 초과 시 2페이지로 넘어갈 수 있습니다.</span>
            `;
        }

        infoEl.innerHTML = `
            <div style="padding: 10px; background: var(--gray-50); border: 1px solid var(--gray-200); border-radius: var(--radius-sm); font-size: 0.78rem;">
                ${statusHtml}
            </div>
        `;
    } catch (e) {
        console.error(e);
        infoEl.innerHTML = `<span style="color: var(--danger); font-weight: 500;">계산 중 오류 발생</span>`;
    }
}

async function triggerWeekendPrintFlow() {
    const startDate = document.getElementById('print-weekend-start-date').value;
    const endDate = document.getElementById('print-weekend-end-date').value;
    if (!startDate || !endDate) {
        alert('시작일과 종료일을 모두 선택해 주세요.');
        return;
    }
    if (new Date(startDate) > new Date(endDate)) {
        alert('시작일은 종료일보다 이전이어야 합니다.');
        return;
    }

    try {
        const { data, error } = await supabaseClient
            .from('public_talks')
            .select('*')
            .gte('meeting_date', startDate)
            .lte('meeting_date', endDate)
            .order('meeting_date', { ascending: true });

        if (error) throw error;
        if (!data || data.length === 0) {
            alert('선택한 기간에 등록된 주말집회 일정이 없습니다.');
            return;
        }

        let fontPrint = 'Pretendard';
        let congName = '춘천남부회중';
        let currentCongType = localStorage.getItem('CONGREGATION_TYPE') || 'korean';

        try {
            const { data: settingsData } = await supabaseClient
                .from('app_settings')
                .select('*');
            if (settingsData) {
                fontPrint = settingsData.find(s => s.key === 'font_print')?.value || 'Pretendard';
                congName = settingsData.find(s => s.key === 'congregation_name')?.value || '춘천남부회중';
                const dbCongType = settingsData.find(s => s.key === 'congregation_type')?.value;
                if (dbCongType) currentCongType = dbCongType;
            }
        } catch (e) {
            console.warn('설정 로드 실패:', e);
            const congInput = document.getElementById('congregation-name-input');
            if (congInput && congInput.value) {
                congName = congInput.value.trim();
            }
        }

        // 여백 및 맞춤 옵션 읽기
        const marginTop = parseInt(document.getElementById('print-weekend-margin-top')?.value || 10, 10);
        const marginBottom = parseInt(document.getElementById('print-weekend-margin-bottom')?.value || 10, 10);
        const marginLeft = parseInt(document.getElementById('print-weekend-margin-left')?.value || 12, 10);
        const marginRight = parseInt(document.getElementById('print-weekend-margin-right')?.value || 12, 10);
        const rowMode = document.getElementById('print-weekend-row-mode')?.value || 'fill';
        const themeName = document.getElementById('print-weekend-theme')?.value || 'blue';
        const customColor = document.getElementById('print-weekend-custom-color')?.value || '#2563eb';

        // 설정 메뉴의 회중 유형(congregation_type)을 기준으로 통역 컬럼 자동 판단
        const includeInterp = (currentCongType === 'sign_language');

        generateWeekendPrintView(data, congName, fontPrint, rowMode, includeInterp, marginTop, marginBottom, marginLeft, marginRight, themeName, customColor);
    } catch (e) {
        console.error(e);
        alert('주말집회 데이터를 로드하는 중 오류가 발생했습니다.');
    }
}

function generateWeekendPrintView(weekendList, congregationName, fontPrint = 'Pretendard', rowMode = 'fill', includeInterp = false, initMarginTop = 10, initMarginBottom = 10, initMarginLeft = 12, initMarginRight = 12, initTheme = 'blue', initCustomColor = '#2563eb') {
    const originUrl = window.location.href;

    let rowsHtml = '';
    let lastMonthKey = '';
    let monthColorToggle = false;

    // 회중명 포맷팅: 6글자 초과 시 깔끔하게 줄바꿈
    function formatCongName(name) {
        if (!name) return '';
        const trimmed = name.trim();
        if (trimmed.length > 6) {
            const splitIdx = Math.ceil(trimmed.length / 2);
            return `${escapeHtml(trimmed.slice(0, splitIdx))}<br>${escapeHtml(trimmed.slice(splitIdx))}`;
        }
        return escapeHtml(trimmed);
    }

    weekendList.forEach((r, idx) => {
        const d = new Date(r.meeting_date);
        const curMonthKey = `${d.getFullYear()}-${d.getMonth() + 1}`;

        let isMonthStart = false;
        if (idx === 0) {
            isMonthStart = true;
            monthColorToggle = false;
        } else if (curMonthKey !== lastMonthKey) {
            isMonthStart = true;
            monthColorToggle = !monthColorToggle;
        }
        lastMonthKey = curMonthKey;

        const monthBgClass = monthColorToggle ? 'month-odd' : 'month-even';
        const monthStartClass = isMonthStart && idx !== 0 ? 'month-start' : '';

        const topic = r.topic || '';
        const dateStr = `${String(d.getFullYear()).slice(-2)}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;

        rowsHtml += `
            <tr class="${monthBgClass} ${monthStartClass}" data-row-idx="${idx}">
                <td class="col-date">${dateStr}</td>
                <td class="col-center col-outline">${escapeHtml(r.outline_no || '')}</td>
                <td class="col-left col-topic">${escapeHtml(topic)}</td>
                <td class="col-center col-speaker">${escapeHtml(r.speaker || '')}</td>
                <td class="col-center col-cong">${formatCongName(r.congregation || '')}</td>
                ${includeInterp ? `<td class="col-center col-interp">${escapeHtml(r.interpreter_name || '')}</td>` : ''}
                <td class="col-center col-part">${escapeHtml(r.chairman || '')}</td>
                <td class="col-center col-part">${escapeHtml(r.reader || '')}</td>
                ${!includeInterp ? `<td class="col-center col-part">${escapeHtml(r.bible_reader || '')}</td>` : ''}
                <td class="col-center col-part">${escapeHtml(r.prayer || '')}</td>
            </tr>
        `;
    });

    const printWindow = window.open('', '_blank', 'width=1150,height=1000');
    if (!printWindow) {
        alert('팝업 차단이 활성화되어 있습니다. 팝업 허용 후 다시 시도해 주세요.');
        return;
    }

    const template = `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <title>공개 강연 계획표 - ${escapeHtml(congregationName)}</title>
            <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css">
            <style id="base-style">
                @import url('${FONT_CDN_MAP[fontPrint] || FONT_CDN_MAP["Pretendard"]}');
                
                * {
                    box-sizing: border-box;
                }
                
                body {
                    font-family: ${FONT_FAMILY_MAP[fontPrint] || FONT_FAMILY_MAP["Pretendard"]};
                    margin: 0;
                    padding: 0;
                    background-color: #64748b;
                    color: #0f172a;
                    -webkit-print-color-adjust: exact !important;
                    print-color-adjust: exact !important;
                    font-size: 13px;
                    line-height: 1.35;
                }

                /* ─────────── 상단 반응형 컨트롤 바 (화면 전용, 인쇄 시 숨김) ─────────── */
                .print-toolbar {
                    position: sticky;
                    top: 0;
                    left: 0;
                    right: 0;
                    z-index: 9999;
                    background: #0f172a;
                    color: #fff;
                    padding: 10px 18px;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 14px;
                    box-shadow: 0 4px 15px rgba(0,0,0,0.3);
                    font-size: 0.82rem;
                }

                .toolbar-group {
                    display: flex;
                    align-items: center;
                    gap: 10px;
                    flex-wrap: wrap;
                }

                .toolbar-item {
                    display: flex;
                    align-items: center;
                    gap: 4px;
                }

                .toolbar-item label {
                    color: #94a3b8;
                    font-weight: 600;
                    white-space: nowrap;
                }

                .toolbar-input {
                    background: #1e293b;
                    border: 1px solid #475569;
                    color: #fff;
                    padding: 4px 6px;
                    border-radius: 4px;
                    font-size: 0.82rem;
                    text-align: center;
                    font-weight: 600;
                }

                .toolbar-btn {
                    padding: 7px 18px;
                    border-radius: 6px;
                    font-weight: 700;
                    font-size: 0.86rem;
                    cursor: pointer;
                    border: none;
                    display: inline-flex;
                    align-items: center;
                    gap: 6px;
                    transition: all 0.2s;
                }

                .btn-print {
                    background: #2563eb;
                    color: #fff;
                    box-shadow: 0 2px 6px rgba(37,99,235,0.4);
                }
                .btn-print:hover {
                    background: #1d4ed8;
                }

                .btn-close {
                    background: #334155;
                    color: #e2e8f0;
                }
                .btn-close:hover {
                    background: #475569;
                }

                /* ─────────── A4 실제 종이 시각화 뷰포트 ─────────── */
                .page-viewport {
                    display: flex;
                    justify-content: center;
                    align-items: flex-start;
                    padding: 30px 10px 60px;
                    min-height: calc(100vh - 55px);
                }

                @page {
                    size: A4 portrait;
                    margin: ${initMarginTop}mm ${initMarginRight}mm ${initMarginBottom}mm ${initMarginLeft}mm;
                }

                /* 실제 A4 크기 (210mm x 297mm) 흰색 용지 */
                .a4-sheet-paper {
                    background: #ffffff;
                    width: 210mm;
                    height: 297mm;
                    min-height: 297mm;
                    box-sizing: border-box;
                    display: flex;
                    flex-direction: column;
                    box-shadow: 0 15px 40px rgba(0,0,0,0.3), 0 2px 8px rgba(0,0,0,0.15);
                    position: relative;
                    /* 여백을 패딩으로 시각화 */
                    padding: ${initMarginTop}mm ${initMarginRight}mm ${initMarginBottom}mm ${initMarginLeft}mm;
                    transition: padding 0.1s ease-out;
                }

                /* 여백 내부 실제 인쇄 영역 가이드 */
                .content-print-area {
                    width: 100%;
                    height: 100%;
                    display: flex;
                    flex-direction: column;
                    box-sizing: border-box;
                    position: relative;
                    outline: 1px dashed rgba(59, 130, 246, 0.4);
                    outline-offset: 0;
                }

                .content-print-area.hide-guide {
                    outline: none !important;
                }

                /* 1. 상단 타이틀 & 회중명 */
                .print-header {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    position: relative;
                    margin-bottom: 8px;
                    padding-bottom: 6px;
                    border-bottom: 2.5px solid #3b82f6;
                    flex-shrink: 0;
                }

                .title-main {
                    font-size: 28pt;
                    font-weight: 800;
                    color: #1e3a8a;
                    letter-spacing: 3px;
                    line-height: 1.15;
                    margin: 0;
                    padding: 2px 0 4px;
                    text-align: center;
                }

                .cong-sub-wrap {
                    width: 100%;
                    display: flex;
                    justify-content: flex-end;
                    align-items: center;
                    margin-top: -2px;
                }

                .cong-badge {
                    font-size: 13pt;
                    font-weight: 700;
                    color: #334155;
                    letter-spacing: 0.5px;
                }

                .table-container {
                    width: 100%;
                    flex: 1;
                    display: flex;
                    flex-direction: column;
                    overflow: hidden;
                }

                .data-table {
                    width: 100%;
                    height: 100%;
                    border-collapse: collapse;
                    table-layout: fixed;
                }

                /* 2. 항목 헤드행 */
                .data-table thead tr {
                    height: 38px;
                    flex-shrink: 0;
                }

                .data-table th {
                    background-color: #dbeafe !important;
                    color: #1e3a8a;
                    border: 1px solid #93c5fd;
                    font-weight: 700;
                    font-size: 0.92rem;
                    padding: 4px 2px;
                    text-align: center;
                    vertical-align: middle;
                    letter-spacing: 0.5px;
                }

                /* 3. 본문 각 행: 반응형 동일 높이 계산 */
                .data-table tbody tr {
                    box-sizing: border-box;
                }

                .data-table td {
                    border: 1px solid #cbd5e1;
                    padding: 2px 6px;
                    vertical-align: middle;
                    font-size: 0.88rem;
                    box-sizing: border-box;
                    overflow: hidden;
                }

                /* 4. 날짜열 */
                .data-table td.col-date {
                    background-color: #eff6ff !important;
                    color: #1d4ed8;
                    font-weight: 600;
                    text-align: center;
                    border-left: 1.5px solid #93c5fd;
                    border-right: 1.5px solid #93c5fd;
                    font-size: 0.88rem;
                }

                /* 5. 월단위 연한 배경색 구분 */
                .month-even {
                    background-color: #ffffff;
                }
                
                .month-odd {
                    background-color: #f8fafc;
                }

                /* 월 경계선 구분 */
                .month-start td {
                    border-top: 2.5px solid #60a5fa !important;
                }

                .col-center {
                    text-align: center;
                }

                .col-left {
                    text-align: left;
                }

                .col-outline {
                    font-weight: 600;
                    color: #334155;
                    font-size: 0.88rem;
                }

                .col-topic {
                    font-weight: 600;
                    color: #0f172a;
                    padding-left: 8px;
                    padding-right: 8px;
                    line-height: 1.35;
                    word-break: keep-all;
                    font-size: 0.88rem;
                }

                .col-speaker {
                    font-weight: 700;
                    color: #0f172a;
                    font-size: 0.90rem;
                }

                /* 회중명: 6글자 초과 시 줄바꿈 */
                .col-cong {
                    color: #334155;
                    font-size: 0.86rem;
                    line-height: 1.25;
                    text-align: center;
                    word-break: keep-all;
                }

                .col-part {
                    font-size: 0.88rem;
                    color: #1e293b;
                    font-weight: 500;
                    white-space: nowrap;
                    padding: 2px 6px;
                }

                .col-interp {
                    font-size: 0.88rem;
                    color: #6d28d9;
                    font-weight: 700;
                    white-space: nowrap;
                    padding: 2px 6px;
                }

                /* ─────────── 인쇄 시 툴바 숨김 및 1페이지 완벽 고정 ─────────── */
                @media print {
                    .no-print {
                        display: none !important;
                    }
                    html, body {
                        width: 100% !important;
                        height: 100% !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        overflow: hidden !important;
                        background: #fff !important;
                    }
                    .page-viewport {
                        padding: 0 !important;
                        margin: 0 !important;
                        display: block !important;
                        width: 100% !important;
                        height: 100% !important;
                        min-height: auto !important;
                        overflow: hidden !important;
                    }
                    .a4-sheet-paper {
                        box-shadow: none !important;
                        border: none !important;
                        padding: 0 !important;
                        margin: 0 !important;
                        width: 100% !important;
                        height: 100% !important;
                        max-height: 100% !important;
                        min-height: auto !important;
                        overflow: hidden !important;
                        page-break-after: avoid !important;
                        page-break-inside: avoid !important;
                        break-after: avoid !important;
                        break-inside: avoid !important;
                    }
                    .content-print-area {
                        outline: none !important;
                        width: 100% !important;
                        height: 100% !important;
                        overflow: hidden !important;
                        page-break-after: avoid !important;
                        page-break-inside: avoid !important;
                        break-after: avoid !important;
                        break-inside: avoid !important;
                    }
                    .data-table {
                        page-break-after: avoid !important;
                        page-break-inside: avoid !important;
                        break-after: avoid !important;
                        break-inside: avoid !important;
                    }
                    .data-table thead {
                        display: table-row-group !important;
                    }
                    .data-table tr {
                        page-break-after: avoid !important;
                        page-break-inside: avoid !important;
                        break-after: avoid !important;
                        break-inside: avoid !important;
                    }
                }
            </style>
        </head>
        <body>
            <!-- 상단 실시간 조절 툴바 -->
            <div class="print-toolbar no-print">
                <div class="toolbar-group">
                    <div class="toolbar-item">
                        <label title="상단 여백"><i class="fas fa-arrow-up"></i> 상:</label>
                        <input type="number" id="ctrl-margin-top" class="toolbar-input" value="${initMarginTop}" min="0" max="35" step="1" style="width: 42px;">
                    </div>
                    <div class="toolbar-item">
                        <label title="하단 여백"><i class="fas fa-arrow-down"></i> 하:</label>
                        <input type="number" id="ctrl-margin-bottom" class="toolbar-input" value="${initMarginBottom}" min="0" max="35" step="1" style="width: 42px;">
                    </div>
                    <div class="toolbar-item">
                        <label title="좌측 여백"><i class="fas fa-arrow-left"></i> 좌:</label>
                        <input type="number" id="ctrl-margin-left" class="toolbar-input" value="${initMarginLeft}" min="0" max="35" step="1" style="width: 42px;">
                    </div>
                    <div class="toolbar-item">
                        <label title="우측 여백"><i class="fas fa-arrow-right"></i> 우:</label>
                        <input type="number" id="ctrl-margin-right" class="toolbar-input" value="${initMarginRight}" min="0" max="35" step="1" style="width: 42px;">
                    </div>

                    <div class="toolbar-item" style="margin-left: 4px;">
                        <label><i class="fas fa-palette"></i> 테마:</label>
                        <select id="ctrl-theme" class="toolbar-input" style="width: 110px; cursor: pointer;">
                            <option value="blue" ${initTheme === 'blue' ? 'selected' : ''}>🔵 블루</option>
                            <option value="green" ${initTheme === 'green' ? 'selected' : ''}>🟢 그린</option>
                            <option value="purple" ${initTheme === 'purple' ? 'selected' : ''}>🟣 퍼플</option>
                            <option value="slate" ${initTheme === 'slate' ? 'selected' : ''}>🟤 슬레이트</option>
                            <option value="amber" ${initTheme === 'amber' ? 'selected' : ''}>🟠 웜 엠버</option>
                            <option value="custom" ${initTheme === 'custom' ? 'selected' : ''}>🎨 직접 선택</option>
                        </select>
                        <input type="color" id="ctrl-custom-color" value="${initCustomColor}" style="width: 24px; height: 24px; border: 1px solid #475569; border-radius: 4px; cursor: pointer; padding: 0; background: none; ${initTheme === 'custom' ? '' : 'display: none;'}">
                    </div>

                    <div class="toolbar-item" style="margin-left: 4px;">
                        <label><i class="fas fa-expand-alt"></i> 행:</label>
                        <select id="ctrl-row-mode" class="toolbar-input" style="width: 120px; cursor: pointer;">
                            <option value="fill" ${rowMode === 'fill' ? 'selected' : ''}>A4 꽉 채움</option>
                            <option value="compact" ${rowMode === 'compact' ? 'selected' : ''}>조밀 (50px)</option>
                            <option value="standard" ${rowMode === 'standard' ? 'selected' : ''}>표준 (54px)</option>
                            <option value="relaxed" ${rowMode === 'relaxed' ? 'selected' : ''}>여유 (58px)</option>
                        </select>
                    </div>

                    <div class="toolbar-item">
                        <label><i class="fas fa-text-height"></i> 글자:</label>
                        <input type="range" id="ctrl-font-scale" min="80" max="125" value="100" step="5" style="width: 55px; cursor: pointer;">
                        <span id="lbl-font-scale" style="min-width: 30px; font-weight: 600; color: #38bdf8; font-size: 0.75rem;">100%</span>
                    </div>

                    <div class="toolbar-item">
                        <label style="cursor: pointer; display: flex; align-items: center; gap: 3px;">
                            <input type="checkbox" id="ctrl-show-guide" checked style="cursor: pointer;">
                            <span>점선</span>
                        </label>
                    </div>
                </div>

                <div class="toolbar-group">
                    <button class="toolbar-btn btn-print" onclick="window.print()">
                        <i class="fas fa-print"></i> 지금 인쇄하기
                    </button>
                    <button class="toolbar-btn btn-close" onclick="window.close()">
                        닫기
                    </button>
                </div>
            </div>

            <!-- A4 실제 종이 시각화 뷰포트 -->
            <div class="page-viewport">
                <div class="a4-sheet-paper" id="a4-paper-target">
                    <div class="content-print-area" id="content-area-target">
                        <div class="print-header" id="print-header-target">
                            <div class="title-main">공개 강연 계획표</div>
                            <div class="cong-sub-wrap">
                                <span class="cong-badge">${escapeHtml(congregationName)}</span>
                            </div>
                        </div>
                        <div class="table-container" id="table-container-target">
                            <table class="data-table" id="data-table-target">
                                <thead>
                                    <tr>
                                        ${includeInterp ? `
                                            <th style="width: 10.0%;">날짜</th>
                                            <th style="width: 6.0%;">골자</th>
                                            <th style="width: 28.0%;">공개 강연 주제</th>
                                            <th style="width: 10.0%;">연사</th>
                                            <th style="width: 14.0%;">회중</th>
                                            <th style="width: 8.5%;">통역</th>
                                            <th style="width: 8.0%;">사회</th>
                                            <th style="width: 8.0%;">파수대</th>
                                            <th style="width: 7.5%;">기도</th>
                                        ` : `
                                            <th style="width: 10.0%;">날짜</th>
                                            <th style="width: 6.0%;">골자</th>
                                            <th style="width: 28.5%;">공개 강연 주제</th>
                                            <th style="width: 10.0%;">연사</th>
                                            <th style="width: 14.5%;">회중</th>
                                            <th style="width: 8.0%;">사회</th>
                                            <th style="width: 8.0%;">파수대</th>
                                            <th style="width: 7.5%;">낭독</th>
                                            <th style="width: 7.5%;">기도</th>
                                        `}
                                    </tr>
                                </thead>
                                <tbody>
                                    ${rowsHtml}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            </div>
            
            <script>
                const rowCount = ${weekendList.length};
                
                function hexToRgba(hex, alpha) {
                    let c = hex.replace('#', '');
                    if (c.length === 3) c = c.split('').map(x => x + x).join('');
                    const num = parseInt(c, 16);
                    return 'rgba(' + ((num >> 16) & 255) + ', ' + ((num >> 8) & 255) + ', ' + (num & 255) + ', ' + alpha + ')';
                }

                function getThemePalette(themeName, customHex) {
                    switch (themeName) {
                        case 'green':
                            return {
                                title: '#065f46',
                                headerBorder: '#10b981',
                                thBg: '#d1fae5',
                                thText: '#065f46',
                                thBorder: '#a7f3d0',
                                dateBg: '#f0fdf4',
                                dateText: '#047857',
                                monthBorder: '#34d399',
                                guide: 'rgba(16, 185, 129, 0.4)'
                            };
                        case 'purple':
                            return {
                                title: '#581c87',
                                headerBorder: '#8b5cf6',
                                thBg: '#f3e8ff',
                                thText: '#581c87',
                                thBorder: '#ddd6fe',
                                dateBg: '#faf5ff',
                                dateText: '#6d28d9',
                                monthBorder: '#a78bfa',
                                guide: 'rgba(139, 92, 246, 0.4)'
                            };
                        case 'slate':
                            return {
                                title: '#0f172a',
                                headerBorder: '#475569',
                                thBg: '#e2e8f0',
                                thText: '#0f172a',
                                thBorder: '#cbd5e1',
                                dateBg: '#f8fafc',
                                dateText: '#334155',
                                monthBorder: '#94a3b8',
                                guide: 'rgba(100, 116, 139, 0.4)'
                            };
                        case 'amber':
                            return {
                                title: '#78350f',
                                headerBorder: '#d97706',
                                thBg: '#fef3c7',
                                thText: '#78350f',
                                thBorder: '#fde68a',
                                dateBg: '#fffbeb',
                                dateText: '#b45309',
                                monthBorder: '#f59e0b',
                                guide: 'rgba(217, 119, 6, 0.4)'
                            };
                        case 'custom':
                            return {
                                title: customHex,
                                headerBorder: customHex,
                                thBg: hexToRgba(customHex, 0.18),
                                thText: customHex,
                                thBorder: hexToRgba(customHex, 0.45),
                                dateBg: hexToRgba(customHex, 0.08),
                                dateText: customHex,
                                monthBorder: hexToRgba(customHex, 0.65),
                                guide: hexToRgba(customHex, 0.4)
                            };
                        case 'blue':
                        default:
                            return {
                                title: '#1e3a8a',
                                headerBorder: '#3b82f6',
                                thBg: '#dbeafe',
                                thText: '#1e3a8a',
                                thBorder: '#93c5fd',
                                dateBg: '#eff6ff',
                                dateText: '#1d4ed8',
                                monthBorder: '#60a5fa',
                                guide: 'rgba(59, 130, 246, 0.4)'
                            };
                    }
                }
                
                function applyResponsiveLayout() {
                    const marginTop = parseInt(document.getElementById('ctrl-margin-top').value || 10, 10);
                    const marginBottom = parseInt(document.getElementById('ctrl-margin-bottom').value || 10, 10);
                    const marginLeft = parseInt(document.getElementById('ctrl-margin-left').value || 12, 10);
                    const marginRight = parseInt(document.getElementById('ctrl-margin-right').value || 12, 10);
                    const rowMode = document.getElementById('ctrl-row-mode').value;
                    const fontScale = parseInt(document.getElementById('ctrl-font-scale').value || 100, 10);
                    const showGuide = document.getElementById('ctrl-show-guide').checked;
                    const themeName = document.getElementById('ctrl-theme').value;
                    const customHex = document.getElementById('ctrl-custom-color').value || '#2563eb';

                    // Toggle custom color picker in toolbar
                    const customColorInput = document.getElementById('ctrl-custom-color');
                    customColorInput.style.display = (themeName === 'custom') ? 'inline-block' : 'none';

                    document.getElementById('lbl-font-scale').textContent = fontScale + '%';

                    // Dynamic Theme Palette CSS Injection
                    const pal = getThemePalette(themeName, customHex);
                    let themeStyle = document.getElementById('dyn-theme-style');
                    if (!themeStyle) {
                        themeStyle = document.createElement('style');
                        themeStyle.id = 'dyn-theme-style';
                        document.head.appendChild(themeStyle);
                    }
                    themeStyle.innerHTML = 
                        '.title-main { color: ' + pal.title + ' !important; }' +
                        '.print-header { border-bottom-color: ' + pal.headerBorder + ' !important; }' +
                        '.data-table th { background-color: ' + pal.thBg + ' !important; color: ' + pal.thText + ' !important; border-color: ' + pal.thBorder + ' !important; }' +
                        '.data-table td.col-date { background-color: ' + pal.dateBg + ' !important; color: ' + pal.dateText + ' !important; border-left-color: ' + pal.thBorder + ' !important; border-right-color: ' + pal.thBorder + ' !important; }' +
                        '.month-start td { border-top-color: ' + pal.monthBorder + ' !important; }' +
                        '.content-print-area { outline-color: ' + pal.guide + ' !important; }';

                    // Update @page margin via dynamic style element
                    let dynStyle = document.getElementById('dyn-print-style');
                    if (!dynStyle) {
                        dynStyle = document.createElement('style');
                        dynStyle.id = 'dyn-print-style';
                        document.head.appendChild(dynStyle);
                    }
                    dynStyle.innerHTML = '@page { size: A4 portrait; margin: ' + marginTop + 'mm ' + marginRight + 'mm ' + marginBottom + 'mm ' + marginLeft + 'mm !important; }';

                    // Update visible A4 paper sheet padding to simulate margin on screen
                    const paper = document.getElementById('a4-paper-target');
                    paper.style.padding = marginTop + 'mm ' + marginRight + 'mm ' + marginBottom + 'mm ' + marginLeft + 'mm';

                    // Toggle guide outline
                    const contentArea = document.getElementById('content-area-target');
                    if (showGuide) {
                        contentArea.classList.remove('hide-guide');
                    } else {
                        contentArea.classList.add('hide-guide');
                    }

                    // Calculate accurate available height for table (with safety buffer to guarantee single page)
                    const header = document.getElementById('print-header-target');
                    const headerHeight = header.offsetHeight || 60;
                    const availableH = contentArea.clientHeight - headerHeight - 40 - 12; // 12px safe buffer

                    const table = document.getElementById('data-table-target');
                    const trList = table.querySelectorAll('tbody tr');
                    let targetRowHeight = 50;

                    if (rowMode === 'fill') {
                        targetRowHeight = Math.floor(availableH / rowCount);
                        if (targetRowHeight < 34) targetRowHeight = 34;
                    } else if (rowMode === 'compact') {
                        targetRowHeight = 48;
                    } else if (rowMode === 'standard') {
                        targetRowHeight = 52;
                    } else if (rowMode === 'relaxed') {
                        targetRowHeight = 56;
                    }

                    // Apply 100% IDENTICAL height across ALL rows
                    trList.forEach(tr => {
                        tr.style.height = targetRowHeight + 'px';
                        tr.querySelectorAll('td').forEach(td => {
                            td.style.height = targetRowHeight + 'px';
                            td.style.paddingTop = Math.max(1, Math.floor(targetRowHeight * 0.06)) + 'px';
                            td.style.paddingBottom = Math.max(1, Math.floor(targetRowHeight * 0.06)) + 'px';
                        });
                    });

                    // Base font size scaling across ALL columns & headers
                    const baseFont = 13.0 * (fontScale / 100.0);
                    
                    let fontStyle = document.getElementById('dyn-font-style');
                    if (!fontStyle) {
                        fontStyle = document.createElement('style');
                        fontStyle.id = 'dyn-font-style';
                        document.head.appendChild(fontStyle);
                    }
                    fontStyle.innerHTML = 
                        '.data-table th { font-size: ' + (baseFont * 1.02) + 'px !important; }' +
                        '.data-table td { font-size: ' + baseFont + 'px !important; }' +
                        '.col-date { font-size: ' + (baseFont * 0.96) + 'px !important; }' +
                        '.col-outline { font-size: ' + (baseFont * 0.98) + 'px !important; }' +
                        '.col-topic { font-size: ' + (baseFont * 0.98) + 'px !important; }' +
                        '.col-speaker { font-size: ' + (baseFont * 1.02) + 'px !important; }' +
                        '.col-cong { font-size: ' + (baseFont * 0.95) + 'px !important; }' +
                        '.col-part { font-size: ' + (baseFont * 0.98) + 'px !important; }' +
                        '.col-interp { font-size: ' + (baseFont * 0.98) + 'px !important; }';
                }

                // Attach event listeners for real-time reactivity
                document.getElementById('ctrl-margin-top').addEventListener('input', applyResponsiveLayout);
                document.getElementById('ctrl-margin-bottom').addEventListener('input', applyResponsiveLayout);
                document.getElementById('ctrl-margin-left').addEventListener('input', applyResponsiveLayout);
                document.getElementById('ctrl-margin-right').addEventListener('input', applyResponsiveLayout);
                document.getElementById('ctrl-theme').addEventListener('change', applyResponsiveLayout);
                document.getElementById('ctrl-custom-color').addEventListener('input', applyResponsiveLayout);
                document.getElementById('ctrl-row-mode').addEventListener('change', applyResponsiveLayout);
                document.getElementById('ctrl-font-scale').addEventListener('input', applyResponsiveLayout);
                document.getElementById('ctrl-show-guide').addEventListener('change', applyResponsiveLayout);

                window.onload = function() {
                    applyResponsiveLayout();
                };
            <\/script>
        </body>
        </html>
    `;

    printWindow.document.open();
    printWindow.document.write(template);
    printWindow.document.close();
}

function renderWeekHtml(week, weekData, originUrl, congregationName) {
    const iconTreasures = new URL('Image01.png', originUrl).href;
    const iconMinistry = new URL('Image02.png', originUrl).href;
    const iconLiving = new URL('Image03.png', originUrl).href;

    const bibleRangeRow = weekData.find(d => d.category === 'top' && d.content && !d.content.includes('노래'));
    const bibleRange = bibleRangeRow ? bibleRangeRow.content.trim() : '';
    const weekHeaderTitle = bibleRange ? `${week} ${bibleRange}` : week;
    const chairman = bibleRangeRow && bibleRangeRow.assignee_1 ? bibleRangeRow.assignee_1.trim() : '';

    const topRows = weekData.filter(d => d.category === 'top' && d.id !== bibleRangeRow?.id);
    const treasuresRows = weekData.filter(d => d.category === 'treasures');
    const ministryRows = weekData.filter(d => d.category === 'ministry');
    const livingRows = weekData.filter(d => d.category === 'living');
    const sundayRows = weekData.filter(d => d.category === 'sunday');

    // Helper to format assignees beautifully
    function formatAssignees(row) {
        let a1 = row.assignee_1 ? row.assignee_1.trim() : '';
        let a2 = row.assignee_2 ? row.assignee_2.trim() : '';

        // Check if this is a bible study and format as "A1 (낭독:A2)"
        const isBibleStudy = row.content && (row.content.includes('회중 성서 연구') || row.content.includes('회중성서연구') || row.content.includes('회중 성서연구'));
        if (isBibleStudy && a1 && a2) {
            return `${a1} (낭독:${a2})`;
        }

        let parts = [];
        if (a1) parts.push(a1);
        if (a2) parts.push(a2);
        return parts.join(' / ');
    }

    // Helper to format prayers
    function formatConcludes(row) {
        let assignee = formatAssignees(row);
        if (!assignee) return '';
        const isConcluding = row.part_num === '맺음말' || (row.content && row.content.includes('맺음말'));
        const isStartingSong = row.category === 'top' && row.content && row.content.includes('노래');

        if ((isConcluding || isStartingSong) && !assignee.startsWith('기도')) {
            return `기도 : ${assignee}`;
        }
        return assignee;
    }

    // Helper to render rows
    function renderRowsHtml(rows) {
        return rows.map(row => {
            const leftText = (row.part_num ? `<strong>${escapeHtml(row.part_num)}</strong> ` : '') +
                escapeHtml(row.content) +
                (row.duration ? ` ${escapeHtml(row.duration)}` : '');

            const rightText = formatConcludes(row);

            return `
                <li class="part-row">
                    <div class="part-row-left">
                        <span class="part-bullet">·</span>
                        <div>${leftText}</div>
                    </div>
                    <div class="part-row-right">${rightText}</div>
                </li>
            `;
        }).join('');
    }

    let html = `<div class="week-container">`;

    // Week Header
    html += `
        <div class="week-header">
            <div class="week-title-range">${escapeHtml(weekHeaderTitle)}</div>
            <div class="week-chairman">${chairman ? `사회자 : ${escapeHtml(chairman)}` : ''}</div>
        </div>
    `;

    // Top rows (Opening song and prayer)
    if (topRows.length > 0) {
        html += `<div class="top-rows-container">`;
        topRows.forEach(row => {
            const leftText = (row.part_num ? `${escapeHtml(row.part_num)} ` : '') +
                escapeHtml(row.content) +
                (row.duration ? ` ${escapeHtml(row.duration)}` : '');
            const rightText = formatConcludes(row);
            html += `
                <div class="top-row">
                    <div class="top-row-left">
                        <span>·</span>
                        <div>${leftText}</div>
                    </div>
                    <div class="top-row-right">${rightText}</div>
                </div>
            `;
        });
        html += `</div>`;
    }

    // Section 1: Treasures
    if (treasuresRows.length > 0) {
        html += `
            <div class="section-banner treasures">
                <img src="${iconTreasures}" class="section-icon" alt="">
                성경에 담긴 보물
            </div>
            <ul class="part-list">
                ${renderRowsHtml(treasuresRows)}
            </ul>
        `;
    }

    // Section 2: Ministry
    if (ministryRows.length > 0) {
        html += `
            <div class="section-banner ministry">
                <img src="${iconMinistry}" class="section-icon" alt="">
                야외 봉사에 힘쓰십시오
            </div>
            <ul class="part-list">
                ${renderRowsHtml(ministryRows)}
            </ul>
        `;
    }

    // Section 3: Living
    if (livingRows.length > 0) {
        html += `
            <div class="section-banner living">
                <img src="${iconLiving}" class="section-icon" alt="">
                그리스도인 생활
            </div>
            <ul class="part-list">
                ${renderRowsHtml(livingRows)}
            </ul>
        `;
    }

    // Section 4: Sunday
    if (sundayRows.length > 0) {
        html += `
            <div class="section-banner living" style="background-color:#4a69bd !important;">
                광 고
            </div>
            <ul class="part-list">
                ${renderRowsHtml(sundayRows)}
            </ul>
        `;
    }

    html += `</div>`;
    return html;
}

function generatePrintView(selectedWeeks, congregationName, fontPrint = 'Pretendard') {
    selectedWeeks.sort((a, b) => {
        const dateA = parseWeekDate(a);
        const dateB = parseWeekDate(b);
        if (!dateA || !dateB) return a.localeCompare(b);
        return dateA.start - dateB.start;
    });

    const originUrl = window.location.href;
    let contentHtml = '';

    for (let i = 0; i < selectedWeeks.length; i += 2) {
        const w1 = selectedWeeks[i];
        const w2 = selectedWeeks[i + 1];

        const w1Data = weekdayData.filter(d => d.week_date === w1);
        const w2Data = w2 ? weekdayData.filter(d => d.week_date === w2) : [];

        const isSingleWeekPage = !w2;

        contentHtml += `
            <div class="print-page ${isSingleWeekPage ? 'single-week-page' : ''}">
                <div class="main-header">
                    <div class="main-header-left">${escapeHtml(congregationName)}</div>
                    <div class="main-header-right">평일 집회 계획표</div>
                </div>
                
                ${renderWeekHtml(w1, w1Data, originUrl, congregationName)}
                
                ${w2 ? `
                    <div class="week-divider"></div>
                    ${renderWeekHtml(w2, w2Data, originUrl, congregationName)}
                ` : ''}
            </div>
        `;
    }

    const printWindow = window.open('', '_blank', 'width=900,height=950');
    if (!printWindow) {
        alert('팝업 차단이 활성화되어 있습니다. 팝업 허용 후 다시 시도해 주세요.');
        return;
    }

    const template = `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <title>${escapeHtml(congregationName)} 평일 집회 계획표</title>
            <style>
                @import url('${FONT_CDN_MAP[fontPrint] || FONT_CDN_MAP["Pretendard"]}');
                
                * {
                    box-sizing: border-box;
                }
                
                body {
                    font-family: ${FONT_FAMILY_MAP[fontPrint] || FONT_FAMILY_MAP["Pretendard"]};
                    margin: 0;
                    padding: 0;
                    background-color: #fff;
                    color: #000;
                    -webkit-print-color-adjust: exact !important;
                    print-color-adjust: exact !important;
                    font-size: 14px;
                    line-height: 1.45;
                }

                @page {
                    size: A4 portrait;
                    margin: 10mm 15mm 10mm 15mm;
                }

                .print-page {
                    width: 100%;
                    height: 275mm;
                    page-break-after: always;
                    box-sizing: border-box;
                    display: flex;
                    flex-direction: column;
                    justify-content: space-between;
                    overflow: hidden;
                }

                .print-page:last-child {
                    page-break-after: avoid !important;
                }

                /* Main Page Header */
                .main-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: flex-end;
                    padding-bottom: 6px;
                    margin-bottom: 12px;
                    width: 100%;
                    border-bottom: 1px solid #333;
                }

                .main-header-left {
                    font-size: 1.4rem;
                    font-weight: 800;
                    font-style: italic;
                }

                .main-header-right {
                    font-size: 1.4rem;
                    font-weight: 800;
                    font-style: italic;
                    letter-spacing: 0.05em;
                }

                /* Week Section Header */
                .week-container {
                    width: 100%;
                    margin-bottom: 2px;
                }

                .week-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    font-weight: 800;
                    font-size: 1.15rem;
                    border-bottom: 0.5px solid #bbb;
                    padding: 4px 0 6px 0;
                    margin-bottom: 8px;
                }

                .week-title-range {
                    color: #000;
                }

                .week-chairman {
                    color: #000;
                }

                /* Top Rows (Song & Bible reading introductory items) */
                .top-rows-container {
                    padding: 2px 6px 4px 6px;
                }

                .top-row {
                    display: flex;
                    justify-content: space-between;
                    font-weight: 600;
                    font-size: 0.95rem;
                    margin-bottom: 5px;
                }

                .top-row-left {
                    display: flex;
                    align-items: flex-start;
                    gap: 8px;
                }

                .top-row-right {
                    font-weight: 700;
                    text-align: right;
                }

                /* Section Banners */
                .section-banner {
                    color: #fff;
                    padding: 5px 10px;
                    font-size: 0.92rem;
                    font-weight: 800;
                    display: flex;
                    align-items: center;
                    border-radius: 0px;
                    margin-top: 8px;
                    margin-bottom: 2px;
                    -webkit-print-color-adjust: exact !important;
                    print-color-adjust: exact !important;
                }

                .section-icon {
                    height: 1.15rem;
                    width: auto;
                    margin-right: 8px;
                    filter: brightness(1) invert(0);
                }

                .section-banner.treasures {
                    background-color: #2e6c70 !important;
                }

                .section-banner.ministry {
                    background-color: #ac5d18 !important;
                }

                .section-banner.living {
                    background-color: #892825 !important;
                }

                /* Part Row Styles */
                .part-list {
                    padding: 0;
                    margin: 0 0 6px 0;
                    list-style: none;
                }

                .part-row {
                    display: flex;
                    justify-content: space-between;
                    align-items: flex-start;
                    padding: 4.5px 6px;
                    border-bottom: 1px dashed #ccc;
                    font-size: 0.88rem;
                    font-weight: 500;
                    line-height: 1.4;
                }

                .part-row:last-child {
                    border-bottom: none;
                }

                .part-row-left {
                    display: flex;
                    align-items: flex-start;
                    gap: 8px;
                    flex: 1;
                    padding-right: 12px;
                }

                .part-bullet {
                    font-weight: bold;
                }

                .part-row-right {
                    font-weight: 700;
                    text-align: right;
                    white-space: nowrap;
                }
                
                .interp-prefix {
                    color: #d63031;
                    font-weight: bold;
                }

                .week-divider {
                    border-top: 2px solid #000;
                    margin: 14px 0;
                    width: 100%;
                }

                /* Compact styles (Default: fits 2-weeks stacked) */
                .part-row {
                    padding: 4.5px 6px;
                }
                .top-row {
                    margin-bottom: 5px;
                }
                .part-list {
                    margin-bottom: 6px;
                }

                /* Dynamic styling for single-week pages */
                .print-page.single-week-page {
                    padding-top: 0;
                    justify-content: flex-start;
                    height: 275mm;
                }
                .print-page.single-week-page .main-header {
                    margin-bottom: 12px;
                }
                .print-page.single-week-page .week-header {
                    font-size: 1.15rem;
                    padding: 4px 0 6px 0;
                    margin-bottom: 8px;
                    border-bottom: 0.5px solid #bbb;
                }
                .print-page.single-week-page .top-row {
                    font-size: 0.95rem;
                    margin-bottom: 5px;
                }
                .print-page.single-week-page .section-banner {
                    font-size: 0.92rem;
                    padding: 5px 10px;
                    margin-top: 8px;
                    margin-bottom: 2px;
                }
                .print-page.single-week-page .section-icon {
                    height: 1.15rem;
                }
                .print-page.single-week-page .part-row {
                    font-size: 0.88rem;
                    padding: 4.5px 6px;
                    line-height: 1.4;
                }
                .print-page.single-week-page .part-list {
                    margin-bottom: 6px;
                }
            </style>
        </head>
        <body>
            ${contentHtml}
            <script>
                window.onload = function() {
                    // 모든 A4 출력용 페이지에 대해 개별 최적화 작업 수행
                    const pages = document.querySelectorAll('.print-page');
                    pages.forEach(page => {
                        const isSingle = page.classList.contains('single-week-page');
                        
                        let fontSize = 14.0;
                        let padding = 5.0;
                        let bannerPadding = 5.0;
                        let dividerMargin = 14.0;
                        
                        const maxH = isSingle ? (page.clientHeight - 8) / 2 : (page.clientHeight - 8); 
                        
                        // 1단계: 컨텐츠가 지정된 A4 높이를 초과하여 넘치는 경우 -> 점진적으로 축소
                        let attempts = 0;
                        while (page.scrollHeight > maxH && fontSize > 9.0 && attempts < 150) {
                            fontSize -= 0.15;
                            if (padding > 1.0) padding -= 0.15;
                            if (bannerPadding > 1.5) bannerPadding -= 0.1;
                            if (dividerMargin > 4) dividerMargin -= 0.2;
                            
                            page.style.fontSize = fontSize + 'px';
                            
                            page.querySelectorAll('.part-row').forEach(row => {
                                row.style.paddingTop = padding + 'px';
                                row.style.paddingBottom = padding + 'px';
                            });
                            
                            page.querySelectorAll('.section-banner').forEach(banner => {
                                banner.style.paddingTop = bannerPadding + 'px';
                                banner.style.paddingBottom = bannerPadding + 'px';
                                banner.style.marginTop = (bannerPadding * 1.5) + 'px';
                            });

                            const divider = page.querySelector('.week-divider');
                            if (divider) {
                                divider.style.marginTop = dividerMargin + 'px';
                                divider.style.marginBottom = dividerMargin + 'px';
                            }
                            attempts++;
                        }

                        // 2단계: 여백이 너무 많이 남는 경우 -> 여백을 꽉 채우기 위해 점진적으로 확대
                        attempts = 0;
                        while (maxH - page.scrollHeight > 8 && fontSize < 26 && attempts < 150) {
                            fontSize += 0.15;
                            padding += 0.15;
                            bannerPadding += 0.1;
                            dividerMargin += 0.2;
                            
                            // 스타일 미리 적용해본 후 체크
                            page.style.fontSize = fontSize + 'px';
                            
                            page.querySelectorAll('.part-row').forEach(row => {
                                row.style.paddingTop = padding + 'px';
                                row.style.paddingBottom = padding + 'px';
                            });
                            
                            page.querySelectorAll('.section-banner').forEach(banner => {
                                banner.style.paddingTop = bannerPadding + 'px';
                                banner.style.paddingBottom = bannerPadding + 'px';
                                banner.style.marginTop = (bannerPadding * 1.5) + 'px';
                            });

                            const divider = page.querySelector('.week-divider');
                            if (divider) {
                                divider.style.marginTop = dividerMargin + 'px';
                                divider.style.marginBottom = dividerMargin + 'px';
                            }

                            // 만약 늘렸는데 최대 높이를 넘어가버렸다면 바로 직전으로 되돌린 후 중단
                            if (page.scrollHeight > maxH) {
                                fontSize -= 0.15;
                                padding -= 0.15;
                                bannerPadding -= 0.1;
                                dividerMargin -= 0.2;
                                
                                page.style.fontSize = fontSize + 'px';
                                page.querySelectorAll('.part-row').forEach(row => {
                                    row.style.paddingTop = padding + 'px';
                                    row.style.paddingBottom = padding + 'px';
                                });
                                page.querySelectorAll('.section-banner').forEach(banner => {
                                    banner.style.paddingTop = bannerPadding + 'px';
                                    banner.style.paddingBottom = bannerPadding + 'px';
                                    banner.style.marginTop = (bannerPadding * 1.5) + 'px';
                                });
                                if (divider) {
                                    divider.style.marginTop = dividerMargin + 'px';
                                    divider.style.marginBottom = dividerMargin + 'px';
                                }
                                break;
                            }
                            attempts++;
                        }
                    });

                    // 레이아웃 보정이 모두 끝난 뒤 인쇄 창 호출
                    setTimeout(function() {
                        window.print();
                    }, 400);
                }
            <\/script>
        </body>
        </html>
    `;

    printWindow.document.open();
    printWindow.document.write(template);
    printWindow.document.close();
}

async function saveCustomSupabase() {
    const url = document.getElementById('supabase-url-input').value.trim();
    const key = document.getElementById('supabase-key-input').value.trim();

    if (!url || !key) {
        alert('Supabase URL과 Key를 모두 입력해야 합니다.');
        return;
    }

    if (!url.startsWith('https://')) {
        alert('유효한 Supabase URL을 입력해 주세요. (예: https://xxxx.supabase.co)');
        return;
    }

    try {
        const tempClient = window.supabase.createClient(url, key, {
            auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
        });
        // 간단한 조회 쿼리로 연결성 검증 (테이블 유무에 따른 에러 상관없이 연결 자체 테스트)
        const { error } = await tempClient.from('app_settings').select('*').limit(1);

        if (error && error.message && (error.message.includes('Fetch') || error.status === 400 || error.status === 401 || error.status === 403)) {
            throw new Error(error.message);
        }
    } catch (err) {
        console.error('Supabase connection test failed:', err);
        if (!confirm('연결 테스트에 실패했습니다. (잘못된 URL/Key 또는 네트워크 오류)\n그래도 이 설정을 저장하시겠습니까?')) {
            return;
        }
    }

    localStorage.setItem('CUSTOM_SUPABASE_URL', url);
    localStorage.setItem('CUSTOM_SUPABASE_KEY', key);
    alert('Supabase 연결 설정이 저장되었습니다. 설정을 적용하기 위해 페이지를 새로고침합니다.');
    location.reload();
}

function resetCustomSupabase() {
    if (!confirm('Supabase 연결을 기본 설정(기존 데이터베이스)으로 복원하시겠습니까?\n페이지가 새로고침됩니다.')) return;
    localStorage.removeItem('CUSTOM_SUPABASE_URL');
    localStorage.removeItem('CUSTOM_SUPABASE_KEY');
    alert('기본 연결로 복원되었습니다.');
    location.reload();
}

function copySchemaSql() {
    const textarea = document.getElementById('db-sql-textarea');
    if (!textarea) return;
    textarea.select();
    try {
        document.execCommand('copy');
        alert('SQL 스크립트가 클립보드에 복사되었습니다!\nSupabase Dashboard -> SQL Editor에 붙여넣어 실행하세요.');
    } catch (err) {
        console.error('Copy failed:', err);
        alert('복사에 실패했습니다. 텍스트 창의 내용을 직접 드래그하여 복사하세요.');
    }
}

async function seedInitialData() {
    const statusSpan = document.getElementById('db-seed-status');
    if (statusSpan) statusSpan.textContent = '데이터 확인 중...';

    try {
        // 1. 테이블 존재 여부 확인 (app_settings 조회)
        const { data: testSettings, error: testErr } = await supabaseClient
            .from('app_settings')
            .select('*')
            .limit(1);

        if (testErr) {
            console.error('Table check error:', testErr);
            if (statusSpan) statusSpan.textContent = '';
            alert('테이블이 존재하지 않거나 액세스할 수 없습니다.\n먼저 Supabase SQL Editor에서 제공해 드린 SQL 스크립트를 실행(Run)해 주세요.');
            return;
        }

        if (statusSpan) statusSpan.textContent = '초기 데이터 생성 중...';

        // 2. admin_users 초기 계정 확인 및 삽입
        const { data: adminUsers, error: adminErr } = await supabaseClient
            .from('admin_users')
            .select('id')
            .eq('username', '관리자');

        if (!adminErr && (!adminUsers || adminUsers.length === 0)) {
            const { error: insAdminErr } = await supabaseClient
                .from('admin_users')
                .insert([
                    { username: '관리자', password: '1234', role: 'superadmin', can_manage_weekday: true, can_manage_weekend: true }
                ]);
            if (insAdminErr) console.warn('Failed to insert default admin user:', insAdminErr);
        }

        // 3. app_settings 초기 값 확인 및 삽입
        const { data: appSettings, error: appErr } = await supabaseClient
            .from('app_settings')
            .select('key');

        const existingKeys = (appSettings || []).map(s => s.key);
        const defaultSettings = [
            { key: 'congregation_name', value: '새로운 회중' },
            { key: 'font_viewer', value: 'Pretendard' },
            { key: 'font_manager', value: 'Pretendard' },
            { key: 'font_print', value: 'Pretendard' }
        ];

        const settingsToInsert = defaultSettings.filter(s => !existingKeys.includes(s.key));
        if (settingsToInsert.length > 0) {
            const { error: insSettingsErr } = await supabaseClient
                .from('app_settings')
                .insert(settingsToInsert);
            if (insSettingsErr) console.warn('Failed to insert default settings:', insSettingsErr);
        }

        // 4. navigation_links 초기 버튼 확인 및 삽입
        const { data: navLinksData, error: navLinksErr } = await supabaseClient
            .from('navigation_links')
            .select('id');

        if (!navLinksErr && (!navLinksData || navLinksData.length === 0)) {
            const defaultNavLinks = [
                { label: '평일집회', type: 'internal', target: '평일집회', sort_order: 1 },
                { label: '주말집회', type: 'internal', target: '주말집회', sort_order: 2 }
            ];
            const { error: insNavErr } = await supabaseClient
                .from('navigation_links')
                .insert(defaultNavLinks);
            if (insNavErr) console.warn('Failed to insert default navigation links:', insNavErr);
        }

        if (statusSpan) statusSpan.textContent = '완료!';
        alert('초기 데이터(기본 관리자 계정, 기본 탭 메뉴, 환경설정)가 데이터베이스에 성공적으로 생성되었습니다!\n\n이제 관리자 로그인창에서 "관리자" / "1234"로 로그인하실 수 있습니다.\n로그인 후 메뉴 설정에서 회중명을 적합하게 수정하세요.');
    } catch (err) {
        console.error('Seeding database failed:', err);
        if (statusSpan) statusSpan.textContent = '실패';
        alert('초기 데이터를 생성하는 도중 예기치 않은 오류가 발생했습니다.\n' + err.message);
    }
}

const SUPABASE_SCHEMA_SQL = `-- Supabase Schema for SheetViewer (Integrated Edition)
-- 모든 생성 구문은 IF NOT EXISTS를 사용하여 기존 데이터를 안전하게 보호합니다.

-- 0. 확장 기능 활성화 (UUID 생성용)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Create schedules table (평일 집회 계획표)
CREATE TABLE IF NOT EXISTS public.schedules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    category TEXT NOT NULL,       -- 분류 (top, treasures, ministry, living, sunday)
    week_date TEXT NOT NULL,      -- 주차 (예: '4월 13-19일')
    part_num TEXT,                -- 항목 (예: '1', '2', '3', '사회자 및 시작 기도')
    content TEXT,                 -- 내용 (예: '예수께서는...', '성경 낭독', '(55) 하느님 앞에서...')
    duration TEXT,                -- 시간 (예: '(10분)')
    assignee_1 TEXT,              -- 배정자1 (예: '홍길동') 
    assignee_2 TEXT,              -- 배정자2
    sheet_type TEXT,              -- '평일집회' 등
    sort_order INTEGER, 
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
ALTER TABLE public.schedules DISABLE ROW LEVEL SECURITY;

-- 2. Create publishers table (전도인 명단 및 권한)
CREATE TABLE IF NOT EXISTS public.publishers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT UNIQUE NOT NULL,
    gender TEXT,                  -- 성별
    birth_year INTEGER,           -- 출생연도 (구 나이)
    can_chairman BOOLEAN DEFAULT FALSE, -- 집회 사회 가능 여부
    can_reading BOOLEAN DEFAULT FALSE,  -- 성경 낭독 가능 여부
    can_field_service BOOLEAN DEFAULT FALSE, -- 실연 가능 여부
    can_talk BOOLEAN DEFAULT FALSE,       -- 공개 강연 가능 여부
    can_bible_study BOOLEAN DEFAULT FALSE,   -- 성서 연구 가능 여부
    limit_3min BOOLEAN DEFAULT FALSE,     -- 야외 봉사 3분 이하 제한 여부
    period_6month BOOLEAN DEFAULT FALSE,  -- 야외 봉사 6개월 1회 제한 여부
    period_1year BOOLEAN DEFAULT FALSE,   -- 야외 봉사 1년 1회 제한 여부
    period_always BOOLEAN DEFAULT FALSE,  -- 야외 봉사 상시 배정 여부
    remarks TEXT,                         -- 특이사항/비고
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
ALTER TABLE public.publishers DISABLE ROW LEVEL SECURITY;

-- 3. Create assignment_history table (배정 이력 추적)
CREATE TABLE IF NOT EXISTS public.assignment_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    publisher_name TEXT NOT NULL,
    task_type TEXT NOT NULL, -- 'chairman', 'reading', 'speaker' 등
    meeting_date DATE NOT NULL,
    partner_name TEXT,
    week_date TEXT,          -- 배정됐던 주차
    content TEXT,            -- 배정됐던 내용
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
ALTER TABLE public.assignment_history DISABLE ROW LEVEL SECURITY;

-- 4. Create public_talk_outlines table (공개 강연 골자 명단)
CREATE TABLE IF NOT EXISTS public.public_talk_outlines (
    outline_no TEXT PRIMARY KEY,
    topic TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
ALTER TABLE public.public_talk_outlines DISABLE ROW LEVEL SECURITY;

-- 5. Create public_talks table (주말 집회 계획표)
CREATE TABLE IF NOT EXISTS public.public_talks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    meeting_date DATE NOT NULL,
    outline_no TEXT REFERENCES public.public_talk_outlines(outline_no),
    topic TEXT,                   -- 골자 외 커스텀 주제가 필요한 경우
    speaker TEXT,
    congregation TEXT,
    speaker_contact TEXT,         -- 연사 연락처
    inviter TEXT,                 -- 초대자
    chairman TEXT,
    reader TEXT,
    prayer TEXT,
    is_confirmed BOOLEAN DEFAULT FALSE, -- SL(수어) 여부 또는 확정 상태
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
ALTER TABLE public.public_talks DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.public_talks DROP CONSTRAINT IF EXISTS public_talks_meeting_date_key;
DROP INDEX IF EXISTS public.public_talks_meeting_date_key;

-- 기존 테이블이 존재할 때 누락된 컬럼 안전하게 추가
ALTER TABLE public.publishers ADD COLUMN IF NOT EXISTS can_talk BOOLEAN DEFAULT FALSE;
ALTER TABLE public.publishers ADD COLUMN IF NOT EXISTS limit_3min BOOLEAN DEFAULT FALSE;
ALTER TABLE public.publishers ADD COLUMN IF NOT EXISTS period_6month BOOLEAN DEFAULT FALSE;
ALTER TABLE public.publishers ADD COLUMN IF NOT EXISTS period_1year BOOLEAN DEFAULT FALSE;
ALTER TABLE public.publishers ADD COLUMN IF NOT EXISTS period_always BOOLEAN DEFAULT FALSE;
ALTER TABLE public.publishers ADD COLUMN IF NOT EXISTS remarks TEXT;

ALTER TABLE public.assignment_history ADD COLUMN IF NOT EXISTS week_date TEXT;
ALTER TABLE public.assignment_history ADD COLUMN IF NOT EXISTS content TEXT;

ALTER TABLE public.public_talks ADD COLUMN IF NOT EXISTS speaker_contact TEXT;
ALTER TABLE public.public_talks ADD COLUMN IF NOT EXISTS inviter TEXT;

-- 6. Create admin_users table (관리자 계정)
CREATE TABLE IF NOT EXISTS public.admin_users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT,
    can_manage_weekday BOOLEAN DEFAULT TRUE,
    can_manage_weekend BOOLEAN DEFAULT TRUE
);
ALTER TABLE public.admin_users DISABLE ROW LEVEL SECURITY;

-- 초기 관리자 계정 생성 (이미 존재하는 경우 무시)
INSERT INTO public.admin_users (username, password, role) 
VALUES ('관리자', '1234', 'superadmin') 
ON CONFLICT (username) DO NOTHING;

-- 7. Create navigation_links table (상단 탭 버튼 관리)
CREATE TABLE IF NOT EXISTS public.navigation_links (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    label TEXT NOT NULL,         -- 버튼명 (예: '목요일')
    type TEXT NOT NULL,          -- 'internal' (시트전환) 또는 'external' (외부링크)
    target TEXT NOT NULL,        -- 대상 (시트명 '평일집회' 또는 URL)
    sort_order INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
ALTER TABLE public.navigation_links DISABLE ROW LEVEL SECURITY;

-- 8. Create app_settings table (전역 설정 관리)
CREATE TABLE IF NOT EXISTS public.app_settings (
    key TEXT PRIMARY KEY,
    value TEXT,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
ALTER TABLE public.app_settings DISABLE ROW LEVEL SECURITY;

-- 초기 설정값 생성 (이미 존재하는 경우 무시)
INSERT INTO public.app_settings (key, value) 
VALUES ('congregation_name', '춘천수어집단')
ON CONFLICT (key) DO NOTHING;

-- 9. Create database_connections table (웹 로그인용 DB 연결 매핑 테이블)
CREATE TABLE IF NOT EXISTS public.database_connections (
    username TEXT PRIMARY KEY,
    password TEXT NOT NULL,
    supabase_url TEXT NOT NULL,
    supabase_key TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
ALTER TABLE public.database_connections DISABLE ROW LEVEL SECURITY;
`;

// Bind methods to window scope for onclick/ondblclick events
window.openAssignmentHelper = openAssignmentHelper;
window.toggleHelperFilter = toggleHelperFilter;
window.selectHelperPublisher = selectHelperPublisher;
window.closeAssignmentHelperModal = closeAssignmentHelperModal;
window.loadPrintTab = loadPrintTab;
window.triggerPrintFlow = triggerPrintFlow;
window.updateWeekendPrintBudget = updateWeekendPrintBudget;
window.triggerWeekendPrintFlow = triggerWeekendPrintFlow;
window.generateWeekendPrintView = generateWeekendPrintView;
window.saveCustomSupabase = saveCustomSupabase;
window.resetCustomSupabase = resetCustomSupabase;
window.copySchemaSql = copySchemaSql;
window.seedInitialData = seedInitialData;

function toggleLoginSetup(e) {
    if (e) e.preventDefault();
    const form = document.getElementById('login-setup-form');
    if (form) {
        form.style.display = (form.style.display === 'none') ? 'block' : 'none';
        if (form.style.display === 'block') {
            const curUrl = localStorage.getItem('CUSTOM_SUPABASE_URL') || '';
            const curKey = localStorage.getItem('CUSTOM_SUPABASE_KEY') || '';
            document.getElementById('login-supabase-url').value = curUrl;
            document.getElementById('login-supabase-key').value = curKey;
        }
    }
}

async function saveLoginSupabase() {
    const url = document.getElementById('login-supabase-url').value.trim();
    const key = document.getElementById('login-supabase-key').value.trim();

    if (!url || !key) {
        alert('Supabase URL과 Key를 모두 입력해야 합니다.');
        return;
    }

    if (!url.startsWith('https://')) {
        alert('유효한 Supabase URL을 입력해 주세요. (예: https://xxxx.supabase.co)');
        return;
    }

    try {
        const tempClient = window.supabase.createClient(url, key, {
            auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
        });
        const { error } = await tempClient.from('app_settings').select('*').limit(1);
        if (error && error.message && (error.message.includes('Fetch') || error.status === 400 || error.status === 401 || error.status === 403)) {
            throw new Error(error.message);
        }
    } catch (err) {
        console.error('Supabase connection test failed:', err);
        if (!confirm('연결 테스트에 실패했습니다. (잘못된 URL/Key 또는 네트워크 오류)\n그래도 이 설정을 저장하시겠습니까?')) {
            return;
        }
    }

    localStorage.setItem('CUSTOM_SUPABASE_URL', url);
    localStorage.setItem('CUSTOM_SUPABASE_KEY', key);
    alert('Supabase 연결 설정이 저장되었습니다. 설정을 적용하기 위해 페이지를 새로고침합니다.');
    location.reload();
}



async function loadWebConnections() {
    if (!defaultSupabaseClient) return;

    try {
        const { data, error } = await defaultSupabaseClient
            .from('database_connections')
            .select('*')
            .order('username', { ascending: true });

        if (error) {
            console.warn('[WebConnections] Table database_connections may not exist:', error.message || error);
            webConnections = [];
        } else {
            webConnections = data || [];
        }
        deletedWebConnectionUsernames = [];
        renderWebConnectionsTables();
    } catch (e) {
        console.warn('[WebConnections] Failed to load web connections:', e);
        webConnections = [];
        deletedWebConnectionUsernames = [];
        renderWebConnectionsTables();
    }
}

function renderWebConnectionsTables() {
    // 1. Menu Settings Table
    const menuTbody = document.querySelector('#web-login-connections-table tbody');
    if (menuTbody) {
        menuTbody.innerHTML = '';
        if (webConnections.length === 0) {
            menuTbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--gray-400);">등록된 웹 로그인 정보가 없습니다.</td></tr>`;
        } else {
            webConnections.forEach((conn, idx) => {
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td><input type="text" value="${escapeHtml(conn.username)}" onchange="updateWebConnectionData(${idx}, 'username', this.value)"></td>
                    <td><input type="text" value="${escapeHtml(conn.password)}" onchange="updateWebConnectionData(${idx}, 'password', this.value)"></td>
                    <td><input type="text" value="${escapeHtml(conn.supabase_url)}" onchange="updateWebConnectionData(${idx}, 'supabase_url', this.value)"></td>
                    <td><input type="password" value="${escapeHtml(conn.supabase_key)}" onchange="updateWebConnectionData(${idx}, 'supabase_key', this.value)" placeholder="Key 값 입력"></td>
                    <td style="text-align:center;">
                        <button class="btn btn-ghost btn-sm" onclick="testWebConnection(${idx})" style="padding: 2px 6px; font-size: 0.72rem; margin-right:4px;" title="연결 테스트"><i class="fas fa-link"></i></button>
                        <span class="btn-delete" onclick="deleteWebConnection(${idx})"><i class="fas fa-trash"></i></span>
                    </td>
                `;
                menuTbody.appendChild(tr);
            });
        }
    }

}

function updateWebConnectionData(idx, field, value) {
    webConnections[idx][field] = value;
}

function deleteWebConnection(idx) {
    if (!confirm('이 웹 로그인 정보를 삭제하시겠습니까?')) return;
    const conn = webConnections[idx];
    if (conn.created_at) { // Only track if it exists in DB
        deletedWebConnectionUsernames.push(conn.username);
    }
    webConnections.splice(idx, 1);
    renderWebConnectionsTables();
}

function addWebConnectionRow() {
    webConnections.push({
        username: '',
        password: '',
        supabase_url: '',
        supabase_key: ''
    });
    renderWebConnectionsTables();
}

async function testWebConnection(idx) {
    const conn = webConnections[idx];
    const url = conn.supabase_url.trim();
    const key = conn.supabase_key.trim();

    if (!url || !key) {
        alert('Supabase URL과 Key를 모두 입력해야 테스트할 수 있습니다.');
        return;
    }

    try {
        const tempClient = window.supabase.createClient(url, key, {
            auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
        });
        const { error } = await tempClient.from('app_settings').select('*').limit(1);
        if (error && error.message && (error.message.includes('Fetch') || error.status === 400 || error.status === 401 || error.status === 403)) {
            throw new Error(error.message);
        }
        alert('연결 테스트 성공! 데이터베이스와 성공적으로 연결되었습니다.');
    } catch (err) {
        console.error('Connection test failed:', err);
        alert('연결 테스트 실패: ' + err.message);
    }
}

async function saveWebConnections() {
    if (!defaultSupabaseClient) return;

    try {
        // 1. Delete deleted connections
        if (deletedWebConnectionUsernames.length > 0) {
            const { error: delErr } = await defaultSupabaseClient
                .from('database_connections')
                .delete()
                .in('username', deletedWebConnectionUsernames);
            if (delErr) throw delErr;
            deletedWebConnectionUsernames = [];
        }

        // 2. Validate and upsert connections
        for (const conn of webConnections) {
            if (!conn.username || !conn.password || !conn.supabase_url || !conn.supabase_key) {
                alert('모든 필드(아이디, 비밀번호, Supabase URL, Key)를 입력해야 저장할 수 있습니다.');
                return;
            }
            if (!conn.supabase_url.startsWith('https://')) {
                alert('유효한 Supabase URL을 입력해 주세요. (https://로 시작해야 합니다)');
                return;
            }
        }

        const toUpsert = webConnections.map(conn => ({
            username: conn.username.trim(),
            password: conn.password.trim(),
            supabase_url: conn.supabase_url.trim(),
            supabase_key: conn.supabase_key.trim()
        }));

        if (toUpsert.length > 0) {
            const { error: upsertErr } = await defaultSupabaseClient
                .from('database_connections')
                .upsert(toUpsert);
            if (upsertErr) throw upsertErr;
        }

        alert('웹 로그인 정보가 성공적으로 저장되었습니다.');
        await loadWebConnections();
    } catch (e) {
        console.error(e);
        alert('웹 로그인 정보 저장 중 오류 발생: ' + e.message);
    }
}

window.toggleLoginSetup = toggleLoginSetup;
window.saveLoginSupabase = saveLoginSupabase;

window.updateWebConnectionData = updateWebConnectionData;
window.deleteWebConnection = deleteWebConnection;
window.addWebConnectionRow = addWebConnectionRow;
window.testWebConnection = testWebConnection;
window.saveWebConnections = saveWebConnections;
window.loadWebConnections = loadWebConnections;

async function deleteHistoryByRange() {
    const start = document.getElementById('history-delete-start').value;
    const end = document.getElementById('history-delete-end').value;

    if (!start || !end) {
        alert('시작일과 종료일을 모두 선택해 주세요.');
        return;
    }

    if (new Date(start) > new Date(end)) {
        alert('시작일이 종료일보다 늦을 수 없습니다.');
        return;
    }

    if (!confirm(`${start} 부터 ${end} 까지의 모든 배정 이력을 완전히 삭제하시겠습니까?\n이 작업은 복구할 수 없습니다.`)) {
        return;
    }

    try {
        const { error } = await supabaseClient
            .from('assignment_history')
            .delete()
            .gte('meeting_date', start)
            .lte('meeting_date', end);

        if (error) throw error;

        alert('해당 기간의 배정 이력이 성공적으로 삭제되었습니다.');
        document.getElementById('history-delete-start').value = '';
        document.getElementById('history-delete-end').value = '';
        await prepareAssignmentMgmt();
    } catch (e) {
        console.error(e);
        alert('이력 삭제 중 오류가 발생했습니다.');
    }
}

async function deleteHistoryOlderThan2Years() {
    const twoYearsAgo = new Date();
    twoYearsAgo.setFullYear(twoYearsAgo.getFullYear() - 2);
    const twoYearsAgoStr = twoYearsAgo.toISOString().split('T')[0];

    if (!confirm(`2년이 경과한 (${twoYearsAgoStr} 이전) 모든 배정 이력을 완전히 삭제하시겠습니까?\n이 작업은 복구할 수 없습니다.`)) {
        return;
    }

    try {
        const { error } = await supabaseClient
            .from('assignment_history')
            .delete()
            .lt('meeting_date', twoYearsAgoStr);

        if (error) throw error;

        alert(`성공: ${twoYearsAgoStr} 이전의 오래된 배정 이력이 삭제되었습니다.`);
        await prepareAssignmentMgmt();
    } catch (e) {
        console.error(e);
        alert('2년 경과 이력 삭제 중 오류가 발생했습니다.');
    }
}

async function showPublisherHistoryPopup(name) {
    const titleEl = document.getElementById('pub-history-title');
    const contentEl = document.getElementById('pub-history-content');
    if (!titleEl || !contentEl) return;

    titleEl.textContent = `[${name}] 전도인 배정 이력`;
    contentEl.innerHTML = `
        <div style="padding:20px; text-align:center; color:var(--gray-500);">
            <i class="fas fa-spinner fa-spin" style="font-size:1.5rem; color:var(--primary); margin-bottom:8px;"></i>
            <p>이력 데이터를 불러오는 중...</p>
        </div>
    `;

    document.getElementById('publisher-history-modal').style.display = 'flex';

    try {
        // 평일집회 배정 이력만 조회 (주말사회/낭독/기도 제외)
        const weekendTypes = ['주말사회', '낭독', '기도'];
        const { data: dbHistory, error } = await supabaseClient
            .from('assignment_history')
            .select('*')
            .eq('publisher_name', name)
            .not('task_type', 'in', `(${weekendTypes.map(t => `"${t}"`).join(',')})`)
            .order('meeting_date', { ascending: false });

        if (error) throw error;

        if (!dbHistory || dbHistory.length === 0) {
            contentEl.innerHTML = `
                <div style="padding:30px; text-align:center; color:var(--gray-400); font-weight:500;">
                    <i class="fas fa-folder-open" style="font-size:2rem; margin-bottom:10px; color:var(--gray-300);"></i>
                    <p>배정됐었던 기록이 없습니다.</p>
                </div>
            `;
            return;
        }

        let html = `
            <table class="data-table" style="font-size:0.78rem; text-align:center; table-layout:fixed; width:100%;">
                <colgroup>
                    <col style="width:120px;">
                    <col style="width:75px;">
                    <col style="width:auto;">
                    <col style="width:90px;">
                </colgroup>
                <thead>
                    <tr>
                        <th style="text-align:center;">날짜/주차</th>
                        <th style="text-align:center;">구분(파트)</th>
                        <th style="text-align:center;">내용</th>
                        <th style="text-align:center;">파트너</th>
                    </tr>
                </thead>
                <tbody>
        `;

        dbHistory.forEach(h => {
            const dateStr = new Date(h.meeting_date).toLocaleDateString('ko-KR', { year: 'numeric', month: 'short', day: 'numeric' });
            const weekStr = h.week_date ? h.week_date : dateStr;
            const partStr = h.task_type || '-';

            let truncatedContent = h.content || '-';
            if (truncatedContent.length > 30) {
                truncatedContent = truncatedContent.substring(0, 30) + '...';
            }

            const partnerHtml = h.partner_name
                ? `<span style="font-weight:600; color:var(--primary);">${escapeHtml(h.partner_name)}</span>`
                : `<span style="color:var(--gray-400);">-</span>`;

            html += `
                <tr>
                    <td style="font-weight:600; text-align:center; padding:8px 4px;">${escapeHtml(weekStr)}</td>
                    <td style="text-align:center; padding:8px 4px;">${escapeHtml(partStr)}</td>
                    <td style="text-align:left; padding:8px 4px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${escapeHtml(h.content || '')}">${escapeHtml(truncatedContent)}</td>
                    <td style="text-align:center; padding:8px 4px;">${partnerHtml}</td>
                </tr>
            `;
        });

        html += `
                </tbody>
            </table>
        `;
        contentEl.innerHTML = html;
    } catch (e) {
        console.error(e);
        contentEl.innerHTML = `
            <div style="padding:30px; text-align:center; color:var(--danger); font-weight:500;">
                <i class="fas fa-exclamation-circle" style="font-size:2rem; margin-bottom:10px;"></i>
                <p>배정 이력을 조회하는 도중 오류가 발생했습니다.</p>
                <p style="font-size:0.72rem; color:var(--gray-500); margin-top:4px;">${escapeHtml(e.message || '')}</p>
            </div>
        `;
    }
}

function closePublisherHistoryModal() {
    const modal = document.getElementById('publisher-history-modal');
    if (modal) modal.style.display = 'none';
}

window.deleteHistoryByRange = deleteHistoryByRange;
window.deleteHistoryOlderThan2Years = deleteHistoryOlderThan2Years;
window.showPublisherHistoryPopup = showPublisherHistoryPopup;
window.closePublisherHistoryModal = closePublisherHistoryModal;

// ─────────────────────────────────────────────────────────────
// 계획표 기준 전체 이력 동기화 (DB에 저장된 모든 평일 이력을
// 현재 DB schedules 계획표 기준으로 전부 재생성)
// ─────────────────────────────────────────────────────────────
async function syncAllWeekdayHistory() {
    if (!confirm('평일집회 계획표(schedules)를 기준으로 배정 이력 전체를 다시 생성합니다.\n' +
        '기존의 평일 이력은 모두 삭제되고 계획표 내용으로 대체됩니다.\n\n계속하시겠습니까?')) return;

    const summaryEl = document.getElementById('assignment-history-summary');
    if (summaryEl) summaryEl.textContent = '계획표 기준으로 이력을 동기화하는 중...';

    try {
        // 1. schedules 테이블에서 평일 데이터 전체 로드
        const { data: allSchedules, error: schErr } = await supabaseClient
            .from('schedules')
            .select('*')
            .not('week_date', 'is', null)
            .in('sheet_type', ['평일집회']);
        if (schErr) throw schErr;

        // week_date별로 그룹핑
        const weekMap = {};
        (allSchedules || []).forEach(row => {
            if (!row.week_date) return;
            if (!weekMap[row.week_date]) weekMap[row.week_date] = [];
            weekMap[row.week_date].push(row);
        });

        // 2. 기존 평일 이력 전체 삭제 (주말/낭독/기도 제외)
        // 처리할 meeting_date 목록 수집
        const allMeetingDates = [];
        for (const weekStr of Object.keys(weekMap)) {
            const startDate = parseWeekDate(weekStr)?.start;
            if (startDate) allMeetingDates.push(startDate.toISOString().split('T')[0]);
        }

        for (const dateStr of allMeetingDates) {
            await supabaseClient
                .from('assignment_history')
                .delete()
                .eq('meeting_date', dateStr)
                .not('task_type', 'in', '("주말사회","낭독","기도")');
        }

        // 3. 계획표 기준으로 이력 재생성
        for (const weekStr of Object.keys(weekMap)) {
            const startDate = parseWeekDate(weekStr)?.start;
            if (!startDate) continue;
            const startDateStr = startDate.toISOString().split('T')[0];

            const newHistory = [];
            weekMap[weekStr].forEach(p => {
                let taskType = p.category === 'top'
                    ? ((p.content && (p.content.includes('소개말') || p.content.includes('기도'))) ? '시작 기도' : '사회자')
                    : (p.part_num || 'weekday_part');
                if (taskType === '맺음말') taskType = '마치는 기도';
                if (p.assignee_1) {
                    newHistory.push({
                        publisher_name: p.assignee_1,
                        task_type: taskType,
                        meeting_date: startDateStr,
                        week_date: weekStr,
                        content: p.content || null,
                        partner_name: p.assignee_2 || null
                    });
                }
                if (p.assignee_2) {
                    newHistory.push({
                        publisher_name: p.assignee_2,
                        task_type: taskType,
                        meeting_date: startDateStr,
                        week_date: weekStr,
                        content: p.content || null,
                        partner_name: p.assignee_1 || null
                    });
                }
            });

            if (newHistory.length > 0) {
                await supabaseClient.from('assignment_history').insert(newHistory);
            }
        }

        alert(`동기화 완료! 총 ${allMeetingDates.length}개 주차의 이력이 계획표 기준으로 재생성되었습니다.`);
        await prepareAssignmentMgmt();
    } catch (e) {
        console.error('syncAllWeekdayHistory error:', e);
        alert('동기화 중 오류가 발생했습니다: ' + (e.message || e));
        if (summaryEl) summaryEl.textContent = '동기화 오류가 발생했습니다.';
    }
}

window.syncAllWeekdayHistory = syncAllWeekdayHistory;
