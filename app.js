// --- 1. CONFIG & INITIALIZATION ---
const firebaseConfig = {
    apiKey: "AIzaSyB1zTVURhjfTL-ZAHFf_cTaTqgKme_bE50",
    authDomain: "neonvote-6f356.firebaseapp.com",
    projectId: "neonvote-6f356",
    storageBucket: "neonvote-6f356.firebasestorage.app",
    messagingSenderId: "48767711623",
    appId: "1:48767711623:web:6c41e5dd9f7e0f7a4c7b22"
};

// Инициализация сервисов
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();

let state = {
    currentUser: null,
    polls: [],
    activeTab: 'new'
};

// --- 2. AUTHENTICATION ---
// Слушатель состояния входа
auth.onAuthStateChanged(user => {
    if (user) {
        state.currentUser = {
            uid: user.uid,
            name: user.displayName,
            email: user.email,
            avatar: user.photoURL,
            xp: 0 // В идеале хранить профиль в отдельной коллекции 'users'
        };
        showScreen('screen-feed');
        updateProfileUI();
        initRealtimePolls();
    } else {
        showScreen('screen-auth');
    }
});

function loginWithGoogle() {
    const provider = new firebase.auth.GoogleAuthProvider();
    auth.signInWithPopup(provider)
        .then(() => showNotification("СИСТЕМА: ДОСТУП РАЗРЕШЕН", "green"))
        .catch(err => showNotification("ОШИБКА АВТОРИЗАЦИИ", "red"));
}

function logout() {
    auth.signOut();
}

// --- 3. DATABASE LOGIC (FIRESTORE) ---
function initRealtimePolls() {
    // Подписка на обновления в реальном времени
    db.collection("polls").orderBy("timestamp", "desc")
        .onSnapshot(snapshot => {
            state.polls = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            renderPolls(state.activeTab);
        });
}

async function publishPoll() {
    const title = document.getElementById('poll-title').value.trim();
    const desc = document.getElementById('poll-desc').value.trim();
    const options = Array.from(document.querySelectorAll('.poll-option'))
                         .map(i => i.value.trim())
                         .filter(v => v !== "");

    if(!title || options.length < 2) {
        showNotification("ОШИБКА: НЕДОСТАТОЧНО ДАННЫХ", "red");
        return;
    }

    const newPoll = {
        title,
        desc,
        author: state.currentUser.name,
        authorId: state.currentUser.uid,
        options,
        votes: options.map(() => 0),
        likes: 0,
        likedBy: [],
        timestamp: firebase.firestore.FieldValue.serverTimestamp()
    };

    try {
        await db.collection("polls").add(newPoll);
        showNotification("ДАННЫЕ ПЕРЕДАНЫ В СЕТЬ", "green");
        showScreen('screen-feed');
        // Очистка формы
        document.getElementById('poll-title').value = '';
        document.getElementById('poll-desc').value = '';
    } catch (e) {
        showNotification("ОШИБКА ЗАПИСИ", "red");
    }
}

// --- 4. VOTING & LIKES ---
window.castVote = async (pollId, optionIdx) => {
    if (!state.currentUser) return;

    // Защита от накрутки (проверка в LocalStorage для скорости + можно в БД)
    if (localStorage.getItem(`voted_${pollId}`)) {
        showNotification("ОТКАЗ: ВЫ УЖЕ ГОЛОСОВАЛИ", "red");
        return;
    }

    const pollRef = db.collection("polls").doc(pollId);
    
    try {
        await db.runTransaction(async (transaction) => {
            const doc = await transaction.get(pollRef);
            if (!doc.exists) return;

            let newVotes = [...doc.data().votes];
            newVotes[optionIdx] += 1;
            
            transaction.update(pollRef, { votes: newVotes });
        });
        
        localStorage.setItem(`voted_${pollId}`, "true");
        showNotification("ГОЛОС ПРИНЯТ", "cyan");
    } catch (e) {
        showNotification("СЕТЕВАЯ ОШИБКА", "red");
    }
};

window.likePoll = async (pollId) => {
    const pollRef = db.collection("polls").doc(pollId);
    const poll = state.polls.find(p => p.id === pollId);
    const hasLiked = poll.likedBy && poll.likedBy.includes(state.currentUser.uid);

    try {
        if (!hasLiked) {
            await pollRef.update({
                likes: firebase.firestore.FieldValue.increment(1),
                likedBy: firebase.firestore.FieldValue.arrayUnion(state.currentUser.uid)
            });
            showNotification("РЕЗОНАНС +1", "pink");
        } else {
            await pollRef.update({
                likes: firebase.firestore.FieldValue.increment(-1),
                likedBy: firebase.firestore.FieldValue.arrayRemove(state.currentUser.uid)
            });
        }
    } catch (e) { console.error(e); }
};

// --- 5. UI RENDERING ---
function renderPolls(filter = 'new', query = '') {
    const list = document.getElementById('polls-list');
    list.innerHTML = '';

    let items = [...state.polls];
    if(query) items = items.filter(p => p.title.toLowerCase().includes(query.toLowerCase()));
    
    if(filter === 'best') items.sort((a, b) => b.likes - a.likes);

    items.forEach(poll => {
        const total = poll.votes.reduce((a, b) => a + b, 0);
        const card = document.createElement('div');
        card.className = 'poll-card';
        
        let optionsHTML = '';
        poll.options.forEach((opt, idx) => {
            const perc = total === 0 ? 0 : Math.round((poll.votes[idx] / total) * 100);
            optionsHTML += `
                <div class="option-bar" onclick="castVote('${poll.id}', ${idx})">
                    <span>${opt}</span>
                    <span class="perc">${perc}%</span>
                    <div class="progress-fill" style="width: ${perc}%"></div>
                </div>
            `;
        });

        const isLiked = poll.likedBy && poll.likedBy.includes(state.currentUser?.uid);

        card.innerHTML = `
            <div class="poll-header">
                <strong>${poll.title}</strong>
                <span class="author">@${poll.author.split(' ')[0]}</span>
            </div>
            <p class="poll-desc">${poll.desc || ''}</p>
            <div class="poll-options-grid">${optionsHTML}</div>
            <div class="poll-footer">
                <button onclick="likePoll('${poll.id}')" class="like-btn ${isLiked ? 'active' : ''}">
                    ${isLiked ? '❤️' : '🤍'} ${poll.likes || 0}
                </button>
                <span class="total-votes">Всего голосов: ${total}</span>
            </div>
        `;
        list.appendChild(card);
    });
}

// --- 6. NAVIGATION & UTILS ---
function showScreen(screenId) {
    document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden'));
    document.getElementById(screenId).classList.remove('hidden');
    
    document.querySelectorAll('.main-nav button').forEach(b => b.classList.remove('active'));
    const btnMap = { 'screen-feed': 'nav-home', 'screen-create': 'nav-create', 'screen-chat': 'nav-chat', 'screen-profile': 'nav-profile' };
    if(btnMap[screenId]) document.getElementById(btnMap[screenId]).classList.add('active');
}

function updateProfileUI() {
    const user = state.currentUser;
    if(!user) return;
    document.getElementById('user-name').innerText = user.name;
    document.getElementById('user-email').innerText = user.email;
    document.getElementById('user-avatar').src = user.avatar;
}

function showNotification(text, colorType) {
    const note = document.getElementById('sys-notification');
    note.innerText = `> ${text}`;
    note.style.borderLeft = `4px solid var(--neon-${colorType})`;
    note.classList.remove('hidden');
    setTimeout(() => note.classList.add('hidden'), 3000);
}

// --- 7. EVENT LISTENERS ---
document.getElementById('google-login-btn').onclick = loginWithGoogle;
document.getElementById('logout-btn').onclick = logout;
document.getElementById('publish-poll').onclick = publishPoll;
document.getElementById('nav-home').onclick = () => { state.activeTab = 'new'; showScreen('screen-feed'); };
document.getElementById('nav-create').onclick = () => showScreen('screen-create');
document.getElementById('nav-profile').onclick = () => showScreen('screen-profile');
document.getElementById('nav-chat').onclick = () => showScreen('screen-chat');
document.getElementById('logo-btn').onclick = () => showScreen('screen-feed');

document.getElementById('tab-new').onclick = () => {
    state.activeTab = 'new';
    document.getElementById('tab-new').classList.add('active');
    document.getElementById('tab-best').classList.remove('active');
    renderPolls('new');
};

document.getElementById('tab-best').onclick = () => {
    state.activeTab = 'best';
    document.getElementById('tab-best').classList.add('active');
    document.getElementById('tab-new').classList.remove('active');
    renderPolls('best');
};

document.getElementById('add-option').onclick = () => {
    const container = document.getElementById('options-container');
    if(container.querySelectorAll('input').length < 30) {
        const input = document.createElement('input');
        input.className = 'poll-option';
        input.placeholder = `Вариант ${container.querySelectorAll('input').length + 1}`;
        container.appendChild(input);
    }
};

document.getElementById('global-search').oninput = (e) => renderPolls(state.activeTab, e.target.value);
