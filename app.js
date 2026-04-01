// --- CONFIG & STATE ---
let state = {
    currentUser: JSON.parse(localStorage.getItem('nv_user')) || {
        name: "Kalajer",
        email: "user@neonvote.network",
        avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Kalajer",
        createdCount: 0,
        votesCount: 0,
        xp: 0,
        level: 1,
        likedPolls: [],
        votedPolls: [] // Защита от повторного голосования
    },
    polls: JSON.parse(localStorage.getItem('nv_polls')) || [
        {
            id: 1,
            title: "Будущее интерфейсов: Неон или Минимализм?",
            desc: "Что будет доминировать в дизайне мобильных приложений к 2030 году?",
            author: "System_Core",
            votes: [120, 45],
            options: ["Cyber-Neon", "Clean Minimal"],
            likes: 89,
            timestamp: Date.now() - 3600000
        }
    ],
    activeScreen: 'auth'
};

// --- INITIALIZATION ---
window.onload = () => {
    initApp();
};

function initApp() {
    setupNavigation();
    setupSearch();
    renderPolls();
    updateProfileUI();
}

// --- NAVIGATION ---
function setupNavigation() {
    const navMap = {
        'nav-home': 'screen-feed',
        'nav-create': 'screen-create',
        'nav-chat': 'screen-chat',
        'nav-profile': 'screen-profile',
        'logo-btn': 'screen-feed'
    };

    Object.keys(navMap).forEach(btnId => {
        const btn = document.getElementById(btnId);
        if(btn) {
            btn.onclick = () => {
                if(state.activeScreen === 'auth' && btnId !== 'logo-btn') {
                    showNotification("ОШИБКА: Нужна авторизация", "red");
                    return;
                }
                showScreen(navMap[btnId]);
            }
        }
    });

    document.getElementById('google-login-btn').onclick = fakeLogin;
    document.getElementById('logout-btn').onclick = logout;
}

function showScreen(screenId) {
    document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden'));
    document.getElementById(screenId).classList.remove('hidden');
    
    document.querySelectorAll('.main-nav button').forEach(b => b.classList.remove('active'));
    Object.entries({
        'nav-home': 'screen-feed',
        'nav-create': 'screen-create',
        'nav-chat': 'screen-chat',
        'nav-profile': 'screen-profile'
    }).forEach(([btnId, scrId]) => {
        if(scrId === screenId) document.getElementById(btnId)?.classList.add('active');
    });

    state.activeScreen = screenId === 'screen-auth' ? 'auth' : 'app';
    if(screenId === 'screen-profile') updateProfileUI();
}

// --- POLL LOGIC (NEW & BEST) ---
function renderPolls(filter = 'new', query = '') {
    const list = document.getElementById('polls-list');
    list.innerHTML = '';

    let items = [...state.polls];

    if(query) {
        items = items.filter(p => p.title.toLowerCase().includes(query.toLowerCase()));
    }

    if(filter === 'best') {
        items.sort((a, b) => b.likes - a.likes);
    } else {
        items.sort((a, b) => b.timestamp - a.timestamp);
    }

    items.forEach(poll => {
        const total = poll.votes.reduce((a, b) => a + b, 0);
        const card = document.createElement('div');
        card.className = 'poll-card';
        
        let optionsHTML = '';
        poll.options.forEach((opt, idx) => {
            const perc = total === 0 ? 0 : Math.round((poll.votes[idx] / total) * 100);
            optionsHTML += `
                <div class="option-bar" onclick="castVote(${poll.id}, ${idx})">
                    <span>${opt}</span>
                    <span style="float:right">${perc}%</span>
                    <div class="progress-fill" style="width: ${perc}%"></div>
                </div>
            `;
        });

        const isLiked = state.currentUser.likedPolls.includes(poll.id);

        card.innerHTML = `
            <div class="poll-header">
                <strong>${poll.title}</strong>
                <span class="poll-stats">@${poll.author}</span>
            </div>
            <p style="color: var(--text-muted); font-size: 0.9rem; margin-bottom: 15px;">${poll.desc || ''}</p>
            <div class="poll-options-grid">${optionsHTML}</div>
            <div style="margin-top:20px; display:flex; gap:20px; align-items:center;">
                <button onclick="likePoll(${poll.id})" class="like-btn" 
                    style="background:none; border:none; color:${isLiked ? 'var(--neon-pink)' : '#555'}; cursor:pointer; font-size:1.1rem;">
                    ${isLiked ? '❤️' : '🤍'} ${poll.likes}
                </button>
                <span style="color:var(--text-muted); font-size:0.8rem;">Голосов: ${total}</span>
            </div>
        `;
        list.appendChild(card);
    });
}

// --- VOTING & LIKES ---
window.castVote = (id, idx) => {
    if (state.currentUser.votedPolls.includes(id)) {
        showNotification("ВЫ УЖЕ ГОЛОСОВАЛИ", "red");
        return;
    }

    const poll = state.polls.find(p => p.id === id);
    poll.votes[idx]++;
    
    state.currentUser.votedPolls.push(id);
    addXP(10);
    state.currentUser.votesCount++;
    saveState();
    renderPolls(document.getElementById('tab-best').classList.contains('active') ? 'best' : 'new');
    showNotification("ГОЛОС ПРИНЯТ", "cyan");
};

window.likePoll = (id) => {
    const poll = state.polls.find(p => p.id === id);
    const likeIdx = state.currentUser.likedPolls.indexOf(id);

    if(likeIdx === -1) {
        poll.likes++;
        state.currentUser.likedPolls.push(id);
        addXP(5);
        showNotification("ЛАЙК ПОСТАВЛЕН", "pink");
    } else {
        poll.likes--;
        state.currentUser.likedPolls.splice(likeIdx, 1);
    }
    saveState();
    renderPolls(document.getElementById('tab-best').classList.contains('active') ? 'best' : 'new');
};

// --- CREATE POLL (MAX 30 OPTIONS) ---
document.getElementById('add-option').onclick = () => {
    const container = document.getElementById('options-container');
    const count = container.querySelectorAll('.poll-option').length;
    
    if(count >= 30) {
        showNotification("ЛИМИТ ВАРИАНТОВ (30)", "red");
        return;
    }

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'poll-option';
    input.placeholder = `Вариант ${count + 1}`;
    container.appendChild(input);
};

document.getElementById('publish-poll').onclick = () => {
    const title = document.getElementById('poll-title').value;
    const desc = document.getElementById('poll-desc').value;
    const options = Array.from(document.querySelectorAll('.poll-option'))
                         .map(i => i.value.trim())
                         .filter(v => v !== "");

    if(!title || options.length < 2) {
        showNotification("ЗАПОЛНИТЕ ВСЕ ПОЛЯ", "red");
        return;
    }

    const newPoll = {
        id: Date.now(),
        title,
        desc,
        author: state.currentUser.name,
        votes: options.map(() => 0),
        options,
        likes: 0,
        timestamp: Date.now()
    };

    state.polls.push(newPoll);
    state.currentUser.createdCount++;
    addXP(50);
    saveState();
    showScreen('screen-feed');
    showNotification("ОПРОС ОПУБЛИКОВАН", "green");
    
    document.getElementById('poll-title').value = '';
    document.getElementById('poll-desc').value = '';
    document.getElementById('options-container').innerHTML = `
        <input type="text" class="poll-option" placeholder="Вариант 1">
        <input type="text" class="poll-option" placeholder="Вариант 2">
    `;
};

// --- PROFILE & XP SYSTEM ---
function addXP(amount) {
    state.currentUser.xp += amount;
    state.currentUser.level = Math.floor(state.currentUser.xp / 100) + 1;
    saveState();
}

function updateProfileUI() {
    const user = state.currentUser;
    document.getElementById('user-name').innerText = user.name;
    document.getElementById('user-email').innerText = user.email;
    document.getElementById('user-avatar').src = user.avatar;
    document.getElementById('stat-created').innerText = user.createdCount;
    document.getElementById('stat-votes').innerText = user.votesCount;
    document.getElementById('stat-likes').innerText = user.likedPolls.length;
    document.getElementById('user-rep').innerText = `УРОВЕНЬ ${user.level} (${user.xp} XP)`;
}

// --- SEARCH & TABS ---
function setupSearch() {
    document.getElementById('global-search').oninput = (e) => {
        const currentTab = document.getElementById('tab-best').classList.contains('active') ? 'best' : 'new';
        renderPolls(currentTab, e.target.value);
    };

    document.getElementById('tab-new').onclick = () => {
        setActiveTab('tab-new');
        renderPolls('new');
    };
    document.getElementById('tab-best').onclick = () => {
        setActiveTab('tab-best');
        renderPolls('best');
    };
}

function setActiveTab(id) {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.getElementById(id).classList.add('active');
}

// --- UTILS ---
function saveState() {
    localStorage.setItem('nv_polls', JSON.stringify(state.polls));
    localStorage.setItem('nv_user', JSON.stringify(state.currentUser));
}

function showNotification(text, colorType) {
    const note = document.getElementById('sys-notification');
    note.innerText = `> ${text}`;
    note.className = ''; 
    note.style.borderLeft = `4px solid var(--neon-${colorType})`;
    note.classList.remove('hidden');
    setTimeout(() => note.classList.add('hidden'), 3000);
}

function fakeLogin() {
    showNotification("ДОСТУП РАЗРЕШЕН", "green");
    showScreen('screen-feed');
}

function logout() {
    state.activeScreen = 'auth';
    showScreen('screen-auth');
}
